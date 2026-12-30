import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type UserRole = 'child' | 'parent' | 'admin';
export type ParameterKey = 'shape' | 'orientation' | 'location' | 'motion';

export interface DbUser {
  id: string;
  role: UserRole;
  name: string;
  email: string;
  password_hash: string;
  family_id: string | null;
  created_at: number;
}

export interface PublicUser {
  id: string;
  role: UserRole;
  name: string;
  email: string;
  familyId: string | null;
  familyCode: string | null;
  createdAt: number;
}

export interface DbSignRecord {
  id: string;
  label: string;
  category: string;
  description: string;
  source_name: string;
  source_license: string;
  param_notes_json: string;
  is_daily_default: number;
  sort_order: number;
}

export interface DbFeedbackTemplate {
  id: string;
  parameter: ParameterKey | 'ok' | 'rest';
  mismatch_key: string;
  text_ar: string;
  speech_ar: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
const DB_PATH = path.join(DATA_DIR, 'eshara.sqlite');

export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS families (
    id TEXT PRIMARY KEY,
    family_code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    role TEXT NOT NULL CHECK(role IN ('child', 'parent', 'admin')),
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    family_id TEXT,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS signs (
    id TEXT PRIMARY KEY,
    label TEXT UNIQUE NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    source_name TEXT NOT NULL,
    source_license TEXT NOT NULL,
    param_notes_json TEXT NOT NULL,
    is_daily_default INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS feedback_templates (
    id TEXT PRIMARY KEY,
    parameter TEXT NOT NULL,
    mismatch_key TEXT NOT NULL,
    text_ar TEXT NOT NULL,
    speech_ar TEXT NOT NULL,
    UNIQUE(parameter, mismatch_key)
  );

  CREATE TABLE IF NOT EXISTS attempts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    family_id TEXT,
    sign_id TEXT NOT NULL,
    role TEXT NOT NULL,
    score_overall REAL NOT NULL,
    score_shape REAL NOT NULL,
    score_orientation REAL NOT NULL,
    score_location REAL NOT NULL,
    score_motion REAL NOT NULL,
    dtw_baseline_score REAL NOT NULL,
    is_correct INTEGER NOT NULL,
    failed_parameter TEXT,
    feedback_text TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (sign_id) REFERENCES signs(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS progress (
    user_id TEXT NOT NULL,
    sign_id TEXT NOT NULL,
    reps_completed INTEGER NOT NULL DEFAULT 0,
    sets_completed INTEGER NOT NULL DEFAULT 0,
    dropped_holds INTEGER NOT NULL DEFAULT 0,
    score_sum REAL NOT NULL DEFAULT 0,
    score_samples INTEGER NOT NULL DEFAULT 0,
    best_score REAL NOT NULL DEFAULT 0,
    shape_sum REAL NOT NULL DEFAULT 0,
    orientation_sum REAL NOT NULL DEFAULT 0,
    location_sum REAL NOT NULL DEFAULT 0,
    motion_sum REAL NOT NULL DEFAULT 0,
    shape_fails INTEGER NOT NULL DEFAULT 0,
    orientation_fails INTEGER NOT NULL DEFAULT 0,
    location_fails INTEGER NOT NULL DEFAULT 0,
    motion_fails INTEGER NOT NULL DEFAULT 0,
    last_practiced_at INTEGER,
    PRIMARY KEY (user_id, sign_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (sign_id) REFERENCES signs(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS shared_exercises (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL,
    sign_id TEXT NOT NULL,
    prompt_text TEXT NOT NULL,
    reply_text TEXT NOT NULL,
    initiator_user_id TEXT NOT NULL,
    initiator_role TEXT NOT NULL,
    initiator_score REAL NOT NULL DEFAULT 0,
    partner_confirmed INTEGER NOT NULL DEFAULT 0,
    partner_user_id TEXT,
    partner_score REAL,
    created_at INTEGER NOT NULL,
    confirmed_at INTEGER,
    FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE,
    FOREIGN KEY (sign_id) REFERENCES signs(id) ON DELETE CASCADE,
    FOREIGN KEY (initiator_user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function generateFamilyCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[crypto.randomInt(0, chars.length)];
  }
  return `ES-${suffix}`;
}

export function createUniqueFamily(name: string): { id: string; familyCode: string } {
  const id = crypto.randomUUID();
  const insert = db.prepare(
    'INSERT INTO families (id, family_code, name, created_at) VALUES (?, ?, ?, ?)'
  );
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = generateFamilyCode();
    try {
      insert.run(id, code, name, Date.now());
      return { id, familyCode: code };
    } catch {
      // retry on unique collision
    }
  }
  const fallback = `ES-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  insert.run(id, fallback, name, Date.now());
  return { id, familyCode: fallback };
}

export function createSession(userId: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  const expiresAt = now + 1000 * 60 * 60 * 24 * 7; // 7 days
  db.prepare(
    'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)'
  ).run(token, userId, now, expiresAt);
  return token;
}

export function deleteSession(token: string): void {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function getUserByToken(token: string): PublicUser | null {
  const now = Date.now();
  const row = db
    .prepare(
      `SELECT u.id, u.role, u.name, u.email, u.family_id, u.created_at, f.family_code
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN families f ON f.id = u.family_id
       WHERE s.token = ? AND s.expires_at > ?`
    )
    .get(token, now) as
    | {
        id: string;
        role: UserRole;
        name: string;
        email: string;
        family_id: string | null;
        created_at: number;
        family_code: string | null;
      }
    | undefined;

  if (!row) return null;
  return {
    id: row.id,
    role: row.role,
    name: row.name,
    email: row.email,
    familyId: row.family_id,
    familyCode: row.family_code,
    createdAt: row.created_at,
  };
}

export function toPublicUser(user: DbUser): PublicUser {
  let familyCode: string | null = null;
  if (user.family_id) {
    const fam = db
      .prepare('SELECT family_code FROM families WHERE id = ?')
      .get(user.family_id) as { family_code: string } | undefined;
    familyCode = fam?.family_code ?? null;
  }
  return {
    id: user.id,
    role: user.role,
    name: user.name,
    email: user.email,
    familyId: user.family_id,
    familyCode,
    createdAt: user.created_at,
  };
}

function seedCatalog() {
  const signSeeds: Array<Omit<DbSignRecord, 'is_daily_default'> & { is_daily_default: number }> = [
    {
      id: '5f311b996b54',
      label: 'مساعدة',
      category: 'طوارئ ومساعدة',
      description: 'افتح إيد لفوق والتانية مايلة جنبها لطلب المساعدة بوضوح.',
      source_name: 'تسجيلات إشارة الموثقة (gesto-labeller)',
      source_license: 'بيانات المشروع الداخلية — قيد التوثيق مع موقّع معتمد',
      param_notes_json: JSON.stringify({
        shape: 'إيد مفتوحة ومفرودة الأصابع، والإيد التانية مساندة بزاوية خفيفة.',
        orientation: 'كف الإيد الأساسية لفوق أو لقدّام باتجاه المخاطب.',
        location: 'قدّام مستوى الصدر بحيث تبان الإيدين بوضوح.',
        motion: 'رفعة بسيطة وثبات قصير لتأكيد الطلب.',
      }),
      is_daily_default: 1,
      sort_order: 1,
    },
    {
      id: '3323440281ff',
      label: 'خطر',
      category: 'طوارئ ومساعدة',
      description: 'ارفع إيد لفوق وحط التانية قدّامها مايلة لتحت للتنبيه.',
      source_name: 'تسجيلات إشارة الموثقة (gesto-labeller)',
      source_license: 'بيانات المشروع الداخلية — قيد التوثيق مع موقّع معتمد',
      param_notes_json: JSON.stringify({
        shape: 'الإيدين مفرودتين بوضوح مع فتح الكف.',
        orientation: 'إيد باصة لقدّام والتانية مايلة لتحت.',
        location: 'في منطقة الصدر الوسطى وأعلى قليلاً.',
        motion: 'تقاطع خفيف وتنبيه بحركة حاسمة.',
      }),
      is_daily_default: 0,
      sort_order: 2,
    },
    {
      id: 'e0f169d65c62',
      label: 'اسعاف',
      category: 'طوارئ طبية',
      description: 'ارفع إيدك لفوق وصوابعك متنية شوية ولفها زي ما بتفك لمبة.',
      source_name: 'تسجيلات إشارة الموثقة (gesto-labeller)',
      source_license: 'بيانات المشروع الداخلية — قيد التوثيق مع موقّع معتمد',
      param_notes_json: JSON.stringify({
        shape: 'صوابع الإيد متنية شوية كأنك ماسك لمبة.',
        orientation: 'لفّة دائرية متبادلة للكف لفوق.',
        location: 'فوق مستوى الكتف أو جنب الرأس بوضوح.',
        motion: 'دوران متكرر للرسغ يمثل صفارة الإسعاف.',
      }),
      is_daily_default: 0,
      sort_order: 3,
    },
    {
      id: '78337bd54a46',
      label: 'شرطة',
      category: 'طوارئ ومساعدة',
      description: 'إيد مفرودة بالعرض والتانية مرفوعة لفوق والسبابة والخنصر مفرودين.',
      source_name: 'تسجيلات إشارة الموثقة (gesto-labeller)',
      source_license: 'بيانات المشروع الداخلية — قيد التوثيق مع موقّع معتمد',
      param_notes_json: JSON.stringify({
        shape: 'السبابة والخنصر مفرودين وباقي الأصابع متنية.',
        orientation: 'الإيد السفلية أفقية، والعلوية مواجهة لقدّام.',
        location: 'الإيد المساندة عند الصدر والتانية فوقها.',
        motion: 'ثبات واضح لإبراز شكل الشارة.',
      }),
      is_daily_default: 0,
      sort_order: 4,
    },
    {
      id: 'a9da363ced6d',
      label: 'انا محتاج مساعدتك',
      category: 'تواصل أسري',
      description: 'مدّ إيديك الاتنين قدّام صدرك وافتحهم ناحية قدّام.',
      source_name: 'تسجيلات إشارة الموثقة (helping-hands2)',
      source_license: 'بيانات المشروع الداخلية — قيد التوثيق مع موقّع معتمد',
      param_notes_json: JSON.stringify({
        shape: 'كفّين مفتوحين مفرودين بشكل متماثل.',
        orientation: 'باطن الكفّين باصص لفوق أو لبرا ناحية الشخص التاني.',
        location: 'من مستوى الصدر باتجاه قدّام.',
        motion: 'حركة انسيابية لقدّام بإيديك الاتنين مع بعض.',
      }),
      is_daily_default: 0,
      sort_order: 5,
    },
    {
      id: '93d3261b814d',
      label: 'انت محتاج مساعدتي؟',
      category: 'تواصل أسري',
      description: 'مدّ إيدك قدّام ناحية اللي بتسأله، وفي الآخر ضمّ إيدك التانية كسؤال.',
      source_name: 'تسجيلات إشارة الموثقة (helping-hands)',
      source_license: 'بيانات المشروع الداخلية — قيد التوثيق مع موقّع معتمد',
      param_notes_json: JSON.stringify({
        shape: 'إيد مفتوحة ممدودة، وتلحقها الإيد التانية في الآخر.',
        orientation: 'كف الإيد موجه نحو الشخص الآخر.',
        location: 'مسافة مريحة قدّام الصدر.',
        motion: 'امتداد للأمام مع إيقاف واضح لمعنى السؤال.',
      }),
      is_daily_default: 0,
      sort_order: 6,
    },
  ];

  const insertSign = db.prepare(`
    INSERT OR IGNORE INTO signs (
      id, label, category, description, source_name, source_license, param_notes_json, is_daily_default, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const s of signSeeds) {
    insertSign.run(
      s.id,
      s.label,
      s.category,
      s.description,
      s.source_name,
      s.source_license,
      s.param_notes_json,
      s.is_daily_default,
      s.sort_order
    );
  }

  // Ensure the replaced id for "انا محتاج مساعدتك" is updated cleanly if the old one existed
  const oldRow = db
    .prepare('SELECT id FROM signs WHERE label = ?')
    .get('انا محتاج مساعدتك') as { id: string } | undefined;
  if (oldRow && oldRow.id !== 'a9da363ced6d') {
    db.prepare('DELETE FROM signs WHERE label = ?').run('انا محتاج مساعدتك');
    const updated = signSeeds.find((s) => s.id === 'a9da363ced6d');
    if (updated) {
      insertSign.run(
        updated.id,
        updated.label,
        updated.category,
        updated.description,
        updated.source_name,
        updated.source_license,
        updated.param_notes_json,
        updated.is_daily_default,
        updated.sort_order
      );
    }
  }

  const templateSeeds: DbFeedbackTemplate[] = [
    {
      id: 'tpl-ok',
      parameter: 'ok',
      mismatch_key: 'match',
      text_ar: 'كل المعاملات مظبوطة: شكل اليد واتجاه الكف والموقع والمسار ممتازين.',
      speech_ar: 'ممتاز، الإشارة مظبوطة في كل التفاصيل.',
    },
    {
      id: 'tpl-loc-low',
      parameter: 'location',
      mismatch_key: 'too_low',
      text_ar: 'الموقع واطي شوية عن مكان الإشارة — ارفع إيدك لمستوى الصدر.',
      speech_ar: 'إيدك واطية شوية. ارفعها لمستوى صدرك وجرّب تاني.',
    },
    {
      id: 'tpl-loc-high',
      parameter: 'location',
      mismatch_key: 'too_high',
      text_ar: 'الموقع عالي شوية — نزّل إيدك شوية عشان تبقى في مكانها الصح.',
      speech_ar: 'إيدك عالية شوية. نزّلها وجرّب تاني.',
    },
    {
      id: 'tpl-loc-side',
      parameter: 'location',
      mismatch_key: 'off_center',
      text_ar: 'قرّب إيدك ناحية نص جسمك قدّام الكاميرا.',
      speech_ar: 'قرّب إيدك ناحية نص جسمك وجرّب تاني.',
    },
    {
      id: 'tpl-ori-up',
      parameter: 'orientation',
      mismatch_key: 'facing_up',
      text_ar: 'اتجاه الكف لفوق، والمفروض يكون لبرا قدّامك. لفّ كف إيدك.',
      speech_ar: 'اتجاه الكف لفوق، والمفروض لبرا. لف كف إيدك وجرّب تاني.',
    },
    {
      id: 'tpl-ori-down',
      parameter: 'orientation',
      mismatch_key: 'facing_down',
      text_ar: 'اتجاه الكف لتحت، والمفروض يبص لفوق أو لبرا.',
      speech_ar: 'اتجاه الكف لتحت، والمفروض لفوق أو لبرا.',
    },
    {
      id: 'tpl-ori-in',
      parameter: 'orientation',
      mismatch_key: 'facing_in',
      text_ar: 'اتجاه الكف لجوه ناحيتك، والمفروض لبرا ناحية الكاميرا.',
      speech_ar: 'اتجاه الكف لجوه، والمفروض لبرا.',
    },
    {
      id: 'tpl-ori-out',
      parameter: 'orientation',
      mismatch_key: 'facing_out',
      text_ar: 'اتجاه الكف لبرا زيادة — لف كف إيدك شوية ناحية المرجع.',
      speech_ar: 'لف كف إيدك شوية عشان يطابق اتجاه الإشارة.',
    },
    {
      id: 'tpl-ori-general',
      parameter: 'orientation',
      mismatch_key: 'mismatch',
      text_ar: 'شكل إيدك قريب جداً، بس ظبّط اتجاه كف إيدك زي الصورة.',
      speech_ar: 'شكل يدك مظبوط، بس ظبّط اتجاه الكف زي الصورة.',
    },
    {
      id: 'tpl-shape-curl',
      parameter: 'shape',
      mismatch_key: 'too_curled',
      text_ar: 'صوابعك مقفولة زيادة — افرد صوابعك شوية زي الشكل المرجعي.',
      speech_ar: 'صوابعك متنية زيادة، افردها شوية وجرّب تاني.',
    },
    {
      id: 'tpl-shape-open',
      parameter: 'shape',
      mismatch_key: 'too_open',
      text_ar: 'صوابعك مفرودة زيادة — اتنيها خفيف عشان تطابق الإشارة.',
      speech_ar: 'اتني صوابعك شوية عشان تطابق شكل الإشارة.',
    },
    {
      id: 'tpl-shape-general',
      parameter: 'shape',
      mismatch_key: 'mismatch',
      text_ar: 'ظبّط شكل الأصابع زي الصورة التوضيحية وجرّب على مهلك.',
      speech_ar: 'ظبّط شكل صوابعك زي الصورة وجرّب تاني.',
    },
    {
      id: 'tpl-motion-still',
      parameter: 'motion',
      mismatch_key: 'too_still',
      text_ar: 'شكل اليد والاتجاه حلوين، بس كمّل حركة الإشارة للنهاية.',
      speech_ar: 'شكل إيدك مظبوط، بس كمّل مسار الحركة للآخر.',
    },
    {
      id: 'tpl-motion-reverse',
      parameter: 'motion',
      mismatch_key: 'reversed',
      text_ar: 'مسار الحركة معكوس — اعمل الحركة في الاتجاه الموضّح في الأنيميشن.',
      speech_ar: 'مسار الحركة معكوس، بص على الأنيميشن وجرّب تاني.',
    },
    {
      id: 'tpl-motion-general',
      parameter: 'motion',
      mismatch_key: 'mismatch',
      text_ar: 'سرعة أو مسار الحركة محتاج يتظبط — بص على الأنيميشن البطيء.',
      speech_ar: 'كمّل مسار الحركة على مهلك زي الأنيميشن.',
    },
    {
      id: 'tpl-rest',
      parameter: 'rest',
      mismatch_key: 'cooldown',
      text_ar: 'ممتاز! نزّل إيديك الاتنين واستريح لحظة قبل المحاولة الجاية.',
      speech_ar: 'ممتاز، نزّل إيديك الاتنين واستريح لحظة.',
    },
  ];

  const insertTpl = db.prepare(`
    INSERT OR IGNORE INTO feedback_templates (id, parameter, mismatch_key, text_ar, speech_ar)
    VALUES (?, ?, ?, ?, ?)
  `);

  for (const t of templateSeeds) {
    insertTpl.run(t.id, t.parameter, t.mismatch_key, t.text_ar, t.speech_ar);
  }
}

seedCatalog();

export function hasAdminUser(): boolean {
  const row = db
    .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'")
    .get() as { cnt: number };
  return row.cnt > 0;
}

export function getEnvAdminPasscode(): string {
  return (process.env.ADMIN_PASSCODE ?? '').trim();
}
