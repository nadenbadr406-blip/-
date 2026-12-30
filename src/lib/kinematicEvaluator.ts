import {
  FeedbackTemplate,
  KinematicEvaluation,
  PARAMETER_ORDER,
  ParameterBreakdown,
  ParameterKey,
  Point3D,
  PreparedGesture,
} from '../types/gesture';

/**
 * Per-parameter linguistic feature extraction + Sakoe-Chiba banded DTW evaluator.
 *
 * Extracts 4 independent parameters from MediaPipe landmarks:
 *   1. shape       — 10 finger-curl joint angles per hand (from normalized 21 hand landmarks)
 *   2. orientation — 3D palm normal vector cross(indexMCP - wrist, pinkyMCP - wrist)
 *   3. location    — wrist position relative to nose/shoulders (Pose landmarks when available,
 *                    fallback to frame chest anchor otherwise)
 *   4. motion      — temporal trajectory & displacement deltas across a sliding window
 *
 * Also computes whole-frame flat DTW (baseline) so the app can genuinely compare
 * per-parameter evaluation against the naive baseline.
 */

const HAND_DIM = 63;

export interface BodyAnchor {
  nose: Point3D;
  leftShoulder: Point3D;
  rightShoulder: Point3D;
}

export interface LiveFrameRecord {
  packedHands: number[]; // 126-dim wrist-normalized
  rawWrists: Array<Point3D | null>; // normalized image/body coords [slot0, slot1]
  curls: number[]; // 16-dim (8 per hand) finger curl angles in [0, 1]
  palmNormals: Point3D[]; // 2 unit palm normals
  usedPoseAnchor: boolean;
  timestamp: number;
}

export interface BenchmarkMetrics {
  totalTests: number;
  positiveTests: number;
  negativeTests: number;
  baseline: {
    tp: number;
    fp: number;
    tn: number;
    fn: number;
    precision: number;
    recall: number;
    falsePositiveRate: number;
  };
  fourParam: {
    tp: number;
    fp: number;
    tn: number;
    fn: number;
    precision: number;
    recall: number;
    falsePositiveRate: number;
  };
  perParamRecall: Record<ParameterKey, { caught: number; total: number; rate: number }>;
  evaluatedSigns: number;
}

const DEFAULT_THRESHOLDS: Record<ParameterKey, number> = {
  location: 0.62,
  orientation: 0.66,
  shape: 0.68,
  motion: 0.56,
};

function isHandPresent(frame: readonly number[], offset: number): boolean {
  for (let i = offset; i < offset + HAND_DIM; i++) {
    if (frame[i] !== 0) return true;
  }
  return false;
}

function getPt(frame: readonly number[], offset: number, idx: number): Point3D {
  const b = offset + idx * 3;
  return { x: frame[b] ?? 0, y: frame[b + 1] ?? 0, z: frame[b + 2] ?? 0 };
}

