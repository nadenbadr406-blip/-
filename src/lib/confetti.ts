import confetti from 'canvas-confetti';

const CELEBRATION_COLORS = ['#10B981', '#FBBF24', '#38BDF8', '#FB7185', '#A78BFA', '#34D399'];

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Cheerful mini puff triggered on EVERY single correct rep (1/3 and 2/3)
 * so kids get instant joyful feedback.
 */
export function fireMiniCelebration(repNumber: number): void {
  if (prefersReducedMotion()) return;

  confetti({
    particleCount: repNumber === 2 ? 42 : 28,
    spread: 68,
    startVelocity: 32,
    scalar: 0.95,
    origin: { x: 0.5, y: 0.55 },
    colors: CELEBRATION_COLORS,
    ticks: 130,
    zIndex: 100,
  });
}

/**
 * Big joyful multi-burst confetti shower on reaching 3 / 3!
 */
export function fireConfetti(): void {
  if (prefersReducedMotion()) return;

  confetti({
    particleCount: 105,
    spread: 85,
    startVelocity: 50,
    origin: { x: 0.5, y: 0.6 },
    colors: CELEBRATION_COLORS,
    ticks: 260,
    zIndex: 100,
  });

  window.setTimeout(() => {
    confetti({
      particleCount: 60,
      angle: 60,
      spread: 65,
      startVelocity: 44,
      origin: { x: 0.1, y: 0.68 },
      colors: CELEBRATION_COLORS,
      ticks: 230,
      zIndex: 100,
    });
    confetti({
      particleCount: 60,
      angle: 120,
      spread: 65,
      startVelocity: 44,
      origin: { x: 0.9, y: 0.68 },
      colors: CELEBRATION_COLORS,
      ticks: 230,
      zIndex: 100,
    });
  }, 160);

  window.setTimeout(() => {
    confetti({
      particleCount: 55,
      spread: 120,
      startVelocity: 32,
      decay: 0.92,
      scalar: 1.15,
      shapes: ['star', 'circle'],
      origin: { x: 0.5, y: 0.3 },
      colors: CELEBRATION_COLORS,
      ticks: 210,
      zIndex: 100,
    });
  }, 360);
}
