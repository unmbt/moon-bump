import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyWheelInput,
  countUpValue,
  createDoubleShiftDetector,
  easeOutCubic,
  formatThousands,
  splitCjkPhrases,
  splitHighlight,
} from './interaction';
import { buildHeadingIndex, searchPalette, suggestDocs } from './search';
import { computeReadingProgress } from './scrollTimeline';
import {
  buildFeatherMaskGradient,
  buildRulerTicks,
  compactHeadingLabel,
  computeBezierPoint,
  computeJumpDurationMs,
  computeRulerMap,
  computeStaggeredCharProgress,
  resolveVerticalCollisions,
} from './rulerMath';
import {
  SPIRAL_SEGMENTS,
  buildConstructionCircle,
  buildSpiralArmMesh,
  buildSpiralTicks,
  evaluatePulseGlow,
  hueRotateRgbYiq,
  resolveSpiralProfile,
} from './orbitalSpiral';
import {
  WAVE_KEYFRAME_COUNT,
  WAVE_SAMPLES,
  buildWaveClipKeyframes,
  computeWaveAmplitude,
  computeWaveY,
  evaluateCubicBezier,
  spawnCrestParticles,
  stepWaveParticles,
  type WaveParticle,
} from './themeTransition';

test('double Shift fires only for two quick clean taps', () => {
  const d = createDoubleShiftDetector(400, 350);
  d.keydown('Shift', 0);
  assert.equal(d.keyup('Shift', 80), false);
  d.keydown('Shift', 200);
  assert.equal(d.keyup('Shift', 260), true);

  // Too slow between taps
  d.keydown('Shift', 1000);
  d.keyup('Shift', 1060);
  d.keydown('Shift', 1600);
  assert.equal(d.keyup('Shift', 1660), false);

  // Typing an uppercase letter in between cancels the sequence
  d.reset();
  d.keydown('Shift', 3000);
  d.keyup('Shift', 3050);
  d.keydown('Shift', 3100);
  d.keydown('A', 3120);
  assert.equal(d.keyup('Shift', 3150), false);

  // Holding Shift too long is not a tap
  d.reset();
  d.keydown('Shift', 5000);
  d.keyup('Shift', 5050);
  d.keydown('Shift', 5100);
  d.keydown('Shift', 5300, true);
  assert.equal(d.keyup('Shift', 5600), false);

  // A third tap after a fire starts a fresh sequence
  d.reset();
  d.keydown('Shift', 7000);
  d.keyup('Shift', 7040);
  d.keydown('Shift', 7100);
  assert.equal(d.keyup('Shift', 7140), true);
  d.keydown('Shift', 7200);
  assert.equal(d.keyup('Shift', 7240), false);
});

test('CJK headline phrases split after punctuation', () => {
  assert.deepEqual(splitCjkPhrases('月升则潮起，版本有序，更迭有据。'), [
    '月升则潮起，',
    '版本有序，',
    '更迭有据。',
  ]);
  assert.deepEqual(splitCjkPhrases('先有契约，后有代码。'), ['先有契约，', '后有代码。']);
  assert.deepEqual(splitCjkPhrases('no punctuation'), ['no punctuation']);
  assert.deepEqual(splitCjkPhrases(''), []);
});

test('search highlight splits case-insensitive multi-term matches', () => {
  assert.deepEqual(splitHighlight('Moonset Status verbose', 'status'), [
    { text: 'Moonset ', match: false },
    { text: 'Status', match: true },
    { text: ' verbose', match: false },
  ]);
  const multi = splitHighlight('版本规划与发布', '规划 发布');
  assert.deepEqual(
    multi.filter((s) => s.match).map((s) => s.text),
    ['规划', '发布'],
  );
  assert.deepEqual(splitHighlight('a(b)c', '(b)'), [
    { text: 'a', match: false },
    { text: '(b)', match: true },
    { text: 'c', match: false },
  ]);
  assert.deepEqual(splitHighlight('plain', '  '), [{ text: 'plain', match: false }]);
});

test('wheel classifier smooths notched wheels but leaves trackpads native', () => {
  // Line-mode wheel (Firefox) is always discrete
  assert.equal(classifyWheelInput(3, 1, 0, -Infinity).discrete, true);
  // Chromium notched wheel: 100px pixel deltas
  assert.equal(classifyWheelInput(100, 0, 0, -Infinity).discrete, true);
  // Trackpad: small deltas
  const fine = classifyWheelInput(6, 0, 1000, -Infinity);
  assert.equal(fine.discrete, false);
  assert.equal(fine.lastFineAt, 1000);
  // A fast flick right after fine events stays native (sticky window)
  assert.equal(classifyWheelInput(120, 0, 1100, fine.lastFineAt).discrete, false);
  // Long after the gesture, a big delta is discrete again
  assert.equal(classifyWheelInput(120, 0, 2000, fine.lastFineAt).discrete, true);
});

