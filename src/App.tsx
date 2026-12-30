import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Camera,
  Check,
  Loader2,
  LogOut,
  MessageCircleHeart,
  RotateCcw,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  AnnotationDataset,
  AuthUser,
  CHILD_ENCOURAGEMENTS,
  CHILD_WELCOME_TITLES,
  FeedbackTemplate,
  getSignMeta,
  MatchResult,
  PreparedGesture,
  ProgressSnapshot,
  REP_PRAISE_MESSAGES,
  RepState,
  SignCatalogItem,
  TARGET_REPS,
} from './types/gesture';
import { createInitialRepState, prepareGestures } from './lib/gestureMatcher';
import {
  createEmptyMoveProgress,
  createEmptyProgress,
  getMoveStatus,
  mergeServerProgress,
} from './lib/progressStore';
import {
  fetchCatalog,
  fetchProgress,
  logoutUser,
  postAttempt,
  resetServerProgress,
} from './lib/api';
import { fireConfetti, fireMiniCelebration } from './lib/confetti';
import { playRepChime, playWinFanfare } from './lib/sounds';
import { speakArabicTemplate, stopSpeech } from './lib/tts';
import { AuthGate } from './components/AuthGate';
import { CameraWindow } from './components/CameraWindow';
import { ChildProgressView } from './components/ChildProgressView';
import { SharedExerciseView } from './components/SharedExerciseView';
import { ParentDashboard } from './components/ParentDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { KidsBackdrop } from './components/KidsBackdrop';

const DATASET_URL = '/assets/aistudio/_________b0141279.json';
const EXTRA_DATASET_URL = '/assets/aistudio/helping-hands_419c4199.json';
const EXTRA_DATASET_2_URL = '/assets/aistudio/helping-hands2_3843f439.json';
const REMOVED_LABELS = new Set(['مطافي']);
const REPLACE_LABEL = 'انا محتاج مساعدتك';
const REPLACEMENT_ANNOTATION_ID = 'a9da363ced6d';

const INITIAL_MATCH: MatchResult = {
  score: 0,
  isMatch: false,
  handsDetected: 0,
  closestLabel: null,
  closestScore: 0,
};

type ChildTab = 'camera' | 'progress' | 'shared';

const LAST_ENCOURAGEMENT_KEY = 'isharati_last_encouragement_idx';

function pickRandomIndex(length: number, avoidIdx: number | null): number {
  if (length <= 1) return 0;
  let idx = Math.floor(Math.random() * length);
  if (avoidIdx !== null && idx === avoidIdx) {
    idx = (idx + 1) % length;
  }
  return idx;
}

function pickSessionGreeting(): { title: string; phrase: string } {
  let prevIdx: number | null = null;
  try {
    const raw = window.localStorage.getItem(LAST_ENCOURAGEMENT_KEY);
    if (raw !== null) {
      const parsed = Number.parseInt(raw, 10);
      if (Number.isInteger(parsed)) prevIdx = parsed;
    }
  } catch {
    // Ignore storage errors
  }
  const nextIdx = pickRandomIndex(CHILD_ENCOURAGEMENTS.length, prevIdx);
  try {
    window.localStorage.setItem(LAST_ENCOURAGEMENT_KEY, String(nextIdx));
  } catch {
    // Ignore storage errors
  }
  const titleIdx = Math.floor(Math.random() * CHILD_WELCOME_TITLES.length);
  return {
    title: CHILD_WELCOME_TITLES[titleIdx],
    phrase: CHILD_ENCOURAGEMENTS[nextIdx],
  };
}

function pickPraise(rep: number): string {
  const list = REP_PRAISE_MESSAGES[rep] ?? ['برافو عليك!'];
  return list[Math.floor(Math.random() * list.length)];
}

