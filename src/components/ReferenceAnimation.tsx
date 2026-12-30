import { useEffect, useRef, useState } from 'react';
import { Gauge, Pause, Play, RotateCcw } from 'lucide-react';
import { HAND_CONNECTIONS, PreparedGesture } from '../types/gesture';

interface ReferenceAnimationProps {
  gesture: PreparedGesture;
  dark?: boolean;
  compact?: boolean;
}

const HAND_DIM = 63;

function isHandPresent(frame: readonly number[], offset: number): boolean {
  for (let i = offset; i < offset + HAND_DIM; i++) {
    if (frame[i] !== 0) return true;
  }
  return false;
}

function drawHand(
  ctx: CanvasRenderingContext2D,
  frame: readonly number[],
  offset: number,
  centerX: number,
  centerY: number,
  scale: number,
  boneColor: string,
  jointColor: string,
  tipColor: string
) {
  if (!isHandPresent(frame, offset)) return;
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 21; i++) {
    pts.push({
      x: centerX + frame[offset + i * 3] * scale,
      y: centerY + frame[offset + i * 3 + 1] * scale,
    });
  }

  // Subtle palm fill
  ctx.fillStyle = boneColor + '22';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  ctx.lineTo(pts[5].x, pts[5].y);
  ctx.lineTo(pts[9].x, pts[9].y);
  ctx.lineTo(pts[13].x, pts[13].y);
  ctx.lineTo(pts[17].x, pts[17].y);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = boneColor;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [a, b] of HAND_CONNECTIONS) {
    ctx.beginPath();
    ctx.moveTo(pts[a].x, pts[a].y);
    ctx.lineTo(pts[b].x, pts[b].y);
    ctx.stroke();
  }

  for (let i = 0; i < 21; i++) {
    const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
    ctx.fillStyle = isTip ? tipColor : jointColor;
    ctx.beginPath();
    ctx.arc(pts[i].x, pts[i].y, isTip ? 4.5 : 2.7, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function ReferenceAnimation({
  gesture,
  dark = false,
  compact = false,
}: ReferenceAnimationProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [playing, setPlaying] = useState(true);
  const [slowMo, setSlowMo] = useState(false);
  const [frameIdx, setFrameIdx] = useState(0);

  const frames = gesture.rawFrames.length > 0 ? gesture.rawFrames : gesture.resampled;
  const totalFrames = Math.max(1, frames.length);

  useEffect(() => {
    setFrameIdx(0);
    setPlaying(true);
  }, [gesture.id]);

  useEffect(() => {
    if (!playing || totalFrames <= 1) return;
    const intervalMs = slowMo ? 95 : 46;
    const timer = window.setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % totalFrames);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [playing, slowMo, totalFrames]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle background grid
    ctx.fillStyle = dark ? '#0B1020' : '#F8FAFC';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = dark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)';
    ctx.lineWidth = 1;
    const step = 32;
    for (let x = step; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = step; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const frame = frames[Math.min(frameIdx, frames.length - 1)];
    if (!frame) return;

    const has0 = isHandPresent(frame, 0);
    const has1 = isHandPresent(frame, HAND_DIM);
    const both = has0 && has1;

    // Draw fingertip motion trail from the previous 10 frames
    const trailStart = Math.max(0, frameIdx - 10);
    const drawTrail = (offset: number, cx: number, cy: number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      let started = false;
      for (let i = trailStart; i <= frameIdx; i++) {
        const f = frames[i];
        if (!f || !isHandPresent(f, offset)) continue;
        const tx = cx + f[offset + 8 * 3] * (both ? 76 : 92);
        const ty = cy + f[offset + 8 * 3 + 1] * (both ? 76 : 92);
        if (!started) {
          ctx.moveTo(tx, ty);
          started = true;
        } else {
          ctx.lineTo(tx, ty);
        }
      }
      ctx.stroke();
    };

    const c0x = both ? w * 0.34 : w * 0.5;
    const c1x = both ? w * 0.66 : w * 0.5;
    const cy = h * 0.56;
    const scale = both ? 76 : 92;

    if (has0) drawTrail(0, c0x, cy, 'rgba(16,185,129,0.45)');
    if (has1) drawTrail(HAND_DIM, c1x, cy, 'rgba(56,189,248,0.45)');

    drawHand(ctx, frame, 0, c0x, cy, scale, '#10B981', dark ? '#ECFDF5' : '#065F46', '#F59E0B');
    drawHand(ctx, frame, HAND_DIM, c1x, cy, scale, '#0EA5E9', dark ? '#E0F2FE' : '#075985', '#EC4899');

    // Frame label overlay
    ctx.fillStyle = dark ? 'rgba(255,255,255,0.65)' : 'rgba(15,23,42,0.55)';
    ctx.font = 'bold 12px "IBM Plex Sans Arabic", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`إطار ${frameIdx + 1}/${totalFrames}`, 12, 22);
  }, [dark, frameIdx, frames, totalFrames]);

  return (
    <div
      className={`overflow-hidden rounded-2xl border-2 ${
        dark ? 'border-white/12 bg-[#0B1020]' : 'border-sky-100 bg-white'
      }`}
    >
      <canvas
        ref={canvasRef}
        width={compact ? 320 : 380}
        height={compact ? 220 : 260}
        className="block aspect-[4/3] w-full"
        aria-label={`أنيميشن مرجعي لإشارة ${gesture.label}`}
      />
      <div
        className={`flex items-center justify-between gap-2 border-t px-2.5 py-2 ${
          dark ? 'border-white/10 bg-[#0E1528]' : 'border-slate-100 bg-slate-50'
        }`}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className={`inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold transition-colors ${
              dark
                ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
            }`}
          >
            {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            {playing ? 'إيقاف' : 'تشغيل'}
          </button>
          <button
            type="button"
            onClick={() => setSlowMo((s) => !s)}
            className={`inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-bold transition-colors ${
              slowMo
                ? 'bg-amber-500 text-white'
                : dark
                  ? 'bg-white/8 text-slate-300 hover:bg-white/15'
                  : 'bg-slate-200/80 text-slate-700 hover:bg-slate-300/80'
            }`}
          >
            <Gauge className="h-3 w-3" />
            {slowMo ? 'بطيء 0.5×' : 'عادي 1×'}
          </button>
          <button
            type="button"
            onClick={() => setFrameIdx(0)}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
              dark
                ? 'bg-white/8 text-slate-300 hover:bg-white/15'
                : 'bg-slate-200/80 text-slate-700 hover:bg-slate-300/80'
            }`}
            aria-label="إعادة من الأول"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        </div>
        <span
          className={`text-[10px] font-semibold ${
            dark ? 'text-slate-400' : 'text-slate-500'
          }`}
        >
          حركة حقيقية مسجّلة
        </span>
      </div>
    </div>
  );
}
