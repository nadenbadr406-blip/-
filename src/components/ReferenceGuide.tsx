import { useEffect, useRef } from 'react';
import { HAND_CONNECTIONS, PreparedGesture } from '../types/gesture';

interface ReferenceGuideProps {
  gesture: PreparedGesture;
  compact?: boolean;
}

function hasHand(frame: readonly number[], offset: number): boolean {
  for (let i = offset; i < offset + 63; i++) {
    if (frame[i] !== 0) return true;
  }
  return false;
}

function drawHandWireframe(
  ctx: CanvasRenderingContext2D,
  frame: readonly number[],
  offset: number,
  centerX: number,
  centerY: number,
  scale: number,
  strokeColor: string,
  dotColor: string
) {
  if (!hasHand(frame, offset)) return;

  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 2.1;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const [a, b] of HAND_CONNECTIONS) {
    const ax = centerX + frame[offset + a * 3] * scale;
    const ay = centerY + frame[offset + a * 3 + 1] * scale;
    const bx = centerX + frame[offset + b * 3] * scale;
    const by = centerY + frame[offset + b * 3 + 1] * scale;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }

  ctx.fillStyle = dotColor;
  for (let i = 0; i < 21; i++) {
    const px = centerX + frame[offset + i * 3] * scale;
    const py = centerY + frame[offset + i * 3 + 1] * scale;
    const radius = i === 0 || i === 4 || i === 8 || i === 12 || i === 16 || i === 20 ? 3 : 1.8;
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function ReferenceGuide({ gesture, compact = false }: ReferenceGuideProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const frames = gesture.rawFrames.length > 0 ? gesture.rawFrames : [gesture.meanFrame];
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    const startTime = performance.now();
    const fps = 18;
    const width = compact ? 148 : 220;
    const height = compact ? 88 : 136;

    const renderFrame = (now: number) => {
      const dpr = window.devicePixelRatio || 1;
      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const frame = prefersReduced
        ? gesture.meanFrame
        : frames[Math.floor(((now - startTime) / 1000) * fps) % frames.length];

      ctx.save();
      ctx.translate(width, 0);
      ctx.scale(-1, 1);

      const scale = compact ? 30 : 48;
      const centerY = height * 0.62;
      drawHandWireframe(
        ctx,
        frame,
        0,
        width * 0.34,
        centerY,
        scale,
        '#0F766E',
        '#10B981'
      );
      drawHandWireframe(
        ctx,
        frame,
        63,
        width * 0.66,
        centerY,
        scale,
        '#0369A1',
        '#38BDF8'
      );
      ctx.restore();

      if (!prefersReduced) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    renderFrame(startTime);
    return () => cancelAnimationFrame(rafId);
  }, [compact, gesture]);

  return (
    <div
      className="pointer-events-none select-none overflow-hidden rounded-2xl border-2 border-white/80 bg-[#FFFDF8]/95 shadow-lg"
      aria-label={`حركة إيد إشارة ${gesture.label}`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-amber-100 px-2.5 py-1">
        <span className="font-kids text-[11px] font-bold text-slate-600">
          حركة الإيد
        </span>
        <span className="font-kids text-[12px] font-bold text-emerald-600">
          {gesture.label}
        </span>
      </div>
      <canvas
        ref={canvasRef}
        className={compact ? 'block h-[88px] w-[148px]' : 'block h-[136px] w-[220px]'}
        aria-hidden="true"
      />
    </div>
  );
}
