let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!sharedCtx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      sharedCtx = new AudioCtx();
    }
    if (sharedCtx.state === 'suspended') {
      sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  volume: number,
  type: OscillatorType = 'triangle'
) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.03);
}

/**
 * Cheerful gentle chime on each correct rep (higher pitch on rep 2!).
 */
export function playRepChime(repNumber: number, enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  if (repNumber === 1) {
    playTone(ctx, 523.25, 0, 0.22, 0.14); // C5
    playTone(ctx, 659.25, 0.1, 0.28, 0.16); // E5
  } else {
    playTone(ctx, 659.25, 0, 0.2, 0.14); // E5
    playTone(ctx, 783.99, 0.09, 0.26, 0.16); // G5
    playTone(ctx, 987.77, 0.18, 0.32, 0.14); // B5
  }
}

/**
 * Joyful victory melody on completing 3 / 3!
 */
export function playWinFanfare(enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  playTone(ctx, 523.25, 0.0, 0.2, 0.15); // C5
  playTone(ctx, 659.25, 0.1, 0.2, 0.15); // E5
  playTone(ctx, 783.99, 0.2, 0.22, 0.16); // G5
  playTone(ctx, 1046.5, 0.31, 0.55, 0.18); // C6
  playTone(ctx, 1318.5, 0.34, 0.45, 0.09, 'sine'); // subtle shimmer E6
}
