import { useCallback, useEffect, useRef, useState } from 'react';
import { FilesetResolver, HandLandmarker, PoseLandmarker } from '@mediapipe/tasks-vision';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  ChevronLeft,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import {
  FeedbackTemplate,
  getSignMeta,
  HAND_CONNECTIONS,
  MatchResult,
  PARAMETER_LABELS_AR,
  PARAMETER_ORDER,
  Point3D,
  PreparedGesture,
  RepState,
} from '../types/gesture';
import {
  advanceRepState,
  buildLiveCandidates,
  evaluateLiveFrame,
} from '../lib/gestureMatcher';
import {
  BodyAnchor,
  buildLiveFrameRecord,
  evaluateFourParameters,
  LiveFrameRecord,
} from '../lib/kinematicEvaluator';
import { speakArabicTemplate, stopSpeech } from '../lib/tts';
import { ReferenceAnimation } from './ReferenceAnimation';

const WASM_CDN_FALLBACK_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const HAND_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const POSE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

interface CameraWindowProps {
  targetGesture: PreparedGesture;
  allGestures: PreparedGesture[];
  templates: FeedbackTemplate[];
  repState: RepState;
  onRepStateChange: (
    updater: (prev: RepState) => {
      state: RepState;
      didIncrement: boolean;
      didComplete: boolean;
    }
  ) => void;
  onReset: () => void;
  onNextMove: () => void;
  onMatchUpdate: (match: MatchResult) => void;
  matchInfo: MatchResult;
  needsRepeat?: boolean;
  praiseBanner: { id: number; text: string } | null;
  soundEnabled: boolean;
  onToggleSound: () => void;
  variant?: 'child' | 'parent';
}

type CameraStatus = 'off' | 'starting' | 'active' | 'error';
type TrackerStatus = 'idle' | 'loading' | 'ready' | 'error';