test('count-up easing is monotonic and lands exactly on target', () => {
  assert.equal(easeOutCubic(0), 0);
  assert.equal(easeOutCubic(1), 1);
  assert.ok(easeOutCubic(0.5) > 0.5);
  assert.equal(countUpValue(1495, 1), 1495);
  assert.equal(countUpValue(1495, 0), 0);
  assert.ok(countUpValue(1495, 0.3) < countUpValue(1495, 0.6));
  assert.equal(formatThousands(1495), '1,495');
});

test('reading progress maps article scroll to [0, 1]', () => {
  assert.equal(computeReadingProgress(200, 3000, 900), 0);
  assert.equal(computeReadingProgress(64, 3000, 900), 0);
  const mid = computeReadingProgress(64 - 1082, 3000, 900);
  assert.ok(Math.abs(mid - 0.5) < 0.001);
  assert.equal(computeReadingProgress(-5000, 3000, 900), 1);
  // Short article that fits entirely on screen
  assert.equal(computeReadingProgress(64, 400, 900), 1);
});

test('palette search returns documents and deep-linkable headings', () => {
  const contents = {
    'docs/workflow.md': '# 执行流程\n\n## moon-bump workspace\n\ntext about lifecycle scripts\n\n### 推送标签\n',
    'docs/configuration.md': '# 配置\n\n## bump.config.json 配置文件\n',
  };
  const index = buildHeadingIndex(contents);
  assert.ok(index.some((e) => e.heading.text === 'moon-bump workspace'));

  const hits = searchPalette('workspace', contents, index);
  assert.ok(hits.some((h) => h.kind === 'doc' && h.item.slug === 'workflow'));
  const heading = hits.find((h) => h.kind === 'heading');
  assert.ok(heading && heading.kind === 'heading');
  assert.equal(heading.item.slug, 'workflow');
  assert.equal(heading.heading.text, 'moon-bump workspace');

  assert.deepEqual(searchPalette('   ', contents, index), []);
});

test('unknown slugs get relevant suggestions with a guide fallback', () => {
  const suggestions = suggestDocs('skills/troubleshoot');
  assert.ok(suggestions.length > 0);
  assert.ok(suggestions[0].slug.includes('troubleshooting'));
  assert.equal(suggestDocs('zzzz-unknown').length, 4);
});

test('ocean wave theme transition surges up for dark, down for light, and drives particles', () => {
  const geom = {
    originX: 1200,
    originY: 32,
    viewportWidth: 1440,
    viewportHeight: 900,
  };

  // Bézier progress curve lands cleanly on [0, 1], rises monotonically, and eases out smoothly
  assert.equal(evaluateCubicBezier(0), 0);
  assert.equal(evaluateCubicBezier(1), 1);
  assert.ok(evaluateCubicBezier(0.25) < evaluateCubicBezier(0.5));
  assert.ok(evaluateCubicBezier(0.5) > 0.55); // asymmetric tidal ease-out surge
  assert.ok(evaluateCubicBezier(0.5) < evaluateCubicBezier(0.75));

  // Amplitude is 0 at boundaries and swells smoothly in the middle
  assert.equal(computeWaveAmplitude(0, geom.viewportHeight), 0);
  assert.ok(computeWaveAmplitude(0.5, geom.viewportHeight) > 40);
  assert.ok(computeWaveAmplitude(1, geom.viewportHeight) < 0.001);

  // Dark tide surges upward from below viewport to above viewport
  assert.ok(computeWaveY(720, 0, geom, 'dark') > geom.viewportHeight);
  assert.ok(computeWaveY(720, 1, geom, 'dark') < 0);

  // Light tide cascades downward from above viewport to below viewport
  assert.ok(computeWaveY(720, 0, geom, 'light') < 0);
  assert.ok(computeWaveY(720, 1, geom, 'light') > geom.viewportHeight);

  // Every WAAPI clip-path keyframe has identical M + (SAMPLES+2) L + Z command signature
  const darkFrames = buildWaveClipKeyframes(geom, 'dark');
  const lightFrames = buildWaveClipKeyframes(geom, 'light');
  assert.equal(darkFrames.length, WAVE_KEYFRAME_COUNT + 1);
  assert.equal(lightFrames.length, WAVE_KEYFRAME_COUNT + 1);
  const sig = (d: string) => d.replace(/[^MLZ]/g, '');
  const expectedSig = `M${'L'.repeat(WAVE_SAMPLES + 2)}Z`;
  assert.equal(sig(darkFrames[0]), expectedSig);
  assert.equal(sig(darkFrames[Math.floor(darkFrames.length / 2)]), expectedSig);
  assert.equal(sig(darkFrames[darkFrames.length - 1]), expectedSig);
  assert.equal(sig(lightFrames[Math.floor(lightFrames.length / 2)]), expectedSig);

  // Particle emitter spawns along the crest and physics loop ages & expires them cleanly
  const pool: WaveParticle[] = [];
  let seed = 0.13;
  const deterministicRand = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  spawnCrestParticles(pool, 20, 0.5, geom, 'dark', 100, deterministicRand);
  assert.equal(pool.length, 20);
  const y0 = pool[0].y;
  stepWaveParticles(pool, 0.016, 'dark');
  assert.notEqual(pool[0].y, y0);

  // Advance enough time for all particles to expire
  for (let i = 0; i < 60; i++) {
    stepWaveParticles(pool, 0.04, 'dark');
  }
  assert.equal(pool.length, 0);
});