export default function App() {
  const [gestures, setGestures] = useState<PreparedGesture[]>([]);
  const [signsCatalog, setSignsCatalog] = useState<SignCatalogItem[]>([]);
  const [templates, setTemplates] = useState<FeedbackTemplate[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [progress, setProgress] = useState<ProgressSnapshot | null>(null);
  const [childProgressForParent, setChildProgressForParent] =
    useState<ProgressSnapshot | null>(null);
  const [childTab, setChildTab] = useState<ChildTab>('camera');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [sessionGreeting, setSessionGreeting] = useState<{
    title: string;
    phrase: string;
  }>(() => pickSessionGreeting());
  const [showWelcomeModal, setShowWelcomeModal] = useState<boolean>(false);
  const [praiseBanner, setPraiseBanner] = useState<{
    id: number;
    text: string;
  } | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [repState, setRepState] = useState<RepState>(() =>
    createInitialRepState(TARGET_REPS)
  );
  const [matchInfo, setMatchInfo] = useState<MatchResult>(INITIAL_MATCH);

  const selectedIdRef = useRef<string | null>(null);
  selectedIdRef.current = selectedId;

  const gesturesRef = useRef<PreparedGesture[]>([]);
  gesturesRef.current = gestures;

  const soundEnabledRef = useRef<boolean>(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const matchInfoRef = useRef<MatchResult>(matchInfo);
  matchInfoRef.current = matchInfo;

  const lastCelebratedRef = useRef<number | null>(null);
  const lastCountedRepRef = useRef<number>(0);
  const praiseTimeoutRef = useRef<number | null>(null);
  const prevHoldRef = useRef<{ phase: RepState['phase']; maxProgress: number }>({
    phase: 'idle',
    maxProgress: 0,
  });
  const lastSampledAtRef = useRef<number>(0);

  // Load real gesture annotations + SQLite catalog (signs + fixed Arabic templates)
  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(DATASET_URL).then((res) => {
        if (!res.ok) throw new Error('Unable to load primary gesture annotations.');
        return res.json() as Promise<AnnotationDataset>;
      }),
      fetch(EXTRA_DATASET_URL).then((res) => {
        if (!res.ok) throw new Error('Unable to load extra gesture annotations.');
        return res.json() as Promise<AnnotationDataset>;
      }),
      fetch(EXTRA_DATASET_2_URL).then((res) => {
        if (!res.ok) throw new Error('Unable to load replacement gesture annotations.');
        return res.json() as Promise<AnnotationDataset>;
      }),
      fetchCatalog(),
    ])
      .then(([primary, extra, extra2, catalog]) => {
        if (!active) return;
        const replacement =
          extra2.annotations.find(
            (ann) => ann.label === REPLACE_LABEL && ann.id === REPLACEMENT_ANNOTATION_ID
          ) ?? extra2.annotations.find((ann) => ann.label === REPLACE_LABEL);

        const primaryAnnotations = primary.annotations.filter(
          (ann) => !REMOVED_LABELS.has(ann.label)
        );
        const extraAnnotations = extra.annotations
          .filter((ann) => !REMOVED_LABELS.has(ann.label))
          .map((ann) =>
            ann.label === REPLACE_LABEL && replacement ? replacement : ann
          );

        const annotations = [...primaryAnnotations, ...extraAnnotations];
        const merged: AnnotationDataset = {
          ...primary,
          project: {
            ...primary.project,
            classes: annotations.map((ann) => ann.label),
          },
          annotations,
        };
        const prepared = prepareGestures(merged);
        setGestures(prepared);
        setSignsCatalog(catalog.signs);
        setTemplates(catalog.templates);
        setProgress(createEmptyProgress(prepared));
        setChildProgressForParent(createEmptyProgress(prepared, 'الطفل'));
        if (prepared.length > 0) {
          setSelectedId(prepared[0].id);
        }
      })
      .catch(() => {
        if (!active) return;
        setLoadError('مش قادرين نحمّل بيانات الإشارات أو السيرفر دلوقتي.');
      });

    return () => {
      active = false;
      if (praiseTimeoutRef.current) {
        window.clearTimeout(praiseTimeoutRef.current);
      }
    };
  }, []);

  const syncProgressFromServer = useCallback(
    async (user: AuthUser) => {
      if (gesturesRef.current.length === 0) return;
      try {
        const res = await fetchProgress();
        const ownSnap = mergeServerProgress(
          gesturesRef.current,
          user.name,
          res.self.moves,
          res.self.recentActivity
        );
        setProgress(ownSnap);

        if (user.role === 'parent') {
          if (res.linkedChild) {
            setChildProgressForParent(
              mergeServerProgress(
                gesturesRef.current,
                res.linkedChild.name,
                res.linkedChild.moves,
                res.linkedChild.recentActivity
              )
            );
          } else {
            setChildProgressForParent(
              createEmptyProgress(gesturesRef.current, 'طفلك (اربط كود العيلة)')
            );
          }
        }
      } catch {
        // Keep current local view if network flickers
      }
    },
    []
  );

  const handleAuthenticated = useCallback(
    (user: AuthUser) => {
      setAuthUser(user);
      setChildTab('camera');
      if (user.role === 'child') {
        setSessionGreeting(pickSessionGreeting());
        setShowWelcomeModal(true);
      } else {
        setShowWelcomeModal(false);
      }
      if (user.role !== 'admin') {
        void syncProgressFromServer(user);
      }
    },
    [syncProgressFromServer]
  );

  const handleLogout = useCallback(async () => {
    stopSpeech();
    await logoutUser();
    setAuthUser(null);
    setShowWelcomeModal(false);
    lastCelebratedRef.current = null;
    lastCountedRepRef.current = 0;
    setRepState(createInitialRepState(TARGET_REPS));
    setMatchInfo(INITIAL_MATCH);
  }, []);

  const dailyGesture = useMemo(() => {
    if (gestures.length === 0) return null;
    const defaultSign = signsCatalog.find((s) => s.isDailyDefault);
    if (defaultSign) {
      const match = gestures.find((g) => g.id === defaultSign.id);
      if (match) return match;
    }
    const dayOfYear = Math.floor(
      (Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) / 86400000
    );
    return gestures[dayOfYear % gestures.length] ?? gestures[0];
  }, [gestures, signsCatalog]);

  const targetGesture =
    gestures.find((g) => g.id === selectedId) ?? gestures[0] ?? null;

  const updateLocalMove = useCallback(
    (
      gestureId: string,
      updater: (prev: ProgressSnapshot, gesture: PreparedGesture) => ProgressSnapshot
    ) => {
      const g = gesturesRef.current.find((x) => x.id === gestureId);
      if (!g) return;
      setProgress((prev) => (prev ? updater(prev, g) : prev));
    },
    []
  );

  // Track reps + persist every rep/set/dropped hold directly into SQLite
  useEffect(() => {
    if (!authUser || authUser.role !== 'child') return;
    const currentId = selectedIdRef.current;
    if (!currentId) return;

    if (repState.count > lastCountedRepRef.current) {
      const repNum = repState.count;
      const isSetWin = repNum >= repState.goal;
      lastCountedRepRef.current = repNum;
      const now = Date.now();
      const m = matchInfoRef.current;
      const kin = m.kinematic;

      if (!isSetWin) {
        fireMiniCelebration(repNum);
        playRepChime(repNum, soundEnabledRef.current);
        const msg = pickPraise(repNum);
        setPraiseBanner({ id: now, text: msg });
        speakArabicTemplate(msg, soundEnabledRef.current, { cooldownMs: 1200 });
        if (praiseTimeoutRef.current) window.clearTimeout(praiseTimeoutRef.current);
        praiseTimeoutRef.current = window.setTimeout(() => setPraiseBanner(null), 1500);
      } else {
        speakArabicTemplate('مبروك! خلّصت ٣ من ٣ صح!', soundEnabledRef.current, {
          force: true,
        });
      }

      updateLocalMove(currentId, (snap, gesture) => {
        const cur = snap.moves[gesture.id] ?? createEmptyMoveProgress(gesture);
        return {
          ...snap,
          moves: {
            ...snap.moves,
            [gesture.id]: {
              ...cur,
              repsCompleted: cur.repsCompleted + 1,
              setsCompleted: isSetWin ? cur.setsCompleted + 1 : cur.setsCompleted,
              lastPracticedAt: now,
            },
          },
        };
      });

      void postAttempt({
        signId: currentId,
        scoreOverall: m.score || 0.85,
        scoreShape: kin?.shape.score ?? (m.score || 0.85),
        scoreOrientation: kin?.orientation.score ?? (m.score || 0.85),
        scoreLocation: kin?.location.score ?? (m.score || 0.85),
        scoreMotion: kin?.motion.score ?? (m.score || 0.85),
        dtwBaselineScore: kin?.dtwBaselineScore ?? (m.score || 0.85),
        isCorrect: true,
        isRepIncrement: true,
        isSetComplete: isSetWin,
        failedParameter: null,
        feedbackText: isSetWin
          ? 'خلّص ٣ من ٣ صح!'
          : kin?.feedbackText ?? `عمل المحاولة ${repNum} من ${repState.goal} صح`,
      }).catch(() => {});
    }

    const prev = prevHoldRef.current;
    if (
      prev.phase === 'holding' &&
      prev.maxProgress >= 0.25 &&
      (repState.phase === 'tracking' || repState.phase === 'idle') &&
      repState.count === lastCountedRepRef.current
    ) {
      const m = matchInfoRef.current;
      const kin = m.kinematic;
      updateLocalMove(currentId, (snap, gesture) => {
        const cur = snap.moves[gesture.id] ?? createEmptyMoveProgress(gesture);
        return {
          ...snap,
          moves: {
            ...snap.moves,
            [gesture.id]: {
              ...cur,
              droppedHolds: cur.droppedHolds + 1,
              lastPracticedAt: Date.now(),
            },
          },
        };
      });

      void postAttempt({
        signId: currentId,
        scoreOverall: m.score,
        scoreShape: kin?.shape.score ?? m.score,
        scoreOrientation: kin?.orientation.score ?? m.score,
        scoreLocation: kin?.location.score ?? m.score,
        scoreMotion: kin?.motion.score ?? m.score,
        dtwBaselineScore: kin?.dtwBaselineScore ?? m.score,
        isCorrect: false,
        isDroppedHold: true,
        failedParameter: kin?.failedParameter ?? null,
        feedbackText: kin?.feedbackText ?? 'إيده فلتت قبل ما يكمل الثبات',
      }).catch(() => {});
    }

    prevHoldRef.current = {
      phase: repState.phase,
      maxProgress:
        repState.phase === 'holding'
          ? Math.max(
              prev.phase === 'holding' ? prev.maxProgress : 0,
              repState.holdProgress
            )
          : 0,
    };

    if (
      repState.completedAt !== null &&
      repState.completedAt !== lastCelebratedRef.current
    ) {
      lastCelebratedRef.current = repState.completedAt;
      setPraiseBanner(null);
      fireConfetti();
      playWinFanfare(soundEnabledRef.current);
    }
  }, [
    authUser,
    repState.completedAt,
    repState.count,
    repState.goal,
    repState.holdProgress,
    repState.phase,
    updateLocalMove,
  ]);

  const handleMatchUpdate = useCallback(
    (match: MatchResult) => {
      setMatchInfo(match);
      if (!authUser || authUser.role !== 'child') return;
      const currentId = selectedIdRef.current;
      if (!currentId || match.handsDetected === 0 || match.score <= 0.1) return;

      const now = Date.now();
      if (now - lastSampledAtRef.current < 1600) return;
      lastSampledAtRef.current = now;

      const kin = match.kinematic;
      const failedParam = kin?.failedParameter ?? null;

      updateLocalMove(currentId, (snap, gesture) => {
        const cur = snap.moves[gesture.id] ?? createEmptyMoveProgress(gesture);
        return {
          ...snap,
          moves: {
            ...snap.moves,
            [gesture.id]: {
              ...cur,
              scoreSum: cur.scoreSum + match.score,
              scoreSamples: cur.scoreSamples + 1,
              bestScore: Math.max(cur.bestScore, match.score),
              shapeFails: cur.shapeFails + (failedParam === 'shape' ? 1 : 0),
              orientationFails:
                cur.orientationFails + (failedParam === 'orientation' ? 1 : 0),
              locationFails:
                cur.locationFails + (failedParam === 'location' ? 1 : 0),
              motionFails: cur.motionFails + (failedParam === 'motion' ? 1 : 0),
              lastPracticedAt: now,
            },
          },
        };
      });

      if (kin) {
        void postAttempt({
          signId: currentId,
          scoreOverall: match.score,
          scoreShape: kin.shape.score,
          scoreOrientation: kin.orientation.score,
          scoreLocation: kin.location.score,
          scoreMotion: kin.motion.score,
          dtwBaselineScore: kin.dtwBaselineScore,
          isCorrect: !failedParam && match.isMatch,
          failedParameter: failedParam,
          feedbackText: kin.feedbackText,
        }).catch(() => {});
      }
    },
    [authUser, updateLocalMove]
  );

  const handleRepStateChange = useCallback(
    (
      updater: (prev: RepState) => {
        state: RepState;
        didIncrement: boolean;
        didComplete: boolean;
      }
    ) => {
      setRepState((prev) => updater(prev).state);
    },
    []
  );

  const resetActiveRep = useCallback(() => {
    lastCelebratedRef.current = null;
    lastCountedRepRef.current = 0;
    setPraiseBanner(null);
    prevHoldRef.current = { phase: 'idle', maxProgress: 0 };
    setRepState(createInitialRepState(TARGET_REPS));
    setMatchInfo(INITIAL_MATCH);
  }, []);

  const handleSelectMove = useCallback(
    (id: string) => {
      setSelectedId(id);
      resetActiveRep();
    },
    [resetActiveRep]
  );

  const handlePracticeFromProgress = useCallback(
    (id: string) => {
      setSelectedId(id);
      resetActiveRep();
      setChildTab('camera');
    },
    [resetActiveRep]
  );

  const handleNextMove = useCallback(() => {
    if (gestures.length === 0 || !targetGesture) return;
    const idx = gestures.findIndex((g) => g.id === targetGesture.id);
    handleSelectMove(gestures[(idx + 1) % gestures.length].id);
  }, [gestures, handleSelectMove, targetGesture]);

  const handleResetChildProgress = useCallback(async () => {
    try {
      await resetServerProgress('child');
      if (authUser) await syncProgressFromServer(authUser);
    } catch {
      // ignore if unlinked
    }
  }, [authUser, syncProgressFromServer]);

  if (loadError) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#FFF9F0] px-4">
        <p className="font-kids text-base font-bold text-slate-600">{loadError}</p>
      </main>
    );
  }

  if (!targetGesture || !progress) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#FFF9F0]">
        <Loader2 className="h-7 w-7 animate-spin text-emerald-500" aria-label="بنحمّل الإشارات" />
      </main>
    );
  }

  if (!authUser) {
    return <AuthGate onAuthenticated={handleAuthenticated} />;
  }

  if (authUser.role === 'admin') {
    return (
      <AdminDashboard
        adminName={authUser.name}
        gestures={gestures}
        signs={signsCatalog}
        templates={templates}
        onSignsChanged={setSignsCatalog}
        onTemplatesChanged={setTemplates}
        onSwitchAccount={() => void handleLogout()}
      />
    );
  }

  if (authUser.role === 'parent') {
    return (
      <ParentDashboard
        parentName={authUser.name}
        familyCode={authUser.familyCode}
        gestures={gestures}
        templates={templates}
        childProgress={
          childProgressForParent ?? createEmptyProgress(gestures, 'طفلك')
        }
        onResetChildProgress={() => void handleResetChildProgress()}
        onFamilyUpdated={(nextCode) => {
          const updated = { ...authUser, familyCode: nextCode };
          setAuthUser(updated);
          void syncProgressFromServer(updated);
        }}
        onSwitchAccount={() => void handleLogout()}
      />
    );
  }

  // Child playful cosmic studio
  const retryCount = gestures.filter((g) => {
    const m = progress.moves[g.id];
    return m ? getMoveStatus(m) === 'needs_repeat' : false;
  }).length;

  const targetProgress = progress.moves[targetGesture.id];
  const targetNeedsRepeat = targetProgress
    ? getMoveStatus(targetProgress) === 'needs_repeat'
    : false;

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center overflow-x-hidden bg-[#4E7CEB] px-4 py-5 text-slate-800 sm:px-6 sm:py-7">
      <KidsBackdrop />

      <div className="relative z-10 flex w-full max-w-[960px] flex-col gap-3.5">
        {/* Greeting & rotating encouragement strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-white/75 bg-white/88 px-4 py-2 shadow-sm backdrop-blur-md">
          <div className="flex min-w-0 items-center gap-2">
            <Sparkles className="animate-twinkle h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
            <p className="font-kids truncate text-sm font-extrabold text-indigo-950">
              {sessionGreeting.title}، {authUser.name}!
              <span className="mx-1.5 font-normal text-indigo-300">·</span>
              <span className="font-arabic text-xs font-semibold text-indigo-700 sm:text-sm">
                {sessionGreeting.phrase}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            {authUser.familyCode && (
              <span
                className="rounded-xl bg-indigo-50 px-2.5 py-1 text-[11px] font-bold tracking-wider text-indigo-700"
                title="كود العيلة لربط ولي الأمر"
                dir="ltr"
              >
                {authUser.familyCode}
              </span>
            )}
            <button
              type="button"
              onClick={() => setSessionGreeting(pickSessionGreeting())}
              className="font-kids inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-indigo-50 px-2.5 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100"
            >
              <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" />
              رسالة جديدة
            </button>
          </div>
        </div>

        {/* Kids Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border-2 border-white/95 bg-white/94 px-3.5 py-2.5 shadow-[0_14px_34px_-16px_rgba(30,58,138,0.38)] backdrop-blur-md">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-kids flex items-center gap-1.5 text-2xl font-extrabold tracking-tight text-indigo-950">
              <Star className="animate-wiggle-gentle h-5 w-5 fill-amber-400 text-amber-400" aria-hidden="true" />
              إشارة
            </h1>

            <nav
              aria-label="أقسام الطفل"
              className="inline-flex flex-wrap items-center gap-1 rounded-2xl border-2 border-amber-200/80 bg-white/90 p-1 shadow-sm"
            >
              <button
                type="button"
                onClick={() => setChildTab('camera')}
                className={`font-kids inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-xs font-bold transition-colors ${
                  childTab === 'camera'
                    ? 'bg-emerald-500 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-amber-50 hover:text-slate-900'
                }`}
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                الكاميرا
              </button>
              <button
                type="button"
                onClick={() => setChildTab('progress')}
                className={`font-kids inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-xs font-bold transition-colors ${
                  childTab === 'progress'
                    ? 'bg-emerald-500 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-amber-50 hover:text-slate-900'
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                تقدّمي
                {retryCount > 0 && (
                  <span className="mr-0.5 inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-extrabold tabular-nums text-white">
                    {retryCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setChildTab('shared')}
                className={`font-kids inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-xs font-bold transition-colors ${
                  childTab === 'shared'
                    ? 'bg-emerald-500 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-amber-50 hover:text-slate-900'
                }`}
              >
                <MessageCircleHeart className="h-3.5 w-3.5" aria-hidden="true" />
                تمرين العيلة
              </button>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {childTab === 'camera' && (
              <>
                <div
                  className="flex items-center gap-1 rounded-2xl border-2 border-amber-200/90 bg-white/95 px-2.5 py-1 shadow-sm"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={repState.goal}
                  aria-valuenow={repState.count}
                >
                  {Array.from({ length: repState.goal }).map((_, idx) => {
                    const filled = idx < repState.count;
                    return (
                      <Star
                        key={idx}
                        className={`h-5 w-5 transition-all duration-300 ${
                          filled
                            ? 'animate-pop-in fill-amber-400 text-amber-500'
                            : 'fill-slate-100 text-slate-300'
                        }`}
                        aria-hidden="true"
                      />
                    );
                  })}
                  <span className="font-kids mr-1 text-sm font-extrabold tabular-nums text-slate-800">
                    {repState.count}/{repState.goal}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={resetActiveRep}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-slate-200 bg-white/95 text-slate-600 shadow-sm hover:bg-slate-50 hover:text-slate-900"
                  aria-label="ابدأ من الأول"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="font-kids inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border-2 border-slate-200 bg-white/95 px-3 text-xs font-bold text-slate-600 shadow-sm hover:bg-slate-50 hover:text-slate-900"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">خروج</span>
            </button>
          </div>
        </header>

        {childTab === 'camera' ? (
          <>
            <CameraWindow
              targetGesture={targetGesture}
              allGestures={gestures}
              templates={templates}
              repState={repState}
              onRepStateChange={handleRepStateChange}
              onReset={resetActiveRep}
              onNextMove={handleNextMove}
              onMatchUpdate={handleMatchUpdate}
              matchInfo={matchInfo}
              needsRepeat={targetNeedsRepeat}
              praiseBanner={praiseBanner}
              soundEnabled={soundEnabled}
              onToggleSound={() => setSoundEnabled((s) => !s)}
              variant="child"
            />

            <nav
              aria-label="اختار إشارة"
              className="grid grid-cols-3 gap-2 pt-0.5 sm:grid-cols-6 sm:gap-2.5"
            >
              {gestures.map((gesture) => {
                const isSelected = gesture.id === targetGesture.id;
                const moveStats = progress.moves[gesture.id];
                const status = moveStats ? getMoveStatus(moveStats) : 'not_started';
                const isDone = status === 'mastered';
                const isRetry = status === 'needs_repeat';
                const meta = getSignMeta(gesture.label);

                return (
                  <button
                    key={gesture.id}
                    type="button"
                    onClick={() => handleSelectMove(gesture.id)}
                    className={`group relative flex flex-col items-center gap-1.5 overflow-hidden rounded-2xl border-2 p-2 backdrop-blur-md transition-all active:scale-[0.97] ${
                      isSelected
                        ? `${isDone ? 'border-emerald-500' : meta.borderActive} bg-white shadow-[0_8px_22px_-10px_rgba(15,23,42,0.28)] -translate-y-0.5`
                        : isDone
                          ? 'border-emerald-300 bg-emerald-50/92 hover:bg-emerald-50'
                          : isRetry
                            ? 'border-amber-300 bg-amber-50/95 hover:bg-amber-50'
                            : 'border-white/95 bg-white/92 hover:border-sky-200 hover:bg-white'
                    }`}
                  >
                    {isDone && (
                      <span className="absolute top-1.5 left-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white shadow-sm">
                        <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />
                      </span>
                    )}
                    {!isDone && isRetry && (
                      <span className="animate-bounce-soft absolute top-1.5 left-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-amber-500 text-white shadow-sm">
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      </span>
                    )}

                    <img
                      src={meta.hintImage}
                      alt={`صورة إشارة ${gesture.label}`}
                      className={`h-11 w-11 rounded-xl object-cover transition-transform sm:h-14 sm:w-14 ${
                        isSelected ? 'scale-105' : 'group-hover:scale-105'
                      }`}
                    />
                    <span className="font-kids line-clamp-2 text-center text-[11px] font-extrabold leading-tight text-slate-800 sm:text-xs">
                      {gesture.label}
                    </span>
                  </button>
                );
              })}
            </nav>
          </>
        ) : childTab === 'progress' ? (
          <ChildProgressView
            childName={authUser.name}
            gestures={gestures}
            dailyGesture={dailyGesture}
            progress={progress}
            onPracticeMove={handlePracticeFromProgress}
          />
        ) : (
          <SharedExerciseView
            role="child"
            gestures={gestures}
            familyCode={authUser.familyCode}
            onPracticeSign={handlePracticeFromProgress}
          />
        )}
      </div>

      {/* Joyful welcome popup displayed on child login */}
      {showWelcomeModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-indigo-950/45 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowWelcomeModal(false)}
        >
          <div
            className="animate-pop-in relative w-full max-w-[400px] overflow-hidden rounded-[2rem] border-4 border-white bg-gradient-to-b from-[#F0F9FF] via-white to-[#F5F3FF] px-6 py-7 text-center shadow-[0_30px_70px_-20px_rgba(30,58,138,0.55)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-amber-300 via-yellow-300 to-orange-300 shadow-[0_8px_20px_-6px_rgba(245,158,11,0.55)]">
              <Star className="animate-wiggle-gentle h-9 w-9 fill-white text-white" aria-hidden="true" />
            </div>

            <h2 className="font-kids text-2xl font-extrabold text-indigo-950 sm:text-3xl">
              {sessionGreeting.title}، {authUser.name}!
            </h2>
            <p className="mt-2.5 rounded-2xl border border-indigo-100 bg-indigo-50/75 px-4 py-3 text-sm font-semibold leading-relaxed text-indigo-900 sm:text-base">
              {sessionGreeting.phrase}
            </p>
            <p className="mt-3 text-xs font-semibold text-slate-500">
              بعد كل محاولة صح، نزّل إيديك الاتنين واستريح ثانية قبل اللي بعدها.
            </p>

            <button
              type="button"
              onClick={() => setShowWelcomeModal(false)}
              className="font-kids mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-6 text-base font-bold text-white shadow-[0_5px_0_0_#15803D] transition-all hover:bg-emerald-400 active:translate-y-0.5"
            >
              <Sparkles className="h-5 w-5" aria-hidden="true" />
              يلا نبدأ
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
