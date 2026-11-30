import { computeJumpDurationMs, easeOutExpo } from './rulerMath';

/**
 * DOM scrolling helpers that cooperate with lazily rendered routes: they wait
 * (bounded) for target elements / document height to exist before scrolling.
 */

export const HEADER_OFFSET_PX = 92;

let activeScrollCancel: (() => void) | null = null;

/**
 * Cancels any in-flight programmatic smooth scroll animation.
 */
export function cancelAnimatedScroll(): void {
  activeScrollCancel?.();
  activeScrollCancel = null;
}

/**
 * Smoothly animates `window.scrollY` to `targetY` with `easeOutExpo`, matching
 * ArtCraft's crisp deceleration curve. Immediately yields if the user scrolls
 * with wheel, touch, or keyboard.
 */
export function animateScrollToY(
  rawTargetY: number,
  options: { durationMs?: number; onComplete?: () => void } = {},
): () => void {
  cancelAnimatedScroll();

  const maxScroll = Math.max(
    0,
    document.documentElement.scrollHeight - window.innerHeight,
  );
  const targetY = Math.min(maxScroll, Math.max(0, rawTargetY));
  const startY = window.scrollY;
  const distance = targetY - startY;

  const prefersReduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (Math.abs(distance) < 1 || prefersReduced) {
    window.scrollTo({ top: targetY, behavior: 'instant' as ScrollBehavior });
    options.onComplete?.();
    return () => {};
  }

  const duration =
    options.durationMs ?? computeJumpDurationMs(distance, window.innerHeight, 950);
  const startTime = performance.now();
  let rafId = 0;
  let stopped = false;

  const stop = (completed: boolean) => {
    if (stopped) return;
    stopped = true;
    if (rafId) window.cancelAnimationFrame(rafId);
    window.removeEventListener('wheel', abortOnUserInput);
    window.removeEventListener('touchstart', abortOnUserInput);
    window.removeEventListener('keydown', abortOnKey);
    if (activeScrollCancel === cancel) activeScrollCancel = null;
    if (completed) options.onComplete?.();
  };

  const abortOnUserInput = () => stop(false);
  const abortOnKey = (e: KeyboardEvent) => {
    if (
      ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)
    ) {
      stop(false);
    }
  };
  const cancel = () => stop(false);

  window.addEventListener('wheel', abortOnUserInput, { passive: true });
  window.addEventListener('touchstart', abortOnUserInput, { passive: true });
  window.addEventListener('keydown', abortOnKey);

  const tick = (now: number) => {
    if (stopped) return;
    const t = Math.min(1, (now - startTime) / Math.max(1, duration));
    const eased = easeOutExpo(t);
    window.scrollTo({
      top: startY + distance * eased,
      behavior: 'instant' as ScrollBehavior,
    });
    if (t >= 1) {
      stop(true);
    } else {
      rafId = window.requestAnimationFrame(tick);
    }
  };

  activeScrollCancel = cancel;
  rafId = window.requestAnimationFrame(tick);
  return cancel;
}

export function scrollToHeadingById(id: string, behavior: ScrollBehavior = 'smooth'): boolean {
  const el = document.getElementById(id);
  if (!el) return false;
  const targetTop = Math.max(0, el.getBoundingClientRect().top + window.scrollY - HEADER_OFFSET_PX);
  if (behavior === 'smooth') {
    animateScrollToY(targetTop);
  } else {
    window.scrollTo({ top: targetTop, behavior });
  }
  return true;
}

/** Scrolls to an anchor as soon as it is rendered (e.g. after a lazy doc chunk loads). */
export function scrollToAnchorWhenReady(id: string, timeoutMs = 2500): () => void {
  let raf = 0;
  const deadline = performance.now() + timeoutMs;
  const attempt = () => {
    if (scrollToHeadingById(id)) return;
    if (performance.now() < deadline) raf = window.requestAnimationFrame(attempt);
  };
  raf = window.requestAnimationFrame(attempt);
  return () => window.cancelAnimationFrame(raf);
}

/** Restores a remembered scroll offset once the page is tall enough to reach it. */
export function restoreScrollWhenReady(y: number, timeoutMs = 1500): () => void {
  let raf = 0;
  const deadline = performance.now() + timeoutMs;
  const attempt = () => {
    const maxY = document.documentElement.scrollHeight - window.innerHeight;
    if (maxY >= y - 2 || performance.now() >= deadline) {
      window.scrollTo({ top: Math.min(y, Math.max(0, maxY)), behavior: 'instant' as ScrollBehavior });
      return;
    }
    raf = window.requestAnimationFrame(attempt);
  };
  raf = window.requestAnimationFrame(attempt);
  return () => window.cancelAnimationFrame(raf);
}