test('doc ruler math maps 0..100% ticks, Bézier arcs, staggered chars, and collision-free labels', () => {
  const map = computeRulerMap(900, 64, 14);
  assert.equal(map.base, 78);
  assert.equal(map.span, 808);
  assert.equal(map.drift(0), 78);
  assert.ok(Math.abs(900 + map.drift(1) - (map.base + map.span)) < 0.001);
  assert.equal(map.progressToY(0), map.base);
  assert.equal(map.progressToY(1), map.base + map.span);
  assert.equal(map.yToProgress(map.base), 0);
  assert.equal(map.yToProgress(map.base + map.span), 1);

  const ticks = buildRulerTicks(4000, 1, 5);
  assert.equal(ticks.length, 101);
  assert.equal(ticks[0].major, true);
  assert.equal(ticks[5].major, true);
  assert.equal(ticks[3].major, false);
  assert.equal(ticks[100].docY, 4000);

  const start = { x: 400, y: 120 };
  const end = { x: 1100, y: 90 };
  assert.deepEqual(computeBezierPoint(start, end, 0, -30), start);
  assert.deepEqual(computeBezierPoint(start, end, 1, -30), end);
  const mid = computeBezierPoint(start, end, 0.5, -30);
  assert.ok(mid.x < (start.x + end.x) / 2);

  const first = computeStaggeredCharProgress(0.35, 0, 6, 0.14, true);
  const last = computeStaggeredCharProgress(0.35, 5, 6, 0.14, true);
  assert.ok(last > first);
  assert.equal(computeStaggeredCharProgress(0, 0, 6, 0.14, true), 0);
  assert.equal(computeStaggeredCharProgress(1, 0, 6, 0.14, true), 1);

  const separated = resolveVerticalCollisions([100, 102, 104, 105], 20, 80, 800);
  for (let i = 1; i < separated.length; i += 1) {
    assert.ok(separated[i] - separated[i - 1] >= 19.99);
  }
  assert.ok(separated[0] >= 80 && separated[separated.length - 1] <= 800);

  assert.equal(compactHeadingLabel('快速上手', 16), '快速上手');
  assert.ok(compactHeadingLabel('生命周期脚本与 annotated tag 推送流程', 16).endsWith('…'));

  assert.ok(computeJumpDurationMs(100, 900) < computeJumpDurationMs(2500, 900));
  assert.ok(buildFeatherMaskGradient('right').startsWith('linear-gradient(to left, black 42%'));
});

test('orbital spiral geometry builds 6 desktop arms, micro-ticks, dashed circle, and YIQ pulses', () => {
  const desktop = resolveSpiralProfile(1440, 900);
  assert.equal(desktop.mobile, false);
  assert.equal(desktop.arms, 6);
  assert.equal(desktop.ticksPerArm, 16);

  const mobile = resolveSpiralProfile(390, 844);
  assert.equal(mobile.mobile, true);
  assert.equal(mobile.arms, 3);

  const mesh = buildSpiralArmMesh(desktop);
  assert.equal(mesh.vertexCount, 6 * (SPIRAL_SEGMENTS + 1) * 2);
  assert.equal(mesh.indexCount, 6 * SPIRAL_SEGMENTS * 6);

  const ticks = buildSpiralTicks(desktop, 6);
  assert.equal(ticks.length, 6 * 16 * 4);
  const dx = ticks[2] - ticks[0];
  const dy = ticks[3] - ticks[1];
  assert.ok(Math.abs(Math.hypot(dx, dy) - 12) < 0.01);

  const circ = buildConstructionCircle(desktop);
  assert.ok(circ.length >= 8 * 4);
  const r0 = Math.hypot(circ[0], circ[1]);
  assert.ok(Math.abs(r0 - desktop.circFrac * desktop.rMax) < 0.01);

  assert.equal(evaluatePulseGlow(0.02, 0, 0), 0);
  const peakT = 0.5 / 3;
  assert.ok(evaluatePulseGlow(peakT - 0.02, 0, 0) > evaluatePulseGlow(peakT + 0.02, 0, 0));

  const blue: [number, number, number] = [45 / 255, 129 / 255, 1];
  const same = hueRotateRgbYiq(blue, 0);
  assert.ok(Math.abs(same[0] - blue[0]) < 0.02 && Math.abs(same[2] - blue[2]) < 0.02);
  const rotated = hueRotateRgbYiq(blue, 0.4 * Math.PI * 2);
  assert.ok(Math.hypot(rotated[0] - blue[0], rotated[1] - blue[1], rotated[2] - blue[2]) > 0.4);
});
