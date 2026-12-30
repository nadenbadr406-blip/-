import {
  AnnotationDataset,
  GESTURE_ENGLISH,
  MatchResult,
  Point3D,
  PreparedGesture,
  RepState,
  TARGET_REPS,
} from '../types/gesture';

const HAND_DIM = 63; // 21 landmarks * 3 coords
const FRAME_DIM = 126; // 2 hands * 63
const RESAMPLE_LEN = 16;

// Tuned against the 5 uploaded two-hand gestures in gesto-labeller/annotations v1
const MATCH_THRESHOLD = 0.72;
const HOLD_DURATION_MS = 380;
const COOLDOWN_DURATION_MS = 750;
const REST_HOLD_MS = 450;

function isHandPresent(frame: readonly number[], offset: number): boolean {
  for (let i = offset; i < offset + HAND_DIM; i++) {
    if (frame[i] !== 0) return true;
  }
  return false;
}

/**
 * Matches gesto-labeller's exact normalization:
 * subtract wrist (landmark 0), then divide all 21 landmarks by max 3D Euclidean distance.
 */
export function normalizeSingleHand(landmarks: readonly Point3D[]): number[] {
  const out = new Array<number>(HAND_DIM).fill(0);
  if (landmarks.length < 21) return out;

  const wrist = landmarks[0];
  let maxDist = 0;

  for (let i = 0; i < 21; i++) {
    const dx = landmarks[i].x - wrist.x;
    const dy = landmarks[i].y - wrist.y;
    const dz = landmarks[i].z - wrist.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > maxDist) maxDist = dist;
    out[i * 3] = dx;
    out[i * 3 + 1] = dy;
    out[i * 3 + 2] = dz;
  }

  if (maxDist > 1e-6) {
    for (let i = 0; i < HAND_DIM; i++) {
      out[i] /= maxDist;
    }
  }
  return out;
}

function mirrorHandX(hand: readonly number[]): number[] {
  const out = new Array<number>(HAND_DIM);
  for (let i = 0; i < HAND_DIM; i += 3) {
    out[i] = -hand[i];
    out[i + 1] = hand[i + 1];
    out[i + 2] = hand[i + 2];
  }
  return out;
}

function packTwoHands(h0: readonly number[], h1: readonly number[]): number[] {
  const frame = new Array<number>(FRAME_DIM);
  for (let i = 0; i < HAND_DIM; i++) {
    frame[i] = h0[i];
    frame[HAND_DIM + i] = h1[i];
  }
  return frame;
}

function zeroHand(): number[] {
  return new Array<number>(HAND_DIM).fill(0);
}

/**
 * Generates slot/mirror candidate vectors so live detection works naturally
 * regardless of webcam mirroring or MediaPipe handedness swap.
 */
export function buildLiveCandidates(detectedHands: readonly (readonly Point3D[])[]): number[][] {
  if (detectedHands.length === 0) return [];

  const normHands = detectedHands.slice(0, 2).map(normalizeSingleHand);
  const z = zeroHand();

  if (normHands.length === 1) {
    const h = normHands[0];
    const hm = mirrorHandX(h);
    return [
      packTwoHands(h, z),
      packTwoHands(z, h),
      packTwoHands(hm, z),
      packTwoHands(z, hm),
    ];
  }

  const [a, b] = normHands;
  const am = mirrorHandX(a);
  const bm = mirrorHandX(b);
  return [
    packTwoHands(a, b),
    packTwoHands(b, a),
    packTwoHands(bm, am),
    packTwoHands(am, bm),
  ];
}

function computeMeanFrame(frames: readonly number[][]): number[] {
  const mean = new Array<number>(FRAME_DIM).fill(0);
  let c1 = 0;
  let c2 = 0;
  for (const frame of frames) {
    if (isHandPresent(frame, 0)) {
      c1++;
      for (let i = 0; i < HAND_DIM; i++) mean[i] += frame[i];
    }
    if (isHandPresent(frame, HAND_DIM)) {
      c2++;
      for (let i = HAND_DIM; i < FRAME_DIM; i++) mean[i] += frame[i];
    }
  }
  if (c1 > 0) {
    for (let i = 0; i < HAND_DIM; i++) mean[i] /= c1;
  }
  if (c2 > 0) {
    for (let i = HAND_DIM; i < FRAME_DIM; i++) mean[i] /= c2;
  }
  return mean;
}

