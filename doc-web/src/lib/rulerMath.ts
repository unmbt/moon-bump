/**
 * Pure mathematical & physical primitives for the ArtCraft-inspired
 * right-edge ruler scrollbar, zoom-out minimap, and per-character Bézier TOC.
 */

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value <= 0 ? 0 : value >= 1 ? 1 : value;
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutExpo(t: number): number {
  const x = clamp01(t);
  return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
}

export interface RulerMapping {
  /** Top Y coordinate of the 0% tick inside the viewport (px). */
  base: number;
  /** Vertical travel span between 0% and 100% ticks (px). */
  span: number;
  /**
   * Subtle parallax drift added to 1:1 document ticks so 0% sits exactly at
   * `base` when scrollY = 0 and 100% sits at `base + span` at max scroll.
   */
  drift: (progress: number) => number;
  /** Maps a normalized [0, 1] progress into a viewport Y coordinate. */
  progressToY: (progress: number) => number;
  /** Maps a viewport Y coordinate back into a clamped [0, 1] progress. */
  yToProgress: (clientY: number) => number;
}

export function computeRulerMap(
  viewportHeight: number,
  navHeight = 64,
  edgePad = 14,
): RulerMapping {
  const base = navHeight + edgePad;
  const span = Math.max(120, viewportHeight - base - edgePad);
  const driftDelta = viewportHeight - span;

  return {
    base,
    span,
    drift(progress: number) {
      return base - clamp01(progress) * driftDelta;
    },
    progressToY(progress: number) {
      return base + clamp01(progress) * span;
    },
    yToProgress(clientY: number) {
      return clamp01((clientY - base) / span);
    },
  };
}

export interface RulerTick {
  pct: number;
  docY: number;
  major: boolean;
  alpha: number;
}

export function buildRulerTicks(
  docHeight: number,
  minorPct = 1,
  labelPct = 5,
  majorAlpha = 0.78,
  minorAlpha = 0.34,
): RulerTick[] {
  if (docHeight <= 0 || minorPct <= 0) return [];
  const ticks: RulerTick[] = [];
  for (let raw = 0; raw <= 100 + 1e-6; raw += minorPct) {
    const pct = Math.round(raw * 100) / 100;
    const major = Math.abs(pct % labelPct) < 1e-6;
    ticks.push({
      pct,
      docY: (pct / 100) * docHeight,
      major,
      alpha: major ? majorAlpha : minorAlpha,
    });
  }
  return ticks;
}

export interface Point2D {
  x: number;
  y: number;
}

/**
 * Evaluates a quadratic Bézier arc between `from` and `to` whose control point
 * bows horizontally by `arcOffsetX` (negative bows inward from the right edge).
 */
export function computeBezierPoint(
  from: Point2D,
  to: Point2D,
  t: number,
  arcOffsetX: number,
): Point2D {
  const u = clamp01(t);
  const inv = 1 - u;
  const cx = (from.x + to.x) / 2 + arcOffsetX;
  const cy = (from.y + to.y) / 2;
  return {
    x: inv * inv * from.x + 2 * inv * u * cx + u * u * to.x,
    y: inv * inv * from.y + 2 * inv * u * cy + u * u * to.y,
  };
}

/**
 * Computes eased per-character progress for a staggered flight animation.
 * Setting `reverse = true` lets the trailing character lead (matching ArtCraft's
 * right-edge letter-by-letter peel into the directory).
 */
export function computeStaggeredCharProgress(
  globalProgress: number,
  charIndex: number,
  totalChars: number,
  stagger = 0.14,
  reverse = true,
): number {
  if (totalChars <= 1 || stagger <= 0) {
    return easeInOutCubic(globalProgress);
  }
  const span = 1 + (totalChars - 1) * stagger;
  const order = reverse ? totalChars - 1 - charIndex : charIndex;
  const local = clamp01(globalProgress * span - order * stagger);
  return easeInOutCubic(local);
}

/**
 * Resolves vertical overlap among sorted Y positions (e.g. densely packed H2
 * labels when zoomed into the full-page ruler map) while keeping every item
 * inside `[minY, maxY]`.
 */
export function resolveVerticalCollisions(
  rawYs: number[],
  minGap: number,
  minY: number,
  maxY: number,
): number[] {
  const n = rawYs.length;
  if (n === 0) return [];
  if (n === 1) return [Math.min(maxY, Math.max(minY, rawYs[0]))];

  const available = Math.max(0, maxY - minY);
  const effectiveGap = Math.min(minGap, available / Math.max(1, n - 1));
  const ys = rawYs.map((y) => Math.min(maxY, Math.max(minY, y)));

  // Forward pass: push overlapping items downward
  for (let i = 1; i < n; i += 1) {
    if (ys[i] < ys[i - 1] + effectiveGap) {
      ys[i] = ys[i - 1] + effectiveGap;
    }
  }

  // Backward pass: clamp bottom item and push upward if needed
  if (ys[n - 1] > maxY) {
    ys[n - 1] = maxY;
    for (let i = n - 2; i >= 0; i -= 1) {
      if (ys[i] > ys[i + 1] - effectiveGap) {
        ys[i] = ys[i + 1] - effectiveGap;
      }
    }
  }

  // Final safety clamp
  for (let i = 0; i < n; i += 1) {
    ys[i] = Math.min(maxY, Math.max(minY, ys[i]));
  }
  return ys;
}

/**
 * Truncates long heading text to a visual display budget (CJK counts as 2,
 * ASCII as 1) so right-rail directory labels stay compact and never collide
 * with the article column.
 */
export function compactHeadingLabel(raw: string, maxUnits = 16): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  let units = 0;
  let out = '';
  for (const ch of Array.from(cleaned)) {
    const w = ch.charCodeAt(0) > 0x2e80 ? 2 : 1;
    if (units + w > maxUnits) {
      return `${out.trimEnd()}…`;
    }
    out += ch;
    units += w;
  }
  return out;
}

/**
 * Scales jump scroll duration smoothly with travel distance (shorter hops feel
 * snappy, full-page leaps glide comfortably).
 */
export function computeJumpDurationMs(
  distancePx: number,
  viewportHeight: number,
  maxDurationMs = 950,
): number {
  const ratio = clamp01(Math.abs(distancePx) / Math.max(1, 2.2 * viewportHeight));
  return Math.round(maxDurationMs * (0.4 + 0.6 * ratio));
}

/**
 * Generates a nonlinearly feathered alpha mask gradient for frosted glass rails.
 */
export function buildFeatherMaskGradient(
  side: 'right' | 'left',
  solidPct = 42,
  gamma = 2.2,
): string {
  const stops: string[] = [`black ${solidPct.toFixed(0)}%`];
  for (let i = 1; i < 8; i += 1) {
    const t = i / 8;
    const alpha = Math.pow(1 - t, gamma);
    const pos = solidPct + t * (100 - solidPct);
    stops.push(`rgba(0, 0, 0, ${alpha.toFixed(3)}) ${pos.toFixed(1)}%`);
  }
  stops.push('transparent 100%');
  const dir = side === 'right' ? 'to left' : 'to right';
  return `linear-gradient(${dir}, ${stops.join(', ')})`;
}
