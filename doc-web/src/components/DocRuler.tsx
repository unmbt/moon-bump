import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import type { DocHeading } from '../lib/markdown';
import {
  buildFeatherMaskGradient,
  buildRulerTicks,
  clamp01,
  compactHeadingLabel,
  computeBezierPoint,
  computeRulerMap,
  computeStaggeredCharProgress,
  easeInOutCubic,
  resolveVerticalCollisions,
} from '../lib/rulerMath';
import {
  HEADER_OFFSET_PX,
  animateScrollToY,
  cancelAnimatedScroll,
} from '../lib/scrollTo';

interface DocRulerProps {
  slug: string;
  routeBase: string;
  headings: DocHeading[];
  articleRef: RefObject<HTMLElement | null>;
  contentReady: boolean;
  /** Whether clicking a section updates window.location.hash (true on docs, false on home). */
  updateHash?: boolean;
  /** Accessible label for the scrollbar rail. */
  ariaLabel?: string;
}

type RulerMode = 'full' | 'static' | null;

interface CharMetrics {
  adv: number[];
  cum: number[];
  total: number;
}

interface MeasuredSection {
  id: string;
  label: string;
  rawText: string;
  anchor: number;
  bottom: number;
}

interface HeroCharMetric {
  el: HTMLElement;
  baseX: number;
  baseDocY: number;
  width: number;
  height: number;
  accent: boolean;
}

interface HeroTitleState {
  ready: boolean;
  h1El: HTMLElement | null;
  chars: HeroCharMetric[];
  fontPx: number;
  topDocY: number;
  adv: number[];
  cum: number[];
  total: number;
  rawText: string;
}

interface HeroMirrorRenderSpec {
  chars: string[];
  fontPx: number;
  fontWeight: string;
  fontFamily: string;
}

const NAV_H = 64;
const RAIL_W = 60;
const EDGE_PAD = 14;
const HEADING_PX = 20;
const RIDING_PX = 14;
const QUEUE_PX = 13;
const TITLE_DOCK_PX = 13.5;
const TEXT_PAD = 6;
const MAJOR_LEN = 18;
const MINOR_LEN = 9;
const ZOOM_IN_DELAY_MS = 140;
const ZOOM_OUT_DELAY_MS = 150;
const ZOOM_LERP = 10;
const DRAG_LERP = 14;
const VEL_RADIUS = 180;
const VEL_MAX = 0.62;
const YIELD_PAD = 24;
const FLIP_ZONE = 180;
const DETACH_ZONE = 210;
const HERO_LEAD = 24;
const HERO_ZONE = 240;

const RAIL_FEATHER_MASK = buildFeatherMaskGradient('right', 42, 2.2);
const TOP_POOL_MASK =
  'radial-gradient(100% 100% at 100% 0%, black 38%, rgba(0,0,0,0.82) 56%, rgba(0,0,0,0.48) 72%, rgba(0,0,0,0.2) 86%, rgba(0,0,0,0.05) 94%, transparent 97%)';
const BOTTOM_POOL_MASK =
  'radial-gradient(100% 100% at 100% 100%, black 38%, rgba(0,0,0,0.82) 56%, rgba(0,0,0,0.48) 72%, rgba(0,0,0,0.2) 86%, rgba(0,0,0,0.05) 94%, transparent 97%)';

function measureCharMetricsMap(labels: string[]): Record<string, CharMetrics> {
  if (typeof document === 'undefined' || labels.length === 0) return {};
  const probe = document.createElement('div');
  probe.className = 'font-display font-semibold';
  probe.style.cssText =
    'position:fixed;left:-9999px;top:0;visibility:hidden;white-space:pre;font-size:100px;line-height:1;pointer-events:none;';
  document.body.appendChild(probe);

  const result: Record<string, CharMetrics> = {};
  try {
    for (const label of labels) {
      if (result[label]) continue;
      probe.textContent = '';
      const chars = Array.from(label);
      const spans = chars.map((ch) => {
        const s = document.createElement('span');
        s.textContent = ch === ' ' ? '\u00A0' : ch;
        probe.appendChild(s);
        return s;
      });
      const adv = spans.map((s) => s.getBoundingClientRect().width / 100);
      const cum: number[] = [];
      let total = 0;
      for (const w of adv) {
        cum.push(total);
        total += w;
      }
      result[label] = { adv, cum, total };
    }
  } finally {
    probe.remove();
  }
  return result;
}

/**
 * ArtCraft-inspired right-edge ruler scrollbar + zoom-out minimap + per-character
 * flying-headline directory tailored for documentation & landing pages.
 */