function drawSkeletonOverlay(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  videoWidth: number,
  videoHeight: number,
  hands: readonly (readonly Point3D[])[],
  isMatching: boolean,
  isCompleted: boolean
) {
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  if (hands.length === 0 || videoWidth === 0 || videoHeight === 0) return;

  const scale = Math.max(canvasWidth / videoWidth, canvasHeight / videoHeight);
  const renderedWidth = videoWidth * scale;
  const renderedHeight = videoHeight * scale;
  const offsetX = (canvasWidth - renderedWidth) / 2;
  const offsetY = (canvasHeight - renderedHeight) / 2;

  const mapPoint = (pt: Point3D) => ({
    x: offsetX + (1 - pt.x) * renderedWidth,
    y: offsetY + pt.y * renderedHeight,
  });

  const strokeColor =
    isMatching || isCompleted
      ? 'rgba(52, 211, 153, 0.96)'
      : 'rgba(255, 255, 255, 0.72)';
  const jointColor = isMatching || isCompleted ? '#10B981' : '#FFFFFF';
  const tipColor = isMatching || isCompleted ? '#FDE047' : '#38BDF8';

  ctx.lineWidth = isMatching || isCompleted ? 3.2 : 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const hand of hands) {
    if (hand.length < 21) continue;
    ctx.strokeStyle = strokeColor;

    for (const [a, b] of HAND_CONNECTIONS) {
      const pa = mapPoint(hand[a]);
      const pb = mapPoint(hand[b]);
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    }

    for (let i = 0; i < 21; i++) {
      const p = mapPoint(hand[i]);
      const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      ctx.fillStyle = isTip ? tipColor : jointColor;
      ctx.beginPath();
      ctx.arc(p.x, p.y, isTip ? 5 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

async function openUserMediaStream(): Promise<MediaStream> {
  const attempts: MediaStreamConstraints[] = [
    {
      video: {
        facingMode: 'user',
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    },
    { video: { facingMode: 'user' }, audio: false },
    { video: true, audio: false },
  ];

  let lastError: unknown;
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (err) {
      lastError = err;
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        throw err;
      }
    }
  }
  throw lastError;
}

export function CameraWindow({
  targetGesture,
  allGestures,
  templates,
  repState,
  onRepStateChange,
  onReset,
  onNextMove,
  onMatchUpdate,
  matchInfo,
  needsRepeat = false,
  praiseBanner,
  soundEnabled,
  onToggleSound,
  variant = 'child',
}: CameraWindowProps) {
  const isParent = variant === 'parent';
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const poseRef = useRef<PoseLandmarker | null>(null);
  const lastBodyAnchorRef = useRef<BodyAnchor | null>(null);
  const poseFrameCounterRef = useRef<number>(0);
  const windowFramesRef = useRef<LiveFrameRecord[]>([]);
  const lastSpokenFeedbackRef = useRef<number>(0);
  const rafRef = useRef<number>(0);
  const lastVideoTimeRef = useRef<number>(-1);
  const lastTimestampRef = useRef<number>(0);
  const lastUiEmitRef = useRef<number>(0);
  const lastKinEvalRef = useRef<number>(0);
  const lastKinResultRef = useRef<MatchResult['kinematic']>(undefined);
  const mountedRef = useRef<boolean>(true);

  const [status, setStatus] = useState<CameraStatus>('off');
  const [trackerStatus, setTrackerStatus] = useState<TrackerStatus>('idle');
  const [poseActive, setPoseActive] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showSkeleton, setShowSkeleton] = useState<boolean>(true);
  const [showHintCard, setShowHintCard] = useState<boolean>(true);
  const [hintModalOpen, setHintModalOpen] = useState<boolean>(false);

  const targetRef = useRef(targetGesture);
  const allGesturesRef = useRef(allGestures);
  const templatesRef = useRef(templates);
  const soundEnabledRef = useRef(soundEnabled);
  const showSkeletonRef = useRef(showSkeleton);
  const repPhaseRef = useRef(repState.phase);
  const onRepStateChangeRef = useRef(onRepStateChange);
  const onMatchUpdateRef = useRef(onMatchUpdate);

  targetRef.current = targetGesture;
  allGesturesRef.current = allGestures;
  templatesRef.current = templates;
  soundEnabledRef.current = soundEnabled;
  showSkeletonRef.current = showSkeleton;
  repPhaseRef.current = repState.phase;
  onRepStateChangeRef.current = onRepStateChange;
  onMatchUpdateRef.current = onMatchUpdate;

  // Clear sliding window when target sign changes
  useEffect(() => {
    windowFramesRef.current = [];
    lastKinResultRef.current = undefined;
  }, [targetGesture.id]);

  const meta = getSignMeta(targetGesture.label);

  const stopCamera = useCallback(() => {
    stopSpeech();
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    windowFramesRef.current = [];
    lastKinResultRef.current = undefined;
    lastVideoTimeRef.current = -1;
    lastTimestampRef.current = 0;
    if (mountedRef.current) {
      setStatus('off');
    }
    onMatchUpdateRef.current({
      score: 0,
      isMatch: false,
      handsDetected: 0,
      closestLabel: null,
      closestScore: 0,
    });
  }, []);

  const ensureLandmarker = useCallback(async (): Promise<HandLandmarker> => {
    if (landmarkerRef.current) return landmarkerRef.current;

    const visionSets = [
      () => FilesetResolver.forVisionTasks(),
      () => FilesetResolver.forVisionTasks(WASM_CDN_FALLBACK_URL),
    ];

    let lastErr: unknown;
    for (const loadVision of visionSets) {
      try {
        const vision = await loadVision();
        for (const delegate of ['GPU', 'CPU'] as const) {
          try {
            const instance = await HandLandmarker.createFromOptions(vision, {
              baseOptions: {
                modelAssetPath: HAND_MODEL_URL,
                delegate,
              },
              runningMode: 'VIDEO',
              numHands: 2,
              minHandDetectionConfidence: 0.45,
              minHandPresenceConfidence: 0.45,
              minTrackingConfidence: 0.45,
            });
            if (!mountedRef.current) {
              instance.close();
              throw new Error('Unmounted');
            }
            landmarkerRef.current = instance;

            // Load lightweight PoseLandmarker asynchronously for real nose/shoulder anchors
            if (!poseRef.current) {
              PoseLandmarker.createFromOptions(vision, {
                baseOptions: {
                  modelAssetPath: POSE_MODEL_URL,
                  delegate: 'CPU',
                },
                runningMode: 'VIDEO',
                numPoses: 1,
                minPoseDetectionConfidence: 0.45,
              })
                .then((pose) => {
                  if (!mountedRef.current) {
                    pose.close();
                    return;
                  }
                  poseRef.current = pose;
                  setPoseActive(true);
                })
                .catch(() => {
                  // Gracefully remain on frame-chest fallback anchor if pose model unavailable
                });
            }

            return instance;
          } catch (delegateErr) {
            lastErr = delegateErr;
          }
        }
      } catch (visionErr) {
        lastErr = visionErr;
      }
    }
    throw lastErr;
  }, []);

  const runDetectionLoop = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
    }

    const tick = () => {
      if (!mountedRef.current || !streamRef.current) {
        rafRef.current = 0;
        return;
      }

      try {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        const container = containerRef.current;
        const landmarker = landmarkerRef.current;

        if (
          video &&
          canvas &&
          container &&
          landmarker &&
          video.readyState >= 2 &&
          video.videoWidth > 0 &&
          video.videoHeight > 0
        ) {
          const rect = container.getBoundingClientRect();
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const w = Math.max(1, Math.round(rect.width * dpr));
          const h = Math.max(1, Math.round(rect.height * dpr));
          if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
          }

          if (video.currentTime !== lastVideoTimeRef.current) {
            lastVideoTimeRef.current = video.currentTime;
            const rawNow = performance.now();
            const ts =
              rawNow > lastTimestampRef.current
                ? rawNow
                : lastTimestampRef.current + 1;
            lastTimestampRef.current = ts;

            // Sample body pose anchor every 4 frames when PoseLandmarker is loaded
            poseFrameCounterRef.current++;
            if (poseRef.current && poseFrameCounterRef.current % 4 === 0) {
              try {
                const poseRes = poseRef.current.detectForVideo(video, ts);
                const lm = poseRes.landmarks?.[0];
                if (lm && lm.length >= 13) {
                  lastBodyAnchorRef.current = {
                    nose: lm[0],
                    leftShoulder: lm[11],
                    rightShoulder: lm[12],
                  };
                }
              } catch {
                // Keep last valid anchor
              }
            }

            const result = landmarker.detectForVideo(video, ts);
            const hands: Point3D[][] = result.landmarks ?? [];

            const match = evaluateLiveFrame(
              hands,
              targetRef.current,
              allGesturesRef.current
            );

            // Track sliding frame buffer for 4-parameter DTW
            if (hands.length > 0) {
              const candidates = buildLiveCandidates(hands);
              const packed = candidates[0] ?? new Array<number>(126).fill(0);
              const record = buildLiveFrameRecord(
                hands,
                packed,
                lastBodyAnchorRef.current,
                ts
              );
              windowFramesRef.current.push(record);
              if (windowFramesRef.current.length > 22) {
                windowFramesRef.current.shift();
              }

              // Recompute 4-parameter DTW every ~140ms to keep 60fps smooth
              if (ts - lastKinEvalRef.current > 140) {
                lastKinEvalRef.current = ts;
                const kin = evaluateFourParameters(
                  windowFramesRef.current,
                  targetRef.current,
                  templatesRef.current,
                  packed,
                  match.score
                );
                lastKinResultRef.current = kin;

                // Speak gentle corrective Arabic template during active tracking if failing consistently
                if (
                  repPhaseRef.current === 'tracking' &&
                  kin.failedParameter &&
                  !match.isMatch &&
                  windowFramesRef.current.length >= 10 &&
                  ts - lastSpokenFeedbackRef.current > 5500
                ) {
                  lastSpokenFeedbackRef.current = ts;
                  speakArabicTemplate(kin.speechText, soundEnabledRef.current, {
                    cooldownMs: 5000,
                  });
                }
              }
            } else {
              windowFramesRef.current = [];
              lastKinResultRef.current = undefined;
            }

            const enrichedMatch: MatchResult = {
              ...match,
              kinematic: lastKinResultRef.current,
            };

            onRepStateChangeRef.current((prev) =>
              advanceRepState(prev, enrichedMatch, ts)
            );

            const ctx = canvas.getContext('2d');
            if (ctx) {
              if (showSkeletonRef.current) {
                drawSkeletonOverlay(
                  ctx,
                  canvas.width,
                  canvas.height,
                  video.videoWidth,
                  video.videoHeight,
                  hands,
                  match.isMatch,
                  repPhaseRef.current === 'completed'
                );
              } else {
                ctx.clearRect(0, 0, canvas.width, canvas.height);
              }
            }

            if (ts - lastUiEmitRef.current > 90) {
              lastUiEmitRef.current = ts;
              onMatchUpdateRef.current(enrichedMatch);
            }
          }
        }
      } catch {
        // Keep animation loop alive on transient frame errors
      } finally {
        if (mountedRef.current && streamRef.current) {
          rafRef.current = requestAnimationFrame(tick);
        }
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const initTracker = useCallback(async () => {
    if (landmarkerRef.current) {
      setTrackerStatus('ready');
      return;
    }
    setTrackerStatus('loading');
    try {
      await ensureLandmarker();
      if (mountedRef.current) {
        setTrackerStatus('ready');
      }
    } catch {
      if (mountedRef.current) {
        setTrackerStatus('error');
      }
    }
  }, [ensureLandmarker]);

  const startCamera = useCallback(async () => {
    setErrorMessage(null);
    setStatus('starting');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMessage('المتصفح ده مش بيدعم تشغيل الكاميرا.');
      setStatus('error');
      return;
    }

    try {
      const stream = await openUserMediaStream();
      if (!mountedRef.current) {
        for (const t of stream.getTracks()) t.stop();
        return;
      }

      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        try {
          await video.play();
        } catch {
          await new Promise<void>((resolve) => {
            const onReady = () => {
              video.removeEventListener('loadedmetadata', onReady);
              resolve();
            };
            video.addEventListener('loadedmetadata', onReady, { once: true });
            window.setTimeout(resolve, 1200);
          });
          video.play().catch(() => {});
        }
      }

      setStatus('active');
      runDetectionLoop();
      void initTracker();
    } catch (err) {
      stopCamera();
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setErrorMessage(
          'الكاميرا مقفولة من الإعدادات. اسمحلها تشتغل من المتصفح وجرّب تاني.'
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setErrorMessage('مش لاقيين كاميرا متوصّلة بالجهاز ده.');
      } else if (name === 'NotReadableError' || name === 'TrackStartError') {
        setErrorMessage('الكاميرا مستخدمة في برنامج تاني دلوقتي. اقفله وجرّب تاني.');
      } else {
        setErrorMessage(
          name
            ? `حصلت مشكلة وإحنا بنفتح الكاميرا (${name}). جرّب تاني.`
            : 'حصلت مشكلة وإحنا بنفتح الكاميرا. جرّب تاني.'
        );
      }
      setStatus('error');
    }
  }, [initTracker, runDetectionLoop, stopCamera]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopCamera();
      if (landmarkerRef.current) {
        landmarkerRef.current.close();
        landmarkerRef.current = null;
      }
      if (poseRef.current) {
        poseRef.current.close();
        poseRef.current = null;
      }
    };
  }, [stopCamera]);

  const isCompleted = repState.phase === 'completed';
  const isHolding = repState.phase === 'holding';
  const isCooldown = repState.phase === 'cooldown';
  const kin = matchInfo.kinematic;

  const getCueText = (): string => {
    if (trackerStatus === 'loading') return 'الكاميرا شغّالة — بنجهّز تتبع الإيد…';
    if (trackerStatus === 'error') return 'الكاميرا شغّالة بس تتبع الإيد ما اشتغلش';
    if (isCompleted) return `عملتها ${repState.goal} من ${repState.goal} صح!`;
    if (isCooldown) {
      if (matchInfo.handsDetected >= 2) {
        return `${repState.count} من ${repState.goal} — نزّل إيديك الاتنين واستريح ثانية`;
      }
      if (matchInfo.handsDetected === 1) {
        return `${repState.count} من ${repState.goal} — نزّل إيدك التانية كمان واستريح`;
      }
      return 'ممتاز! استريح لحظة وبعدين اعملها تاني';
    }
    if (isHolding) return 'اثبت كده…';
    if (matchInfo.handsDetected === 0) {
      return needsRepeat
        ? `عيد "${targetGesture.label}" على مهلك — بيّن إيديك الاتنين`
        : 'بيّن إيديك الاتنين قدام الكاميرا';
    }
    if (
      targetGesture.hasLeft &&
      targetGesture.hasRight &&
      matchInfo.handsDetected < 2
    ) {
      return 'دخل إيدك التانية كمان في الكاميرا';
    }
    if (kin?.failedParameter) {
      return kin.feedbackText;
    }
    return needsRepeat
      ? `بالراحة وقلّد إشارة "${targetGesture.label}"`
      : `قلّد إشارة "${targetGesture.label}" زي الأنيميشن`;
  };

  const frameBorderClass = isCompleted
    ? 'border-emerald-400 shadow-[0_0_0_4px_rgba(52,211,153,0.32),0_22px_50px_-16px_rgba(16,185,129,0.45)]'
    : isCooldown
      ? 'border-sky-300 shadow-[0_0_0_4px_rgba(125,211,252,0.35),0_22px_50px_-18px_rgba(14,165,233,0.38)]'
      : isHolding
        ? 'border-amber-300 shadow-[0_0_0_4px_rgba(253,224,71,0.35),0_22px_50px_-18px_rgba(245,158,11,0.35)]'
        : isParent
          ? 'border-white/16 shadow-[0_22px_52px_-18px_rgba(0,0,0,0.6)]'
          : 'border-white/95 shadow-[0_22px_52px_-18px_rgba(30,58,138,0.4)]';

  return (
    <div className="flex flex-col gap-3">
      <div
        ref={containerRef}
        className={`relative aspect-[4/3] w-full overflow-hidden rounded-[2rem] border-4 bg-[#182235] transition-[border-color,box-shadow] duration-300 sm:aspect-[16/10] ${frameBorderClass}`}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 z-0 h-full w-full -scale-x-100 object-cover transition-opacity duration-300 ${
            status === 'active' ? 'opacity-100' : 'opacity-0'
          }`}
        />

        <canvas
          ref={canvasRef}
          className={`pointer-events-none absolute inset-0 z-10 h-full w-full transition-opacity duration-200 ${
            status === 'active' && showSkeleton ? 'opacity-100' : 'opacity-0'
          }`}
          aria-hidden="true"
        />

        {status === 'active' && (
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-36 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-transparent"
            aria-hidden="true"
          />
        )}

        {praiseBanner && !isCompleted && (
          <div
            key={praiseBanner.id}
            className="animate-joy-rise pointer-events-none absolute top-[22%] left-1/2 z-30 flex items-center gap-2 whitespace-nowrap rounded-full border-2 border-amber-300 bg-white/95 px-5 py-2 shadow-xl"
          >
            <Star className="h-5 w-5 fill-amber-400 text-amber-400" aria-hidden="true" />
            <span className="font-kids text-lg font-extrabold text-slate-900">
              {praiseBanner.text}
            </span>
            <Sparkles className="h-5 w-5 text-emerald-500" aria-hidden="true" />
          </div>
        )}

        {status === 'active' && showHintCard && (
          <button
            type="button"
            onClick={() => setHintModalOpen(true)}
            className="group absolute top-3.5 right-3.5 z-20 flex flex-col overflow-hidden rounded-2xl border-2 border-white bg-[#FFFDF8]/95 text-right shadow-lg transition-transform hover:scale-[1.03] active:scale-[0.98]"
            aria-label={`افتح أنيميشن وتلميح إشارة ${targetGesture.label}`}
          >
            <img
              src={meta.hintImage}
              alt={`تلميح إشارة ${targetGesture.label}`}
              className="h-20 w-20 object-cover sm:h-24 sm:w-24"
            />
            <div className="flex items-center justify-between gap-1 bg-white px-2 py-1">
              <span className="font-kids text-[10px] font-bold text-slate-700">
                الأنيميشن
              </span>
              <Play className="h-3 w-3 text-emerald-600" aria-hidden="true" />
            </div>
          </button>
        )}

        {status === 'active' && isCooldown && !praiseBanner && (
          <div className="pointer-events-none absolute inset-x-0 top-3.5 z-20 flex justify-end px-3.5 sm:top-4 sm:justify-center">
            <div className="animate-pop-in flex max-w-[calc(100%-6.5rem)] items-center gap-2 rounded-full border-2 border-sky-200 bg-white/95 px-3.5 py-1.5 shadow-lg sm:max-w-none sm:px-4">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-sky-400" aria-hidden="true" />
              <span className="font-kids text-xs font-extrabold text-sky-800 sm:text-sm">
                {matchInfo.handsDetected > 0
                  ? 'نزّل إيديك الاتنين عشان نعد المحاولة الجاية'
                  : 'ممتاز! استريح لحظة…'}
              </span>
            </div>
          </div>
        )}

        {status === 'active' && !isCompleted && (
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-1.5 bg-white/20"
            aria-hidden="true"
          >
            <div
              className={`h-full transition-[width] duration-75 ease-out ${
                isCooldown
                  ? 'bg-gradient-to-l from-sky-300 via-cyan-300 to-indigo-300'
                  : 'bg-gradient-to-l from-amber-300 via-emerald-400 to-sky-400'
              }`}
              style={{
                width: `${Math.round(
                  (isCooldown ? repState.restProgress : repState.holdProgress) * 100
                )}%`,
              }}
            />
          </div>
        )}

        {status === 'active' && (
          <div className="absolute inset-x-0 bottom-0 z-20 flex flex-wrap items-end justify-between gap-3 px-4 pb-4">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                {trackerStatus === 'loading' && (
                  <Loader2
                    className="h-4 w-4 shrink-0 animate-spin text-amber-300"
                    aria-hidden="true"
                  />
                )}
                <p
                  className={`font-kids line-clamp-2 text-sm font-bold leading-snug transition-colors sm:text-base ${
                    isCompleted || isHolding || isCooldown
                      ? 'text-amber-300'
                      : trackerStatus === 'error'
                        ? 'text-rose-300'
                        : kin?.failedParameter
                          ? 'text-amber-200'
                          : 'text-white'
                  }`}
                  role="status"
                  aria-live="polite"
                >
                  {getCueText()}
                </p>
                {trackerStatus === 'error' && (
                  <button
                    type="button"
                    onClick={() => void initTracker()}
                    className="font-kids inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-lg bg-white/20 px-2.5 text-xs font-bold text-white hover:bg-white/30"
                  >
                    حاول تاني
                  </button>
                )}
              </div>

              {!isCompleted && trackerStatus === 'ready' && matchInfo.handsDetected > 0 && (
                <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                  <div className="h-2 w-24 overflow-hidden rounded-full bg-white/20">
                    <div
                      className={`h-full rounded-full transition-[width,background-color] duration-100 ${
                        matchInfo.isMatch ? 'bg-emerald-400' : 'bg-amber-300'
                      }`}
                      style={{
                        width: `${Math.min(100, Math.round(matchInfo.score * 100))}%`,
                      }}
                    />
                  </div>
                  <span className="text-xs font-semibold tabular-nums text-white/95">
                    {Math.round(matchInfo.score * 100)}%
                  </span>
                  {poseActive && (
                    <span className="text-[11px] font-medium text-emerald-200">
                      مرجع جسم مفعّل
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {kin?.speechText && (
                <button
                  type="button"
                  onClick={() =>
                    speakArabicTemplate(kin.speechText, true, { force: true })
                  }
                  className="inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border-2 border-amber-300/60 bg-amber-500/25 px-2.5 text-xs font-bold text-amber-100 backdrop-blur-md hover:bg-amber-500/35"
                  title="اقرأ التغذية الراجعة بالصوت"
                >
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">اسمع</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowHintCard((v) => !v)}
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border-2 px-2.5 text-xs font-bold backdrop-blur-md transition-colors ${
                  showHintCard
                    ? 'border-amber-300/80 bg-amber-400/25 text-amber-100'
                    : 'border-white/20 bg-slate-900/60 text-white/85 hover:bg-slate-900/80'
                }`}
                aria-pressed={showHintCard}
              >
                <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">الصورة</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSkeleton((v) => !v)}
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border-2 px-2.5 text-xs font-bold backdrop-blur-md transition-colors ${
                  showSkeleton
                    ? 'border-emerald-300/70 bg-emerald-500/25 text-emerald-100'
                    : 'border-white/20 bg-slate-900/60 text-white/85 hover:bg-slate-900/80'
                }`}
                aria-pressed={showSkeleton}
              >
                {showSkeleton ? (
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">الخطوط</span>
              </button>

              <button
                type="button"
                onClick={onToggleSound}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-white/20 bg-slate-900/60 text-white/90 backdrop-blur-md transition-colors hover:bg-slate-900/80"
                aria-label={soundEnabled ? 'اكتم الصوت' : 'شغّل الصوت'}
                aria-pressed={soundEnabled}
              >
                {soundEnabled ? (
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <VolumeX className="h-4 w-4" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border-2 border-white/20 bg-slate-900/60 px-2.5 text-xs font-bold text-white/85 backdrop-blur-md transition-colors hover:bg-rose-500/40"
                aria-label="اقفل الكاميرا"
              >
                <CameraOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">إيقاف</span>
              </button>
            </div>
          </div>
        )}

        {status === 'active' && isCompleted && (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-slate-950/25 p-4 backdrop-blur-[2px]">
            <div className="animate-pop-in pointer-events-auto flex flex-col items-center rounded-3xl border-4 border-amber-300 bg-[#FFFDF8] px-7 py-6 text-center shadow-2xl">
              <div className="mb-2 flex items-center gap-1.5">
                <Star className="animate-wiggle-gentle h-6 w-6 fill-amber-400 text-amber-400" aria-hidden="true" />
                <Trophy className="animate-bounce-soft h-10 w-10 text-amber-500" aria-hidden="true" />
                <Star className="animate-wiggle-gentle h-6 w-6 fill-amber-400 text-amber-400" aria-hidden="true" />
              </div>

              <h3 className="font-kids text-2xl font-extrabold text-slate-900">
                ألف مبروك!
              </h3>
              <p className="mt-1 text-sm font-semibold text-emerald-700">
                عملت إشارة &quot;{targetGesture.label}&quot; ٣ مرّات صح!
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={onReset}
                  className="font-kids inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl border-2 border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  العبها تاني
                </button>
                <button
                  type="button"
                  onClick={onNextMove}
                  className="font-kids inline-flex h-10 shrink-0 items-center gap-1 whitespace-nowrap rounded-2xl bg-emerald-500 px-5 text-sm font-bold text-white shadow-[0_4px_0_0_#059669] transition-all hover:bg-emerald-400 active:translate-y-0.5"
                >
                  الإشارة اللي بعدها
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        )}

        {status !== 'active' && (
          <div
            className={`absolute inset-0 z-20 flex flex-col items-center justify-center px-6 text-center ${
              isParent
                ? 'bg-gradient-to-br from-[#0F172A] via-[#0C1222] to-[#0A192F] text-slate-100'
                : 'bg-gradient-to-br from-[#F0F9FF] via-[#F5F3FF] to-[#ECFDF5] text-slate-900'
            }`}
          >
            <button
              type="button"
              onClick={() => setHintModalOpen(true)}
              className="group relative mb-4 overflow-hidden rounded-3xl border-4 border-white shadow-lg transition-transform hover:scale-105"
              aria-label={`شوف أنيميشن وتلميح إشارة ${targetGesture.label}`}
            >
              <img
                src={meta.hintImage}
                alt={`صورة تلميح إشارة ${targetGesture.label}`}
                className="h-24 w-24 object-cover sm:h-28 sm:w-28"
              />
              {status === 'starting' && (
                <div className="absolute inset-0 flex items-center justify-center bg-white/75">
                  <Loader2 className="h-8 w-8 animate-spin text-emerald-500" aria-hidden="true" />
                </div>
              )}
            </button>

            <h2
              className={`font-kids text-xl font-extrabold tracking-tight sm:text-2xl ${
                isParent ? 'text-white' : 'text-slate-900'
              }`}
            >
              {status === 'starting'
                ? 'ثواني والكاميرا تشتغل…'
                : `يلا نجرب إشارة "${targetGesture.label}"!`}
            </h2>
            <p
              className={`mt-1.5 max-w-[40ch] text-sm font-medium leading-relaxed ${
                isParent ? 'text-slate-300' : 'text-slate-600'
              }`}
            >
              {status === 'error' && errorMessage
                ? errorMessage
                : status === 'starting'
                  ? 'اسمح للمتصفح يفتح الكاميرا لو طلعلك طلب.'
                  : meta.shortTip}
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={startCamera}
                disabled={status === 'starting'}
                className="font-kids inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-2xl bg-emerald-500 px-6 text-base font-bold text-white shadow-[0_5px_0_0_#059669] transition-all hover:bg-emerald-400 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Camera className="h-5 w-5" aria-hidden="true" />
                {status === 'starting'
                  ? 'بنفتح…'
                  : status === 'error'
                    ? 'جرّب تاني'
                    : 'شغّل الكاميرا'}
              </button>

              <button
                type="button"
                onClick={() => setHintModalOpen(true)}
                className={`font-kids inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl border-2 px-4 text-sm font-bold transition-colors ${
                  isParent
                    ? 'border-white/20 bg-white/10 text-white hover:bg-white/15'
                    : 'border-amber-200 bg-white text-amber-700 hover:bg-amber-50'
                }`}
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                شوف الأنيميشن المرجعي
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Live 4-Parameter DTW Breakdown Panel (Always visible when camera active or evaluated) */}
      {status === 'active' && (
        <div
          className={`rounded-2xl border-2 p-3 backdrop-blur-md transition-colors ${
            isParent
              ? 'border-white/12 bg-[#0C0F17]/88 text-slate-100'
              : 'border-white/95 bg-white/94 text-slate-800 shadow-sm'
          }`}
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="font-kids text-xs font-extrabold">
              تقييم المعاملات الأربعة (DTW لكل معامل منفصل)
            </p>
            {kin && (
              <span
                className={`text-[11px] font-semibold tabular-nums ${
                  isParent ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                مقارنة DTW القياسي: {Math.round(kin.dtwBaselineScore * 100)}%
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {PARAMETER_ORDER.map((param) => {
              const p = kin?.[param];
              const pct = p ? Math.round(p.score * 100) : 0;
              const passed = p?.passed ?? false;
              const isPrimaryFail = kin?.failedParameter === param;

              return (
                <div
                  key={param}
                  className={`rounded-xl border px-3 py-2 transition-colors ${
                    !p
                      ? isParent
                        ? 'border-white/10 bg-white/[0.03]'
                        : 'border-slate-100 bg-slate-50'
                      : passed
                        ? isParent
                          ? 'border-emerald-500/35 bg-emerald-500/10'
                          : 'border-emerald-200 bg-emerald-50/90'
                        : isPrimaryFail
                          ? isParent
                            ? 'border-amber-400/60 bg-amber-500/15'
                            : 'border-amber-400 bg-amber-50'
                          : isParent
                            ? 'border-rose-400/30 bg-rose-500/10'
                            : 'border-rose-200 bg-rose-50/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-kids text-xs font-bold">
                      {PARAMETER_LABELS_AR[param]}
                    </span>
                    {p &&
                      (passed ? (
                        <CheckCircle2
                          className="h-3.5 w-3.5 shrink-0 text-emerald-500"
                          aria-hidden="true"
                        />
                      ) : (
                        <XCircle
                          className="h-3.5 w-3.5 shrink-0 text-amber-500"
                          aria-hidden="true"
                        />
                      ))}
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span
                      className={`truncate text-[11px] font-medium ${
                        !p
                          ? isParent
                            ? 'text-slate-400'
                            : 'text-slate-400'
                          : passed
                            ? isParent
                              ? 'text-emerald-300'
                              : 'text-emerald-700'
                            : isParent
                              ? 'text-amber-200'
                              : 'text-amber-800'
                      }`}
                    >
                      {p ? p.detailAr : 'بيّن إيديك'}
                    </span>
                    <span className="shrink-0 text-[11px] font-bold tabular-nums opacity-80">
                      {p ? `${pct}%` : '—'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {kin && (
            <div
              className={`mt-2.5 flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-xs font-semibold ${
                kin.failedParameter
                  ? isParent
                    ? 'bg-amber-500/15 text-amber-200'
                    : 'bg-amber-50 text-amber-900'
                  : isParent
                    ? 'bg-emerald-500/15 text-emerald-200'
                    : 'bg-emerald-50 text-emerald-800'
              }`}
            >
              <span className="leading-snug">{kin.feedbackText}</span>
              <button
                type="button"
                onClick={() =>
                  speakArabicTemplate(kin.speechText, true, { force: true })
                }
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-white/20 px-2 text-[11px] font-bold hover:bg-white/30"
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                اقرأها
              </button>
            </div>
          )}
        </div>
      )}

      {/* Enlarged Hint Modal with unified SVG icon + REAL recorded Landmark Animation */}
      {hintModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`تلميح وأنيميشن إشارة ${targetGesture.label}`}
          onClick={() => setHintModalOpen(false)}
        >
          <div
            className="animate-pop-in relative w-full max-w-[540px] overflow-hidden rounded-3xl border-4 border-white bg-[#FFFDF8] p-5 text-center text-slate-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setHintModalOpen(false)}
              className="absolute top-3.5 left-3.5 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600 transition-colors hover:bg-slate-200"
              aria-label="اقفل التلميح"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>

            <h3 className="font-kids text-2xl font-extrabold text-slate-900">
              إشارة &quot;{targetGesture.label}&quot;
            </h3>
            <p className="mt-1 text-sm font-medium text-slate-600">
              {meta.shortTip}
            </p>

            <div className="mt-4 grid grid-cols-1 items-start gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <div className="overflow-hidden rounded-2xl border-2 border-amber-100 bg-white shadow-sm">
                  <img
                    src={meta.hintImage}
                    alt={`تلميح بالصورة لإشارة ${targetGesture.label}`}
                    className="aspect-square w-full object-cover"
                  />
                </div>
                <p className="text-[11px] font-semibold text-slate-500">
                  الوضع الأساسي لليد
                </p>
              </div>
              <div className="space-y-2">
                <ReferenceAnimation gesture={targetGesture} compact />
                <p className="text-[11px] font-semibold text-slate-500">
                  أنيميشن الحركة المسجّلة فعلياً
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setHintModalOpen(false)}
              className="font-kids mt-5 inline-flex h-11 w-full items-center justify-center rounded-2xl bg-emerald-500 text-base font-bold text-white shadow-[0_4px_0_0_#059669] transition-all hover:bg-emerald-400"
            >
              فهمت! يلا نعملها
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
