import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Camera,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Copy,
  FileBarChart2,
  Link2,
  Loader2,
  LogOut,
  MessageCircleHeart,
  RotateCcw,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  FeedbackTemplate,
  getSignMeta,
  MatchResult,
  MoveProgress,
  MoveStatus,
  PARAMETER_LABELS_AR,
  PARAMETER_ORDER,
  PreparedGesture,
  ProgressSnapshot,
  RepState,
  TARGET_REPS,
  WeeklyReport,
} from '../types/gesture';
import {
  createInitialRepState,
} from '../lib/gestureMatcher';
import {
  formatRelativeTime,
  getAverageScore,
  getMoveStatus,
  getMoveWeakestParameter,
} from '../lib/progressStore';
import {
  fetchWeeklyReport,
  linkFamilyCode,
  postAttempt,
} from '../lib/api';
import { fireConfetti, fireMiniCelebration } from '../lib/confetti';
import { playRepChime, playWinFanfare } from '../lib/sounds';
import { ParentBackdrop } from './ParentBackdrop';
import { CameraWindow } from './CameraWindow';
import { SharedExerciseView } from './SharedExerciseView';

interface ParentDashboardProps {
  parentName: string;
  familyCode: string | null;
  gestures: PreparedGesture[];
  templates: FeedbackTemplate[];
  childProgress: ProgressSnapshot;
  onResetChildProgress: () => void;
  onFamilyUpdated: (nextCode: string) => void;
  onSwitchAccount: () => void;
}

type ParentTab = 'overview' | 'practice' | 'shared' | 'weekly';

const STATUS_DISPLAY: Record<
  MoveStatus,
  { label: string; textClass: string; Icon: typeof CheckCircle2 }
> = {
  mastered: { label: 'أتقنها', textClass: 'text-emerald-400', Icon: CheckCircle2 },
  needs_repeat: { label: 'محتاجة إعادة', textClass: 'text-amber-400', Icon: AlertCircle },
  in_progress: { label: 'بيتدرّب عليها', textClass: 'text-sky-400', Icon: Clock },
  not_started: { label: 'لسه ما بدأش', textClass: 'text-[#7F8999]', Icon: Circle },
};

const INITIAL_MATCH: MatchResult = {
  score: 0,
  isMatch: false,
  handsDetected: 0,
  closestLabel: null,
  closestScore: 0,
};