export function DocRuler({
  slug,
  routeBase,
  headings,
  articleRef,
  contentReady,
  updateHash = true,
  ariaLabel = '文档阅读进度标尺',
}: DocRulerProps) {
  const [mode, setMode] = useState<RulerMode>(null);
  const [geom, setGeom] = useState({ docH: 0, vh: 0, vw: 0 });
  const [sections, setSections] = useState<MeasuredSection[]>([]);
  const [metricsMap, setMetricsMap] = useState<Record<string, CharMetrics> | null>(null);
  const [heroMirrorSpec, setHeroMirrorSpec] = useState<HeroMirrorRenderSpec | null>(null);

  const railRef = useRef<HTMLDivElement>(null);
  const ticksWrapRef = useRef<HTMLDivElement>(null);
  const tickRowRefs = useRef<Array<HTMLDivElement | null>>([]);
  const tickBarRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const tickLabelRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const bracketRef = useRef<HTMLDivElement>(null);
  const needleRef = useRef<HTMLDivElement>(null);
  const readoutRef = useRef<HTMLSpanElement>(null);
  const digitColRefs = useRef<Array<HTMLSpanElement | null>>([null, null, null]);
  const ghostWrapRef = useRef<HTMLDivElement>(null);
  const ghostBarRef = useRef<HTMLDivElement>(null);
  const topPoolRef = useRef<HTMLDivElement>(null);
  const bottomPoolRef = useRef<HTMLDivElement>(null);
  const heroHitRef = useRef<HTMLAnchorElement>(null);
  const heroMirrorRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const sectionNodesRef = useRef<
    Array<{ hit: HTMLAnchorElement | null; letters: Array<HTMLSpanElement | null> }>
  >([]);

  const heroTitleRef = useRef<HeroTitleState>({
    ready: false,
    h1El: null,
    chars: [],
    fontPx: 36,
    topDocY: 0,
    adv: [],
    cum: [],
    total: 0,
    rawText: '',
  });

  // Mutable animation state (mutated inside rAF with 0 React re-renders)
  const animRef = useRef({
    lastY: 0,
    vel: 0,
    prevPct: -1,
    prevDigits: [-1, -1, -1],
    readoutAbove: false,
    zoomIntent: false,
    zoomTimer: 0,
    zoomP: 0,
    zoomWrote: false,
    dragging: false,
    dragStartY: 0,
    dragMoved: 0,
    dragTargetY: 0,
    ghostActive: false,
    ghostY: 0,
    ghostPulseUntil: 0,
    hoverSection: -2, // -2 = none, -1 = hero H1, >= 0 = section index
    heroHoverBlend: 0,
    heroFlashUntil: 0,
    sectionHoverBlend: new Float32Array(0),
    sectionFlashUntil: new Float32Array(0),
    introStartAt: 0,
    jumping: false,
    armedSnap: true,
    snapping: false,
    snapSince: null as number | null,
    geom: { docH: 0, vh: 0, vw: 0 },
  });
  animRef.current.geom = geom;

  const h2Headings = useMemo(() => {
    const h2 = headings.filter((h) => h.level === 2);
    return h2.length > 0 ? h2 : headings.filter((h) => h.level === 3);
  }, [headings]);

  // Detect desktop fine-pointer + reduced motion
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const isMobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    const mqDesktop = window.matchMedia(
      '(pointer: fine) and (hover: hover) and (min-width: 1024px)',
    );
    const mqMotion = window.matchMedia('(prefers-reduced-motion: no-preference)');
    const update = () => {
      if (isMobileUa || !mqDesktop.matches) {
        setMode(null);
      } else {
        setMode(mqMotion.matches ? 'full' : 'static');
      }
    };
    update();
    mqDesktop.addEventListener('change', update);
    mqMotion.addEventListener('change', update);
    return () => {
      mqDesktop.removeEventListener('change', update);
      mqMotion.removeEventListener('change', update);
    };
  }, []);

  // Hide native scrollbar on <html> only while the full doc ruler is active
  useEffect(() => {
    if (mode !== 'full') return;
    const root = document.documentElement;
    root.dataset.docRuler = 'on';
    return () => {
      delete root.dataset.docRuler;
    };
  }, [mode]);

  // Reset hero H1 inline styles cleanly on unmount or doc change
  const resetHeroChars = () => {
    for (const item of heroTitleRef.current.chars) {
      item.el.style.opacity = '';
    }
    for (const mirror of heroMirrorRefs.current) {
      if (mirror) mirror.style.opacity = '0';
    }
    heroTitleRef.current.ready = false;
    heroTitleRef.current.h1El = null;
    heroTitleRef.current.chars = [];
  };

  // Observe document geometry changes
  useEffect(() => {
    if (!mode || !contentReady) return;
    const measureGeom = () => {
      const next = {
        docH: document.documentElement.scrollHeight,
        vh: window.innerHeight,
        vw: window.innerWidth,
      };
      setGeom((prev) =>
        prev.docH === next.docH && prev.vh === next.vh && prev.vw === next.vw
          ? prev
          : next,
      );
    };
    measureGeom();
    const ro = new ResizeObserver(measureGeom);
    ro.observe(document.body);
    window.addEventListener('resize', measureGeom);
    document.fonts?.ready.then(measureGeom).catch(() => undefined);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measureGeom);
    };
  }, [mode, contentReady, slug]);

  // Measure H2 anchors AND the article's H1 character origin positions
  useEffect(() => {
    if (!mode || !contentReady || !geom.docH) return;

    const measureAll = () => {
      // 1. Measure H2 sections
      const measured: MeasuredSection[] = [];
      for (const h of h2Headings) {
        const el = document.getElementById(h.id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        measured.push({
          id: h.id,
          label: compactHeadingLabel(h.text, 16),
          rawText: h.text,
          anchor: rect.top + window.scrollY,
          bottom: rect.bottom + window.scrollY,
        });
      }
      setSections(measured);
      animRef.current.sectionHoverBlend = new Float32Array(measured.length);
      animRef.current.sectionFlashUntil = new Float32Array(measured.length);

      // 2. Measure H1 character origin coordinates (in normal document flow; mirror renders in fixed layer)
      const article = articleRef.current;
      const h1 = article?.querySelector<HTMLElement>('[data-doc-hero-title="true"]') ?? null;
      if (h1 && mode === 'full') {
        const charEls = Array.from(
          h1.querySelectorAll<HTMLElement>('[data-doc-title-char]'),
        );
        for (const el of charEls) {
          el.style.opacity = '';
        }
        const computed = window.getComputedStyle(h1);
        const computedFontPx = parseFloat(computed.fontSize) || 36;
        const computedFontWeight = computed.fontWeight || '700';
        const computedFontFamily = computed.fontFamily || '';
        const chars: HeroCharMetric[] = [];
        const charTexts: string[] = [];
        const adv: number[] = [];
        const cum: number[] = [];
        let total = 0;
        let minTop = Number.POSITIVE_INFINITY;

        for (const el of charEls) {
          const rect = el.getBoundingClientRect();
          const baseX = rect.left + rect.width / 2;
          const baseDocY = rect.top + window.scrollY + rect.height / 2;
          if (rect.top + window.scrollY < minTop) {
            minTop = rect.top + window.scrollY;
          }
          const normW = Math.max(0.25, rect.width / computedFontPx);
          chars.push({
            el,
            baseX,
            baseDocY,
            width: rect.width,
            height: rect.height,
            accent: el.dataset.accentChar === 'true',
          });
          charTexts.push(el.textContent ?? '');
          cum.push(total);
          adv.push(normW);
          total += normW;
        }

        heroTitleRef.current = {
          ready: chars.length > 0,
          h1El: h1,
          chars,
          fontPx: computedFontPx,
          topDocY: Number.isFinite(minTop) ? minTop : 0,
          adv,
          cum,
          total,
          rawText: h1.getAttribute('aria-label') ?? '',
        };
        heroMirrorRefs.current.length = chars.length;
        setHeroMirrorSpec((prev) =>
          prev &&
          prev.fontPx === computedFontPx &&
          prev.fontWeight === computedFontWeight &&
          prev.fontFamily === computedFontFamily &&
          prev.chars.length === charTexts.length &&
          prev.chars.every((c, i) => c === charTexts[i])
            ? prev
            : {
                chars: charTexts,
                fontPx: computedFontPx,
                fontWeight: computedFontWeight,
                fontFamily: computedFontFamily,
              },
        );
      } else {
        resetHeroChars();
        setHeroMirrorSpec(null);
      }
    };

    const rafId = window.requestAnimationFrame(measureAll);
    document.fonts?.ready.then(measureAll).catch(() => undefined);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [mode, contentReady, geom, h2Headings, slug, articleRef]);

  // Clean up H1 transforms when leaving doc or changing slug
  useEffect(() => {
    return () => {
      resetHeroChars();
      window.clearTimeout(animRef.current.zoomTimer);
      cancelAnimatedScroll();
    };
  }, [slug, mode]);

  // Pre-measure per-character widths for all H2 labels
  const labelKey = useMemo(() => sections.map((s) => s.label).join('|'), [sections]);
  useEffect(() => {
    if (mode !== 'full' || sections.length === 0) {
      setMetricsMap(null);
      return;
    }
    let alive = true;
    const run = () => {
      if (!alive) return;
      setMetricsMap(measureCharMetricsMap(sections.map((s) => s.label)));
    };
    if (document.fonts?.ready) {
      document.fonts.ready.then(run).catch(run);
    } else {
      run();
    }
    return () => {
      alive = false;
    };
  }, [mode, labelKey, sections]);

  // Build 101 ticks (0%..100%)
  const ticks = useMemo(() => {
    if (!mode || !geom.docH) return [];
    const list = buildRulerTicks(geom.docH, 1, 5, 0.78, 0.34);
    tickRowRefs.current.length = list.length;
    tickBarRefs.current.length = list.length;
    tickLabelRefs.current.length = list.length;
    return list;
  }, [mode, geom.docH]);

  // Restart cascade intro animation when entering a new document
  useEffect(() => {
    if (mode !== 'full') return;
    animRef.current.introStartAt = performance.now();
    animRef.current.lastY = window.scrollY;
    animRef.current.vel = 0;
    animRef.current.prevPct = -1;
    animRef.current.prevDigits = [-1, -1, -1];
  }, [mode, slug]);

  // Main 60/120fps rAF loop driving ruler, odometer, H1 char-flight, and H2 Bézier TOC
  useEffect(() => {
    if (mode !== 'full' || !geom.docH) return;

    let rafId = 0;
    let lastNow = performance.now();
    const railSpans: Array<{ top: number; bottom: number; k: number }> = [];

    const onUserScrollIntent = () => {
      animRef.current.armedSnap = true;
    };
    window.addEventListener('wheel', onUserScrollIntent, { passive: true });
    window.addEventListener('touchmove', onUserScrollIntent, { passive: true });
    window.addEventListener('keydown', onUserScrollIntent);

    const frame = (now: number) => {
      rafId = window.requestAnimationFrame(frame);

      const state = animRef.current;
      const { docH, vh, vw } = state.geom;
      if (!vh || !docH) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      // Smooth drag scrubbing when pointer is held on the ruler
      if (state.dragging) {
        const curY = window.scrollY;
        const nextY = curY + (state.dragTargetY - curY) * (1 - Math.exp(-DRAG_LERP * dt));
        if (Math.abs(nextY - curY) > 0.25) {
          window.scrollTo({ top: nextY, behavior: 'instant' as ScrollBehavior });
        }
      }

      const scrollY = window.scrollY;
      const maxScroll = Math.max(1, docH - vh);
      const progress = clamp01(scrollY / maxScroll);
      const map = computeRulerMap(vh, NAV_H, EDGE_PAD);
      const drift = map.drift(progress);

      // Exponentially smoothed scroll velocity (px/s)
      const instantVel = (scrollY - state.lastY) / dt;
      state.lastY = scrollY;
      state.vel += (instantVel - state.vel) * (1 - Math.exp(-6 * dt));

      // 1. Update 1:1 ruler container
      if (ticksWrapRef.current) {
        ticksWrapRef.current.style.transform = `translate3d(0, ${-scrollY + drift}px, 0)`;
      }

      // 2. Update needle + rolling 3-digit odometer percentage
      const needleY = map.progressToY(progress);
      if (needleRef.current) {
        needleRef.current.style.transform = `translate3d(0, ${needleY}px, 0)`;
        needleRef.current.style.opacity = String(clamp01(progress / 0.015));
      }
      const flipAbove = needleY > vh - 30;
      if (readoutRef.current && flipAbove !== state.readoutAbove) {
        state.readoutAbove = flipAbove;
        readoutRef.current.style.top = flipAbove ? '-15px' : '5px';
      }
      const pctInt = Math.round(progress * 100);
      if (pctInt !== state.prevPct) {
        state.prevPct = pctInt;
        railRef.current?.setAttribute('aria-valuenow', String(pctInt));
        const padded = String(pctInt).padStart(3, '0');
        for (let d = 0; d < 3; d += 1) {
          const digit = padded.charCodeAt(d) - 48;
          if (digit !== state.prevDigits[d]) {
            state.prevDigits[d] = digit;
            const col = digitColRefs.current[d];
            if (col) col.style.transform = `translateY(${-digit}em)`;
          }
        }
      }

      // 3. Smooth hover zoom-out minimap state (0 -> 1)
      const zoomTarget = state.zoomIntent || state.dragging ? 1 : 0;
      state.zoomP += (zoomTarget - state.zoomP) * (1 - Math.exp(-ZOOM_LERP * dt));
      if (zoomTarget === 0 && state.zoomP < 0.0005) state.zoomP = 0;
      if (zoomTarget === 1 && state.zoomP > 0.9995) state.zoomP = 1;
      const zoomP = state.zoomP;
      const zoomEased = easeInOutCubic(zoomP);

      // Viewport bracket while zoomed
      if (bracketRef.current) {
        bracketRef.current.style.transform = `translate3d(0, ${map.base + (scrollY / docH) * map.span}px, 0)`;
        bracketRef.current.style.height = `${Math.max(12, (vh / docH) * map.span)}px`;
        bracketRef.current.style.opacity = String(zoomP);
      }

      // Hover ghost crosshair line
      if (ghostWrapRef.current) {
        if (state.ghostActive) {
          const pulse = clamp01((state.ghostPulseUntil - now) / 420);
          ghostWrapRef.current.style.transform = `translate3d(0, ${state.ghostY}px, 0)`;
          ghostWrapRef.current.style.opacity = String(Math.min(1, 0.28 + 0.72 * zoomP + 0.35 * pulse));
        } else {
          ghostWrapRef.current.style.opacity = '0';
        }
      }

      // 4. Compute section choreography & H1 title flight
      railSpans.length = 0;

      const secCount = sections.length;
      const hero = heroTitleRef.current;

      // Adapt slot spacing gracefully if a document has many H2 sections
      const maxStackHeight = Math.max(180, vh - NAV_H - 130);
      const queueSlot = Math.max(16, Math.min(22, Math.floor(maxStackHeight / Math.max(5, secCount + 2))));
      const topPad = 24;
      const currentGap = 20;
      const queuePad = 32;
      const topBaseY = NAV_H + topPad;
      const bottomBaseY = vh - queuePad;
      const thresholdY = NAV_H + vh * 0.14;
      const railCenterX = vw - RAIL_W / 2;

      // Compute H1 flight progress (0 = sitting in article, 1 = docked at top of right directory)
      let heroFlightP = 0;
      if (hero.ready) {
        const heroStartY = Math.max(0, hero.topDocY - NAV_H - HERO_LEAD);
        heroFlightP = clamp01((scrollY - heroStartY) / HERO_ZONE);
      }

      // Compute H2 states
      const secStates = sections.map((sec) => {
        const viewY = sec.anchor - scrollY + drift;
        const m = metricsMap?.[sec.label];
        const rideLen = (m?.total ?? 0) * RIDING_PX;
        let flipP = clamp01((thresholdY + FLIP_ZONE - viewY) / FLIP_ZONE);
        // Ensure sections near the bottom of the page can still reach flipP = 1 before maxScroll
        if (sec.anchor - maxScroll > thresholdY) {
          const start = Math.max(0, Math.min(sec.bottom - vh, maxScroll - 32));
          const spanLen = Math.max(32, maxScroll - start);
          flipP = Math.max(flipP, clamp01((scrollY - start) / spanLen));
        }
        return { viewY, rideLen, flipP, detachP: 0, yq: bottomBaseY };
      });

      // Lay out bottom queue from last section upward
      let qIdx = 0;
      for (let i = secCount - 1; i >= 0; i -= 1) {
        const st = secStates[i];
        st.yq = bottomBaseY - queueSlot * qIdx;
        st.detachP = clamp01((st.yq + DETACH_ZONE - (st.viewY + st.rideLen)) / DETACH_ZONE);
        qIdx += 1 - st.detachP;
      }

      // Count flipped sections to position active heading & top pile
      let flippedCount = 0;
      let flippingSum = 0;
      let maxTopPresence = heroFlightP;
      let maxBottomPresence = 0;
      for (const st of secStates) {
        if (st.flipP >= 1) flippedCount += 1;
        else if (st.flipP > 0) flippingSum += st.flipP;
        if (st.flipP > maxTopPresence) maxTopPresence = st.flipP;
        const bot = 1 - st.detachP;
        if (bot > maxBottomPresence) maxBottomPresence = bot;
      }

      // Contrast pools behind top stack & bottom queue
      if (topPoolRef.current) {
        topPoolRef.current.style.opacity = String(Math.max(maxTopPresence, zoomP * 0.9));
      }
      if (bottomPoolRef.current) {
        bottomPoolRef.current.style.opacity = String(Math.max(maxBottomPresence, zoomP * 0.9));
      }

      // Pre-compute collision-free zoomed map Y coordinates for [Hero H1, ...H2 sections]
      const rawMapYs: number[] = [];
      if (hero.ready) rawMapYs.push(map.base + 8);
      for (const sec of sections) {
        rawMapYs.push(map.base + (sec.anchor / docH) * map.span);
      }
      const resolvedMapYs = resolveVerticalCollisions(
        rawMapYs,
        19,
        map.base + 8,
        map.base + map.span - 6,
      );
      const heroMapY = hero.ready ? resolvedMapYs[0] : topBaseY;
      const secMapOffset = hero.ready ? 1 : 0;

      // 4A. Animate H1 article title characters flying into (and back out of) the top of the directory!
      if (hero.ready) {
        const N = hero.chars.length;
        const dockScale = Math.min(0.65, TITLE_DOCK_PX / hero.fontPx);
        // Cap width so even long doc titles fit comfortably in the right directory gutter
        const maxTitleDockW = 176;
        const naturalDockW = hero.total * hero.fontPx * dockScale;
        const finalDockScale =
          naturalDockW > maxTitleDockW
            ? dockScale * (maxTitleDockW / naturalDockW)
            : dockScale;

        const heroHover = (state.heroHoverBlend +=
          ((state.hoverSection === -1 ? 1 : 0) - state.heroHoverBlend) *
          (1 - Math.exp(-dt / 0.08)));
        const heroFlash = clamp01((state.heroFlashUntil - now) / 360);
        const hasActiveH2 = flippedCount > 0;
        const dockAlpha = hasActiveH2 ? 0.56 : 0.96;

        let minX = Number.POSITIVE_INFINITY;
        let maxX = Number.NEGATIVE_INFINITY;
        let minY = Number.POSITIVE_INFINITY;
        let maxY = Number.NEGATIVE_INFINITY;

        if (heroFlightP <= 0.0005) {
          // Restored cleanly in original <h1> position; hide fixed mirror
          for (let i = 0; i < N; i += 1) {
            hero.chars[i].el.style.opacity = '';
            const mirror = heroMirrorRefs.current[i];
            if (mirror) mirror.style.opacity = '0';
          }
          if (heroHitRef.current) {
            heroHitRef.current.style.pointerEvents = 'none';
            heroHitRef.current.style.width = '0px';
          }
        } else {
          const rightEdge = vw - RAIL_W - TEXT_PAD;
          const totalDockedPx = hero.total * hero.fontPx * finalDockScale;
          const dockedYBase = topBaseY;
          const zoomBlend = zoomEased * heroFlightP;

          for (let i = 0; i < N; i += 1) {
            const c = hero.chars[i];
            const mirror = heroMirrorRefs.current[i];
            const d = computeStaggeredCharProgress(heroFlightP, i, N, 0.075, true);

            if (!mirror || d <= 0.0005) {
              c.el.style.opacity = '';
              if (mirror) mirror.style.opacity = '0';
              continue;
            }

            c.el.style.opacity = '0';
            const fromPt = { x: c.baseX, y: c.baseDocY - scrollY };
            const charCenterFromLeft = (hero.cum[i] + hero.adv[i] / 2) * hero.fontPx * finalDockScale;
            const dockX = rightEdge - totalDockedPx + charCenterFromLeft;
            const toPt = { x: dockX, y: dockedYBase };

            const pos = d >= 0.9995 ? toPt : computeBezierPoint(fromPt, toPt, d, -32);
            const curX = pos.x;
            let curY = pos.y;
            const curScale = 1 + (finalDockScale - 1) * d;
            let curAlpha = 1 + (dockAlpha - 1) * d;

            if (zoomBlend > 0) {
              curY += (heroMapY - curY) * zoomBlend;
              curAlpha += (0.92 - curAlpha) * zoomBlend;
            }

            // Positioned in the fixed layer: once docked (d === 1), coordinates are
            // 100% independent of scrollY — zero compositor fighting / zero jitter.
            mirror.style.transform = `translate3d(${curX.toFixed(2)}px, ${curY.toFixed(2)}px, 0) translate(-50%, -50%) scale(${curScale.toFixed(4)})`;
            mirror.style.opacity = '1';

            const effAlpha = curAlpha + (1 - curAlpha) * heroHover;
            const inkToken = c.accent ? 'var(--accent-primary)' : 'var(--ink-primary)';
            const baseInk =
              effAlpha >= 0.99
                ? inkToken
                : `color-mix(in srgb, ${inkToken} ${(effAlpha * 100).toFixed(1)}%, var(--surface-canvas))`;
            mirror.style.color =
              heroFlash > 0.01
                ? `color-mix(in srgb, var(--accent-primary) ${(heroFlash * 75).toFixed(0)}%, ${baseInk})`
                : baseInk;

            const halfW = (c.width * curScale) / 2 + 2;
            const halfH = (c.height * curScale) / 2 + 2;
            if (curX - halfW < minX) minX = curX - halfW;
            if (curX + halfW > maxX) maxX = curX + halfW;
            if (curY - halfH < minY) minY = curY - halfH;
            if (curY + halfH > maxY) maxY = curY + halfH;
          }

          if (heroHitRef.current && Number.isFinite(minX)) {
            heroHitRef.current.style.left = `${minX - 4}px`;
            heroHitRef.current.style.top = `${minY - 3}px`;
            heroHitRef.current.style.width = `${maxX - minX + 8}px`;
            heroHitRef.current.style.height = `${maxY - minY + 6}px`;
            heroHitRef.current.style.pointerEvents = heroFlightP > 0.25 ? 'auto' : 'none';
          }
        }
      }

      // 4B. Animate H2 section titles per-character (Queue ↔ Riding ↔ Active / Top Pile ↔ Zoomed Map)
      const h2TopStart = hero.ready ? topBaseY + queueSlot : topBaseY;
      const ridingScale = RIDING_PX / HEADING_PX;
      const queueScale = QUEUE_PX / HEADING_PX;
      const queueAlpha = 0.42;

      const horizontalPos = (
        m: CharMetrics,
        charIdx: number,
        y: number,
        scale: number,
        alpha: number,
      ) => {
        const charOffset = (m.cum[charIdx] + m.adv[charIdx] / 2) * HEADING_PX * scale;
        const totalW = m.total * HEADING_PX * scale;
        const x = vw - RAIL_W - TEXT_PAD - totalW + charOffset;
        return { x, y, rot: 0, scale, alpha };
      };

      const ridingPos = (m: CharMetrics, charIdx: number, topY: number) => ({
        x: railCenterX,
        y: topY + (m.total - m.cum[charIdx] - m.adv[charIdx] / 2) * HEADING_PX * ridingScale,
        rot: -90,
        scale: ridingScale,
        alpha: queueAlpha,
      });

      if (metricsMap) {
        for (let i = 0; i < secCount; i += 1) {
          const sec = sections[i];
          const m = metricsMap[sec.label];
          const nodes = sectionNodesRef.current[i];
          if (!m || !nodes) continue;

          const { viewY, rideLen, flipP, detachP, yq } = secStates[i];
          const charCount = m.adv.length;

          let localP = 1;
          let reverseOrder = false;
          let fromFn: (c: number) => { x: number; y: number; rot: number; scale: number; alpha: number };
          let toFn: (c: number) => { x: number; y: number; rot: number; scale: number; alpha: number };

          if (flipP > 0) {
            localP = flipP;
            reverseOrder = true;
            fromFn = (c) => ridingPos(m, c, viewY);
            if (flipP >= 1) {
              // Latest flipped section stays full-size active until next section starts flipping
              const compress = i === flippedCount - 1 ? flippingSum : 1;
              const targetY = h2TopStart + i * queueSlot + currentGap * (1 - compress);
              const targetScale = 1 - (1 - queueScale) * compress;
              const targetAlpha = 1 - (1 - queueAlpha) * compress;
              toFn = (c) => horizontalPos(m, c, targetY, targetScale, targetAlpha);
            } else {
              const targetY = h2TopStart + i * queueSlot + currentGap;
              toFn = (c) => horizontalPos(m, c, targetY, 1, 1);
            }
          } else if (detachP < 1) {
            localP = detachP;
            reverseOrder = true;
            const rideTop = yq - rideLen;
            fromFn = (c) => horizontalPos(m, c, yq, queueScale, queueAlpha);
            toFn = (c) => ridingPos(m, c, rideTop);
          } else {
            localP = 1;
            fromFn = toFn = (c) => ridingPos(m, c, viewY);
          }

          const hoverBlend = (state.sectionHoverBlend[i] +=
            ((state.hoverSection === i ? 1 : 0) - state.sectionHoverBlend[i]) *
            (1 - Math.exp(-dt / 0.08)));
          const flash = clamp01((state.sectionFlashUntil[i] - now) / 360);
          const mapY = resolvedMapYs[i + secMapOffset] ?? map.base;
          const isActiveSection = i === flippedCount - 1 && flipP >= 1;

          let minX = Number.POSITIVE_INFINITY;
          let maxX = Number.NEGATIVE_INFINITY;
          let minY = Number.POSITIVE_INFINITY;
          let maxY = Number.NEGATIVE_INFINITY;
          let peakAlpha = 0;

          for (let c = 0; c < charCount; c += 1) {
            const el = nodes.letters[c];
            if (!el) continue;

            const d = computeStaggeredCharProgress(localP, c, charCount, 0.11, reverseOrder);
            const fromState = fromFn(c);
            const toState = toFn(c);
            const pt = computeBezierPoint(fromState, toState, d, -26);

            let x = pt.x;
            let y = pt.y;
            let rot = fromState.rot + (toState.rot - fromState.rot) * d;
            let scale = fromState.scale + (toState.scale - fromState.scale) * d;
            let alpha = fromState.alpha + (toState.alpha - fromState.alpha) * d;

            // Morph cleanly to proportional full-page map on ruler hover
            if (zoomEased > 0) {
              const mapTarget = horizontalPos(
                m,
                c,
                mapY,
                isActiveSection ? 0.76 : queueScale,
                isActiveSection ? 1 : 0.82,
              );
              x += (mapTarget.x - x) * zoomEased;
              y += (mapTarget.y - y) * zoomEased;
              rot *= 1 - zoomEased;
              scale += (mapTarget.scale - scale) * zoomEased;
              alpha += (mapTarget.alpha - alpha) * zoomEased;
            }

            // Subtle inward nudge when hovering a section title directly
            if (hoverBlend > 0.01) {
              x -= 4 * hoverBlend;
            }

            el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) translate(-50%, -50%) rotate(${rot.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
            el.style.opacity = '1';

            const effAlpha = alpha + (1 - alpha) * hoverBlend;
            const baseInk =
              effAlpha >= 0.99
                ? 'var(--ink-primary)'
                : `color-mix(in srgb, var(--ink-primary) ${(clamp01(effAlpha) * 100).toFixed(1)}%, var(--surface-canvas))`;

            if (flash > 0.01) {
              el.style.color = `color-mix(in srgb, var(--accent-primary) ${(flash * 80).toFixed(0)}%, ${baseInk})`;
            } else if (hoverBlend > 0.05) {
              el.style.color = `color-mix(in srgb, var(--accent-primary) ${(hoverBlend * 65).toFixed(0)}%, ${baseInk})`;
            } else {
              el.style.color = baseInk;
            }

            if (alpha > peakAlpha) peakAlpha = alpha;

            const halfW = (m.adv[c] * HEADING_PX * scale) / 2 + 2;
            const halfH = (HEADING_PX * scale) / 2 + 2;
            const isVertical = Math.abs(rot) > 45;
            const rx = isVertical ? halfH : halfW;
            const ry = isVertical ? halfW : halfH;
            if (x - rx < minX) minX = x - rx;
            if (x + rx > maxX) maxX = x + rx;
            if (y - ry < minY) minY = y - ry;
            if (y + ry > maxY) maxY = y + ry;
          }

          // Report vertical rail occupancy so tick numbers fade gracefully out of the way
          const ridingWeight = detachP * (1 - flipP);
          if (ridingWeight > 0.04) {
            railSpans.push({ top: viewY, bottom: viewY + rideLen, k: ridingWeight });
          }

          // Sync clickable anchor hitbox to exact character bounding box
          if (nodes.hit && Number.isFinite(minX)) {
            nodes.hit.style.left = `${minX - 4}px`;
            nodes.hit.style.top = `${minY - 3}px`;
            nodes.hit.style.width = `${maxX - minX + 8}px`;
            nodes.hit.style.height = `${maxY - minY + 6}px`;
            nodes.hit.style.pointerEvents = peakAlpha > 0.05 ? 'auto' : 'none';
          }
        }
      }

      // 5. Update every tick bar & label (intro cascade + zoom morph + velocity stretch + proximity yield)
      const docNeedleY = progress * docH;
      const velFactor = clamp01(Math.abs(state.vel) / 2800);
      const introElapsed = (now - state.introStartAt) / 1000;
      const writeZoom = zoomP > 0 || state.zoomWrote;

      for (let i = 0; i < ticks.length; i += 1) {
        const tick = ticks[i];
        const y1to1 = tick.docY - scrollY + drift;
        const yMap = map.progressToY(tick.pct / 100);

        if (writeZoom) {
          const row = tickRowRefs.current[i];
          if (row) {
            row.style.transform =
              zoomP > 0 ? `translate3d(0, ${(zoomP * (yMap - y1to1)).toFixed(2)}px, 0)` : '';
          }
        }

        // Intro cascade progress per tick (top-down wave)
        const introT = clamp01((introElapsed - i * 0.004) / 0.42);
        const introEased = 1 - Math.pow(1 - introT, 3);

        const labelEl = tickLabelRefs.current[i];
        if (labelEl) {
          const effY = y1to1 + zoomP * (yMap - y1to1);
          let yieldFactor = 1;
          if (zoomP < 1 && railSpans.length > 0) {
            for (const sp of railSpans) {
              const dist = effY < sp.top ? sp.top - effY : effY > sp.bottom ? effY - sp.bottom : 0;
              if (dist < YIELD_PAD) {
                const f = 1 - sp.k * (1 - dist / YIELD_PAD);
                if (f < yieldFactor) yieldFactor = f;
              }
            }
          }
          const finalLabelAlpha = 0.52 * introEased * (1 - (1 - yieldFactor) * (1 - zoomP));
          labelEl.style.opacity = String(finalLabelAlpha);
        }

        const barEl = tickBarRefs.current[i];
        if (barEl) {
          const dist = Math.abs(tick.docY - docNeedleY);
          if (introT < 1) {
            barEl.style.transform = `scaleX(${introEased.toFixed(4)})`;
            barEl.style.opacity = String(tick.alpha * introEased);
          } else if (dist < VEL_RADIUS) {
            const prox = 1 - dist / VEL_RADIUS;
            const boost = velFactor * prox * prox;
            barEl.style.transform = `scaleX(${(1 + VEL_MAX * boost).toFixed(4)})`;
            barEl.style.opacity = String(Math.min(1, tick.alpha + 0.55 * boost));
          } else {
            barEl.style.transform = 'scaleX(1)';
            barEl.style.opacity = String(tick.alpha);
          }
        }
      }
      state.zoomWrote = zoomP > 0;

      // 6. Gentle auto-snap if user stops scrolling with a title caught mid-flip
      const halfIdx = secStates.findIndex((s) => s.flipP > 0.06 && s.flipP < 0.94);
      if (state.dragging) state.armedSnap = true;
      if (state.snapping) {
        if (halfIdx < 0) state.snapping = false;
      } else if (
        halfIdx >= 0 &&
        state.armedSnap &&
        !state.jumping &&
        Math.abs(state.vel) < 28 &&
        !state.dragging &&
        zoomP < 0.25
      ) {
        if (state.snapSince === null) {
          state.snapSince = now;
        } else if (now - state.snapSince > 420) {
          const st = secStates[halfIdx];
          const sec = sections[halfIdx];
          const targetViewY = st.flipP >= 0.5 ? thresholdY - 6 : thresholdY + FLIP_ZONE + 6;
          const targetScrollY = Math.max(0, Math.min(maxScroll, sec.anchor + drift - targetViewY));
          state.snapping = true;
          state.armedSnap = false;
          state.snapSince = null;
          animateScrollToY(targetScrollY, {
            durationMs: 560,
            onComplete: () => {
              state.snapping = false;
            },
          });
        }
      } else {
        state.snapSince = null;
      }
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('wheel', onUserScrollIntent);
      window.removeEventListener('touchmove', onUserScrollIntent);
      window.removeEventListener('keydown', onUserScrollIntent);
    };
  }, [mode, geom, ticks, sections, metricsMap]);

  if (!mode || !contentReady || !geom.docH) return null;

  // Static accessible fallback for prefers-reduced-motion users
  if (mode === 'static') {
    return (
      <nav
        aria-label="本页章节目录"
        className="fixed right-6 bottom-8 z-40 hidden max-w-[200px] rounded-xl border border-slate-900/[0.08] bg-white/85 p-3.5 text-right backdrop-blur-md lg:block dark:border-white/[0.08] dark:bg-[#0D0F18]/85"
      >
        <ul className="space-y-1.5 text-xs">
          {sections.map((sec) => (
            <li key={sec.id}>
              <a
                href={`#${routeBase}#${sec.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  if (updateHash) {
                    history.replaceState(history.state, '', `#${routeBase}#${sec.id}`);
                  }
                  animateScrollToY(sec.anchor - HEADER_OFFSET_PX);
                }}
                className="font-display block truncate text-slate-600 transition-colors hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-300"
              >
                {sec.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    );
  }

  const scheduleZoom = (enter: boolean) => {
    const state = animRef.current;
    window.clearTimeout(state.zoomTimer);
    state.zoomTimer = window.setTimeout(
      () => {
        state.zoomIntent = enter;
      },
      enter ? ZOOM_IN_DELAY_MS : ZOOM_OUT_DELAY_MS,
    );
  };

  const clientYToDocScroll = (clientY: number): number => {
    const { docH, vh } = animRef.current.geom;
    const map = computeRulerMap(vh, NAV_H, EDGE_PAD);
    return map.yToProgress(clientY) * Math.max(1, docH - vh);
  };

  const handleRailPointerEnter = () => {
    scheduleZoom(true);
  };

  const handleRailPointerLeave = () => {
    animRef.current.ghostActive = false;
    if (!animRef.current.dragging) {
      scheduleZoom(false);
    }
  };

  const handleRailPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const state = animRef.current;
    const map = computeRulerMap(state.geom.vh, NAV_H, EDGE_PAD);
    const clampedY = Math.max(map.base, Math.min(map.base + map.span, e.clientY));
    state.ghostActive = true;
    state.ghostY = clampedY;

    if (state.dragging) {
      state.dragMoved = Math.max(state.dragMoved, Math.abs(e.clientY - state.dragStartY));
      state.dragTargetY = clientYToDocScroll(clampedY);
    }
  };

  const handleRailPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    cancelAnimatedScroll();
    const state = animRef.current;
    state.dragStartY = e.clientY;
    state.dragMoved = 0;
    state.dragging = true;
    state.dragTargetY = clientYToDocScroll(e.clientY);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const endDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const state = animRef.current;
    if (!state.dragging) return;
    state.dragging = false;
    const rect = railRef.current?.getBoundingClientRect();
    const inside =
      rect &&
      e.clientX >= rect.left &&
      e.clientX <= rect.right &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom;
    if (!inside) {
      state.ghostActive = false;
      scheduleZoom(false);
    }
  };

  const handleRailClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const state = animRef.current;
    if (state.dragMoved > 4) return;
    const targetY = clientYToDocScroll(e.clientY);
    state.armedSnap = false;
    state.jumping = true;
    state.ghostPulseUntil = performance.now() + 420;
    animateScrollToY(targetY, {
      onComplete: () => {
        state.jumping = false;
      },
    });
  };

  const handleJumpSection = (sec: MeasuredSection, index: number) => {
    const state = animRef.current;
    state.sectionFlashUntil[index] = performance.now() + 360;
    state.armedSnap = false;
    state.jumping = true;
    if (updateHash) {
      history.replaceState(history.state, '', `#${routeBase}#${sec.id}`);
    }
    const liveEl = document.getElementById(sec.id);
    const targetTop = liveEl
      ? liveEl.getBoundingClientRect().top + window.scrollY - HEADER_OFFSET_PX
      : sec.anchor - HEADER_OFFSET_PX;
    animateScrollToY(targetTop, {
      onComplete: () => {
        state.jumping = false;
      },
    });
  };

  const handleJumpHeroTop = () => {
    const state = animRef.current;
    state.heroFlashUntil = performance.now() + 360;
    state.armedSnap = false;
    state.jumping = true;
    if (updateHash) {
      history.replaceState(history.state, '', `#${routeBase}`);
    }
    animateScrollToY(0, {
      onComplete: () => {
        state.jumping = false;
      },
    });
  };

  // Compute soft contrast pool heights
  const poolWidth = 260;
  const topPoolHeight = Math.min(460, NAV_H + 140 + sections.length * 22);
  const bottomPoolHeight = Math.min(340, 120 + sections.length * 22);
  const returnTopLabel = updateHash ? '返回文档顶部' : '返回页面顶部';

  return (
    <Fragment>
      {/* 1. Right-edge frosted contrast pools behind top stack & bottom queue */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[38]">
        <div
          ref={topPoolRef}
          className="absolute top-0 right-0"
          style={{
            width: poolWidth,
            height: topPoolHeight,
            opacity: 0,
            backdropFilter: 'blur(9px)',
            WebkitBackdropFilter: 'blur(9px)',
            backgroundColor: 'color-mix(in srgb, var(--surface-canvas) 82%, transparent)',
            maskImage: TOP_POOL_MASK,
            WebkitMaskImage: TOP_POOL_MASK,
          }}
        />
        <div
          ref={bottomPoolRef}
          className="absolute right-0 bottom-0"
          style={{
            width: poolWidth,
            height: bottomPoolHeight,
            opacity: 0,
            backdropFilter: 'blur(9px)',
            WebkitBackdropFilter: 'blur(9px)',
            backgroundColor: 'color-mix(in srgb, var(--surface-canvas) 82%, transparent)',
            maskImage: BOTTOM_POOL_MASK,
            WebkitMaskImage: BOTTOM_POOL_MASK,
          }}
        />
      </div>

      {/* 2. Interactive right-edge ruler scrollbar */}
      <div
        ref={railRef}
        role="scrollbar"
        aria-controls="doc-article"
        aria-orientation="vertical"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={0}
        aria-label={ariaLabel}
        data-testid="doc-ruler"
        className="fixed inset-y-0 right-0 z-40 cursor-crosshair overflow-hidden select-none"
        style={{ width: RAIL_W }}
        onClick={handleRailClick}
        onPointerEnter={handleRailPointerEnter}
        onPointerLeave={handleRailPointerLeave}
        onPointerMove={handleRailPointerMove}
        onPointerDown={handleRailPointerDown}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        {/* Feathered frosted glass backdrop */}
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            backdropFilter: 'blur(9px)',
            WebkitBackdropFilter: 'blur(9px)',
            backgroundColor: 'color-mix(in srgb, var(--surface-canvas) 62%, transparent)',
            maskImage: RAIL_FEATHER_MASK,
            WebkitMaskImage: RAIL_FEATHER_MASK,
          }}
        />

        {/* 101 ticks (1:1 document scale, smoothly compresses into viewport on hover) */}
        <div
          ref={ticksWrapRef}
          aria-hidden="true"
          className="absolute inset-x-0 top-0"
          style={{ height: geom.docH }}
        >
          {ticks.map((tick, idx) => (
            <div
              key={tick.pct}
              ref={(el) => {
                tickRowRefs.current[idx] = el;
              }}
              className="absolute inset-x-0"
              style={{ top: tick.docY, height: 0 }}
            >
              <span
                ref={(el) => {
                  tickBarRefs.current[idx] = el;
                }}
                className="absolute right-0 block bg-slate-900 dark:bg-slate-100"
                style={{
                  top: 0,
                  width: tick.major ? MAJOR_LEN : MINOR_LEN,
                  height: 1,
                  opacity: 0,
                  transformOrigin: 'right center',
                }}
              />
              {tick.major && (
                <span
                  ref={(el) => {
                    tickLabelRefs.current[idx] = el;
                  }}
                  className="absolute -translate-y-1/2 font-mono text-slate-700 dark:text-slate-300"
                  style={{
                    right: MAJOR_LEN + 5,
                    top: 0,
                    fontSize: 9,
                    letterSpacing: '0.06em',
                    opacity: 0,
                  }}
                >
                  {tick.pct}
                </span>
              )}
            </div>
          ))}
        </div>

        {/* Visible viewport bracket (fades in when zoomed) */}
        <div
          ref={bracketRef}
          aria-hidden="true"
          className="absolute inset-x-0 top-0"
          style={{ height: 0, opacity: 0 }}
        >
          <div className="absolute inset-0 bg-indigo-500/12 dark:bg-indigo-400/14" />
          <span className="absolute inset-x-0 top-0 block h-px bg-indigo-500/55 dark:bg-indigo-400/55" />
          <span className="absolute inset-x-0 bottom-0 block h-px bg-indigo-500/55 dark:bg-indigo-400/55" />
        </div>

        {/* Accent needle + mechanical odometer percentage readout */}
        <div
          ref={needleRef}
          aria-hidden="true"
          className="absolute inset-x-0 top-0"
          style={{ height: 0, opacity: 0 }}
        >
          <span
            className="absolute inset-x-0 top-0 block h-[1.5px] bg-indigo-600 dark:bg-indigo-400"
            style={{ boxShadow: '0 0 8px var(--accent-primary)' }}
          />
          <span
            ref={readoutRef}
            className="absolute right-1 whitespace-nowrap font-mono font-medium text-indigo-600 dark:text-indigo-300"
            style={{ top: 5, fontSize: 9, letterSpacing: '0.06em' }}
          >
            <span className="doc-ruler-digits">
              {[0, 1, 2].map((colIdx) => (
                <span
                  key={colIdx}
                  ref={(el) => {
                    digitColRefs.current[colIdx] = el;
                  }}
                  className="doc-ruler-digit-col"
                >
                  {'0123456789'.split('').map((d) => (
                    <span key={d}>{d}</span>
                  ))}
                </span>
              ))}
            </span>
            <span className="ml-0.5">%</span>
          </span>
        </div>
      </div>

      {/* 3. Ghost hover crosshair line */}
      <div
        ref={ghostWrapRef}
        aria-hidden="true"
        className="pointer-events-none fixed top-0 right-0 z-40"
        style={{ width: RAIL_W, height: 0, opacity: 0 }}
      >
        <div
          ref={ghostBarRef}
          className="absolute right-0 block bg-slate-900 dark:bg-white"
          style={{ top: -1.5, width: RAIL_W, height: 3 }}
        />
      </div>

      {/* 4. Floating per-character directory (docked H1 hitbox + all H2 flying titles) */}
      <div
        aria-label="本页章节目录"
        className="pointer-events-none fixed inset-0 z-[44]"
      >
        {/* Fixed-layer H1 mirror characters: zero scrollY compositor fighting once docked */}
        {heroMirrorSpec &&
          heroMirrorSpec.chars.map((ch, idx) => (
            <span
              key={`hero-${idx}`}
              ref={(el) => {
                heroMirrorRefs.current[idx] = el;
              }}
              aria-hidden="true"
              className="font-display pointer-events-none absolute top-0 left-0 whitespace-pre"
              style={{
                fontSize: heroMirrorSpec.fontPx,
                fontWeight: heroMirrorSpec.fontWeight,
                fontFamily: heroMirrorSpec.fontFamily || undefined,
                lineHeight: 1,
                opacity: 0,
                willChange: 'transform, opacity, color',
                textShadow:
                  '0 0 6px var(--surface-canvas), 0 0 14px var(--surface-canvas)',
              }}
            >
              {ch}
            </span>
          ))}

        {/* Invisible click hitbox over the flown-in H1 title to return to top */}
        <a
          ref={heroHitRef}
          href={`#${routeBase}`}
          aria-label={returnTopLabel}
          title={returnTopLabel}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            handleJumpHeroTop();
          }}
          onPointerEnter={() => {
            animRef.current.hoverSection = -1;
          }}
          onPointerLeave={() => {
            if (animRef.current.hoverSection === -1) animRef.current.hoverSection = -2;
          }}
          className="pointer-events-none absolute cursor-pointer"
        />

        {/* Per-character H2 chapter titles + synchronized hitboxes */}
        {metricsMap &&
          sections.map((sec, idx) => {
            const slot = (sectionNodesRef.current[idx] ??= { hit: null, letters: [] });
            const chars = Array.from(sec.label);
            slot.letters.length = chars.length;

            return (
              <Fragment key={sec.id}>
                <a
                  href={`#${routeBase}#${sec.id}`}
                  ref={(el) => {
                    slot.hit = el;
                  }}
                  aria-label={`跳转到「${sec.rawText}」`}
                  title={sec.rawText}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleJumpSection(sec, idx);
                  }}
                  onPointerEnter={() => {
                    animRef.current.hoverSection = idx;
                  }}
                  onPointerLeave={() => {
                    if (animRef.current.hoverSection === idx) animRef.current.hoverSection = -2;
                  }}
                  className="pointer-events-auto absolute cursor-pointer"
                />
                {chars.map((ch, charIdx) => (
                  <span
                    key={charIdx}
                    ref={(el) => {
                      slot.letters[charIdx] = el;
                    }}
                    aria-hidden="true"
                    className="font-display font-semibold absolute top-0 left-0 whitespace-pre"
                    style={{
                      fontSize: HEADING_PX,
                      lineHeight: 1,
                      opacity: 0,
                      willChange: 'transform, opacity, color',
                      textShadow:
                        '0 0 5px var(--surface-canvas), 0 0 12px var(--surface-canvas)',
                    }}
                  >
                    {ch === ' ' ? '\u00A0' : ch}
                  </span>
                ))}
              </Fragment>
            );
          })}
      </div>
    </Fragment>
  );
}
