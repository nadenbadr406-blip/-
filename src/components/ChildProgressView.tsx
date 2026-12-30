import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Camera,
  CheckCircle2,
  Circle,
  Clock,
  RotateCcw,
  Sparkles,
  Star,
  Target,
  Trophy,
} from 'lucide-react';
import {
  getSignMeta,
  MoveProgress,
  MoveStatus,
  PARAMETER_LABELS_AR,
  PreparedGesture,
  ProgressSnapshot,
} from '../types/gesture';
import {
  buildRetryTip,
  formatRelativeTime,
  getAverageScore,
  getMoveStatus,
  getMoveWeakestParameter,
  getOverallWeakestParameter,
} from '../lib/progressStore';

interface ChildProgressViewProps {
  childName: string;
  gestures: PreparedGesture[];
  dailyGesture: PreparedGesture | null;
  progress: ProgressSnapshot;
  onPracticeMove: (gestureId: string) => void;
}

const STATUS_META: Record<
  MoveStatus,
  { text: string; colorClass: string; badgeBg: string; Icon: typeof CheckCircle2 }
> = {
  mastered: {
    text: 'تمام وزي الفل',
    colorClass: 'text-emerald-700',
    badgeBg: 'bg-emerald-50 border-emerald-200',
    Icon: CheckCircle2,
  },
  needs_repeat: {
    text: 'محتاجة إعادة',
    colorClass: 'text-amber-700',
    badgeBg: 'bg-amber-50 border-amber-200',
    Icon: AlertCircle,
  },
  in_progress: {
    text: 'كمّل',
    colorClass: 'text-sky-700',
    badgeBg: 'bg-sky-50 border-sky-200',
    Icon: Clock,
  },
  not_started: {
    text: 'لسه ما بدأتش',
    colorClass: 'text-slate-500',
    badgeBg: 'bg-slate-50 border-slate-200',
    Icon: Circle,
  },
};