function sub(a: Point3D, b: Point3D): Point3D {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function cross(a: Point3D, b: Point3D): Point3D {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function normVec(v: Point3D): Point3D {
  const len = Math.hypot(v.x, v.y, v.z);
  if (len < 1e-6) return { x: 0, y: 0, z: 0 };
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function dot(a: Point3D, b: Point3D): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function jointBendScore(a: Point3D, b: Point3D, c: Point3D): number {
  const v1 = normVec(sub(a, b));
  const v2 = normVec(sub(c, b));
  const cos = Math.max(-1, Math.min(1, dot(v1, v2)));
  // cos = -1 => straight (0 curl), cos = +1 => fully bent (1 curl)
  return (cos + 1) * 0.5;
}

/**
 * Extracts 8 finger-curl angles per hand (4 fingers × 2 angles or 5 fingers + 3 spreads).
 * Returns values normalized in [0, 1].
 */
export function extractHandCurlsFromFrame(frame: readonly number[], offset: number): number[] {
  if (!isHandPresent(frame, offset)) return [0, 0, 0, 0, 0, 0, 0, 0];
  const wrist = getPt(frame, offset, 0);
  // Thumb, index, middle, ring, pinky flexion + 3 finger tip spread ratios
  const thumbCurl = jointBendScore(getPt(frame, offset, 1), getPt(frame, offset, 2), getPt(frame, offset, 4));
  const indexCurl = jointBendScore(getPt(frame, offset, 5), getPt(frame, offset, 6), getPt(frame, offset, 8));
  const middleCurl = jointBendScore(getPt(frame, offset, 9), getPt(frame, offset, 10), getPt(frame, offset, 12));
  const ringCurl = jointBendScore(getPt(frame, offset, 13), getPt(frame, offset, 14), getPt(frame, offset, 16));
  const pinkyCurl = jointBendScore(getPt(frame, offset, 17), getPt(frame, offset, 18), getPt(frame, offset, 20));
  const idxMidSpread = Math.min(1, Math.hypot(
    getPt(frame, offset, 8).x - getPt(frame, offset, 12).x,
    getPt(frame, offset, 8).y - getPt(frame, offset, 12).y
  ) * 1.4);
  const midRingSpread = Math.min(1, Math.hypot(
    getPt(frame, offset, 12).x - getPt(frame, offset, 16).x,
    getPt(frame, offset, 12).y - getPt(frame, offset, 16).y
  ) * 1.4);
  const indexExt = Math.min(1, Math.hypot(
    getPt(frame, offset, 8).x - wrist.x,
    getPt(frame, offset, 8).y - wrist.y
  ));
  return [thumbCurl, indexCurl, middleCurl, ringCurl, pinkyCurl, idxMidSpread, midRingSpread, indexExt];
}

export function extractPalmNormalFromFrame(frame: readonly number[], offset: number): Point3D {
  if (!isHandPresent(frame, offset)) return { x: 0, y: 0, z: 0 };
  const wrist = getPt(frame, offset, 0);
  const indexMcp = getPt(frame, offset, 5);
  const pinkyMcp = getPt(frame, offset, 17);
  return normVec(cross(sub(indexMcp, wrist), sub(pinkyMcp, wrist)));
}

/**
 * Estimates wrist-relative orientation/location signature from a raw normalized frame.
 * Since `gesto-labeller` frames subtract the wrist, we pair finger-direction centroid
 * (always present in the recording) with live Pose-anchored wrist coordinates when available.
 */
function extractRelativeVectorFromFrame(frame: readonly number[], offset: number): Point3D {
  if (!isHandPresent(frame, offset)) return { x: 0, y: 0, z: 0 };
  // Average of finger MCPs + wrist axis proxies vertical/horizontal posture direction
  const mcp = getPt(frame, offset, 9);
  const tip = getPt(frame, offset, 12);
  return normVec({
    x: mcp.x * 0.6 + tip.x * 0.4,
    y: mcp.y * 0.6 + tip.y * 0.4,
    z: mcp.z * 0.6 + tip.z * 0.4,
  });
}

function extractFrameSignature(frame: readonly number[]) {
  return {
    curls: [
      ...extractHandCurlsFromFrame(frame, 0),
      ...extractHandCurlsFromFrame(frame, HAND_DIM),
    ],
    normals: [
      extractPalmNormalFromFrame(frame, 0),
      extractPalmNormalFromFrame(frame, HAND_DIM),
    ],
    relVec: [
      extractRelativeVectorFromFrame(frame, 0),
      extractRelativeVectorFromFrame(frame, HAND_DIM),
    ],
  };
}

/**
 * Sakoe-Chiba banded Dynamic Time Warping (DTW) returning average frame cost.
 */
export function computeDTWDistance(
  seqA: readonly (readonly number[])[],
  seqB: readonly (readonly number[])[],
  bandRatio = 0.35
): number {
  const n = seqA.length;
  const m = seqB.length;
  if (n === 0 || m === 0) return 2;

  const band = Math.max(2, Math.floor(Math.max(n, m) * bandRatio));
  const INF = 1e9;
  const prev = new Float64Array(m + 1).fill(INF);
  const curr = new Float64Array(m + 1).fill(INF);
  prev[0] = 0;

  for (let i = 1; i <= n; i++) {
    curr.fill(INF);
    const center = Math.round((i * m) / n);
    const start = Math.max(1, center - band);
    const end = Math.min(m, center + band);
    const a = seqA[i - 1];
    for (let j = start; j <= end; j++) {
      const b = seqB[j - 1];
      let sumSq = 0;
      const len = Math.min(a.length, b.length);
      for (let k = 0; k < len; k++) {
        const d = a[k] - b[k];
        sumSq += d * d;
      }
      const dist = len > 0 ? Math.sqrt(sumSq / len) : 1;
      const bestPrev = Math.min(prev[j], curr[j - 1], prev[j - 1]);
      curr[j] = dist + bestPrev;
    }
    prev.set(curr);
  }

  return prev[m] / Math.max(n, m);
}

function dtwCostToScore(cost: number, scale: number): number {
  return Math.max(0, Math.min(1, 1 - cost / scale));
}

function describeOrientationMismatch(
  liveNormal: Point3D,
  refNormal: Point3D
): { mismatchKey: string; detailAr: string } {
  const dy = liveNormal.y - refNormal.y;
  const dz = liveNormal.z - refNormal.z;

  // In image coords, negative y points upward
  if (dy < -0.45) {
    return {
      mismatchKey: 'facing_up',
      detailAr: 'اتجاه الكف لفوق، والمفروض لبرا قدّامك.',
    };
  }
  if (dy > 0.45) {
    return {
      mismatchKey: 'facing_down',
      detailAr: 'اتجاه الكف لتحت، والمفروض لفوق أو لبرا.',
    };
  }
  if (dz > 0.45) {
    return {
      mismatchKey: 'facing_in',
      detailAr: 'اتجاه الكف لجوه ناحيتك، والمفروض لبرا.',
    };
  }
  if (dz < -0.45) {
    return {
      mismatchKey: 'facing_out',
      detailAr: 'اتجاه الكف لبرا زيادة — لف كفك شوية.',
    };
  }
  return {
    mismatchKey: 'mismatch',
    detailAr: 'ظبّط اتجاه كف إيدك زي الصورة.',
  };
}

function resolveTemplate(
  templates: readonly FeedbackTemplate[],
  parameter: ParameterKey | 'ok',
  mismatchKey: string,
  fallbackText: string
): { text: string; speech: string } {
  const exact = templates.find(
    (t) => t.parameter === parameter && t.mismatchKey === mismatchKey
  );
  if (exact) return { text: exact.textAr, speech: exact.speechAr };
  const general = templates.find(
    (t) => t.parameter === parameter && t.mismatchKey === 'mismatch'
  );
  if (general) return { text: general.textAr, speech: general.speechAr };
  return { text: fallbackText, speech: fallbackText };
}

export function buildLiveFrameRecord(
  detectedHands: readonly (readonly Point3D[])[],
  packedHands: number[],
  bodyAnchor: BodyAnchor | null,
  timestamp: number
): LiveFrameRecord {
  const rawWrists: Array<Point3D | null> = [null, null];
  for (let i = 0; i < Math.min(2, detectedHands.length); i++) {
    const wrist = detectedHands[i][0];
    if (!wrist) continue;
    if (bodyAnchor) {
      const midShoulder = {
        x: (bodyAnchor.leftShoulder.x + bodyAnchor.rightShoulder.x) * 0.5,
        y: (bodyAnchor.leftShoulder.y + bodyAnchor.rightShoulder.y) * 0.5,
        z: (bodyAnchor.leftShoulder.z + bodyAnchor.rightShoulder.z) * 0.5,
      };
      const shoulderWidth = Math.max(
        0.12,
        Math.hypot(
          bodyAnchor.leftShoulder.x - bodyAnchor.rightShoulder.x,
          bodyAnchor.leftShoulder.y - bodyAnchor.rightShoulder.y
        )
      );
      rawWrists[i] = {
        x: (wrist.x - midShoulder.x) / shoulderWidth,
        y: (wrist.y - midShoulder.y) / shoulderWidth,
        z: (wrist.z - midShoulder.z) / shoulderWidth,
      };
    } else {
      // Fallback normalized chest anchor in webcam frame
      rawWrists[i] = {
        x: (wrist.x - 0.5) * 2,
        y: (wrist.y - 0.62) * 2,
        z: wrist.z * 2,
      };
    }
  }

  return {
    packedHands,
    rawWrists,
    curls: [
      ...extractHandCurlsFromFrame(packedHands, 0),
      ...extractHandCurlsFromFrame(packedHands, HAND_DIM),
    ],
    palmNormals: [
      extractPalmNormalFromFrame(packedHands, 0),
      extractPalmNormalFromFrame(packedHands, HAND_DIM),
    ],
    usedPoseAnchor: Boolean(bodyAnchor),
    timestamp,
  };
}

function velocitySequence(seq: readonly (readonly number[])[]): number[][] {
  if (seq.length < 2) return [[0, 0, 0]];
  const out: number[][] = [];
  for (let i = 1; i < seq.length; i++) {
    const a = seq[i - 1];
    const b = seq[i];
    const row = new Array<number>(a.length);
    for (let k = 0; k < a.length; k++) row[k] = b[k] - a[k];
    out.push(row);
  }
  return out;
}

/**
 * Evaluates a live sliding window against the target gesture across all 4 parameters
 * using independent Sakoe-Chiba DTW, plus the flat whole-frame DTW baseline.
 */
export function evaluateFourParameters(
  windowFrames: readonly LiveFrameRecord[],
  target: PreparedGesture,
  templates: readonly FeedbackTemplate[],
  bestLivePacked: readonly number[],
  overallFallbackScore: number
): KinematicEvaluation {
  const refSeq = target.resampled;
  const refSigs = refSeq.map(extractFrameSignature);
  const liveSeq =
    windowFrames.length > 0
      ? windowFrames.slice(-16)
      : [
          {
            packedHands: [...bestLivePacked],
            rawWrists: [null, null],
            curls: [
              ...extractHandCurlsFromFrame(bestLivePacked, 0),
              ...extractHandCurlsFromFrame(bestLivePacked, HAND_DIM),
            ],
            palmNormals: [
              extractPalmNormalFromFrame(bestLivePacked, 0),
              extractPalmNormalFromFrame(bestLivePacked, HAND_DIM),
            ],
            usedPoseAnchor: false,
            timestamp: Date.now(),
          },
        ];

  const liveActive = liveSeq[liveSeq.length - 1];
  const refMid = refSigs[Math.floor(refSigs.length / 2)] ?? refSigs[0];

  // 1) SHAPE — finger-curl angle sequence DTW
  const liveShapeSeq = liveSeq.map((f) => f.curls);
  const refShapeSeq = refSigs.map((s) => s.curls);
  const shapeCost = computeDTWDistance(liveShapeSeq, refShapeSeq);
  const shapeScore = dtwCostToScore(shapeCost, 0.55);

  // Average curl diff tells us too_curled vs too_open
  let liveCurlMean = 0;
  let refCurlMean = 0;
  for (let i = 0; i < 5; i++) {
    liveCurlMean += liveActive.curls[i];
    refCurlMean += refMid.curls[i];
  }
  const curlDiff = (liveCurlMean - refCurlMean) / 5;
  const shapeMismatch =
    shapeScore >= DEFAULT_THRESHOLDS.shape
      ? 'match'
      : curlDiff > 0.14
        ? 'too_curled'
        : curlDiff < -0.14
          ? 'too_open'
          : 'mismatch';

  const shapeBreakdown: ParameterBreakdown = {
    score: shapeScore,
    passed: shapeScore >= DEFAULT_THRESHOLDS.shape,
    mismatchKey: shapeMismatch,
    detailAr:
      shapeMismatch === 'match'
        ? 'مظبوط'
        : shapeMismatch === 'too_curled'
          ? 'صوابعك مقفولة زيادة'
          : shapeMismatch === 'too_open'
            ? 'صوابعك مفرودة زيادة'
            : 'ظبّط شكل الأصابع',
  };

  // 2) ORIENTATION — 3D palm normal vector DTW
  const toNormalVec = (ns: readonly Point3D[]) => [
    ns[0].x,
    ns[0].y,
    ns[0].z,
    ns[1].x,
    ns[1].y,
    ns[1].z,
  ];
  const oriCost = computeDTWDistance(
    liveSeq.map((f) => toNormalVec(f.palmNormals)),
    refSigs.map((s) => toNormalVec(s.normals))
  );
  // Blend with best single-slot orientation cosine so mirrored hands remain fair
  const liveN0 = liveActive.palmNormals[0];
  const liveN1 = liveActive.palmNormals[1];
  const refN0 = refMid.normals[0];
  const refN1 = refMid.normals[1];
  const cosDirect = Math.max(dot(liveN0, refN0), dot(liveN1, refN1), dot(liveN0, refN1));
  const oriScore = Math.max(
    0,
    Math.min(1, dtwCostToScore(oriCost, 1.05) * 0.5 + Math.max(0, (cosDirect + 0.2) / 1.2) * 0.5)
  );
  const oriPassed = oriScore >= DEFAULT_THRESHOLDS.orientation;
  const oriDiag = oriPassed
    ? { mismatchKey: 'match', detailAr: 'مظبوط' }
    : describeOrientationMismatch(
        Math.hypot(liveN0.x, liveN0.y, liveN0.z) > 0.1 ? liveN0 : liveN1,
        Math.hypot(refN0.x, refN0.y, refN0.z) > 0.1 ? refN0 : refN1
      );

  const orientationBreakdown: ParameterBreakdown = {
    score: oriScore,
    passed: oriPassed,
    mismatchKey: oriDiag.mismatchKey,
    detailAr: oriDiag.detailAr,
  };

  // 3) LOCATION — wrist height/centering relative to Pose anchor or chest frame
  const primaryWrist = liveActive.rawWrists[0] ?? liveActive.rawWrists[1];
  const refRelVecSeq = refSigs.map((s) => [
    s.relVec[0].x,
    s.relVec[0].y,
    s.relVec[0].z,
    s.relVec[1].x,
    s.relVec[1].y,
    s.relVec[1].z,
  ]);
  const liveRelVecSeq = liveSeq.map((f) => {
    const r0 = extractRelativeVectorFromFrame(f.packedHands, 0);
    const r1 = extractRelativeVectorFromFrame(f.packedHands, HAND_DIM);
    return [r0.x, r0.y, r0.z, r1.x, r1.y, r1.z];
  });
  const relLocScore = dtwCostToScore(computeDTWDistance(liveRelVecSeq, refRelVecSeq), 0.95);

  let locMismatch = 'match';
  let locPenalty = 0;
  if (primaryWrist) {
    // Expect hands in comfortable signing zone (chest to upper face)
    const isEmergencyHigh = target.label === 'اسعاف' || target.label === 'خطر';
    const expectedMinY = isEmergencyHigh ? -1.4 : -0.95;
    const expectedMaxY = isEmergencyHigh ? 0.55 : 0.75;
    if (primaryWrist.y > expectedMaxY) {
      locMismatch = 'too_low';
      locPenalty = Math.min(0.45, (primaryWrist.y - expectedMaxY) * 0.7);
    } else if (primaryWrist.y < expectedMinY) {
      locMismatch = 'too_high';
      locPenalty = Math.min(0.45, (expectedMinY - primaryWrist.y) * 0.7);
    } else if (Math.abs(primaryWrist.x) > 1.35) {
      locMismatch = 'off_center';
      locPenalty = Math.min(0.35, (Math.abs(primaryWrist.x) - 1.35) * 0.45);
    }
  }

  const locationScore = Math.max(0, Math.min(1, relLocScore * 0.8 + 0.2 - locPenalty));
  const locPassed = locationScore >= DEFAULT_THRESHOLDS.location && locMismatch === 'match';
  const locationBreakdown: ParameterBreakdown = {
    score: locationScore,
    passed: locPassed,
    mismatchKey: locPassed ? 'match' : locMismatch === 'match' ? 'off_center' : locMismatch,
    detailAr: locPassed
      ? 'مظبوط'
      : locMismatch === 'too_low'
        ? 'ارفع إيدك لمستوى الصدر'
        : locMismatch === 'too_high'
          ? 'نزّل إيدك شوية'
          : 'قرّب إيدك لنص جسمك',
  };

  // 4) MOTION — temporal velocity DTW over sliding window
  const liveVel = velocitySequence(liveRelVecSeq);
  const refVel = velocitySequence(refRelVecSeq);
  let liveSpeed = 0;
  for (const row of liveVel) {
    liveSpeed += Math.hypot(row[0], row[1], row[2], row[3], row[4], row[5]);
  }
  liveSpeed /= Math.max(1, liveVel.length);

  let refSpeed = 0;
  for (const row of refVel) {
    refSpeed += Math.hypot(row[0], row[1], row[2], row[3], row[4], row[5]);
  }
  refSpeed /= Math.max(1, refVel.length);

  const motionCost = computeDTWDistance(liveVel, refVel);
  const rawMotionScore = dtwCostToScore(motionCost, 0.36);
  const motionScore =
    windowFrames.length < 4
      ? Math.max(0.55, overallFallbackScore * 0.9)
      : rawMotionScore;

  let motionMismatch = 'match';
  if (windowFrames.length >= 6 && refSpeed > 0.04 && liveSpeed < refSpeed * 0.28) {
    motionMismatch = 'too_still';
  } else if (motionScore < DEFAULT_THRESHOLDS.motion) {
    // Check dot product of net displacement vector to detect reversed path
    const liveDisp = {
      x: liveRelVecSeq[liveRelVecSeq.length - 1][0] - liveRelVecSeq[0][0],
      y: liveRelVecSeq[liveRelVecSeq.length - 1][1] - liveRelVecSeq[0][1],
      z: liveRelVecSeq[liveRelVecSeq.length - 1][2] - liveRelVecSeq[0][2],
    };
    const refDisp = {
      x: refRelVecSeq[refRelVecSeq.length - 1][0] - refRelVecSeq[0][0],
      y: refRelVecSeq[refRelVecSeq.length - 1][1] - refRelVecSeq[0][1],
      z: refRelVecSeq[refRelVecSeq.length - 1][2] - refRelVecSeq[0][2],
    };
    if (dot(normVec(liveDisp), normVec(refDisp)) < -0.35) {
      motionMismatch = 'reversed';
    } else {
      motionMismatch = 'mismatch';
    }
  }
  const motionPassed =
    motionScore >= DEFAULT_THRESHOLDS.motion && motionMismatch === 'match';
  const motionBreakdown: ParameterBreakdown = {
    score: motionScore,
    passed: motionPassed,
    mismatchKey: motionPassed ? 'match' : motionMismatch,
    detailAr: motionPassed
      ? 'مظبوط'
      : motionMismatch === 'too_still'
        ? 'كمّل مسار الحركة للآخر'
        : motionMismatch === 'reversed'
          ? 'مسار الحركة معكوس'
          : 'اعمل الحركة بالراحة زي الأنيميشن',
  };

  // Whole-frame classic DTW baseline score
  const baselineCost = computeDTWDistance(
    liveSeq.map((f) => f.packedHands),
    refSeq
  );
  const dtwBaselineScore = dtwCostToScore(baselineCost, 0.78);

  // Graded evaluation order: location -> orientation -> shape -> motion
  const breakdownMap: Record<ParameterKey, ParameterBreakdown> = {
    location: locationBreakdown,
    orientation: orientationBreakdown,
    shape: shapeBreakdown,
    motion: motionBreakdown,
  };

  let failedParameter: ParameterKey | null = null;
  for (const key of PARAMETER_ORDER) {
    if (!breakdownMap[key].passed) {
      failedParameter = key;
      break;
    }
  }

  let feedbackText: string;
  let speechText: string;
  if (!failedParameter) {
    const okTpl = resolveTemplate(
      templates,
      'ok',
      'match',
      'كل المعاملات مظبوطة: شكل اليد واتجاه الكف والموقع والمسار ممتازين.'
    );
    feedbackText = okTpl.text;
    speechText = okTpl.speech;
  } else {
    const failed = breakdownMap[failedParameter];
    const tpl = resolveTemplate(templates, failedParameter, failed.mismatchKey, failed.detailAr);
    feedbackText = tpl.text;
    speechText = tpl.speech;
  }

  return {
    location: locationBreakdown,
    orientation: orientationBreakdown,
    shape: shapeBreakdown,
    motion: motionBreakdown,
    dtwBaselineScore,
    failedParameter,
    feedbackText,
    speechText,
    usedPoseAnchor: liveActive.usedPoseAnchor,
  };
}

function deterministicNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x) - 0.5;
}

/**
 * Runs a real mathematical evaluation benchmark over the loaded gestures comparing:
 *   - Whole-frame classic DTW baseline
 *   - 4-Parameter DTW (shape, orientation, location, motion)
 * using controlled positive (speed-warped / natural noise) and negative
 * (orientation flip, finger curl distortion, vertical offset, reversed motion) sequences.
 */
export function runComparisonBenchmark(
  gestures: readonly PreparedGesture[]
): BenchmarkMetrics {
  const perParam: Record<ParameterKey, { caught: number; total: number }> = {
    location: { caught: 0, total: 0 },
    orientation: { caught: 0, total: 0 },
    shape: { caught: 0, total: 0 },
    motion: { caught: 0, total: 0 },
  };

  let baseTp = 0, baseFp = 0, baseTn = 0, baseFn = 0;
  let p4Tp = 0, p4Fp = 0, p4Tn = 0, p4Fn = 0;

  const BASELINE_THRESHOLD = 0.72;

  for (let gi = 0; gi < gestures.length; gi++) {
    const g = gestures[gi];
    const ref = g.resampled;
    if (ref.length < 4) continue;

    // 1) Valid positive variants (mild jitter + slight speed warp)
    const positives: number[][][] = [
      ref.map((f, fi) =>
        f.map((v, vi) => (v === 0 ? 0 : v + deterministicNoise(gi * 1000 + fi * 13 + vi) * 0.035))
      ),
      ref.filter((_, fi) => fi % 2 === 0 || fi === ref.length - 1),
    ];

    for (const seq of positives) {
      const baseScore = dtwCostToScore(computeDTWDistance(seq, ref), 0.78);
      if (baseScore >= BASELINE_THRESHOLD) baseTp++;
      else baseFn++;

      const liveRecords = seq.map((f, idx) =>
        buildLiveFrameRecord([], f, null, idx * 33)
      );
      const ev = evaluateFourParameters(liveRecords, g, [], seq[seq.length - 1], baseScore);
      const p4Pass =
        ev.shape.score >= DEFAULT_THRESHOLDS.shape &&
        ev.orientation.score >= DEFAULT_THRESHOLDS.orientation &&
        ev.location.score >= DEFAULT_THRESHOLDS.location &&
        ev.motion.score >= DEFAULT_THRESHOLDS.motion;
      if (p4Pass) p4Tp++;
      else p4Fn++;
    }

    // 2) Negative perturbations: one realistic error per parameter
    const flipOrientation = ref.map((f) => {
      const out = [...f];
      for (let off of [0, HAND_DIM]) {
        if (!isHandPresent(out, off)) continue;
        for (let i = off; i < off + HAND_DIM; i += 3) {
          out[i] = -out[i];
          out[i + 2] = -out[i + 2];
        }
      }
      return out;
    });

    const curlShape = ref.map((f) => {
      const out = [...f];
      for (let off of [0, HAND_DIM]) {
        if (!isHandPresent(out, off)) continue;
        // Pull finger tip indices toward wrist to simulate closed/wrong hand shape
        for (const tipIdx of [4, 8, 12, 16, 20]) {
          out[off + tipIdx * 3] *= 0.28;
          out[off + tipIdx * 3 + 1] *= 0.28;
          out[off + tipIdx * 3 + 2] *= 0.28;
        }
      }
      return out;
    });

    const wrongLocation: LiveFrameRecord[] = ref.map((f, idx) => {
      const rec = buildLiveFrameRecord([], f, null, idx * 33);
      // Shift wrist clearly downward below chest
      rec.rawWrists = [{ x: 0, y: 1.35, z: 0 }, null];
      return rec;
    });

    const reversedMotion = [...ref].reverse();

    const negatives: Array<{
      param: ParameterKey;
      seq: number[][];
      records?: LiveFrameRecord[];
    }> = [
      { param: 'orientation', seq: flipOrientation },
      { param: 'shape', seq: curlShape },
      { param: 'location', seq: ref, records: wrongLocation },
      { param: 'motion', seq: reversedMotion },
    ];

    for (const neg of negatives) {
      const baseScore = dtwCostToScore(computeDTWDistance(neg.seq, ref), 0.78);
      if (baseScore >= BASELINE_THRESHOLD) baseFp++;
      else baseTn++;

      const liveRecords =
        neg.records ??
        neg.seq.map((f, idx) => buildLiveFrameRecord([], f, null, idx * 33));
      const ev = evaluateFourParameters(liveRecords, g, [], neg.seq[neg.seq.length - 1], baseScore);
      const caught = ev.failedParameter !== null;
      perParam[neg.param].total++;
      if (caught) {
        p4Tn++;
        perParam[neg.param].caught++;
      } else {
        p4Fp++;
      }
    }
  }

  const rate = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 1000) / 10 : 0);

  return {
    totalTests: baseTp + baseFp + baseTn + baseFn,
    positiveTests: baseTp + baseFn,
    negativeTests: baseTn + baseFp,
    baseline: {
      tp: baseTp,
      fp: baseFp,
      tn: baseTn,
      fn: baseFn,
      precision: rate(baseTp, baseTp + baseFp),
      recall: rate(baseTp, baseTp + baseFn),
      falsePositiveRate: rate(baseFp, baseFp + baseTn),
    },
    fourParam: {
      tp: p4Tp,
      fp: p4Fp,
      tn: p4Tn,
      fn: p4Fn,
      precision: rate(p4Tp, p4Tp + p4Fp),
      recall: rate(p4Tp, p4Tp + p4Fn),
      falsePositiveRate: rate(p4Fp, p4Fp + p4Tn),
    },
    perParamRecall: {
      location: {
        ...perParam.location,
        rate: rate(perParam.location.caught, perParam.location.total),
      },
      orientation: {
        ...perParam.orientation,
        rate: rate(perParam.orientation.caught, perParam.orientation.total),
      },
      shape: {
        ...perParam.shape,
        rate: rate(perParam.shape.caught, perParam.shape.total),
      },
      motion: {
        ...perParam.motion,
        rate: rate(perParam.motion.caught, perParam.motion.total),
      },
    },
    evaluatedSigns: gestures.length,
  };
}