export function ParentDashboard({
  parentName,
  familyCode,
  gestures,
  templates,
  childProgress,
  onResetChildProgress,
  onFamilyUpdated,
  onSwitchAccount,
}: ParentDashboardProps) {
  const [tab, setTab] = useState<ParentTab>('overview');
  const [confirmClear, setConfirmClear] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [linkInput, setLinkInput] = useState('');
  const [linkMessage, setLinkMessage] = useState<string | null>(null);
  const [linking, setLinking] = useState(false);

  // Weekly report
  const [report, setReport] = useState<WeeklyReport | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);

  // Parent camera practice state (same 4-parameter DTW engine!)
  const [selectedId, setSelectedId] = useState<string>(gestures[0]?.id ?? '');
  const [repState, setRepState] = useState<RepState>(() => createInitialRepState(TARGET_REPS));
  const [matchInfo, setMatchInfo] = useState<MatchResult>(INITIAL_MATCH);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [praiseBanner, setPraiseBanner] = useState<{ id: number; text: string } | null>(null);
  const lastCountedRepRef = useRef(0);
  const lastCelebratedRef = useRef<number | null>(null);
  const lastAttemptSentRef = useRef(0);

  const targetGesture =
    gestures.find((g) => g.id === selectedId) ?? gestures[0] ?? null;

  const loadWeeklyReport = useCallback(async () => {
    setLoadingReport(true);
    try {
      const res = await fetchWeeklyReport();
      setReport(res.report);
    } catch {
      // Ignore transient error
    } finally {
      setLoadingReport(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'weekly') {
      void loadWeeklyReport();
    }
  }, [tab, loadWeeklyReport]);

  const handleCopyCode = () => {
    if (!familyCode) return;
    navigator.clipboard?.writeText(familyCode).catch(() => {});
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkInput.trim()) return;
    setLinking(true);
    setLinkMessage(null);
    try {
      const res = await linkFamilyCode(linkInput.trim().toUpperCase());
      onFamilyUpdated(res.familyCode);
      setLinkInput('');
      setLinkMessage(`تم ربط الحساب بعيلة "${res.familyName}" بنجاح.`);
    } catch (err) {
      setLinkMessage(err instanceof Error ? err.message : 'مش قادرين نربط الكود ده.');
    } finally {
      setLinking(false);
    }
  };

  const resetPractice = useCallback(() => {
    lastCountedRepRef.current = 0;
    lastCelebratedRef.current = null;
    setPraiseBanner(null);
    setRepState(createInitialRepState(TARGET_REPS));
    setMatchInfo(INITIAL_MATCH);
  }, []);

  const handleSelectMove = useCallback(
    (id: string) => {
      setSelectedId(id);
      resetPractice();
    },
    [resetPractice]
  );

  const handleRepStateChange = useCallback(
    (updater: (prev: RepState) => { state: RepState; didIncrement: boolean; didComplete: boolean }) => {
      setRepState((prev) => updater(prev).state);
    },
    []
  );

  useEffect(() => {
    if (!targetGesture) return;
    if (repState.count > lastCountedRepRef.current) {
      const repNum = repState.count;
      const isSetWin = repNum >= repState.goal;
      lastCountedRepRef.current = repNum;
      if (!isSetWin) {
        fireMiniCelebration(repNum);
        playRepChime(repNum, soundEnabled);
        setPraiseBanner({ id: Date.now(), text: `ممتاز! ${repNum} من ${repState.goal}` });
        window.setTimeout(() => setPraiseBanner(null), 1400);
      }
      const kin = matchInfo.kinematic;
      void postAttempt({
        signId: targetGesture.id,
        scoreOverall: matchInfo.score,
        scoreShape: kin?.shape.score ?? matchInfo.score,
        scoreOrientation: kin?.orientation.score ?? matchInfo.score,
        scoreLocation: kin?.location.score ?? matchInfo.score,
        scoreMotion: kin?.motion.score ?? matchInfo.score,
        dtwBaselineScore: kin?.dtwBaselineScore ?? matchInfo.score,
        isCorrect: true,
        isRepIncrement: true,
        isSetComplete: isSetWin,
        failedParameter: null,
        feedbackText: kin?.feedbackText ?? 'إشارة مظبوطة',
      }).catch(() => {});
    }
    if (repState.completedAt !== null && repState.completedAt !== lastCelebratedRef.current) {
      lastCelebratedRef.current = repState.completedAt;
      fireConfetti();
      playWinFanfare(soundEnabled);
    }
  }, [matchInfo, repState.completedAt, repState.count, repState.goal, soundEnabled, targetGesture]);

  const handleMatchUpdate = useCallback(
    (match: MatchResult) => {
      setMatchInfo(match);
      if (!targetGesture || !match.kinematic || match.handsDetected === 0) return;
      const now = Date.now();
      if (now - lastAttemptSentRef.current < 2600) return;
      lastAttemptSentRef.current = now;
      if (match.kinematic.failedParameter) {
        void postAttempt({
          signId: targetGesture.id,
          scoreOverall: match.score,
          scoreShape: match.kinematic.shape.score,
          scoreOrientation: match.kinematic.orientation.score,
          scoreLocation: match.kinematic.location.score,
          scoreMotion: match.kinematic.motion.score,
          dtwBaselineScore: match.kinematic.dtwBaselineScore,
          isCorrect: false,
          failedParameter: match.kinematic.failedParameter,
          feedbackText: match.kinematic.feedbackText,
        }).catch(() => {});
      }
    },
    [targetGesture]
  );

  const moveList: MoveProgress[] = gestures
    .map((g) => childProgress.moves[g.id])
    .filter((m): m is MoveProgress => Boolean(m));

  const enriched = moveList.map((m) => ({
    move: m,
    status: getMoveStatus(m),
    avgPct: Math.round(getAverageScore(m) * 100),
    bestPct: Math.round(m.bestScore * 100),
    weakest: getMoveWeakestParameter(m),
    meta: getSignMeta(m.label),
  }));

  const masteredCount = enriched.filter((e) => e.status === 'mastered').length;
  const needsPractice = enriched.filter((e) => e.status === 'needs_repeat');
  const totalSets = moveList.reduce((acc, m) => acc + m.setsCompleted, 0);
  const totalReps = moveList.reduce((acc, m) => acc + m.repsCompleted, 0);

  return (
    <main className="relative min-h-dvh overflow-x-hidden bg-[#06070B] px-4 py-6 text-[#F4F5F7] sm:px-6 sm:py-8">
      <ParentBackdrop />
      <div className="relative z-10 mx-auto flex w-full max-w-[960px] flex-col gap-5">
        {/* Top bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/8 pb-4">
          <div className="flex min-w-0 items-baseline gap-3">
            <h1 className="font-kids text-xl font-bold tracking-tight text-[#F4F5F7]">
              إشارة
            </h1>
            <span className="text-[#3A4250]" aria-hidden="true">/</span>
            <p className="truncate text-sm text-[#B4BCC9]">
              حساب ولي الأمر · {parentName}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {familyCode && (
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-teal-400/30 bg-teal-500/10 px-2.5 text-xs font-bold tracking-wider text-teal-300 hover:bg-teal-500/20"
                title="انسخ كود العيلة لربط حساب الطفل"
                dir="ltr"
              >
                {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {familyCode}
              </button>
            )}

            <button
              type="button"
              onClick={onSwitchAccount}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/12 bg-white/[0.04] px-3 text-xs font-medium text-[#DCE1E8] transition-colors hover:bg-white/[0.1]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              خروج
            </button>
          </div>
        </header>

        {/* Tabs */}
        <nav
          aria-label="أقسام ولي الأمر"
          className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/12 bg-[#0C0F17]/82 p-1.5 backdrop-blur-md"
        >
          {(
            [
              { id: 'overview', label: 'متابعة طفلي', Icon: BarChart3 },
              { id: 'practice', label: 'تدرّب بنفس التقييم', Icon: Camera },
              { id: 'shared', label: 'تمرين التواصل المشترك', Icon: MessageCircleHeart },
              { id: 'weekly', label: 'التقرير الأسبوعي', Icon: FileBarChart2 },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`font-kids inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-xs font-bold transition-colors ${
                tab === id
                  ? 'bg-teal-400 text-[#051C1B]'
                  : 'text-[#B4BCC9] hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
            </button>
          ))}
        </nav>

        {/* TAB 1: Overview */}
        {tab === 'overview' && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-kids text-2xl font-bold tracking-tight text-[#F4F5F7]">
                  تقدّم {childProgress.childName} في التدريب
                </h2>
                <p className="mt-1 text-sm text-[#96A0B0]">
                  كل محاولة متسجّلة بالمعاملات الأربعة في قاعدة البيانات.
                </p>
              </div>
              {confirmClear ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#96A0B0]">تمسح سجل الطفل؟</span>
                  <button
                    type="button"
                    onClick={() => {
                      onResetChildProgress();
                      setConfirmClear(false);
                    }}
                    className="rounded-lg bg-amber-500/20 px-2.5 py-1 text-xs font-semibold text-amber-200 hover:bg-amber-500/30"
                  >
                    أكيد
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="rounded-lg border border-white/10 px-2.5 py-1 text-xs text-[#B4BCC9]"
                  >
                    إلغاء
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 px-3 text-xs font-medium text-[#96A0B0] hover:bg-white/6 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  امسح تقدّم الطفل
                </button>
              )}
            </div>

            {/* Family Code Link Bar */}
            <form
              onSubmit={handleLinkSubmit}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-400/20 bg-teal-500/[0.05] px-4 py-3"
            >
              <div className="flex items-center gap-2 text-xs text-teal-200">
                <Link2 className="h-4 w-4 shrink-0" />
                <span>
                  كود عيلتك:{' '}
                  <strong className="tracking-wider" dir="ltr">
                    {familyCode ?? '—'}
                  </strong>{' '}
                  — شاركه مع طفلك، أو اربط بكود حساب طفلك:
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={linkInput}
                  onChange={(e) => setLinkInput(e.target.value.toUpperCase())}
                  placeholder="ES-XXXX"
                  dir="ltr"
                  className="h-8 w-28 rounded-lg border border-white/15 bg-[#0A0D14] px-2.5 text-center text-xs uppercase tracking-wider text-white focus:border-teal-400 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={linking}
                  className="inline-flex h-8 items-center rounded-lg bg-teal-400 px-3 text-xs font-bold text-[#051C1B] hover:bg-teal-300 disabled:opacity-60"
                >
                  {linking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'ربط'}
                </button>
              </div>
              {linkMessage && (
                <p className="w-full text-xs font-semibold text-teal-300">{linkMessage}</p>
              )}
            </form>

            {/* KPI strip */}
            <div className="grid grid-cols-2 divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/12 bg-[#0C0F17]/82 backdrop-blur-md sm:grid-cols-4 sm:divide-x sm:divide-x-reverse sm:divide-y-0">
              <div className="px-5 py-4">
                <p className="text-xs text-[#9AA4B4]">الإشارات المتقنة</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-[#F8FAFC]">
                  {masteredCount} / {gestures.length}
                </p>
              </div>
              <div className="px-5 py-4">
                <p className="text-xs text-[#9AA4B4]">مجموعات مكتملة (٣×)</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-teal-300">
                  {totalSets}
                </p>
              </div>
              <div className="px-5 py-4">
                <p className="text-xs text-[#9AA4B4]">كل الحركات الصح</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-[#F8FAFC]">
                  {totalReps}
                </p>
              </div>
              <div className="px-5 py-4">
                <p className="text-xs text-[#9AA4B4]">محتاجة تدريب تاني</p>
                <p
                  className={`mt-1 text-2xl font-semibold tabular-nums ${
                    needsPractice.length > 0 ? 'text-amber-300' : 'text-[#F8FAFC]'
                  }`}
                >
                  {needsPractice.length}
                </p>
              </div>
            </div>

            {needsPractice.length > 0 && (
              <div className="rounded-2xl border border-amber-400/28 bg-amber-500/[0.06] px-5 py-4">
                <div className="flex items-start gap-3">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <div>
                    <p className="text-sm font-semibold text-[#F4F5F7]">
                      إشارات محتاجة تدريب زيادة
                    </p>
                    <p className="mt-0.5 text-sm text-[#C8CFD9]">
                      {childProgress.childName} محتاج يعيد:{' '}
                      {needsPractice.map((n) => `"${n.move.label}"`).join('، ')}.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Table */}
            <section className="overflow-hidden rounded-2xl border border-white/12 bg-[#0C0F17]/82 backdrop-blur-md">
              <div className="border-b border-white/8 px-5 py-3">
                <h3 className="text-xs font-semibold text-[#96A0B0]">
                  متابعة الإشارات وأضعف معامل
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] border-collapse text-right text-sm">
                  <thead>
                    <tr className="border-b border-white/8 text-xs font-medium text-[#7F8999]">
                      <th className="px-5 py-2.5">الإشارة</th>
                      <th className="px-4 py-2.5">الحالة</th>
                      <th className="px-4 py-2.5">أضعف معامل</th>
                      <th className="px-4 py-2.5 text-left">مجموعات</th>
                      <th className="px-4 py-2.5">متوسط التطابق</th>
                      <th className="px-5 py-2.5 text-left">آخر تدريب</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8">
                    {enriched.map(({ move, status, avgPct, bestPct, weakest, meta }) => {
                      const st = STATUS_DISPLAY[status];
                      const Icon = st.Icon;
                      return (
                        <tr key={move.gestureId} className="hover:bg-white/[0.02]">
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-3">
                              <img
                                src={meta.hintImage}
                                alt={move.label}
                                className="h-9 w-9 shrink-0 rounded-xl border border-white/10 object-cover"
                              />
                              <span className="font-kids text-base font-bold text-[#F4F5F7]">
                                {move.label}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium ${st.textClass}`}
                            >
                              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                              {st.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs text-amber-300">
                            {weakest ? PARAMETER_LABELS_AR[weakest.param] : '—'}
                          </td>
                          <td className="px-4 py-3 text-left tabular-nums text-[#E5E9F0]">
                            {move.setsCompleted}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/10">
                                <div
                                  className={`h-full ${
                                    status === 'needs_repeat'
                                      ? 'bg-amber-400'
                                      : status === 'mastered'
                                        ? 'bg-emerald-400'
                                        : 'bg-sky-400'
                                  }`}
                                  style={{ width: `${Math.min(100, bestPct)}%` }}
                                />
                              </div>
                              <span className="w-9 text-xs tabular-nums text-[#B4BCC9]">
                                {move.scoreSamples > 0 ? `${avgPct}%` : '—'}
                              </span>
                            </div>
                          </td>
                          <td className="px-5 py-3 text-left whitespace-nowrap text-xs text-[#8E98A8]">
                            {formatRelativeTime(move.lastPracticedAt)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Recent activity */}
            <section className="overflow-hidden rounded-2xl border border-white/12 bg-[#0C0F17]/82 backdrop-blur-md">
              <div className="border-b border-white/8 px-5 py-3">
                <h3 className="text-xs font-semibold text-[#96A0B0]">آخر المحاولات</h3>
              </div>
              {childProgress.recentActivity.length === 0 ? (
                <p className="px-5 py-6 text-sm text-[#818B9B]">
                  لسه مفيش محاولات متسجّلة. اربط كود عيلتك مع الطفل أو اتدرّب من تبويب الكاميرا.
                </p>
              ) : (
                <ul className="divide-y divide-white/8">
                  {childProgress.recentActivity.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-4 px-5 py-3 text-sm"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {item.type === 'set_complete' ? (
                          <Sparkles className="h-4 w-4 shrink-0 text-emerald-400" />
                        ) : (
                          <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
                        )}
                        <p className="truncate text-[#DCE1E8]">
                          <span className="font-kids font-bold">{item.label}</span>
                          <span className="mx-1.5 text-[#566070]">·</span>
                          <span className="text-[#96A0B0]">{item.detail}</span>
                        </p>
                      </div>
                      <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-[#7C8696]">
                        {formatRelativeTime(item.timestamp)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: Parent learns the SAME signs with the SAME 4-parameter DTW */}
        {tab === 'practice' && targetGesture && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/12 bg-[#0C0F17]/82 px-4 py-3">
              <div>
                <h2 className="font-kids text-lg font-bold text-white">
                  تعلّم نفس إشارات طفلك بنفس التقييم الذكي
                </h2>
                <p className="text-xs text-[#96A0B0]">
                  محاولاتك بتتسجّل في تقرير الأسرة الأسبوعي مع طفلك.
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-xl border border-white/12 bg-white/[0.04] px-2.5 py-1">
                {Array.from({ length: repState.goal }).map((_, idx) => (
                  <Star
                    key={idx}
                    className={`h-4 w-4 ${
                      idx < repState.count
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-slate-600'
                    }`}
                  />
                ))}
                <span className="mr-1 text-xs font-bold tabular-nums">
                  {repState.count}/{repState.goal}
                </span>
              </div>
            </div>

            <CameraWindow
              targetGesture={targetGesture}
              allGestures={gestures}
              templates={templates}
              repState={repState}
              onRepStateChange={handleRepStateChange}
              onReset={resetPractice}
              onNextMove={() => {
                const idx = gestures.findIndex((g) => g.id === targetGesture.id);
                handleSelectMove(gestures[(idx + 1) % gestures.length].id);
              }}
              onMatchUpdate={handleMatchUpdate}
              matchInfo={matchInfo}
              praiseBanner={praiseBanner}
              soundEnabled={soundEnabled}
              onToggleSound={() => setSoundEnabled((s) => !s)}
              variant="parent"
            />

            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {gestures.map((g) => {
                const active = g.id === targetGesture.id;
                const meta = getSignMeta(g.label);
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => handleSelectMove(g.id)}
                    className={`flex flex-col items-center gap-1 rounded-2xl border-2 p-2 transition-all ${
                      active
                        ? 'border-teal-400 bg-teal-500/15'
                        : 'border-white/10 bg-[#0C0F17]/80 hover:bg-white/[0.06]'
                    }`}
                  >
                    <img
                      src={meta.hintImage}
                      alt={g.label}
                      className="h-11 w-11 rounded-xl object-cover"
                    />
                    <span className="font-kids line-clamp-2 text-center text-[11px] font-bold leading-tight text-slate-100">
                      {g.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: Shared Communication Exercise */}
        {tab === 'shared' && (
          <SharedExerciseView
            role="parent"
            gestures={gestures}
            familyCode={familyCode}
            dark
            onPracticeSign={(signId) => {
              handleSelectMove(signId);
              setTab('practice');
            }}
          />
        )}

        {/* TAB 4: Weekly Family Report */}
        {tab === 'weekly' && (
          <div className="flex flex-col gap-4">
            <div className="rounded-2xl border border-white/12 bg-[#0C0F17]/85 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-kids text-xl font-bold text-white">
                    التقرير الأسبوعي للعيلة (آخر 7 أيام)
                  </h2>
                  <p className="text-xs text-[#96A0B0]">
                    مقارنة حقيقية لأداء الطفل وولي الأمر من قاعدة البيانات SQLite.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadWeeklyReport()}
                  className="rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 text-xs font-semibold text-teal-300 hover:bg-white/10"
                >
                  تحديث التقرير
                </button>
              </div>

              {loadingReport || !report ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="h-6 w-6 animate-spin text-teal-400" />
                </div>
              ) : (
                <>
                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                      <p className="text-xs text-slate-400">محاولات الطفل (الأسبوع)</p>
                      <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-400">
                        {report.child.totalAttempts}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        إتقان: {report.child.masteredSigns} إشارة · صح: {report.child.correctAttempts}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                      <p className="text-xs text-slate-400">محاولات ولي الأمر (الأسبوع)</p>
                      <p className="mt-1 text-2xl font-bold tabular-nums text-teal-300">
                        {report.parent.totalAttempts}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        إتقان: {report.parent.masteredSigns} إشارة · صح: {report.parent.correctAttempts}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                      <p className="text-xs text-slate-400">تمارين التواصل المشترك</p>
                      <p className="mt-1 text-2xl font-bold tabular-nums text-amber-300">
                        {report.sharedExercisesConfirmed} / {report.sharedExercisesTotal}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        حوارات مؤكّد فهمها
                      </p>
                    </div>
                  </div>

                  {report.weakestParameter && (
                    <div className="mt-4 rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
                      أكتر معامل محتاج تركيز الأسبوع ده:{' '}
                      <strong className="font-kids">
                        {PARAMETER_LABELS_AR[report.weakestParameter]}
                      </strong>
                    </div>
                  )}

                  {/* Per-parameter comparison bars */}
                  <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {PARAMETER_ORDER.map((param) => {
                      const childVal = Math.round(
                        (param === 'location'
                          ? report.child.avgLocation
                          : param === 'orientation'
                            ? report.child.avgOrientation
                            : param === 'shape'
                              ? report.child.avgShape
                              : report.child.avgMotion) * 100
                      );
                      const parentVal = Math.round(
                        (param === 'location'
                          ? report.parent.avgLocation
                          : param === 'orientation'
                            ? report.parent.avgOrientation
                            : param === 'shape'
                              ? report.parent.avgShape
                              : report.parent.avgMotion) * 100
                      );

                      return (
                        <div
                          key={param}
                          className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5"
                        >
                          <p className="font-kids mb-2 text-sm font-bold text-white">
                            {PARAMETER_LABELS_AR[param]}
                          </p>
                          <div className="space-y-2 text-xs">
                            <div>
                              <div className="mb-1 flex justify-between text-emerald-300">
                                <span>الطفل</span>
                                <span className="tabular-nums">{childVal}%</span>
                              </div>
                              <div className="h-2 overflow-hidden rounded-full bg-white/10">
                                <div
                                  className="h-full bg-emerald-400"
                                  style={{ width: `${childVal}%` }}
                                />
                              </div>
                            </div>
                            <div>
                              <div className="mb-1 flex justify-between text-teal-300">
                                <span>ولي الأمر</span>
                                <span className="tabular-nums">{parentVal}%</span>
                              </div>
                              <div className="h-2 overflow-hidden rounded-full bg-white/10">
                                <div
                                  className="h-full bg-teal-400"
                                  style={{ width: `${parentVal}%` }}
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
