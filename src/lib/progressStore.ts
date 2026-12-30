import {
  ActivityEvent,
  MoveProgress,
  MoveStatus,
  ParameterKey,
  PreparedGesture,
  ProgressSnapshot,
  UserSession,
} from '../types/gesture';

const SESSION_KEY = 'isharati_session_v1';
const PROGRESS_KEY = 'isharati_progress_v1';
const MAX_ACTIVITY_ITEMS = 12;

export function loadSession(): UserSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserSession>;
    if (parsed.role === 'parent' || parsed.role === 'child') {
      return {
        role: parsed.role,
        name:
          typeof parsed.name === 'string' && parsed.name.trim()
            ? parsed.name.trim()
            : parsed.role === 'parent'
              ? 'ولي الأمر'
              : 'الطفل',
        email: typeof parsed.email === 'string' ? parsed.email.trim() : '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveSession(session: UserSession): void {
  try {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSession(): void {
  try {
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function createEmptyMoveProgress(gesture: PreparedGesture): MoveProgress {
  return {
    gestureId: gesture.id,
    label: gesture.label,
    english: gesture.english,
    repsCompleted: 0,
    setsCompleted: 0,
    droppedHolds: 0,
    scoreSum: 0,
    scoreSamples: 0,
    bestScore: 0,
    shapeAvg: 0,
    orientationAvg: 0,
    locationAvg: 0,
    motionAvg: 0,
    shapeFails: 0,
    orientationFails: 0,
    locationFails: 0,
    motionFails: 0,
    lastPracticedAt: null,
  };
}

export function createEmptyProgress(
  gestures: readonly PreparedGesture[],
  childName = 'طفلك'
): ProgressSnapshot {
  const moves: Record<string, MoveProgress> = {};
  for (const g of gestures) {
    moves[g.id] = createEmptyMoveProgress(g);
  }
  return {
    childName,
    moves,
    recentActivity: [],
  };
}

export function loadProgress(gestures: readonly PreparedGesture[]): ProgressSnapshot {
  const base = createEmptyProgress(gestures);
  try {
    const raw = window.localStorage.getItem(PROGRESS_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<ProgressSnapshot>;
    const moves: Record<string, MoveProgress> = { ...base.moves };
    if (parsed.moves && typeof parsed.moves === 'object') {
      for (const g of gestures) {
        const stored = parsed.moves[g.id];
        if (stored && typeof stored === 'object') {
          moves[g.id] = {
            ...createEmptyMoveProgress(g),
            ...stored,
            gestureId: g.id,
            label: g.label,
            english: g.english,
          };
        }
      }
    }
    const activeIds = new Set(gestures.map((g) => g.id));
    const sanitizedActivity: ActivityEvent[] = Array.isArray(parsed.recentActivity)
      ? parsed.recentActivity
          .filter((ev) => ev && activeIds.has(ev.gestureId))
          .slice(0, MAX_ACTIVITY_ITEMS)
          .map((ev) => ({
            ...ev,
            detail:
              typeof ev.detail === 'string'
                ? ev.detail
                    .replace(/وكسب\s+الكونفيتي/g, 'بنجاح')
                    .replace(/الكونفيتي/g, 'المحاولة')
                    .replace(/كونفيتي/g, 'المحاولة')
                : '',
          }))
      : [];

    const result: ProgressSnapshot = {
      childName:
        typeof parsed.childName === 'string' && parsed.childName.trim()
          ? parsed.childName.trim()
          : 'طفلك',
      moves,
      recentActivity: sanitizedActivity,
    };

    try {
      window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(result));
    } catch {
      // Ignore storage quota errors
    }

    return result;
  } catch {
    return base;
  }
}

export function saveProgress(snapshot: ProgressSnapshot): void {
  try {
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors
  }
}

export function getAverageScore(move: MoveProgress): number {
  if (move.scoreSamples === 0) return 0;
  return move.scoreSum / move.scoreSamples;
}

export function getMoveStatus(move: MoveProgress): MoveStatus {
  const practiced =
    move.scoreSamples > 0 || move.repsCompleted > 0 || move.setsCompleted > 0;
  if (!practiced) return 'not_started';

  if (move.setsCompleted > 0) return 'mastered';

  const avg = getAverageScore(move);

  if (move.droppedHolds >= 2 || (move.scoreSamples >= 6 && avg < 0.62)) {
    return 'needs_repeat';
  }

  return 'in_progress';
}

export function appendActivity(
  events: readonly ActivityEvent[],
  next: Omit<ActivityEvent, 'id'>
): ActivityEvent[] {
  const item: ActivityEvent = {
    ...next,
    id: `${next.timestamp}-${Math.random().toString(36).slice(2, 7)}`,
  };
  return [item, ...events].slice(0, MAX_ACTIVITY_ITEMS);
}

export function formatRelativeTime(timestamp: number | null): string {
  if (!timestamp) return 'لسه';
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'دلوقتي';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin === 1) return 'من دقيقة';
  if (diffMin === 2) return 'من دقيقتين';
  if (diffMin < 11) return `من ${diffMin} دقايق`;
  if (diffMin < 60) return `من ${diffMin} دقيقة`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours === 1) return 'من ساعة';
  if (diffHours === 2) return 'من ساعتين';
  if (diffHours < 11) return `من ${diffHours} ساعات`;
  if (diffHours < 24) return `من ${diffHours} ساعة`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'امبارح';
  if (diffDays === 2) return 'من يومين';
  return `من ${diffDays} أيام`;
}

export function buildRetryTip(move: MoveProgress): string {
  const paramTip = getMoveWeakestParameter(move);
  if (paramTip) {
    if (paramTip.param === 'orientation') {
      return `أكتر غلطة متكررة في "${move.label}" كانت اتجاه الكف (${paramTip.count} مرات). بص على الأنيميشن وركّز في لفّة كفك.`;
    }
    if (paramTip.param === 'location') {
      return `أكتر غلطة متكررة في "${move.label}" كانت الموقع (${paramTip.count} مرات). اثبت إيدك في مستوى الصدر.`;
    }
    if (paramTip.param === 'shape') {
      return `أكتر غلطة متكررة في "${move.label}" كانت شكل اليد (${paramTip.count} مرات). ركّز في وضع الأصابع زي الرسمة.`;
    }
    return `أكتر غلطة متكررة في "${move.label}" كانت مسار الحركة (${paramTip.count} مرات). شغّل الأنيميشن البطيء وكمّل الحركة للآخر.`;
  }
  const avgPct = Math.round(getAverageScore(move) * 100);
  if (move.droppedHolds >= 2 && move.setsCompleted === 0) {
    return `إيدك فلتت في إشارة "${move.label}" ${move.droppedHolds} مرات قبل ما تخلّص. اثبت شوية وجرّبها تاني.`;
  }
  if (move.scoreSamples >= 6 && avgPct < 62) {
    return `تطابق إشارة "${move.label}" وصل ${avgPct}%. بص على الصورة وقلّدها على مهلك.`;
  }
  return `عيد إشارة "${move.label}" على مهلك عشان تكمّل الـ ٣ مرات صح.`;
}

export function getMoveWeakestParameter(
  move: MoveProgress
): { param: ParameterKey; count: number } | null {
  const entries: Array<{ param: ParameterKey; count: number }> = [
    { param: 'location' as ParameterKey, count: move.locationFails || 0 },
    { param: 'orientation' as ParameterKey, count: move.orientationFails || 0 },
    { param: 'shape' as ParameterKey, count: move.shapeFails || 0 },
    { param: 'motion' as ParameterKey, count: move.motionFails || 0 },
  ].sort((a, b) => b.count - a.count);
  return entries[0].count > 0 ? entries[0] : null;
}

export function getOverallWeakestParameter(
  moves: readonly MoveProgress[]
): { param: ParameterKey; count: number; recommendedMove: MoveProgress | null } | null {
  const totals: Record<ParameterKey, number> = {
    location: 0,
    orientation: 0,
    shape: 0,
    motion: 0,
  };
  for (const m of moves) {
    totals.location += m.locationFails || 0;
    totals.orientation += m.orientationFails || 0;
    totals.shape += m.shapeFails || 0;
    totals.motion += m.motionFails || 0;
  }
  const sorted = (Object.keys(totals) as ParameterKey[])
    .map((param) => ({ param, count: totals[param] }))
    .sort((a, b) => b.count - a.count);

  if (sorted[0].count === 0) return null;
  const weakest = sorted[0].param;
  const failKey =
    weakest === 'location'
      ? 'locationFails'
      : weakest === 'orientation'
        ? 'orientationFails'
        : weakest === 'shape'
          ? 'shapeFails'
          : 'motionFails';

  const recommended =
    [...moves].sort((a, b) => (b[failKey] || 0) - (a[failKey] || 0))[0] ?? null;

  return { param: weakest, count: sorted[0].count, recommendedMove: recommended };
}

export function mergeServerProgress(
  gestures: readonly PreparedGesture[],
  childName: string,
  serverMoves: Record<string, Record<string, unknown>>,
  serverActivity: Array<Record<string, unknown>>
): ProgressSnapshot {
  const moves: Record<string, MoveProgress> = {};
  for (const g of gestures) {
    const empty = createEmptyMoveProgress(g);
    const raw = serverMoves[g.id];
    if (raw) {
      moves[g.id] = {
        ...empty,
        repsCompleted: Number(raw.repsCompleted || 0),
        setsCompleted: Number(raw.setsCompleted || 0),
        droppedHolds: Number(raw.droppedHolds || 0),
        scoreSum: Number(raw.scoreSum || 0),
        scoreSamples: Number(raw.scoreSamples || 0),
        bestScore: Number(raw.bestScore || 0),
        shapeAvg: Number(raw.shapeAvg || 0),
        orientationAvg: Number(raw.orientationAvg || 0),
        locationAvg: Number(raw.locationAvg || 0),
        motionAvg: Number(raw.motionAvg || 0),
        shapeFails: Number(raw.shapeFails || 0),
        orientationFails: Number(raw.orientationFails || 0),
        locationFails: Number(raw.locationFails || 0),
        motionFails: Number(raw.motionFails || 0),
        lastPracticedAt: raw.lastPracticedAt ? Number(raw.lastPracticedAt) : null,
      };
    } else {
      moves[g.id] = empty;
    }
  }

  const activeIds = new Set(gestures.map((g) => g.id));
  const recentActivity: ActivityEvent[] = serverActivity
    .filter((ev) => activeIds.has(String(ev.gestureId)))
    .map((ev) => ({
      id: String(ev.id),
      type: (ev.type === 'set_complete' ? 'set_complete' : ev.type === 'rep' ? 'rep' : 'struggle') as ActivityEvent['type'],
      gestureId: String(ev.gestureId),
      label: String(ev.label),
      english: String(ev.english ?? ev.label),
      detail: String(ev.detail ?? ''),
      failedParameter: ev.failedParameter ? (String(ev.failedParameter) as ParameterKey) : null,
      scores: ev.scores as ActivityEvent['scores'],
      timestamp: Number(ev.timestamp || Date.now()),
    }));

  return { childName, moves, recentActivity };
}
