/**
 * Shared step-through player for the project-page animations.
 *
 * An animation is a list of steps. Each step builds a GSAP sub-timeline; the
 * steps are laid end to end on one master timeline, each followed by a short
 * hold so the reader can take in the caption. Steps are cumulative: the state
 * at the start of step k is exactly the end state of step k-1, so jumping to
 * any step is just a seek — no per-step "reset" code.
 *
 * Controls: previous / play-pause-replay / next, plus "k / N". Autoplay starts
 * once, the first time the block scrolls into view, and pauses while it is off
 * screen. Under prefers-reduced-motion there is no autoplay and stepping jumps
 * straight to each step's end state instead of animating.
 *
 * Steps only use `to` / `set` tweens (never `from`/`fromTo`), because those
 * render immediately at build time and would clobber the initial state of
 * later steps.
 */
import gsap from 'gsap';
import './anim.css';

export type Lang = 'zh' | 'en';

export const pageLang = (): Lang =>
  document.documentElement.lang.toLowerCase().startsWith('en') ? 'en' : 'zh';

export const prefersReducedMotion = (): boolean =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const UI = {
  zh: { prev: '上一步', next: '下一步', play: '▶ 播放', pause: '❚❚ 暫停', replay: '↻ 重播', step: '步驟' },
  en: { prev: 'Previous step', next: 'Next step', play: '▶ Play', pause: '❚❚ Pause', replay: '↻ Replay', step: 'Step' }
};

export interface Step {
  /** Trusted HTML authored in this repo (may contain <b>, <code>). */
  caption: string;
  build: () => gsap.core.Timeline;
  /** Seconds to hold after the step when autoplaying. */
  hold?: number;
}

export interface Stepper {
  readonly tl: gsap.core.Timeline;
  current(): number;
  goTo(i: number, instant?: boolean): void;
  play(): void;
  destroy(): void;
}

interface Options {
  lang: Lang;
  /** Autoplay once when first scrolled into view (default true). */
  autoplay?: boolean;
  /** Start playing right away (e.g. after the reader picked a scenario tab). */
  playNow?: boolean;
  /** Step to show on mount (its end state). */
  startAt?: number;
}

