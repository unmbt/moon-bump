import { useEffect, useRef, type RefObject } from 'react';
import type { ResolvedTheme } from '../lib/theme';
import {
  SPIRAL_LOOK,
  buildConstructionCircle,
  buildSpiralArmMesh,
  buildSpiralTicks,
  clamp01,
  evaluatePulseGlow,
  hueRotateRgbYiq,
  resolveSpiralProfile,
  smoothstep,
} from '../lib/orbitalSpiral';

interface HeroSpiralCanvasProps {
  theme: ResolvedTheme;
  /** Optional element inside the same hero section whose center anchors the spiral origin. */
  anchorRef?: RefObject<HTMLElement | null>;
}

const RIBBON_VERT_SRC = `
precision highp float;
attribute vec2 aPos;
attribute vec2 aN;
attribute float aSide;
attribute float aT;
attribute float aArm;

uniform vec2 uResolution;
uniform vec2 uCenter;
uniform float uSpin;
uniform float uTime;
uniform float uSpeed;
uniform float uWidth;
uniform float uCount;
uniform float uBaseW;
uniform float uPulseW;
uniform float uWaveR;
uniform float uWaveBand;

varying float vG;
varying float vSide;
varying float vArm;

void main() {
  // Band coordinate: comets travel outward (increasing aT),
  // arms dephased by the golden conjugate so they never flash in lockstep.
  // Asymmetric falloff: sharp leading head, longer tail trailing behind.
  float d = fract(aT * uCount - uTime * uSpeed + aArm * 0.618);
  float s = d - 0.5;
  float sig = uWidth * (s < 0.0 ? 1.7 : 0.55);
  float g = exp(-0.5 * (s / sig) * (s / sig));

  // Fade pulses softly out inside the inner birth pocket around the wordmark.
  g *= smoothstep(0.04, 0.14, aT);
  // Radial intro reveal wave sweeping outward from the center.
  g *= clamp((uWaveR - length(aPos)) / max(1.0, uWaveBand), 0.0, 1.0);

  vG = g;
  vSide = aSide;
  vArm = aArm;

  // Ribbon thickness swells above the resting hairline where a colored comet rides.
  float w = uBaseW + uPulseW * g;
  vec2 localP = aPos + aN * aSide * w * 0.5;

  float cs = cos(uSpin);
  float sn = sin(uSpin);
  vec2 rotated = vec2(
    localP.x * cs - localP.y * sn,
    localP.x * sn + localP.y * cs
  );

  // Map Y-up pixel offset around uCenter into clip space (-1..1).
  vec2 px = vec2(uCenter.x + rotated.x, uCenter.y - rotated.y);
  vec2 clip = vec2(
    (px.x / uResolution.x) * 2.0 - 1.0,
    1.0 - (px.y / uResolution.y) * 2.0
  );
  gl_Position = vec4(clip, 0.0, 1.0);
}
`;

const RIBBON_FRAG_SRC = `
precision highp float;
uniform vec3 uColor;
uniform float uAlpha;
uniform vec3 uPulseColor;
uniform float uPulseAlpha;
uniform float uHue;

varying float vG;
varying float vSide;
varying float vArm;

// Hue rotation in YIQ color space (matching ArtCraft's exact glow palette).
vec3 hueRotate(vec3 color, float a) {
  const mat3 toYIQ = mat3(
    0.299, 0.587, 0.114,
    0.596, -0.274, -0.322,
    0.211, -0.523, 0.312
  );
  const mat3 toRGB = mat3(
    1.0, 0.956, 0.621,
    1.0, -0.272, -0.647,
    1.0, -1.106, 1.703
  );
  vec3 yiq = color * toYIQ;
  float h = atan(yiq.z, yiq.y) + a;
  float c = length(yiq.yz);
  return clamp(vec3(yiq.x, c * cos(h), c * sin(h)) * toRGB, 0.0, 1.0);
}

void main() {
  // Soft ribbon cross-fade doubles as sub-pixel antialiasing.
  float edge = 1.0 - smoothstep(0.45, 1.0, abs(vSide));
  float g = clamp(vG, 0.0, 1.0);
  vec3 pulseCol = hueRotate(uPulseColor, vArm * uHue * 6.28318);
  vec3 col = mix(uColor, pulseCol, g);
  float alpha = clamp((uAlpha + uPulseAlpha * g) * edge, 0.0, 1.0);
  // Premultiplied alpha prevents dark halos when compositing over light pages.
  gl_FragColor = vec4(col * alpha, alpha);
}
`;