function resampleSequence(frames: readonly number[][], targetLen: number): number[][] {
  if (frames.length === 0) return [];
  if (frames.length === 1) return Array.from({ length: targetLen }, () => frames[0]);
  const out: number[][] = [];
  for (let i = 0; i < targetLen; i++) {
    const pos = (i / (targetLen - 1)) * (frames.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.min(frames.length - 1, lo + 1);
    const t = pos - lo;
    const frame = new Array<number>(FRAME_DIM);
    for (let j = 0; j < FRAME_DIM; j++) {
      frame[j] = frames[lo][j] * (1 - t) + frames[hi][j] * t;
    }
    out.push(frame);
  }
  return out;
}

export function prepareGestures(dataset: AnnotationDataset): PreparedGesture[] {
  return dataset.annotations.map((ann) => {
    const validFrames = ann.data.filter(
      (f) => Array.isArray(f) && f.length === FRAME_DIM
    );
    let leftCount = 0;
    let rightCount = 0;
    for (const f of validFrames) {
      if (isHandPresent(f, 0)) leftCount++;
      if (isHandPresent(f, HAND_DIM)) rightCount++;
    }
    return {
      id: ann.id,
      label: ann.label,
      english: GESTURE_ENGLISH[ann.label] ?? ann.label,
      rawFrames: validFrames,
      resampled: resampleSequence(validFrames, RESAMPLE_LEN),
      meanFrame: computeMeanFrame(validFrames),
      hasLeft: leftCount >= validFrames.length * 0.25,
      hasRight: rightCount >= validFrames.length * 0.25,
    };
  });
}

function cosineSimilaritySlice(
  a: readonly number[],
  b: readonly number[],
  start: number,
  end: number
): number | null {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = start; i < end; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na < 1e-6 || nb < 1e-6) return null;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

function rmsDistanceSlice(
  a: readonly number[],
  b: readonly number[],
  start: number,
  end: number
): number {
  let sumSq = 0;
  for (let i = start; i < end; i++) {
    const d = a[i] - b[i];
    sumSq += d * d;
  }
  return Math.sqrt(sumSq / 21);
}

/**
 * Computes a blended similarity score in [0, 1] combining cosine alignment
 * and normalized RMS distance across active hands.
 */
function frameSimilarity(live: readonly number[], ref: readonly number[]): number {
  const refHas0 = isHandPresent(ref, 0);
  const refHas1 = isHandPresent(ref, HAND_DIM);
  const liveHas0 = isHandPresent(live, 0);
  const liveHas1 = isHandPresent(live, HAND_DIM);

  // If the reference expects two hands and only one is shown, strongly penalize
  const expectedHands = (refHas0 ? 1 : 0) + (refHas1 ? 1 : 0);
  const liveHands = (liveHas0 ? 1 : 0) + (liveHas1 ? 1 : 0);
  if (expectedHands === 0 || liveHands === 0) return 0;

  let total = 0;
  let count = 0;

  const scoreHand = (offset: number, refOn: boolean, liveOn: boolean) => {
    if (!refOn) return;
    count++;
    if (!liveOn) return; // contributes 0 when missing
    const cos = cosineSimilaritySlice(live, ref, offset, offset + HAND_DIM);
    if (cos === null) return;
    const cosScore = Math.max(0, (cos + 0.15) / 1.15);
    const rms = rmsDistanceSlice(live, ref, offset, offset + HAND_DIM);
    const distScore = Math.max(0, 1 - rms / 0.95);
    total += cosScore * 0.55 + distScore * 0.45;
  };

  scoreHand(0, refHas0, liveHas0);
  scoreHand(HAND_DIM, refHas1, liveHas1);

  return count > 0 ? total / count : 0;
}

function scoreGestureWithCandidate(
  candidate: readonly number[],
  gesture: PreparedGesture
): number {
  const meanScore = frameSimilarity(candidate, gesture.meanFrame);
  let bestFrame = meanScore;
  for (let i = 0; i < gesture.resampled.length; i += 2) {
    const s = frameSimilarity(candidate, gesture.resampled[i]);
    if (s > bestFrame) bestFrame = s;
  }
  return meanScore * 0.45 + bestFrame * 0.55;
}

export function evaluateLiveFrame(
  detectedHands: readonly (readonly Point3D[])[],
  target: PreparedGesture,
  allGestures: readonly PreparedGesture[]
): MatchResult {
  const handsDetected = Math.min(2, detectedHands.length);
  if (handsDetected === 0) {
    return {
      score: 0,
      isMatch: false,
      handsDetected: 0,
      closestLabel: null,
      closestScore: 0,
    };
  }

  const candidates = buildLiveCandidates(detectedHands);

  let targetScore = 0;
  let closestLabel: string | null = null;
  let closestScore = 0;

  for (const gesture of allGestures) {
    let bestForGesture = 0;
    for (const candidate of candidates) {
      const s = scoreGestureWithCandidate(candidate, gesture);
      if (s > bestForGesture) bestForGesture = s;
    }
    if (gesture.id === target.id) {
      targetScore = bestForGesture;
    }
    if (bestForGesture > closestScore) {
      closestScore = bestForGesture;
      closestLabel = gesture.label;
    }
  }

  // Require the target gesture to clear the threshold AND be within a small margin
  // of the top-scoring gesture (handles very close pairs like اسعاف / شرطة gracefully).
  const isCompetitive =
    closestLabel === target.label || closestScore - targetScore < 0.045;
  const isMatch = targetScore >= MATCH_THRESHOLD && isCompetitive;

  return {
    score: targetScore,
    isMatch,
    handsDetected,
    closestLabel,
    closestScore,
  };
}

export function createInitialRepState(goal: number = TARGET_REPS): RepState {
  return {
    count: 0,
    goal,
    phase: 'idle',
    holdProgress: 0,
    holdStartedAt: null,
    cooldownUntil: 0,
    needsRelease: false,
    restStartedAt: null,
    restProgress: 0,
    justCountedAt: null,
    completedAt: null,
  };
}

/**
 * Advances the rep state machine. Requires holding the matching pose briefly
 * to confirm a rep, then releasing/pausing before the next rep can count.
 */
export function advanceRepState(
  prev: RepState,
  match: MatchResult,
  now: number
): { state: RepState; didIncrement: boolean; didComplete: boolean } {
  if (prev.count >= prev.goal) {
    return {
      state: { ...prev, phase: 'completed', holdProgress: 0 },
      didIncrement: false,
      didComplete: false,
    };
  }

  if (prev.needsRelease) {
    const bothHandsResting = match.handsDetected === 0;
    const cooledDown = now >= prev.cooldownUntil;

    if (!bothHandsResting) {
      return {
        state: {
          ...prev,
          phase: 'cooldown',
          holdProgress: 0,
          restStartedAt: null,
          restProgress: 0,
        },
        didIncrement: false,
        didComplete: false,
      };
    }

    const restStarted = prev.restStartedAt ?? now;
    const restElapsed = now - restStarted;
    const restProgress = Math.min(1, restElapsed / REST_HOLD_MS);

    if (restProgress >= 1 && cooledDown) {
      return {
        state: {
          ...prev,
          phase: 'idle',
          needsRelease: false,
          holdStartedAt: null,
          holdProgress: 0,
          restStartedAt: null,
          restProgress: 0,
        },
        didIncrement: false,
        didComplete: false,
      };
    }

    return {
      state: {
        ...prev,
        phase: 'cooldown',
        holdProgress: 0,
        restStartedAt: restStarted,
        restProgress,
      },
      didIncrement: false,
      didComplete: false,
    };
  }

  if (match.handsDetected === 0) {
    return {
      state: {
        ...prev,
        phase: 'idle',
        holdStartedAt: null,
        holdProgress: 0,
        restStartedAt: null,
        restProgress: 0,
      },
      didIncrement: false,
      didComplete: false,
    };
  }

  if (match.isMatch) {
    const started = prev.holdStartedAt ?? now;
    const elapsed = now - started;
    const progress = Math.min(1, elapsed / HOLD_DURATION_MS);

    if (progress >= 1) {
      const nextCount = prev.count + 1;
      const done = nextCount >= prev.goal;
      return {
        state: {
          ...prev,
          count: nextCount,
          phase: done ? 'completed' : 'cooldown',
          holdStartedAt: null,
          holdProgress: 0,
          needsRelease: !done,
          cooldownUntil: now + COOLDOWN_DURATION_MS,
          restStartedAt: null,
          restProgress: 0,
          justCountedAt: now,
          completedAt: done ? now : null,
        },
        didIncrement: true,
        didComplete: done,
      };
    }

    return {
      state: {
        ...prev,
        phase: 'holding',
        holdStartedAt: started,
        holdProgress: progress,
      },
      didIncrement: false,
      didComplete: false,
    };
  }

  // Allow brief flicker forgiveness while holding
  if (prev.holdStartedAt !== null && match.score >= MATCH_THRESHOLD - 0.06) {
    const progress = Math.min(0.95, (now - prev.holdStartedAt) / HOLD_DURATION_MS);
    return {
      state: {
        ...prev,
        phase: 'holding',
        holdProgress: Math.max(0, progress - 0.02),
      },
      didIncrement: false,
      didComplete: false,
    };
  }

  return {
    state: {
      ...prev,
      phase: 'tracking',
      holdStartedAt: null,
      holdProgress: 0,
    },
    didIncrement: false,
    didComplete: false,
  };
}