export function mountStepper(host: HTMLElement, steps: Step[], opts: Options): Stepper {
  const ui = UI[opts.lang];
  const reduce = prefersReducedMotion();

  const wrap = document.createElement('div');
  wrap.className = 'anim-steps';
  wrap.innerHTML = `
    <p class="anim-caption" aria-live="polite"></p>
    <div class="anim-controls">
      <button type="button" class="anim-btn" data-act="prev" aria-label="${ui.prev}">‹</button>
      <button type="button" class="anim-btn anim-btn--main" data-act="play"></button>
      <button type="button" class="anim-btn" data-act="next" aria-label="${ui.next}">›</button>
      <span class="anim-count" aria-label="${ui.step}"></span>
    </div>`;
  host.appendChild(wrap);
  const caption = wrap.querySelector<HTMLElement>('.anim-caption')!;
  const count = wrap.querySelector<HTMLElement>('.anim-count')!;
  const prevBtn = wrap.querySelector<HTMLButtonElement>('[data-act="prev"]')!;
  const nextBtn = wrap.querySelector<HTMLButtonElement>('[data-act="next"]')!;
  const playBtn = wrap.querySelector<HTMLButtonElement>('[data-act="play"]')!;

  // 'auto' = playing through; 'step' = animating one step after prev/next;
  // 'idle' = paused; 'offscreen' = autoplay paused because scrolled away.
  let mode: 'auto' | 'step' | 'idle' | 'offscreen' = 'idle';
  let driver: gsap.core.Tween | null = null;
  let shown = -1;

  const tl = gsap.timeline({
    paused: true,
    onUpdate: () => sync(),
    onComplete: () => {
      if (mode === 'auto') mode = 'idle';
      sync();
    }
  });
  const starts: number[] = [];
  steps.forEach((s) => {
    starts.push(tl.duration());
    tl.add(s.build(), tl.duration());
    tl.to({}, { duration: s.hold ?? 2.6 });
  });

  const indexAt = (t: number): number => {
    let i = 0;
    for (let k = 0; k < starts.length; k++) if (starts[k] <= t + 1e-4) i = k;
    return i;
  };
  const endOf = (i: number): number =>
    (i + 1 < starts.length ? starts[i + 1] : tl.duration()) - 0.001;
  const atEnd = (): boolean => tl.time() >= tl.duration() - 0.002;

  function sync(): void {
    const i = indexAt(tl.time());
    if (i !== shown) {
      caption.innerHTML = steps[i].caption;
      shown = i;
    }
    count.textContent = `${i + 1} / ${steps.length}`;
    playBtn.textContent = mode === 'auto' ? ui.pause : atEnd() ? ui.replay : ui.play;
    prevBtn.disabled = i === 0;
    nextBtn.disabled = i === steps.length - 1;
  }

  function stopDriver(): void {
    if (driver) {
      driver.kill();
      driver = null;
    }
  }

  function goTo(i: number, instant = reduce): void {
    const k = Math.max(0, Math.min(steps.length - 1, i));
    stopDriver();
    tl.pause();
    tl.seek(starts[k], false);
    if (instant) {
      tl.seek(endOf(k), false);
      mode = 'idle';
      sync();
      return;
    }
    mode = 'step';
    driver = tl.tweenTo(endOf(k), {
      onUpdate: sync,
      onComplete: () => {
        mode = 'idle';
        driver = null;
        sync();
      }
    });
    sync();
  }

  function play(): void {
    stopDriver();
    if (atEnd()) tl.seek(0, false);
    if (reduce) {
      // No motion: show the final step.
      tl.seek(tl.duration(), false);
      mode = 'idle';
      sync();
      return;
    }
    mode = 'auto';
    tl.play();
    sync();
  }

  function pause(): void {
    stopDriver();
    tl.pause();
    mode = 'idle';
    sync();
  }

  prevBtn.addEventListener('click', () => goTo(indexAt(tl.time()) - 1));
  nextBtn.addEventListener('click', () => goTo(indexAt(tl.time()) + 1));
  playBtn.addEventListener('click', () => (mode === 'auto' ? pause() : play()));

  // Start on the requested step's end state so the figure is complete before
  // any motion happens (and stays complete under reduced motion).
  goTo(opts.startAt ?? 0, true);

  let io: IntersectionObserver | null = null;
  if (opts.playNow && !reduce) {
    tl.seek(0, false);
    play();
  }
  if (!reduce) {
    let autoplayed = !!opts.playNow || opts.autoplay === false;
    io = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((e) => e.isIntersecting);
        if (visible) {
          if (!autoplayed) {
            autoplayed = true;
            tl.seek(0, false);
            play();
          } else if (mode === 'offscreen') {
            mode = 'auto';
            tl.play();
            sync();
          }
        } else if (mode === 'auto') {
          tl.pause();
          mode = 'offscreen';
        }
      },
      { threshold: 0.35 }
    );
    io.observe(host);
  }

  const api: Stepper = {
    tl,
    current: () => indexAt(tl.time()),
    goTo,
    play,
    destroy() {
      stopDriver();
      io?.disconnect();
      tl.kill();
      wrap.remove();
    }
  };
  return api;
}

/* ---------- small helpers shared by the animations ---------- */

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
export function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
  cls?: string
): SVGElementTagNameMap[K] {
  const e = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (cls) e.setAttribute('class', cls);
  return e;
}

/**
 * A stack of mutually exclusive values in one grid cell (sized to the widest).
 * `show(t, i, at)` cross-fades to value i on timeline t.
 */
export function switcher(values: string[], cls = ''): {
  root: HTMLElement;
  items: HTMLElement[];
  show: (t: gsap.core.Timeline, i: number, at?: gsap.Position) => void;
} {
  const root = el('span', `anim-sw ${cls}`.trim());
  const items = values.map((v, i) => {
    const it = el('span', 'anim-sw__i');
    it.innerHTML = v;
    if (i !== 0) it.style.opacity = '0';
    root.appendChild(it);
    return it;
  });
  return {
    root,
    items,
    show(t, i, at = '>') {
      const others = items.filter((_, k) => k !== i);
      t.to(others, { opacity: 0, duration: 0.15 }, at);
      t.to(items[i], { opacity: 1, duration: 0.25 }, '<');
    }
  };
}