const LINE_VERT_SRC = `
precision highp float;
attribute vec2 aPos;

uniform vec2 uResolution;
uniform vec2 uCenter;
uniform float uSpin;

void main() {
  float cs = cos(uSpin);
  float sn = sin(uSpin);
  vec2 rotated = vec2(
    aPos.x * cs - aPos.y * sn,
    aPos.x * sn + aPos.y * cs
  );
  vec2 px = vec2(uCenter.x + rotated.x, uCenter.y - rotated.y);
  vec2 clip = vec2(
    (px.x / uResolution.x) * 2.0 - 1.0,
    1.0 - (px.y / uResolution.y) * 2.0
  );
  gl_Position = vec4(clip, 0.0, 1.0);
}
`;

const LINE_FRAG_SRC = `
precision highp float;
uniform vec3 uColor;
uniform float uAlpha;

void main() {
  float a = clamp(uAlpha, 0.0, 1.0);
  gl_FragColor = vec4(uColor * a, a);
}
`;

interface PaletteTarget {
  line: [number, number, number];
  pulse: [number, number, number];
  trackAlpha: number;
  circAlpha: number;
  tickAlpha: number;
  pulseAlpha: number;
  pulseHue: number;
}

function getThemePalette(theme: ResolvedTheme): PaletteTarget {
  if (theme === 'dark') {
    return {
      // Matches ArtCraft's pre-blended --line-strong (#646463 over #060607)
      line: [100 / 255, 102 / 255, 112 / 255],
      // Matches ArtCraft's linear-space #2d81ff for deep jewel-saturated YIQ hues
      pulse: [0.03, 0.22, 1.0],
      trackAlpha: SPIRAL_LOOK.trackAlphaDark,
      circAlpha: SPIRAL_LOOK.circAlphaDark,
      tickAlpha: SPIRAL_LOOK.tickAlphaDark,
      pulseAlpha: SPIRAL_LOOK.pulseAlphaDark,
      pulseHue: SPIRAL_LOOK.pulseHueDark,
    };
  }
  return {
    // Matches ArtCraft's light drafting tracks (graphite lines + colorless ink pulses)
    line: [76 / 255, 80 / 255, 92 / 255],
    pulse: [30 / 255, 34 / 255, 44 / 255],
    trackAlpha: SPIRAL_LOOK.trackAlphaLight,
    circAlpha: SPIRAL_LOOK.circAlphaLight,
    tickAlpha: SPIRAL_LOOK.tickAlphaLight,
    pulseAlpha: SPIRAL_LOOK.pulseAlphaLight,
    pulseHue: SPIRAL_LOOK.pulseHueLight,
  };
}

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function linkProgram(
  gl: WebGLRenderingContext,
  vertSrc: string,
  fragSrc: string,
): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

/**
 * Zero-dependency WebGL 1:1 reproduction of ArtCraft's homepage spiral orbital
 * tracks, fine radial ticks, dashed construction circle, and rotating
 * YIQ hue-spread luminous comet ribbons (with graceful Canvas 2D fallback).
 */
