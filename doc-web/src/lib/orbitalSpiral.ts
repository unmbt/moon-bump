/**
 * Pure geometric, shader-math, and color-rotation primitives replicating
 * ArtCraft's 6-arm Archimedean spiral track underlay:
 * - 6 Archimedean spiral guide arms (3 on narrow mobile viewports)
 * - 16 radial micro-ticks straddling the outer 55% of each arm
 * - 1 dashed construction circle at 56% of outer spiral radius
 * - Asymmetric Gaussian luminous pulses rotating outward per arm with YIQ hue spread
 */

export interface SpiralProfile {
  arms: number;
  turns: number;
  rMaxFrac: number;
  birthFrac: number;
  cardHCap: number;
  halfDiag: number;
  rMax: number;
  thetaMax: number;
  thetaBirth: number;
  thetaExit: number;
  /** Archimedean pitch constant: r(theta) = b * theta */
  b: number;
  ticksPerArm: number;
  circFrac: number;
  mobile: boolean;
}

export const SPIRAL_LOOK = {
  /** Dark mode: whisper-faint resting track + vivid YIQ multi-color pulses */
  trackAlphaDark: 0.045,
  circAlphaDark: 0.15,
  tickAlphaDark: 0.34,
  pulseAlphaDark: 0.82,
  pulseHueDark: 0.4,
  /** Light mode: visible drafting track + colorless ink pulses (carried by thickness, not hue) */
  trackAlphaLight: 0.15,
  circAlphaLight: 0.15,
  tickAlphaLight: 0.32,
  pulseAlphaLight: 0.64,
  pulseHueLight: 0.0,
  lineW: 2.0,
  pulseW: 3.5,
  pulseSpeed: 0.19,
  pulseWidth: 0.05,
  pulseCount: 3,
  /** Slow global clockwise spin in degrees per minute */
  spinDegPerMin: -50,
  /** Intro reveal wave duration in seconds */
  introWaveDurSec: 3.2,
  /** Intro line fade-in duration in seconds */
  introFadeDurSec: 1.2,
  /** Width of intro reveal band in px */
  waveBandPx: 220,
} as const;

export const SPIRAL_SEGMENTS = 200;

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value <= 0 ? 0 : value >= 1 ? 1 : value;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Computes responsive Archimedean spiral layout metrics matching ArtCraft's
 * desktop & mobile profiles (`mobMpx = 0.6`).
 */
export function resolveSpiralProfile(width: number, height: number): SpiralProfile {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const areaMpx = (safeW * safeH) / 1_000_000;
  const mobile = areaMpx < 0.6;

  const arms = mobile ? 3 : 6;
  const turns = mobile ? 0.7 : 1.05;
  const rMaxFrac = mobile ? 0.8 : 0.7;
  const birthFrac = 0.08;
  const cardHFrac = mobile ? 0.095 : 0.15;

  const halfDiag = Math.hypot(safeW, safeH) / 2;
  const rMax = rMaxFrac * halfDiag;
  const thetaMax = turns * Math.PI * 2;
  const b = rMax / thetaMax;
  const cardHCap = Math.min(340, Math.max(70, safeH * cardHFrac));
  const thetaBirth = birthFrac * thetaMax;
  const thetaExit = (halfDiag + 1.5 * cardHCap) / b;

  return {
    arms,
    turns,
    rMaxFrac,
    birthFrac,
    cardHCap,
    halfDiag,
    rMax,
    thetaMax,
    thetaBirth,
    thetaExit,
    b,
    ticksPerArm: 16,
    circFrac: 0.56,
    mobile,
  };
}

export interface SpiralArmMeshData {
  /** Interleaved float attributes per vertex: [x, y, nx, ny, side, t, arm] (stride = 7 floats) */
  vertices: Float32Array;
  indices: Uint16Array;
  vertexCount: number;
  indexCount: number;
}

/**
 * Builds the 2D ribbon mesh for all Archimedean spiral arms so the vertex shader
 * can dynamically swell ribbon thickness where colored comet pulses pass.
 */
