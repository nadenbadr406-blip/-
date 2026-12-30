import type {
  AdminOverview,
  AuthUser,
  FeedbackTemplate,
  SharedExercise,
  SignCatalogItem,
  WeeklyReport,
} from '../types/gesture';

// Auth token is held strictly in memory (never written to localStorage).
let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

async function apiFetch<T>(
  url: string,
  init?: RequestInit & { json?: unknown }
): Promise<T> {
  const headers: Record<string, string> = {
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (init?.json !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (memoryToken) {
    headers['Authorization'] = `Bearer ${memoryToken}`;
  }
  const res = await fetch(url, {
    ...init,
    headers,
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'حصلت مشكلة في الاتصال بالسيرفر.');
  }
  return data;
}

export async function fetchCatalog(): Promise<{
  signs: SignCatalogItem[];
  templates: FeedbackTemplate[];
}> {
  const [signsRes, tplRes] = await Promise.all([
    apiFetch<{ signs: SignCatalogItem[] }>('/api/signs'),
    apiFetch<{ templates: FeedbackTemplate[] }>('/api/feedback-templates'),
  ]);
  return { signs: signsRes.signs, templates: tplRes.templates };
}

export async function fetchAdminStatus(): Promise<{
  envConfigured: boolean;
  claimed: boolean;
  needsClaim: boolean;
}> {
  return apiFetch('/api/auth/admin-status');
}

export async function claimAdmin(payload: {
  name: string;
  email: string;
  password: string;
}): Promise<{ token: string; user: AuthUser }> {
  const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/admin-claim', {
    method: 'POST',
    json: payload,
  });
  setAuthToken(res.token);
  return res;
}

export async function demoEnter(payload: {
  role: 'child' | 'parent' | 'admin';
  name?: string;
  email?: string;
}): Promise<{ token: string; user: AuthUser }> {
  const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/demo', {
    method: 'POST',
    json: payload,
  });
  setAuthToken(res.token);
  return res;
}

export async function registerUser(payload: {
  role: 'child' | 'parent';
  name: string;
  email: string;
  password: string;
  familyCode?: string;
}): Promise<{ token: string; user: AuthUser }> {
  const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/register', {
    method: 'POST',
    json: payload,
  });
  setAuthToken(res.token);
  return res;
}

export async function loginUser(payload: {
  role?: 'child' | 'parent' | 'admin';
  email: string;
  password: string;
}): Promise<{ token: string; user: AuthUser }> {
  const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
    method: 'POST',
    json: payload,
  });
  setAuthToken(res.token);
  return res;
}

export async function logoutUser(): Promise<void> {
  if (memoryToken) {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore logout network error
    }
  }
  setAuthToken(null);
}

export interface ProgressApiResponse {
  self: {
    id: string;
    name: string;
    role: string;
    moves: Record<string, Record<string, unknown>>;
    recentActivity: Array<Record<string, unknown>>;
  };
  linkedChild: {
    id: string;
    name: string;
    moves: Record<string, Record<string, unknown>>;
    recentActivity: Array<Record<string, unknown>>;
  } | null;
  familyCode: string | null;
}

export async function fetchProgress(): Promise<ProgressApiResponse> {
  return apiFetch<ProgressApiResponse>('/api/progress');
}

export async function postAttempt(payload: {
  signId: string;
  scoreOverall: number;
  scoreShape: number;
  scoreOrientation: number;
  scoreLocation: number;
  scoreMotion: number;
  dtwBaselineScore: number;
  isCorrect: boolean;
  isRepIncrement?: boolean;
  isSetComplete?: boolean;
  isDroppedHold?: boolean;
  failedParameter: string | null;
  feedbackText: string;
}): Promise<void> {
  if (!memoryToken) return;
  await apiFetch('/api/attempts', { method: 'POST', json: payload });
}

export async function resetServerProgress(scope: 'self' | 'child'): Promise<void> {
  await apiFetch('/api/progress/reset', { method: 'POST', json: { scope } });
}

export async function linkFamilyCode(
  familyCode: string
): Promise<{ familyId: string; familyCode: string; familyName: string }> {
  return apiFetch('/api/family/link', { method: 'POST', json: { familyCode } });
}

export async function fetchFamilyInfo(): Promise<{
  family: { id: string; familyCode: string; name: string; createdAt: number } | null;
  members: Array<{ id: string; role: string; name: string; email: string; created_at: number }>;
}> {
  return apiFetch('/api/family');
}

export async function fetchWeeklyReport(): Promise<{ report: WeeklyReport | null }> {
  return apiFetch('/api/family/weekly-report');
}

export async function fetchSharedExercises(): Promise<{ exercises: SharedExercise[] }> {
  return apiFetch('/api/shared-exercises');
}

export async function createSharedExercise(payload: {
  signId: string;
  promptText: string;
  replyText: string;
  score: number;
}): Promise<{ id: string }> {
  return apiFetch('/api/shared-exercises', { method: 'POST', json: payload });
}

export async function confirmSharedExercise(
  id: string,
  score: number
): Promise<void> {
  await apiFetch(`/api/shared-exercises/${encodeURIComponent(id)}/confirm`, {
    method: 'POST',
    json: { score },
  });
}

export async function fetchAdminOverview(): Promise<AdminOverview> {
  return apiFetch('/api/admin/overview');
}

export async function updateAdminSign(
  id: string,
  payload: {
    category: string;
    description: string;
    sourceName: string;
    sourceLicense: string;
    isDailyDefault: boolean;
  }
): Promise<{ sign: SignCatalogItem }> {
  return apiFetch(`/api/admin/signs/${encodeURIComponent(id)}`, {
    method: 'PUT',
    json: payload,
  });
}

export async function updateAdminTemplate(
  id: string,
  payload: { textAr: string; speechAr: string }
): Promise<{ template: FeedbackTemplate }> {
  return apiFetch(`/api/admin/feedback-templates/${encodeURIComponent(id)}`, {
    method: 'PUT',
    json: payload,
  });
}