export function HeroSpiralCanvas({ theme, anchorRef }: HeroSpiralCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const themeRef = useRef<ResolvedTheme>(theme);
  themeRef.current = theme;

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const gl = canvas.getContext('webgl', {
      antialias: true,
      alpha: true,
      premultipliedAlpha: true,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });

    const ctx2d = gl ? null : canvas.getContext('2d');
    if (!gl && !ctx2d) return;

    // WebGL setup
    let ribbonProg: WebGLProgram | null = null;
    let lineProg: WebGLProgram | null = null;
    let armVbo: WebGLBuffer | null = null;
    let armIbo: WebGLBuffer | null = null;
    let tickVbo: WebGLBuffer | null = null;
    let circVbo: WebGLBuffer | null = null;

    if (gl) {
      ribbonProg = linkProgram(gl, RIBBON_VERT_SRC, RIBBON_FRAG_SRC);
      lineProg = linkProgram(gl, LINE_VERT_SRC, LINE_FRAG_SRC);
      if (!ribbonProg || !lineProg) {
        if (ribbonProg) gl.deleteProgram(ribbonProg);
        if (lineProg) gl.deleteProgram(lineProg);
        return;
      }
      armVbo = gl.createBuffer();
      armIbo = gl.createBuffer();
      tickVbo = gl.createBuffer();
      circVbo = gl.createBuffer();
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.clearColor(0, 0, 0, 0);
    }

    const rLoc = gl && ribbonProg
      ? {
          aPos: gl.getAttribLocation(ribbonProg, 'aPos'),
          aN: gl.getAttribLocation(ribbonProg, 'aN'),
          aSide: gl.getAttribLocation(ribbonProg, 'aSide'),
          aT: gl.getAttribLocation(ribbonProg, 'aT'),
          aArm: gl.getAttribLocation(ribbonProg, 'aArm'),
          uResolution: gl.getUniformLocation(ribbonProg, 'uResolution'),
          uCenter: gl.getUniformLocation(ribbonProg, 'uCenter'),
          uSpin: gl.getUniformLocation(ribbonProg, 'uSpin'),
          uTime: gl.getUniformLocation(ribbonProg, 'uTime'),
          uSpeed: gl.getUniformLocation(ribbonProg, 'uSpeed'),
          uWidth: gl.getUniformLocation(ribbonProg, 'uWidth'),
          uCount: gl.getUniformLocation(ribbonProg, 'uCount'),
          uBaseW: gl.getUniformLocation(ribbonProg, 'uBaseW'),
          uPulseW: gl.getUniformLocation(ribbonProg, 'uPulseW'),
          uWaveR: gl.getUniformLocation(ribbonProg, 'uWaveR'),
          uWaveBand: gl.getUniformLocation(ribbonProg, 'uWaveBand'),
          uColor: gl.getUniformLocation(ribbonProg, 'uColor'),
          uAlpha: gl.getUniformLocation(ribbonProg, 'uAlpha'),
          uPulseColor: gl.getUniformLocation(ribbonProg, 'uPulseColor'),
          uPulseAlpha: gl.getUniformLocation(ribbonProg, 'uPulseAlpha'),
          uHue: gl.getUniformLocation(ribbonProg, 'uHue'),
        }
      : null;

    const lLoc = gl && lineProg
      ? {
          aPos: gl.getAttribLocation(lineProg, 'aPos'),
          uResolution: gl.getUniformLocation(lineProg, 'uResolution'),
          uCenter: gl.getUniformLocation(lineProg, 'uCenter'),
          uSpin: gl.getUniformLocation(lineProg, 'uSpin'),
          uColor: gl.getUniformLocation(lineProg, 'uColor'),
          uAlpha: gl.getUniformLocation(lineProg, 'uAlpha'),
        }
      : null;

    let cssW = 0;
    let cssH = 0;
    let centerX = 0;
    let centerY = 0;
    let profile = resolveSpiralProfile(1200, 800);
    let armIndexCount = 0;
    let tickVertexCount = 0;
    let circVertexCount = 0;
    let cachedTicks: Float32Array = new Float32Array(0);
    let cachedCirc: Float32Array = new Float32Array(0);

    const rebuildGeometry = () => {
      const rect = container.getBoundingClientRect();
      const nextW = Math.max(1, Math.round(rect.width));
      const nextH = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

      const anchor = anchorRef?.current;
      let nextCenterX = nextW * 0.5;
      let nextCenterY = Math.min(nextH * 0.34, 300);
      if (anchor) {
        const aRect = anchor.getBoundingClientRect();
        nextCenterX = aRect.left - rect.left + aRect.width * 0.5;
        nextCenterY = aRect.top - rect.top + aRect.height * 0.42;
      }

      const geomChanged = nextW !== cssW || nextH !== cssH;
      cssW = nextW;
      cssH = nextH;
      centerX = nextCenterX;
      centerY = nextCenterY;

      if (!geomChanged) return;

      canvas.width = Math.max(1, Math.round(cssW * dpr));
      canvas.height = Math.max(1, Math.round(cssH * dpr));

      // Size spiral relative to visible hero viewport so winding pitch matches ArtCraft 1:1
      const stageH = Math.min(cssH, Math.max(window.innerHeight, 760));
      profile = resolveSpiralProfile(cssW, stageH);

      const armMesh = buildSpiralArmMesh(profile);
      const tickData = buildSpiralTicks(profile, 6);
      const circData = buildConstructionCircle(profile);
      cachedTicks = tickData;
      cachedCirc = circData;

      armIndexCount = armMesh.indexCount;
      tickVertexCount = tickData.length / 2;
      circVertexCount = circData.length / 2;

      if (gl && armVbo && armIbo && tickVbo && circVbo) {
        gl.viewport(0, 0, canvas.width, canvas.height);

        gl.bindBuffer(gl.ARRAY_BUFFER, armVbo);
        gl.bufferData(gl.ARRAY_BUFFER, armMesh.vertices, gl.STATIC_DRAW);

        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, armIbo);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, armMesh.indices, gl.STATIC_DRAW);

        gl.bindBuffer(gl.ARRAY_BUFFER, tickVbo);
        gl.bufferData(gl.ARRAY_BUFFER, tickData, gl.STATIC_DRAW);

        gl.bindBuffer(gl.ARRAY_BUFFER, circVbo);
        gl.bufferData(gl.ARRAY_BUFFER, circData, gl.STATIC_DRAW);
      }
    };

    const initialPalette = getThemePalette(themeRef.current);
    const curPalette: PaletteTarget = {
      line: [...initialPalette.line],
      pulse: [...initialPalette.pulse],
      trackAlpha: initialPalette.trackAlpha,
      circAlpha: initialPalette.circAlpha,
      tickAlpha: initialPalette.tickAlpha,
      pulseAlpha: initialPalette.pulseAlpha,
      pulseHue: initialPalette.pulseHue,
    };

    let elapsed = prefersReduced ? 4.0 : 0;
    let spinRad = 0;
    let lastNow = performance.now();
    let rafId = 0;
    let inView = true;

    const renderFrame = (dt: number) => {
      const target = getThemePalette(themeRef.current);
      const k = prefersReduced ? 1 : 1 - Math.exp(-dt / 0.13);
      for (let i = 0; i < 3; i += 1) {
        curPalette.line[i] += (target.line[i] - curPalette.line[i]) * k;
        curPalette.pulse[i] += (target.pulse[i] - curPalette.pulse[i]) * k;
      }
      curPalette.trackAlpha += (target.trackAlpha - curPalette.trackAlpha) * k;
      curPalette.circAlpha += (target.circAlpha - curPalette.circAlpha) * k;
      curPalette.tickAlpha += (target.tickAlpha - curPalette.tickAlpha) * k;
      curPalette.pulseAlpha += (target.pulseAlpha - curPalette.pulseAlpha) * k;
      curPalette.pulseHue += (target.pulseHue - curPalette.pulseHue) * k;

      if (!prefersReduced) {
        elapsed += dt;
        spinRad += (dt * (SPIRAL_LOOK.spinDegPerMin * Math.PI)) / (180 * 60);
      }

      const introFade = prefersReduced
        ? 1
        : smoothstep(0, 1, clamp01(elapsed / SPIRAL_LOOK.introFadeDurSec));
      const waveT = prefersReduced
        ? 1
        : clamp01(elapsed / SPIRAL_LOOK.introWaveDurSec);
      const waveEased = 1 - Math.pow(1 - waveT, 3);
      const waveR = prefersReduced
        ? 1e6
        : waveEased * profile.b * profile.thetaExit;

      if (gl && ribbonProg && lineProg && rLoc && lLoc) {
        gl.clear(gl.COLOR_BUFFER_BIT);

        // 1. Draw dashed construction circle + radial micro-ticks
        gl.useProgram(lineProg);
        gl.uniform2f(lLoc.uResolution, cssW, cssH);
        gl.uniform2f(lLoc.uCenter, centerX, centerY);
        gl.uniform1f(lLoc.uSpin, spinRad);
        gl.uniform3f(lLoc.uColor, curPalette.line[0], curPalette.line[1], curPalette.line[2]);
        gl.enableVertexAttribArray(lLoc.aPos);

        // Construction circle
        gl.uniform1f(lLoc.uAlpha, curPalette.circAlpha * introFade);
        gl.bindBuffer(gl.ARRAY_BUFFER, circVbo);
        gl.vertexAttribPointer(lLoc.aPos, 2, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.LINES, 0, circVertexCount);

        // Radial ticks
        gl.uniform1f(lLoc.uAlpha, curPalette.tickAlpha * introFade);
        gl.bindBuffer(gl.ARRAY_BUFFER, tickVbo);
        gl.vertexAttribPointer(lLoc.aPos, 2, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.LINES, 0, tickVertexCount);
        gl.disableVertexAttribArray(lLoc.aPos);

        // 2. Draw 6 spiral guide ribbons + glowing colored comet pulses
        gl.useProgram(ribbonProg);
        gl.uniform2f(rLoc.uResolution, cssW, cssH);
        gl.uniform2f(rLoc.uCenter, centerX, centerY);
        gl.uniform1f(rLoc.uSpin, spinRad);
        gl.uniform1f(rLoc.uTime, elapsed);
        gl.uniform1f(rLoc.uSpeed, SPIRAL_LOOK.pulseSpeed);
        gl.uniform1f(rLoc.uWidth, SPIRAL_LOOK.pulseWidth);
        gl.uniform1f(rLoc.uCount, SPIRAL_LOOK.pulseCount);
        gl.uniform1f(rLoc.uBaseW, SPIRAL_LOOK.lineW);
        gl.uniform1f(rLoc.uPulseW, SPIRAL_LOOK.pulseW);
        gl.uniform1f(rLoc.uWaveR, waveR);
        gl.uniform1f(rLoc.uWaveBand, SPIRAL_LOOK.waveBandPx);
        gl.uniform3f(rLoc.uColor, curPalette.line[0], curPalette.line[1], curPalette.line[2]);
        gl.uniform1f(rLoc.uAlpha, curPalette.trackAlpha * introFade);
        gl.uniform3f(rLoc.uPulseColor, curPalette.pulse[0], curPalette.pulse[1], curPalette.pulse[2]);
        gl.uniform1f(rLoc.uPulseAlpha, curPalette.pulseAlpha * introFade);
        gl.uniform1f(rLoc.uHue, curPalette.pulseHue);

        const stride = 7 * 4;
        gl.bindBuffer(gl.ARRAY_BUFFER, armVbo);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, armIbo);

        gl.enableVertexAttribArray(rLoc.aPos);
        gl.vertexAttribPointer(rLoc.aPos, 2, gl.FLOAT, false, stride, 0);
        gl.enableVertexAttribArray(rLoc.aN);
        gl.vertexAttribPointer(rLoc.aN, 2, gl.FLOAT, false, stride, 2 * 4);
        gl.enableVertexAttribArray(rLoc.aSide);
        gl.vertexAttribPointer(rLoc.aSide, 1, gl.FLOAT, false, stride, 4 * 4);
        gl.enableVertexAttribArray(rLoc.aT);
        gl.vertexAttribPointer(rLoc.aT, 1, gl.FLOAT, false, stride, 5 * 4);
        gl.enableVertexAttribArray(rLoc.aArm);
        gl.vertexAttribPointer(rLoc.aArm, 1, gl.FLOAT, false, stride, 6 * 4);

        gl.drawElements(gl.TRIANGLES, armIndexCount, gl.UNSIGNED_SHORT, 0);

        gl.disableVertexAttribArray(rLoc.aPos);
        gl.disableVertexAttribArray(rLoc.aN);
        gl.disableVertexAttribArray(rLoc.aSide);
        gl.disableVertexAttribArray(rLoc.aT);
        gl.disableVertexAttribArray(rLoc.aArm);
      } else if (ctx2d) {
        // Software Canvas 2D fallback when WebGL is unavailable
        const dpr = canvas.width / Math.max(1, cssW);
        ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx2d.clearRect(0, 0, cssW, cssH);
        ctx2d.save();
        ctx2d.translate(centerX, centerY);
        ctx2d.rotate(-spinRad);

        const lr = Math.round(curPalette.line[0] * 255);
        const lg = Math.round(curPalette.line[1] * 255);
        const lb = Math.round(curPalette.line[2] * 255);

        // Construction circle
        ctx2d.strokeStyle = `rgba(${lr}, ${lg}, ${lb}, ${(curPalette.circAlpha * introFade).toFixed(3)})`;
        ctx2d.lineWidth = 1;
        ctx2d.beginPath();
        for (let i = 0; i < cachedCirc.length; i += 4) {
          ctx2d.moveTo(cachedCirc[i], -cachedCirc[i + 1]);
          ctx2d.lineTo(cachedCirc[i + 2], -cachedCirc[i + 3]);
        }
        ctx2d.stroke();

        // Radial ticks
        ctx2d.strokeStyle = `rgba(${lr}, ${lg}, ${lb}, ${(curPalette.tickAlpha * introFade).toFixed(3)})`;
        ctx2d.beginPath();
        for (let i = 0; i < cachedTicks.length; i += 4) {
          ctx2d.moveTo(cachedTicks[i], -cachedTicks[i + 1]);
          ctx2d.lineTo(cachedTicks[i + 2], -cachedTicks[i + 3]);
        }
        ctx2d.stroke();

        // Spiral arms + comets
        const uStart = 0.3 * profile.thetaBirth;
        const uSpan = profile.thetaExit - uStart;
        const steps = 140;
        for (let arm = 0; arm < profile.arms; arm += 1) {
          const armAngle = (arm * Math.PI * 2) / profile.arms;
          const pulseRgb =
            curPalette.pulseHue > 0.001
              ? hueRotateRgbYiq(curPalette.pulse, arm * curPalette.pulseHue * Math.PI * 2)
              : curPalette.pulse;

          // Base guide curve
          ctx2d.strokeStyle = `rgba(${lr}, ${lg}, ${lb}, ${(curPalette.trackAlpha * introFade).toFixed(3)})`;
          ctx2d.lineWidth = 1;
          ctx2d.beginPath();
          for (let n = 0; n <= steps; n += 1) {
            const u = uStart + (n / steps) * uSpan;
            const r = profile.b * u;
            const x = r * Math.cos(u + armAngle);
            const y = -r * Math.sin(u + armAngle);
            if (n === 0) ctx2d.moveTo(x, y);
            else ctx2d.lineTo(x, y);
          }
          ctx2d.stroke();

          // Colored pulses
          const pr = Math.round(pulseRgb[0] * 255);
          const pg = Math.round(pulseRgb[1] * 255);
          const pb = Math.round(pulseRgb[2] * 255);
          for (let n = 0; n < steps; n += 1) {
            const tMid = (n + 0.5) / steps;
            const g = evaluatePulseGlow(tMid, arm, elapsed);
            if (g < 0.04) continue;
            const u0 = uStart + (n / steps) * uSpan;
            const u1 = uStart + ((n + 1) / steps) * uSpan;
            const r0 = profile.b * u0;
            const r1 = profile.b * u1;
            ctx2d.strokeStyle = `rgba(${pr}, ${pg}, ${pb}, ${(curPalette.pulseAlpha * g * introFade).toFixed(3)})`;
            ctx2d.lineWidth = 1 + SPIRAL_LOOK.pulseW * 0.55 * g;
            ctx2d.beginPath();
            ctx2d.moveTo(r0 * Math.cos(u0 + armAngle), -r0 * Math.sin(u0 + armAngle));
            ctx2d.lineTo(r1 * Math.cos(u1 + armAngle), -r1 * Math.sin(u1 + armAngle));
            ctx2d.stroke();
          }
        }
        ctx2d.restore();
      }
    };

    const tick = (now: number) => {
      if (!inView || document.hidden) {
        rafId = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      renderFrame(dt);
      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const startLoop = () => {
      if (rafId || !inView || document.hidden) return;
      lastNow = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      if (!rafId) return;
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    };

    rebuildGeometry();
    renderFrame(0.016);
    if (!prefersReduced) startLoop();

    const ro = new ResizeObserver(() => {
      rebuildGeometry();
      if (prefersReduced) renderFrame(0.016);
    });
    ro.observe(container);
    if (anchorRef?.current) ro.observe(anchorRef.current);

    const io = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting;
        if (inView && !document.hidden) {
          if (prefersReduced) renderFrame(0.016);
          else startLoop();
        } else {
          stopLoop();
        }
      },
      { rootMargin: '400px 0px' },
    );
    io.observe(container);

    const onVisChange = () => {
      if (document.hidden) stopLoop();
      else if (inView && !prefersReduced) startLoop();
    };
    document.addEventListener('visibilitychange', onVisChange);

    return () => {
      stopLoop();
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisChange);
      if (gl) {
        if (armVbo) gl.deleteBuffer(armVbo);
        if (armIbo) gl.deleteBuffer(armIbo);
        if (tickVbo) gl.deleteBuffer(tickVbo);
        if (circVbo) gl.deleteBuffer(circVbo);
        if (ribbonProg) gl.deleteProgram(ribbonProg);
        if (lineProg) gl.deleteProgram(lineProg);
      }
    };
  }, [anchorRef]);

  // Trigger a single repaint in reduced-motion mode when theme changes
  useEffect(() => {
    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!prefersReduced) return;
    window.dispatchEvent(new Event('resize'));
  }, [theme]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      data-testid="hero-spiral-canvas"
      className="pointer-events-none absolute inset-y-0 right-0 left-0 overflow-hidden select-none lg:-right-[60px]"
      style={{
        maskImage:
          'linear-gradient(to bottom, black 0%, black 76%, rgba(0,0,0,0.45) 90%, transparent 100%)',
        WebkitMaskImage:
          'linear-gradient(to bottom, black 0%, black 76%, rgba(0,0,0,0.45) 90%, transparent 100%)',
      }}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