export function buildSpiralArmMesh(
  profile: SpiralProfile,
  segments = SPIRAL_SEGMENTS,
): SpiralArmMeshData {
  const vertsPerArm = (segments + 1) * 2;
  const indicesPerArm = segments * 6;
  const totalVerts = profile.arms * vertsPerArm;
  const totalIndices = profile.arms * indicesPerArm;

  const vertices = new Float32Array(totalVerts * 7);
  const indices = new Uint16Array(totalIndices);

  const uStart = 0.3 * profile.thetaBirth;
  const uSpan = profile.thetaExit - uStart;

  let vOffset = 0;
  let iOffset = 0;

  for (let arm = 0; arm < profile.arms; arm += 1) {
    const armAngle = (arm * Math.PI * 2) / profile.arms;
    const baseVertex = arm * vertsPerArm;

    for (let n = 0; n <= segments; n += 1) {
      const t = n / segments;
      const u = uStart + t * uSpan;
      const r = profile.b * u;
      const angle = u + armAngle;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      const px = r * cosA;
      const py = r * sinA;

      // Exact analytic derivative of (b*u*cos(u+a), b*u*sin(u+a))
      const dx = profile.b * cosA - r * sinA;
      const dy = profile.b * sinA + r * cosA;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;

      for (const side of [-1, 1]) {
        vertices[vOffset++] = px;
        vertices[vOffset++] = py;
        vertices[vOffset++] = nx;
        vertices[vOffset++] = ny;
        vertices[vOffset++] = side;
        vertices[vOffset++] = t;
        vertices[vOffset++] = arm;
      }

      if (n < segments) {
        const quad = baseVertex + 2 * n;
        indices[iOffset++] = quad;
        indices[iOffset++] = quad + 1;
        indices[iOffset++] = quad + 2;
        indices[iOffset++] = quad + 1;
        indices[iOffset++] = quad + 3;
        indices[iOffset++] = quad + 2;
      }
    }
  }

  return {
    vertices,
    indices,
    vertexCount: totalVerts,
    indexCount: totalIndices,
  };
}

/**
 * Builds radial micro-tick segment endpoints (2 vertices per tick, 2 floats per vertex)
 * straddling the outer 55% of each spiral arm (`r - 6` .. `r + 6`).
 */
export function buildSpiralTicks(profile: SpiralProfile, tickHalfLen = 6): Float32Array {
  const count = profile.arms * profile.ticksPerArm;
  const data = new Float32Array(count * 4);
  let ptr = 0;

  for (let arm = 0; arm < profile.arms; arm += 1) {
    const armAngle = (arm * Math.PI * 2) / profile.arms;
    for (let k = 0; k < profile.ticksPerArm; k += 1) {
      const u = profile.thetaMax * (0.45 + (0.55 * (k + 0.5)) / profile.ticksPerArm);
      const r = profile.b * u;
      const angle = u + armAngle;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      data[ptr++] = (r - tickHalfLen) * cosA;
      data[ptr++] = (r - tickHalfLen) * sinA;
      data[ptr++] = (r + tickHalfLen) * cosA;
      data[ptr++] = (r + tickHalfLen) * sinA;
    }
  }

  return data;
}

/**
 * Builds the dashed construction circle at `circFrac * rMax` with ~14px dashes.
 */
export function buildConstructionCircle(profile: SpiralProfile): Float32Array {
  const radius = profile.circFrac * profile.rMax;
  const dashCount = Math.max(8, Math.round((Math.PI * radius) / 14));
  const data = new Float32Array(dashCount * 4);
  let ptr = 0;

  for (let i = 0; i < dashCount; i += 1) {
    const t0 = (i / dashCount) * Math.PI * 2;
    const t1 = t0 + Math.PI / dashCount;
    data[ptr++] = radius * Math.cos(t0);
    data[ptr++] = radius * Math.sin(t0);
    data[ptr++] = radius * Math.cos(t1);
    data[ptr++] = radius * Math.sin(t1);
  }

  return data;
}

/**
 * Pure TypeScript mirror of the GLSL asymmetric Gaussian pulse function:
 * sharp leading head, longer trailing tail, golden-conjugate arm dephasing.
 */
export function evaluatePulseGlow(
  aT: number,
  aArm: number,
  timeSec: number,
  speed = SPIRAL_LOOK.pulseSpeed,
  width = SPIRAL_LOOK.pulseWidth,
  count = SPIRAL_LOOK.pulseCount,
): number {
  const raw = aT * count - timeSec * speed + aArm * 0.618;
  const d = raw - Math.floor(raw);
  const s = d - 0.5;
  const sig = width * (s < 0 ? 1.7 : 0.55);
  const g = Math.exp(-0.5 * (s / sig) * (s / sig));
  return g * smoothstep(0.04, 0.14, aT);
}

/**
 * Hue rotation in YIQ color space — exact match for ArtCraft's fragment shader
 * so both WebGL and the Canvas 2D fallback produce identical arm hues.
 */
export function hueRotateRgbYiq(
  rgb: readonly [number, number, number],
  angleRad: number,
): [number, number, number] {
  const [r, g, b] = rgb;
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const i = 0.596 * r - 0.274 * g - 0.322 * b;
  const q = 0.211 * r - 0.523 * g + 0.312 * b;

  const h = Math.atan2(q, i) + angleRad;
  const c = Math.hypot(i, q);
  const ni = c * Math.cos(h);
  const nq = c * Math.sin(h);

  return [
    clamp01(y + 0.956 * ni + 0.621 * nq),
    clamp01(y - 0.272 * ni - 0.647 * nq),
    clamp01(y - 1.106 * ni + 1.703 * nq),
  ];
}
