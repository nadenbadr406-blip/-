import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import {
  createSession,
  createUniqueFamily,
  db,
  deleteSession,
  getEnvAdminPasscode,
  getUserByToken,
  hasAdminUser,
  hashPassword,
  toPublicUser,
  verifyPassword,
} from './server/db.ts';
import type {
  DbFeedbackTemplate,
  DbSignRecord,
  DbUser,
  PublicUser,
  UserRole,
} from './server/db.ts';

interface AuthRequest extends Request {
  user?: PublicUser;
  authToken?: string;
}

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'لازم تسجّل دخول الأول.' });
    return;
  }
  const user = getUserByToken(token);
  if (!user) {
    res.status(401).json({ error: 'الجلسة خلصت. سجّل دخول تاني.' });
    return;
  }
  req.user = user;
  req.authToken = token;
  next();
}

function requireRole(...roles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: 'مش مسموح للحساب ده يفتح القسم ده.' });
      return;
    }
    next();
  };
}

function normalizeEmail(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

function isValidEmail(email: string): boolean {
  return email.length >= 3 && email.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function safeStr(val: unknown, maxLen = 200): string {
  return typeof val === 'string' ? val.trim().slice(0, maxLen) : '';
}

function clampScore(val: unknown): number {
  const num = typeof val === 'number' && Number.isFinite(val) ? val : 0;
  return Math.max(0, Math.min(1, num));
}

function serializeSign(row: DbSignRecord) {
  let paramNotes: Record<string, string> = {};
  try {
    paramNotes = JSON.parse(row.param_notes_json);
  } catch {
    paramNotes = {};
  }
  return {
    id: row.id,
    label: row.label,
    category: row.category,
    description: row.description,
    sourceName: row.source_name,
    sourceLicense: row.source_license,
    paramNotes,
    isDailyDefault: Boolean(row.is_daily_default),
    sortOrder: row.sort_order,
  };
}

function serializeTemplate(row: DbFeedbackTemplate) {
  return {
    id: row.id,
    parameter: row.parameter,
    mismatchKey: row.mismatch_key,
    textAr: row.text_ar,
    speechAr: row.speech_ar,
  };
}

function getUserProgressPayload(userId: string) {
  const rows = db
    .prepare(
      `SELECT p.*, s.label, s.category
       FROM progress p
       JOIN signs s ON s.id = p.sign_id
       WHERE p.user_id = ?`
    )
    .all(userId) as Array<Record<string, unknown>>;

  const recentRows = db
    .prepare(
      `SELECT a.*, s.label
       FROM attempts a
       JOIN signs s ON s.id = a.sign_id
       WHERE a.user_id = ?
       ORDER BY a.created_at DESC
       LIMIT 16`
    )
    .all(userId) as Array<Record<string, unknown>>;

  const moves: Record<string, unknown> = {};
  for (const r of rows) {
    const samples = Number(r.score_samples || 0);
    moves[String(r.sign_id)] = {
      gestureId: String(r.sign_id),
      label: String(r.label),
      english: String(r.label),
      repsCompleted: Number(r.reps_completed || 0),
      setsCompleted: Number(r.sets_completed || 0),
      droppedHolds: Number(r.dropped_holds || 0),
      scoreSum: Number(r.score_sum || 0),
      scoreSamples: samples,
      bestScore: Number(r.best_score || 0),
      shapeAvg: samples > 0 ? Number(r.shape_sum || 0) / samples : 0,
      orientationAvg: samples > 0 ? Number(r.orientation_sum || 0) / samples : 0,
      locationAvg: samples > 0 ? Number(r.location_sum || 0) / samples : 0,
      motionAvg: samples > 0 ? Number(r.motion_sum || 0) / samples : 0,
      shapeFails: Number(r.shape_fails || 0),
      orientationFails: Number(r.orientation_fails || 0),
      locationFails: Number(r.location_fails || 0),
      motionFails: Number(r.motion_fails || 0),
      lastPracticedAt: r.last_practiced_at ? Number(r.last_practiced_at) : null,
    };
  }

  const recentActivity = recentRows.map((a) => ({
    id: String(a.id),
    type: Number(a.is_correct) === 1 ? 'set_complete' : 'struggle',
    gestureId: String(a.sign_id),
    label: String(a.label),
    english: String(a.label),
    detail: String(a.feedback_text || ''),
    failedParameter: a.failed_parameter ? String(a.failed_parameter) : null,
    scores: {
      overall: Number(a.score_overall || 0),
      shape: Number(a.score_shape || 0),
      orientation: Number(a.score_orientation || 0),
      location: Number(a.score_location || 0),
      motion: Number(a.score_motion || 0),
      dtwBaseline: Number(a.dtw_baseline_score || 0),
    },
    timestamp: Number(a.created_at),
  }));

  return { moves, recentActivity };
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  // Public catalog routes
  app.get('/api/signs', (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM signs ORDER BY sort_order ASC, label ASC')
      .all() as unknown as DbSignRecord[];
    res.json({ signs: rows.map(serializeSign) });
  });

  app.get('/api/feedback-templates', (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM feedback_templates ORDER BY parameter ASC, mismatch_key ASC')
      .all() as unknown as DbFeedbackTemplate[];
    res.json({ templates: rows.map(serializeTemplate) });
  });

  app.get('/api/auth/admin-status', (_req, res) => {
    const envConfigured = getEnvAdminPasscode().length > 0;
    const claimed = hasAdminUser();
    res.json({
      envConfigured,
      claimed,
      needsClaim: !envConfigured && !claimed,
    });
  });

  // Frictionless demo login/signup — accepts any name/email/password and links child & parent automatically
  app.post('/api/auth/demo', (req, res) => {
    const roleRaw = req.body?.role;
    const role: UserRole =
      roleRaw === 'parent' || roleRaw === 'admin' ? roleRaw : 'child';
    const inputName = safeStr(req.body?.name, 80);
    const defaultName =
      role === 'child' ? 'الطفل' : role === 'parent' ? 'ولي الأمر' : 'مشرف إشارة';
    const name = inputName || defaultName;
    const rawEmail = normalizeEmail(req.body?.email);
    const email = isValidEmail(rawEmail)
      ? rawEmail
      : role === 'child'
        ? 'demo-child@eshara.local'
        : role === 'parent'
          ? 'demo-parent@eshara.local'
          : 'demo-admin@eshara.local';

    // Ensure shared demo family exists so child & parent are always linked out of the box
    let familyId: string | null = null;
    if (role !== 'admin') {
      const demoCode = 'ES-DEMO';
      const existingFam = db
        .prepare('SELECT id FROM families WHERE family_code = ?')
        .get(demoCode) as { id: string } | undefined;
      if (existingFam) {
        familyId = existingFam.id;
      } else {
        familyId = crypto.randomUUID();
        db.prepare(
          'INSERT INTO families (id, family_code, name, created_at) VALUES (?, ?, ?, ?)'
        ).run(familyId, demoCode, 'عيلة التجربة', Date.now());
      }
    }

    // Reuse demo user by role/email or create fresh one in SQLite
    let userRow = db
      .prepare('SELECT * FROM users WHERE email = ? LIMIT 1')
      .get(email) as unknown as DbUser | undefined;

    if (!userRow) {
      const id = crypto.randomUUID();
      const placeholderHash = hashPassword(crypto.randomBytes(16).toString('hex'));
      db.prepare(
        'INSERT INTO users (id, role, name, email, password_hash, family_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(id, role, name, email, placeholderHash, familyId, Date.now());
      userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as DbUser;
    } else {
      const nextFamily = role === 'admin' ? null : familyId ?? userRow.family_id;
      db.prepare('UPDATE users SET role = ?, name = ?, family_id = ? WHERE id = ?').run(
        role,
        name,
        nextFamily,
        userRow.id
      );
      userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userRow.id) as unknown as DbUser;
    }

    const token = createSession(userRow.id);
    res.json({ token, user: toPublicUser(userRow) });
  });

  // One-time Admin claim when ADMIN_PASSCODE is not set and no admin exists yet
  app.post('/api/auth/admin-claim', (req, res) => {
    if (getEnvAdminPasscode().length > 0 || hasAdminUser()) {
      res.status(409).json({ error: 'حساب المدير متفعّل بالفعل. استخدم تسجيل الدخول.' });
      return;
    }
    const name = safeStr(req.body?.name, 80) || 'مشرف إشارة';
    const email = normalizeEmail(req.body?.email) || 'admin@eshara.local';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'اكتب بريد إلكتروني صحيح.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'كلمة السر لازم تكون 6 حروف على الأقل.' });
      return;
    }
    const id = crypto.randomUUID();
    const now = Date.now();
    try {
      db.prepare(
        'INSERT INTO users (id, role, name, email, password_hash, family_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(id, 'admin', name, email, hashPassword(password), null, now);
    } catch {
      res.status(409).json({ error: 'البريد ده متسجل قبل كده.' });
      return;
    }
    const token = createSession(id);
    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as DbUser;
    res.status(201).json({ token, user: toPublicUser(userRow) });
  });

  // Register (child or parent with optional familyCode linking)
  app.post('/api/auth/register', (req, res) => {
    const roleRaw = req.body?.role;
    if (roleRaw !== 'child' && roleRaw !== 'parent') {
      res.status(400).json({ error: 'اختار نوع الحساب: طفل أو ولي أمر.' });
      return;
    }
    const role: UserRole = roleRaw;
    const name = safeStr(req.body?.name, 80);
    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const familyCodeInput = safeStr(req.body?.familyCode, 24).toUpperCase();

    if (!name) {
      res.status(400).json({ error: 'اكتب اسمك.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'اكتب بريد إلكتروني صحيح.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'كلمة السر لازم تكون 6 حروف على الأقل.' });
      return;
    }

    let familyId: string;
    if (familyCodeInput) {
      const fam = db
        .prepare('SELECT id FROM families WHERE UPPER(family_code) = ?')
        .get(familyCodeInput) as { id: string } | undefined;
      if (!fam) {
        res.status(404).json({ error: 'كود العيلة ده مش موجود. راجعه أو سيبه فاضي.' });
        return;
      }
      familyId = fam.id;
    } else {
      familyId = createUniqueFamily(`عيلة ${name}`).id;
    }

    const id = crypto.randomUUID();
    const now = Date.now();
    try {
      db.prepare(
        'INSERT INTO users (id, role, name, email, password_hash, family_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(id, role, name, email, hashPassword(password), familyId, now);
    } catch {
      res.status(409).json({ error: 'البريد ده متسجل قبل كده — جرّب تسجيل الدخول.' });
      return;
    }

    const token = createSession(id);
    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as DbUser;
    res.status(201).json({ token, user: toPublicUser(userRow) });
  });

  // Sign in (all roles; admin also accepts ADMIN_PASSCODE if configured)
  app.post('/api/auth/login', (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const requestedRole = req.body?.role;

    const envAdminCode = getEnvAdminPasscode();
    if (requestedRole === 'admin' && envAdminCode.length > 0 && password.length > 0) {
      const a = Buffer.from(password);
      const b = Buffer.from(envAdminCode);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        let adminRow = db
          .prepare("SELECT * FROM users WHERE role = 'admin' LIMIT 1")
          .get() as unknown as DbUser | undefined;
        if (!adminRow) {
          const id = crypto.randomUUID();
          const adminEmail = isValidEmail(email) ? email : 'admin@eshara.local';
          db.prepare(
            'INSERT INTO users (id, role, name, email, password_hash, family_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
          ).run(id, 'admin', 'مدير النظام', adminEmail, hashPassword(envAdminCode), null, Date.now());
          adminRow = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as DbUser;
        }
        const token = createSession(adminRow.id);
        res.json({ token, user: toPublicUser(adminRow) });
        return;
      }
    }

    if (!isValidEmail(email) || !password) {
      res.status(400).json({ error: 'اكتب البريد الإلكتروني وكلمة السر.' });
      return;
    }

    const userRow = db
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(email) as unknown as DbUser | undefined;

    if (!userRow || !verifyPassword(password, userRow.password_hash)) {
      res.status(401).json({ error: 'البريد الإلكتروني أو كلمة السر مش مظبوطين.' });
      return;
    }

    const token = createSession(userRow.id);
    res.json({ token, user: toPublicUser(userRow) });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthRequest, res) => {
    if (req.authToken) deleteSession(req.authToken);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
    res.json({ user: req.user });
  });

  // Record a real attempt & update progress atomically
  app.post('/api/attempts', requireAuth, (req: AuthRequest, res) => {
    const user = req.user!;
    const signId = safeStr(req.body?.signId, 80);
    const signExists = db
      .prepare('SELECT id, label FROM signs WHERE id = ?')
      .get(signId) as { id: string; label: string } | undefined;

    if (!signExists) {
      res.status(400).json({ error: 'الإشارة دي مش موجودة في قاعدة البيانات.' });
      return;
    }

    const scoreOverall = clampScore(req.body?.scoreOverall);
    const scoreShape = clampScore(req.body?.scoreShape);
    const scoreOrientation = clampScore(req.body?.scoreOrientation);
    const scoreLocation = clampScore(req.body?.scoreLocation);
    const scoreMotion = clampScore(req.body?.scoreMotion);
    const dtwBaselineScore = clampScore(req.body?.dtwBaselineScore);
    const isCorrect = req.body?.isCorrect ? 1 : 0;
    const isRepIncrement = req.body?.isRepIncrement ? 1 : 0;
    const isSetComplete = req.body?.isSetComplete ? 1 : 0;
    const isDroppedHold = req.body?.isDroppedHold ? 1 : 0;

    const validParams = new Set(['shape', 'orientation', 'location', 'motion']);
    const failedParameter =
      typeof req.body?.failedParameter === 'string' &&
      validParams.has(req.body.failedParameter)
        ? req.body.failedParameter
        : null;

    const feedbackText = safeStr(req.body?.feedbackText, 300) || '';
    const now = Date.now();
    const attemptId = crypto.randomUUID();

    db.prepare(
      `INSERT INTO attempts (
        id, user_id, family_id, sign_id, role,
        score_overall, score_shape, score_orientation, score_location, score_motion,
        dtw_baseline_score, is_correct, failed_parameter, feedback_text, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      attemptId,
      user.id,
      user.familyId,
      signId,
      user.role,
      scoreOverall,
      scoreShape,
      scoreOrientation,
      scoreLocation,
      scoreMotion,
      dtwBaselineScore,
      isCorrect,
      failedParameter,
      feedbackText,
      now
    );

    const existing = db
      .prepare('SELECT * FROM progress WHERE user_id = ? AND sign_id = ?')
      .get(user.id, signId) as Record<string, unknown> | undefined;

    if (!existing) {
      db.prepare(
        `INSERT INTO progress (
          user_id, sign_id, reps_completed, sets_completed, dropped_holds,
          score_sum, score_samples, best_score,
          shape_sum, orientation_sum, location_sum, motion_sum,
          shape_fails, orientation_fails, location_fails, motion_fails,
          last_practiced_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        user.id,
        signId,
        isRepIncrement,
        isSetComplete,
        isDroppedHold,
        scoreOverall,
        1,
        scoreOverall,
        scoreShape,
        scoreOrientation,
        scoreLocation,
        scoreMotion,
        failedParameter === 'shape' ? 1 : 0,
        failedParameter === 'orientation' ? 1 : 0,
        failedParameter === 'location' ? 1 : 0,
        failedParameter === 'motion' ? 1 : 0,
        now
      );
    } else {
      db.prepare(
        `UPDATE progress SET
          reps_completed = reps_completed + ?,
          sets_completed = sets_completed + ?,
          dropped_holds = dropped_holds + ?,
          score_sum = score_sum + ?,
          score_samples = score_samples + 1,
          best_score = MAX(best_score, ?),
          shape_sum = shape_sum + ?,
          orientation_sum = orientation_sum + ?,
          location_sum = location_sum + ?,
          motion_sum = motion_sum + ?,
          shape_fails = shape_fails + ?,
          orientation_fails = orientation_fails + ?,
          location_fails = location_fails + ?,
          motion_fails = motion_fails + ?,
          last_practiced_at = ?
         WHERE user_id = ? AND sign_id = ?`
      ).run(
        isRepIncrement,
        isSetComplete,
        isDroppedHold,
        scoreOverall,
        scoreOverall,
        scoreShape,
        scoreOrientation,
        scoreLocation,
        scoreMotion,
        failedParameter === 'shape' ? 1 : 0,
        failedParameter === 'orientation' ? 1 : 0,
        failedParameter === 'location' ? 1 : 0,
        failedParameter === 'motion' ? 1 : 0,
        now,
        user.id,
        signId
      );
    }

    res.status(201).json({ id: attemptId, createdAt: now });
  });

  // Get progress for current user (and linked child if parent)
  app.get('/api/progress', requireAuth, (req: AuthRequest, res) => {
    const user = req.user!;
    const own = getUserProgressPayload(user.id);

    let linkedChild: { id: string; name: string; moves: Record<string, unknown>; recentActivity: unknown[] } | null = null;
    if (user.role === 'parent' && user.familyId) {
      const childRow = db
        .prepare(
          "SELECT id, name FROM users WHERE family_id = ? AND role = 'child' ORDER BY created_at DESC LIMIT 1"
        )
        .get(user.familyId) as { id: string; name: string } | undefined;
      if (childRow) {
        const cp = getUserProgressPayload(childRow.id);
        linkedChild = {
          id: childRow.id,
          name: childRow.name,
          ...cp,
        };
      }
    }

    res.json({
      self: {
        id: user.id,
        name: user.name,
        role: user.role,
        ...own,
      },
      linkedChild,
      familyCode: user.familyCode,
    });
  });

  app.post('/api/progress/reset', requireAuth, (req: AuthRequest, res) => {
    const user = req.user!;
    const scope = req.body?.scope === 'child' ? 'child' : 'self';
    let targetUserId = user.id;

    if (scope === 'child' && user.role === 'parent' && user.familyId) {
      const childRow = db
        .prepare(
          "SELECT id FROM users WHERE family_id = ? AND role = 'child' ORDER BY created_at DESC LIMIT 1"
        )
        .get(user.familyId) as { id: string } | undefined;
      if (!childRow) {
        res.status(404).json({ error: 'مفيش حساب طفل مربوط بالعيلة دي.' });
        return;
      }
      targetUserId = childRow.id;
    }

    db.prepare('DELETE FROM progress WHERE user_id = ?').run(targetUserId);
    db.prepare('DELETE FROM attempts WHERE user_id = ?').run(targetUserId);
    res.json({ ok: true });
  });

  // Family linking
  app.get('/api/family', requireAuth, (req: AuthRequest, res) => {
    const user = req.user!;
    if (!user.familyId) {
      res.json({ family: null, members: [] });
      return;
    }
    const family = db
      .prepare('SELECT id, family_code, name, created_at FROM families WHERE id = ?')
      .get(user.familyId) as Record<string, unknown> | undefined;
    const members = db
      .prepare('SELECT id, role, name, email, created_at FROM users WHERE family_id = ? ORDER BY created_at ASC')
      .all(user.familyId) as Array<Record<string, unknown>>;

    res.json({
      family: family
        ? {
            id: String(family.id),
            familyCode: String(family.family_code),
            name: String(family.name),
            createdAt: Number(family.created_at),
          }
        : null,
      members,
    });
  });

  app.post('/api/family/link', requireAuth, (req: AuthRequest, res) => {
    const user = req.user!;
    if (user.role === 'admin') {
      res.status(400).json({ error: 'حساب المدير مش بيتربط بعيلة.' });
      return;
    }
    const code = safeStr(req.body?.familyCode, 24).toUpperCase();
    if (!code) {
      res.status(400).json({ error: 'اكتب كود العيلة.' });
      return;
    }
    const fam = db
      .prepare('SELECT id, family_code, name FROM families WHERE UPPER(family_code) = ?')
      .get(code) as { id: string; family_code: string; name: string } | undefined;
    if (!fam) {
      res.status(404).json({ error: 'كود العيلة ده مش موجود.' });
      return;
    }
    db.prepare('UPDATE users SET family_id = ? WHERE id = ?').run(fam.id, user.id);
    db.prepare('UPDATE attempts SET family_id = ? WHERE user_id = ?').run(fam.id, user.id);
    res.json({ ok: true, familyId: fam.id, familyCode: fam.family_code, familyName: fam.name });
  });

  // Weekly Family Report (real last-7-days aggregation!)
  app.get('/api/family/weekly-report', requireAuth, (req: AuthRequest, res) => {
    const user = req.user!;
    if (!user.familyId) {
      res.json({ report: null });
      return;
    }
    const weekAgo = Date.now() - 1000 * 60 * 60 * 24 * 7;

    const aggregateRole = (role: 'child' | 'parent') => {
      const row = db
        .prepare(
          `SELECT
             COUNT(*) as total_attempts,
             SUM(is_correct) as correct_attempts,
             AVG(score_overall) as avg_overall,
             AVG(score_shape) as avg_shape,
             AVG(score_orientation) as avg_orientation,
             AVG(score_location) as avg_location,
             AVG(score_motion) as avg_motion,
             AVG(dtw_baseline_score) as avg_baseline,
             SUM(CASE WHEN failed_parameter = 'shape' THEN 1 ELSE 0 END) as shape_fails,
             SUM(CASE WHEN failed_parameter = 'orientation' THEN 1 ELSE 0 END) as orientation_fails,
             SUM(CASE WHEN failed_parameter = 'location' THEN 1 ELSE 0 END) as location_fails,
             SUM(CASE WHEN failed_parameter = 'motion' THEN 1 ELSE 0 END) as motion_fails
           FROM attempts
           WHERE family_id = ? AND role = ? AND created_at >= ?`
        )
        .get(user.familyId, role, weekAgo) as Record<string, unknown>;

      const mastered = db
        .prepare(
          `SELECT COUNT(DISTINCT p.sign_id) as cnt
           FROM progress p
           JOIN users u ON u.id = p.user_id
           WHERE u.family_id = ? AND u.role = ? AND p.sets_completed > 0`
        )
        .get(user.familyId, role) as { cnt: number };

      return {
        totalAttempts: Number(row?.total_attempts || 0),
        correctAttempts: Number(row?.correct_attempts || 0),
        masteredSigns: Number(mastered?.cnt || 0),
        avgOverall: Number(row?.avg_overall || 0),
        avgShape: Number(row?.avg_shape || 0),
        avgOrientation: Number(row?.avg_orientation || 0),
        avgLocation: Number(row?.avg_location || 0),
        avgMotion: Number(row?.avg_motion || 0),
        avgBaseline: Number(row?.avg_baseline || 0),
        fails: {
          shape: Number(row?.shape_fails || 0),
          orientation: Number(row?.orientation_fails || 0),
          location: Number(row?.location_fails || 0),
          motion: Number(row?.motion_fails || 0),
        },
      };
    };

    const sharedCount = db
      .prepare(
        `SELECT COUNT(*) as total, SUM(partner_confirmed) as confirmed
         FROM shared_exercises
         WHERE family_id = ? AND created_at >= ?`
      )
      .get(user.familyId, weekAgo) as { total: number; confirmed: number | null };

    const childStats = aggregateRole('child');
    const parentStats = aggregateRole('parent');

    const combinedFails: Array<{ param: string; count: number }> = [
      { param: 'location', count: childStats.fails.location + parentStats.fails.location },
      { param: 'orientation', count: childStats.fails.orientation + parentStats.fails.orientation },
      { param: 'shape', count: childStats.fails.shape + parentStats.fails.shape },
      { param: 'motion', count: childStats.fails.motion + parentStats.fails.motion },
    ].sort((a, b) => b.count - a.count);

    res.json({
      report: {
        periodStart: weekAgo,
        periodEnd: Date.now(),
        child: childStats,
        parent: parentStats,
        sharedExercisesTotal: Number(sharedCount?.total || 0),
        sharedExercisesConfirmed: Number(sharedCount?.confirmed || 0),
        weakestParameter: combinedFails[0].count > 0 ? combinedFails[0].param : null,
      },
    });
  });

  // Shared family communication exercises
  app.get('/api/shared-exercises', requireAuth, (req: AuthRequest, res) => {
    const user = req.user!;
    if (!user.familyId) {
      res.json({ exercises: [] });
      return;
    }
    const rows = db
      .prepare(
        `SELECT se.*, s.label as sign_label, u.name as initiator_name
         FROM shared_exercises se
         JOIN signs s ON s.id = se.sign_id
         JOIN users u ON u.id = se.initiator_user_id
         WHERE se.family_id = ?
         ORDER BY se.created_at DESC
         LIMIT 20`
      )
      .all(user.familyId) as Array<Record<string, unknown>>;

    res.json({
      exercises: rows.map((r) => ({
        id: String(r.id),
        signId: String(r.sign_id),
        signLabel: String(r.sign_label),
        promptText: String(r.prompt_text),
        replyText: String(r.reply_text),
        initiatorName: String(r.initiator_name),
        initiatorRole: String(r.initiator_role),
        initiatorScore: Number(r.initiator_score || 0),
        partnerConfirmed: Boolean(r.partner_confirmed),
        partnerScore: r.partner_score !== null ? Number(r.partner_score) : null,
        createdAt: Number(r.created_at),
        confirmedAt: r.confirmed_at ? Number(r.confirmed_at) : null,
      })),
    });
  });

  app.post('/api/shared-exercises', requireAuth, (req: AuthRequest, res) => {
    const user = req.user!;
    if (!user.familyId) {
      res.status(400).json({ error: 'اربط حسابك بعيلة الأول.' });
      return;
    }
    const signId = safeStr(req.body?.signId, 80);
    const sign = db.prepare('SELECT id, label FROM signs WHERE id = ?').get(signId) as
      | { id: string; label: string }
      | undefined;
    if (!sign) {
      res.status(400).json({ error: 'الإشارة مش موجودة.' });
      return;
    }
    const promptText = safeStr(req.body?.promptText, 240) || `عملتلك إشارة "${sign.label}"`;
    const replyText = safeStr(req.body?.replyText, 240) || 'فهمت إشارتك وكرّرتها معاك';
    const initiatorScore = clampScore(req.body?.score);
    const id = crypto.randomUUID();
    const now = Date.now();

    db.prepare(
      `INSERT INTO shared_exercises (
        id, family_id, sign_id, prompt_text, reply_text,
        initiator_user_id, initiator_role, initiator_score,
        partner_confirmed, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
    ).run(id, user.familyId, signId, promptText, replyText, user.id, user.role, initiatorScore, now);

    res.status(201).json({ id, createdAt: now });
  });

  app.post('/api/shared-exercises/:id/confirm', requireAuth, (req: AuthRequest, res) => {
    const user = req.user!;
    const id = safeStr(req.params.id, 80);
    const row = db
      .prepare('SELECT id, family_id FROM shared_exercises WHERE id = ?')
      .get(id) as { id: string; family_id: string } | undefined;

    if (!row || row.family_id !== user.familyId) {
      res.status(404).json({ error: 'التمرين المشترك مش موجود.' });
      return;
    }
    const partnerScore = clampScore(req.body?.score);
    const now = Date.now();
    db.prepare(
      `UPDATE shared_exercises
       SET partner_confirmed = 1, partner_user_id = ?, partner_score = ?, confirmed_at = ?
       WHERE id = ?`
    ).run(user.id, partnerScore, now, id);
    res.json({ ok: true, confirmedAt: now });
  });

  // Admin Console Routes
  app.get('/api/admin/overview', requireAuth, requireRole('admin'), (_req, res) => {
    const usersCount = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
    const familiesCount = db.prepare('SELECT COUNT(*) as cnt FROM families').get() as { cnt: number };
    const attemptsCount = db.prepare('SELECT COUNT(*) as cnt FROM attempts').get() as { cnt: number };
    const sharedCount = db.prepare('SELECT COUNT(*) as cnt FROM shared_exercises').get() as { cnt: number };

    const roleBreakdown = db
      .prepare('SELECT role, COUNT(*) as cnt FROM users GROUP BY role')
      .all() as Array<{ role: string; cnt: number }>;

    const paramFailures = db
      .prepare(
        `SELECT failed_parameter as param, COUNT(*) as cnt
         FROM attempts
         WHERE failed_parameter IS NOT NULL
         GROUP BY failed_parameter`
      )
      .all() as Array<{ param: string; cnt: number }>;

    const families = db
      .prepare(
        `SELECT f.id, f.family_code, f.name, f.created_at,
                (SELECT COUNT(*) FROM users u WHERE u.family_id = f.id) as member_count,
                (SELECT COUNT(*) FROM attempts a WHERE a.family_id = f.id) as attempt_count
         FROM families f
         ORDER BY f.created_at DESC
         LIMIT 30`
      )
      .all() as Array<Record<string, unknown>>;

    res.json({
      totals: {
        users: Number(usersCount.cnt),
        families: Number(familiesCount.cnt),
        attempts: Number(attemptsCount.cnt),
        sharedExercises: Number(sharedCount.cnt),
      },
      roleBreakdown,
      paramFailures,
      families: families.map((f) => ({
        id: String(f.id),
        familyCode: String(f.family_code),
        name: String(f.name),
        memberCount: Number(f.member_count || 0),
        attemptCount: Number(f.attempt_count || 0),
        createdAt: Number(f.created_at),
      })),
    });
  });

  app.put('/api/admin/signs/:id', requireAuth, requireRole('admin'), (req, res) => {
    const id = safeStr(req.params.id, 80);
    const existing = db.prepare('SELECT id FROM signs WHERE id = ?').get(id) as { id: string } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'الإشارة مش موجودة.' });
      return;
    }
    const category = safeStr(req.body?.category, 80);
    const description = safeStr(req.body?.description, 320);
    const sourceName = safeStr(req.body?.sourceName, 160);
    const sourceLicense = safeStr(req.body?.sourceLicense, 160);
    const isDailyDefault = req.body?.isDailyDefault ? 1 : 0;

    if (isDailyDefault) {
      db.prepare('UPDATE signs SET is_daily_default = 0').run();
    }

    db.prepare(
      `UPDATE signs
       SET category = COALESCE(NULLIF(?, ''), category),
           description = COALESCE(NULLIF(?, ''), description),
           source_name = COALESCE(NULLIF(?, ''), source_name),
           source_license = COALESCE(NULLIF(?, ''), source_license),
           is_daily_default = ?
       WHERE id = ?`
    ).run(category, description, sourceName, sourceLicense, isDailyDefault, id);

    const updated = db.prepare('SELECT * FROM signs WHERE id = ?').get(id) as unknown as DbSignRecord;
    res.json({ sign: serializeSign(updated) });
  });

  app.put('/api/admin/feedback-templates/:id', requireAuth, requireRole('admin'), (req, res) => {
    const id = safeStr(req.params.id, 80);
    const existing = db
      .prepare('SELECT id FROM feedback_templates WHERE id = ?')
      .get(id) as { id: string } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'القالب مش موجود.' });
      return;
    }
    const textAr = safeStr(req.body?.textAr, 280);
    const speechAr = safeStr(req.body?.speechAr, 280);
    if (!textAr || !speechAr) {
      res.status(400).json({ error: 'النص والصوت لازم يكونوا مكتوبين.' });
      return;
    }
    db.prepare(
      'UPDATE feedback_templates SET text_ar = ?, speech_ar = ? WHERE id = ?'
    ).run(textAr, speechAr, id);

    const updated = db
      .prepare('SELECT * FROM feedback_templates WHERE id = ?')
      .get(id) as unknown as DbFeedbackTemplate;
    res.json({ template: serializeTemplate(updated) });
  });

  // Frontend serving (Vite dev middleware or built dist/)
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api).*/, (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Eshara server running on http://localhost:${port}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