export function ChildProgressView({
  childName,
  gestures,
  dailyGesture,
  progress,
  onPracticeMove,
}: ChildProgressViewProps) {
  const moveList: MoveProgress[] = gestures
    .map((g) => progress.moves[g.id])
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
  const totalSets = moveList.reduce((acc, m) => acc + m.setsCompleted, 0);
  const totalReps = moveList.reduce((acc, m) => acc + m.repsCompleted, 0);
  const bestOverall = Math.round(
    moveList.reduce((acc, m) => Math.max(acc, m.bestScore), 0) * 100
  );

  const needsRepeatMoves = enriched.filter((e) => e.status === 'needs_repeat');
  const firstUnstarted = enriched.find((e) => e.status === 'not_started');
  const overallWeakest = getOverallWeakestParameter(moveList);

  return (
    <section className="flex w-full flex-col gap-4">
      {/* Daily Lesson Card */}
      {dailyGesture && (
        <div className="flex flex-col justify-between gap-3 rounded-3xl border-2 border-indigo-200 bg-gradient-to-l from-indigo-50 via-white to-sky-50 p-4 shadow-sm sm:flex-row sm:items-center sm:px-5">
          <div className="flex items-center gap-3.5">
            <img
              src={getSignMeta(dailyGesture.label).hintImage}
              alt={dailyGesture.label}
              className="h-14 w-14 rounded-2xl border-2 border-white object-cover shadow-sm"
            />
            <div>
              <p className="flex items-center gap-1.5 text-xs font-bold text-indigo-600">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                درس النهاردة
              </p>
              <h3 className="font-kids text-lg font-extrabold text-slate-900">
                إشارة &quot;{dailyGesture.label}&quot;
              </h3>
              <p className="text-xs text-slate-600">
                {getSignMeta(dailyGesture.label).shortTip}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onPracticeMove(dailyGesture.id)}
            className="font-kids inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-indigo-600 px-4 text-xs font-bold text-white shadow-sm hover:bg-indigo-500"
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            ابدأ درس النهاردة
          </button>
        </div>
      )}

      {/* Personalized Learning Path by Recurring Parameter Mistake */}
      {overallWeakest && (
        <div className="rounded-3xl border-2 border-violet-300 bg-violet-50/95 p-4 shadow-sm sm:p-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-violet-500 text-white shadow-sm">
                <Target className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-bold text-violet-700">
                  مسارك الشخصي حسب أخطاءك المتكررة
                </p>
                <h3 className="font-kids text-lg font-extrabold text-slate-900">
                  نركّز النهاردة على:{' '}
                  <span className="text-violet-700">
                    {PARAMETER_LABELS_AR[overallWeakest.param]}
                  </span>
                </h3>
                <p className="mt-0.5 text-xs font-medium text-violet-900/80">
                  اتكررت الغلطة في {PARAMETER_LABELS_AR[overallWeakest.param]}{' '}
                  {overallWeakest.count} مرة.
                  {overallWeakest.recommendedMove
                    ? ` بنرشّحلك تعيد إشارة "${overallWeakest.recommendedMove.label}" مع الأنيميشن.`
                    : ''}
                </p>
              </div>
            </div>

            {overallWeakest.recommendedMove && (
              <button
                type="button"
                onClick={() => onPracticeMove(overallWeakest.recommendedMove!.gestureId)}
                className="font-kids inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-4 text-xs font-bold text-white shadow-[0_3px_0_0_#5B21B6] hover:bg-violet-500"
              >
                تمرين {PARAMETER_LABELS_AR[overallWeakest.param]}
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Personalized retry card when the child struggles on any move */}
      {needsRepeatMoves.length > 0 && (
        <div className="rounded-3xl border-2 border-amber-300 bg-amber-50/95 p-4 shadow-sm sm:p-5">
          <div className="flex items-center gap-2 text-amber-800">
            <RotateCcw className="h-5 w-5 shrink-0" aria-hidden="true" />
            <h3 className="font-kids text-lg font-extrabold">
              يلا نعيد {needsRepeatMoves.length === 1 ? 'الإشارة دي' : 'الإشارات دي'} سوا
            </h3>
          </div>
          <div className="mt-3 divide-y divide-amber-200/80">
            {needsRepeatMoves.map(({ move, meta }) => (
              <div
                key={move.gestureId}
                className="flex flex-col justify-between gap-3 py-3 first:pt-1 last:pb-0 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <img
                    src={meta.hintImage}
                    alt={`صورة إشارة ${move.label}`}
                    className="h-14 w-14 shrink-0 rounded-2xl border-2 border-white object-cover shadow-sm"
                  />
                  <div className="min-w-0">
                    <p className="font-kids text-base font-extrabold text-slate-900">
                      {move.label}
                    </p>
                    <p className="mt-0.5 text-sm text-amber-900/85">
                      {buildRetryTip(move)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onPracticeMove(move.gestureId)}
                  className="font-kids inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-amber-500 px-4 text-xs font-bold text-white shadow-[0_3px_0_0_#B45309] transition-all hover:bg-amber-400 active:translate-y-0.5"
                >
                  يلا نجربها تاني
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Happy encouragement banner when no struggles */}
      {needsRepeatMoves.length === 0 && totalSets > 0 && (
        <div className="flex flex-col justify-between gap-3 rounded-3xl border-2 border-emerald-200 bg-emerald-50/95 p-4 shadow-sm sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
            <div>
              <p className="font-kids text-base font-extrabold text-slate-900">
                أهلاً {childName}! ما فيش ولا إشارة صعبة عليك
              </p>
              <p className="mt-0.5 text-sm text-emerald-800/85">
                {firstUnstarted
                  ? `الإشارة الجاية: جرّب "${firstUnstarted.move.label}" في الكاميرا!`
                  : 'عملت كل الإشارات! العب أي واحدة تاني عشان تجيب سكور أعلى.'}
              </p>
            </div>
          </div>
          {firstUnstarted && (
            <button
              type="button"
              onClick={() => onPracticeMove(firstUnstarted.move.gestureId)}
              className="font-kids inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-500 px-4 text-xs font-bold text-white shadow-[0_3px_0_0_#059669] transition-all hover:bg-emerald-400"
            >
              جرّب {firstUnstarted.move.label}
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {/* KPI summary */}
      <div className="grid grid-cols-3 gap-3">
        <div className="flex flex-col items-center rounded-3xl border-2 border-amber-300 bg-white/95 p-4 text-center shadow-sm backdrop-blur-md">
          <Trophy className="mb-1 h-5 w-5 text-amber-500" aria-hidden="true" />
          <p className="font-kids text-2xl font-extrabold tabular-nums text-slate-900">
            {totalSets}
          </p>
          <p className="text-xs font-semibold text-slate-600">مجموعات مكتملة</p>
        </div>

        <div className="flex flex-col items-center rounded-3xl border-2 border-emerald-300 bg-white/95 p-4 text-center shadow-sm backdrop-blur-md">
          <Star className="mb-1 h-5 w-5 fill-emerald-400 text-emerald-500" aria-hidden="true" />
          <p className="font-kids text-2xl font-extrabold tabular-nums text-slate-900">
            {totalReps}
          </p>
          <p className="text-xs font-semibold text-slate-600">حركات صح</p>
        </div>

        <div className="flex flex-col items-center rounded-3xl border-2 border-sky-300 bg-white/95 p-4 text-center shadow-sm backdrop-blur-md">
          <Sparkles className="mb-1 h-5 w-5 text-sky-500" aria-hidden="true" />
          <p className="font-kids text-2xl font-extrabold tabular-nums text-slate-900">
            {bestOverall}%
          </p>
          <p className="text-xs font-semibold text-slate-600">أعلى تطابق</p>
        </div>
      </div>

      {/* All signs cards with per-parameter summary */}
      <div className="overflow-hidden rounded-3xl border-2 border-slate-200/80 bg-white/95 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <h3 className="font-kids text-sm font-extrabold text-slate-700">
            الإشارات بتاعتك ({gestures.length} إشارات)
          </h3>
          <span className="font-kids text-xs font-bold tabular-nums text-emerald-600">
            خلّصت {masteredCount} من {gestures.length}
          </span>
        </div>

        <ul className="divide-y divide-slate-100">
          {enriched.map(({ move, status, avgPct, bestPct, weakest, meta }) => {
            const st = STATUS_META[status];
            const Icon = st.Icon;
            return (
              <li
                key={move.gestureId}
                className="flex flex-col justify-between gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <img
                    src={meta.hintImage}
                    alt={`صورة إشارة ${move.label}`}
                    className="h-14 w-14 shrink-0 rounded-2xl border-2 border-white object-cover shadow-sm"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-kids text-lg font-extrabold text-slate-900">
                        {move.label}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-bold ${st.badgeBg} ${st.colorClass}`}
                      >
                        <Icon className="h-3 w-3" aria-hidden="true" />
                        {st.text}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-slate-500">
                      <span className="tabular-nums">{move.setsCompleted} فوز</span>
                      {' · '}
                      <span>{formatRelativeTime(move.lastPracticedAt)}</span>
                      {weakest && (
                        <>
                          {' · '}
                          <span className="font-semibold text-violet-700">
                            ركّز على {PARAMETER_LABELS_AR[weakest.param]}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 sm:justify-end">
                  <div className="flex items-center gap-2.5">
                    <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-[width] duration-300 ${
                          status === 'needs_repeat'
                            ? 'bg-amber-400'
                            : status === 'mastered'
                              ? 'bg-emerald-500'
                              : 'bg-sky-400'
                        }`}
                        style={{ width: `${Math.min(100, bestPct)}%` }}
                      />
                    </div>
                    <span className="w-10 text-left text-xs font-bold tabular-nums text-slate-600">
                      {move.scoreSamples > 0 ? `${avgPct}%` : '—'}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onPracticeMove(move.gestureId)}
                    className={`font-kids inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-xl px-4 text-xs font-bold transition-all active:translate-y-0.5 ${
                      status === 'needs_repeat'
                        ? 'bg-amber-500 text-white shadow-[0_3px_0_0_#B45309] hover:bg-amber-400'
                        : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    }`}
                  >
                    {status === 'needs_repeat' ? 'عيدها' : 'العبها'}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
