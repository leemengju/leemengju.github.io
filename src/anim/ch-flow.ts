/**
 * ClickHouse win-score migration: data-flow animation (replaces the static
 * mermaid diagram in "解法與架構 / Solution & Architecture").
 *
 * Two hand-placed layouts share one node/edge model: "wide" (left-to-right)
 * and "narrow" (top-to-bottom, for phones). A ResizeObserver picks the layout
 * from the block's width and rebuilds on a switch, keeping the current step.
 */
import gsap from 'gsap';
import { MotionPathPlugin } from 'gsap/MotionPathPlugin';
import { mountStepper, pageLang, svgEl, type Lang, type Step, type Stepper } from './stepper';

gsap.registerPlugin(MotionPathPlugin);

type NodeId = 'D1' | 'D2' | 'RAW' | 'MV' | 'MG' | 'SY' | 'AMT' | 'SPLIT' | 'OUT';
type EdgeId = 'd1raw' | 'd1mv' | 'mvamt' | 'd2mg' | 'mgsy' | 'syamt' | 'rawsplit' | 'amtsplit' | 'splitout';
type GroupId = 'src' | 'ch' | 'rpt';
type Side = 't' | 'r' | 'b' | 'l';
type Rect = [number, number, number, number];

interface Layout {
  w: number;
  h: number;
  groups: Record<GroupId, Rect>;
  nodes: Record<NodeId, Rect>;
  edges: Array<[EdgeId, NodeId, Side, number, NodeId, Side, number]>;
  /** Centre of the "query" pill that drops into the split node. */
  pill: [number, number];
}

const LAYOUTS: Record<'wide' | 'narrow', Layout> = {
  wide: {
    w: 800,
    h: 360,
    groups: { src: [6, 6, 168, 348], ch: [186, 6, 364, 348], rpt: [562, 6, 232, 348] },
    nodes: {
      D1: [16, 66, 148, 68],
      D2: [16, 240, 140, 62],
      RAW: [198, 46, 148, 58],
      MV: [198, 144, 148, 68],
      MG: [198, 250, 148, 66],
      AMT: [382, 126, 152, 94],
      SY: [378, 250, 160, 86],
      SPLIT: [574, 96, 208, 78],
      OUT: [574, 250, 208, 86]
    },
    edges: [
      ['d1raw', 'D1', 'r', 0.3, 'RAW', 'l', 0.5],
      ['d1mv', 'D1', 'r', 0.72, 'MV', 'l', 0.5],
      ['mvamt', 'MV', 'r', 0.5, 'AMT', 'l', 0.5],
      ['d2mg', 'D2', 'r', 0.5, 'MG', 'l', 0.5],
      ['mgsy', 'MG', 'r', 0.5, 'SY', 'l', 0.4],
      ['syamt', 'SY', 't', 0.5, 'AMT', 'b', 0.5],
      ['rawsplit', 'RAW', 'r', 0.5, 'SPLIT', 'l', 0.3],
      ['amtsplit', 'AMT', 'r', 0.5, 'SPLIT', 'l', 0.75],
      ['splitout', 'SPLIT', 'b', 0.5, 'OUT', 't', 0.5]
    ],
    pill: [678, 58]
  },
  narrow: {
    w: 360,
    h: 610,
    groups: { src: [4, 4, 352, 108], ch: [4, 124, 352, 262], rpt: [4, 398, 352, 206] },
    nodes: {
      D1: [12, 30, 160, 68],
      D2: [186, 40, 150, 58],
      RAW: [12, 152, 98, 74],
      MV: [118, 152, 112, 74],
      MG: [238, 152, 110, 74],
      AMT: [96, 272, 130, 98],
      SY: [250, 262, 98, 102],
      SPLIT: [12, 428, 336, 74],
      OUT: [12, 524, 336, 72]
    },
    edges: [
      ['d1raw', 'D1', 'b', 0.3, 'RAW', 't', 0.5],
      ['d1mv', 'D1', 'b', 0.75, 'MV', 't', 0.5],
      ['mvamt', 'MV', 'b', 0.5, 'AMT', 't', 0.5],
      ['d2mg', 'D2', 'b', 0.6, 'MG', 't', 0.5],
      ['mgsy', 'MG', 'b', 0.5, 'SY', 't', 0.5],
      ['syamt', 'SY', 'l', 0.5, 'AMT', 'r', 0.5],
      ['rawsplit', 'RAW', 'b', 0.5, 'SPLIT', 't', 0.15],
      ['amtsplit', 'AMT', 'b', 0.5, 'SPLIT', 't', 0.5],
      ['splitout', 'SPLIT', 'b', 0.5, 'OUT', 't', 0.5]
    ],
    pill: [262, 412]
  }
};

type NodeText = [string, string[], string?]; // title, sub lines, title in the wide layout

const TEXT: Record<
  Lang,
  {
    aria: string;
    groups: Record<GroupId, string>;
    nodes: Record<NodeId, NodeText>;
    d2After: string;
    newCard: string;
    watermark: string;
    query: string;
    pillW: number;
    result: string;
    steps: string[];
  }
> = {
  zh: {
    aria: '資料流動畫：兩種來源寫進 ClickHouse 的聚合層，後台報表依查詢區間分流讀取',
    groups: { src: '來源（寫入端）', ch: 'ClickHouse（聚合層）', rpt: '後台報表（查詢端）' },
    nodes: {
      D1: ['單一大型明細表', ['日均約 14.7 萬筆']],
      D2: ['109 張分遊戲表', ['約 111 GiB']],
      RAW: ['raw 明細', ['今天讀這裡']],
      MV: ['MV ×2', ['insert 時', '先聚合'], 'Materialized View ×2'],
      MG: ['合併視圖', ['用命名規則', '涵蓋每張表']],
      SY: ['排程增量同步', ['每分鐘一次']],
      AMT: ['聚合表', ['Aggregating', 'MergeTree']],
      SPLIT: ['依查詢區間分流', ['過去完整日 → 聚合表', '今天 → raw']],
      OUT: ['報表輸出', ['兩邊聚合狀態 merge']]
    },
    d2After: '110 張分遊戲表',
    newCard: '＋ 新遊戲的表',
    watermark: '浮水印',
    query: '查整月（含今天）',
    pillW: 118,
    result: '整月 ≈ 5 秒（原本約 104 秒）',
    steps: [
      '<b>全貌</b>：資料從兩種來源寫進 ClickHouse 的聚合層，後台報表再從聚合層查。接下來分四步看資料怎麼走。',
      '<b>單一明細表</b>：每筆資料 insert 進來時，兩支 Materialized View 就先把它聚合進聚合表；原始明細另外留一份 raw。',
      '<b>109 張分遊戲表</b>：MV 掛不上多張表，所以用合併視圖把它們當成一張表來讀，排程每分鐘從上次的浮水印往後同步一段，每筆只處理一次。',
      '<b>新遊戲上線</b>：多出一張表時，合併視圖照命名規則自動把它納入，不用改程式、不用重新部署。',
      '<b>查詢</b>：先依區間分流。過去完整日讀聚合表；今天還沒同步完，讀 raw。兩邊的聚合狀態 merge 後輸出，不重複人數也能正確去重。整月查詢從約 104 秒降到約 5 秒。'
    ]
  },
  en: {
    aria: 'Data-flow animation: two kinds of sources feed the ClickHouse aggregation layer; reports split each query by date range',
    groups: { src: 'Sources (write side)', ch: 'ClickHouse (aggregation)', rpt: 'Reports (query side)' },
    nodes: {
      D1: ['Detail table', ['one big table', '~147k rows/day']],
      D2: ['109 game tables', ['≈ 111 GiB']],
      RAW: ['Raw rows', ['read for today']],
      MV: ['MV ×2', ['aggregate', 'on insert'], 'Materialized view ×2'],
      MG: ['Merge view', ['matches every', 'table by name']],
      SY: ['Sync job', ['every minute']],
      AMT: ['Aggregate table', ['Aggregating', 'MergeTree']],
      SPLIT: ['Split by range', ['past full days → aggregates', 'today → raw rows']],
      OUT: ['Report', ['merge both states']]
    },
    d2After: '110 game tables',
    newCard: '+ new game table',
    watermark: 'watermark',
    query: 'Full month, incl. today',
    pillW: 146,
    result: 'Month ≈ 5 s (was ~104 s)',
    steps: [
      '<b>Overview</b>: data from two kinds of sources lands in ClickHouse’s aggregation layer, and the back-office reports query that layer. Four steps follow.',
      '<b>The single detail table</b>: as each row is inserted, two materialized views aggregate it into the aggregate table right away; the raw rows are kept as well.',
      '<b>109 per-game tables</b>: a materialized view can’t sit on many tables, so a merge view reads them as one, and a job syncs forward from the last watermark every minute, processing each row exactly once.',
      '<b>A new game ships</b>: its table matches the merge view’s naming rule and is included automatically — no code change, no redeploy.',
      '<b>Querying</b>: the date range is split first. Past full days come from the aggregate table; today isn’t fully synced yet, so it comes from the raw rows. The two aggregate states are merged, so distinct player counts stay correct. A full month went from about 104 s to about 5 s.'
    ]
  }
};

const KIND: Partial<Record<NodeId, 'stack' | 'db'>> = { D2: 'stack', AMT: 'db' };
const DB_RY = 9;
let uid = 0;

interface Scene {
  groups: SVGGElement[];
  nodes: Record<NodeId, { g: SVGGElement; hl: SVGElement; rect: Rect }>;
  edges: Record<EdgeId, { base: SVGPathElement; hl: SVGPathElement }>;
  dots: SVGGElement;
  d2Before: SVGTextElement;
  d2After: SVGTextElement;
  newCard: SVGGElement;
  wm: { done: SVGRectElement; mark: SVGRectElement; x: number; w: number };
  pill: SVGGElement;
  pillDy: number;
  result: SVGTextElement;
}

function shapeFor(kind: 'box' | 'stack' | 'db', [x, y, w, h]: Rect, cls: string): SVGElement {
  if (kind === 'db') {
    const ry = DB_RY;
    return svgEl(
      'path',
      {
        d:
          `M${x},${y + ry} A${w / 2},${ry} 0 0 1 ${x + w},${y + ry} V${y + h - ry} ` +
          `A${w / 2},${ry} 0 0 1 ${x},${y + h - ry} Z`
      },
      cls
    );
  }
  return svgEl('rect', { x, y, width: w, height: h, rx: 8 }, cls);
}

function anchor([x, y, w, h]: Rect, side: Side, f: number): [number, number] {
  if (side === 't') return [x + w * f, y];
  if (side === 'b') return [x + w * f, y + h];
  if (side === 'l') return [x, y + h * f];
  return [x + w, y + h * f];
}
const NORMAL: Record<Side, [number, number]> = { t: [0, -1], b: [0, 1], l: [-1, 0], r: [1, 0] };

function render(stage: HTMLElement, layoutName: 'wide' | 'narrow', lang: Lang): Scene {
  const L = LAYOUTS[layoutName];
  const tx = TEXT[lang];
  const id = `cf${++uid}`;
  const svg = svgEl('svg', { viewBox: `0 0 ${L.w} ${L.h}`, role: 'img', 'aria-label': tx.aria }, 'cf-svg');
  const title = svgEl('title');
  title.textContent = tx.aria;
  svg.appendChild(title);
  if (layoutName === 'narrow') {
    // Phones render this at ~0.85x, so the narrow layout uses larger type (see anim.css).
    svg.classList.add('cf-svg--narrow');
    svg.style.maxWidth = '460px';
  }
  const lineGap = layoutName === 'narrow' ? 17 : 15;
  svg.style.margin = '0 auto';

  const defs = svgEl('defs');
  for (const [suffix, cls] of [
    ['a', 'cf-edge'],
    ['h', 'cf-edge-hl']
  ] as const) {
    const m = svgEl('marker', {
      id: `${id}-${suffix}`,
      viewBox: '0 0 10 10',
      refX: 9,
      refY: 5,
      markerWidth: 7,
      markerHeight: 7,
      orient: 'auto-start-reverse'
    });
    const p = svgEl('path', { d: 'M0,0 L10,5 L0,10 z' });
    p.style.fill = cls === 'cf-edge' ? 'var(--border-strong)' : 'var(--accent)';
    m.appendChild(p);
    defs.appendChild(m);
  }
  svg.appendChild(defs);

  // groups
  const groups: SVGGElement[] = [];
  (Object.keys(L.groups) as GroupId[]).forEach((gid) => {
    const [x, y, w, h] = L.groups[gid];
    const g = svgEl('g');
    g.style.opacity = '0';
    g.appendChild(svgEl('rect', { x, y, width: w, height: h, rx: 12 }, `cf-group cf-group--${gid}`));
    const t = svgEl('text', { x: x + 10, y: y + 18 }, 'cf-ghead');
    t.textContent = tx.groups[gid];
    g.appendChild(t);
    svg.appendChild(g);
    groups.push(g);
  });

  // edges (under nodes)
  const edgeLayer = svgEl('g');
  svg.appendChild(edgeLayer);
  const edges = {} as Scene['edges'];
  for (const [eid, a, as, af, b, bs, bf] of L.edges) {
    const p0 = anchor(L.nodes[a], as, af);
    const p1 = anchor(L.nodes[b], bs, bf);
    const dist = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const d = Math.max(12, dist * 0.42);
    const n0 = NORMAL[as];
    const n1 = NORMAL[bs];
    const path =
      `M${p0[0]},${p0[1]} C${p0[0] + n0[0] * d},${p0[1] + n0[1] * d} ` +
      `${p1[0] + n1[0] * d},${p1[1] + n1[1] * d} ${p1[0]},${p1[1]}`;
    const base = svgEl('path', { d: path, 'marker-end': `url(#${id}-a)` }, 'cf-edge');
    base.style.opacity = '0';
    const hl = svgEl('path', { d: path, 'marker-end': `url(#${id}-h)` }, 'cf-edge-hl');
    hl.style.opacity = '0';
    edgeLayer.appendChild(base);
    edgeLayer.appendChild(hl);
    edges[eid] = { base, hl };
  }

  // nodes
  const nodes = {} as Scene['nodes'];
  let d2Before!: SVGTextElement;
  let d2After!: SVGTextElement;
  let wm!: Scene['wm'];
  let result!: SVGTextElement;
  (Object.keys(L.nodes) as NodeId[]).forEach((nid) => {
    const rect = L.nodes[nid];
    const [x, y, w, h] = rect;
    const kind = KIND[nid] ?? 'box';
    const g = svgEl('g');
    g.style.opacity = '0';
    if (kind === 'stack') {
      g.appendChild(shapeFor('box', [x + 8, y - 8, w, h], 'cf-node'));
      g.appendChild(shapeFor('box', [x + 4, y - 4, w, h], 'cf-node'));
    }
    g.appendChild(shapeFor(kind, rect, 'cf-node'));
    if (kind === 'db') {
      g.appendChild(svgEl('ellipse', { cx: x + w / 2, cy: y + DB_RY, rx: w / 2, ry: DB_RY }, 'cf-node'));
    }
    const hl = shapeFor(kind, rect, 'cf-hl');
    hl.style.opacity = '0';
    g.appendChild(hl);

    const [titleNarrow, subs, titleWide] = tx.nodes[nid];
    const label = layoutName === 'wide' && titleWide ? titleWide : titleNarrow;
    const cx = x + w / 2;
    let ty = y + (kind === 'db' ? DB_RY * 2 + 16 : layoutName === 'narrow' ? 21 : 20);
    const tt = svgEl('text', { x: cx, y: ty, 'text-anchor': 'middle' }, 'cf-title');
    tt.textContent = label;
    g.appendChild(tt);
    if (nid === 'D2') {
      d2Before = tt;
      d2After = svgEl('text', { x: cx, y: ty, 'text-anchor': 'middle' }, 'cf-title');
      d2After.textContent = tx.d2After;
      d2After.style.opacity = '0';
      g.appendChild(d2After);
    }
    for (const s of subs) {
      ty += lineGap;
      const st = svgEl('text', { x: cx, y: ty, 'text-anchor': 'middle' }, 'cf-sub');
      st.textContent = s;
      g.appendChild(st);
    }
    if (nid === 'SY') {
      const wl = svgEl('text', { x: cx, y: ty + 17, 'text-anchor': 'middle' }, 'cf-sub');
      wl.textContent = tx.watermark;
      g.appendChild(wl);
      const trX = x + 10;
      const trW = w - 20;
      const trY = y + h - 15;
      g.appendChild(svgEl('rect', { x: trX, y: trY, width: trW, height: 5, rx: 2.5 }, 'cf-wm-track'));
      const done = svgEl('rect', { x: trX, y: trY, width: trW * 0.25, height: 5, rx: 2.5 }, 'cf-wm-done');
      const mark = svgEl('rect', { x: trX + trW * 0.25 - 1.5, y: trY - 4, width: 3, height: 13, rx: 1 }, 'cf-wm-mark');
      g.appendChild(done);
      g.appendChild(mark);
      wm = { done, mark, x: trX, w: trW };
    }
    if (nid === 'OUT') {
      result = svgEl('text', { x: cx, y: ty + 21, 'text-anchor': 'middle' }, 'cf-result');
      result.textContent = tx.result;
      result.style.opacity = '0';
      g.appendChild(result);
    }
    svg.appendChild(g);
    nodes[nid] = { g, hl, rect };
  });

  // new game card that slides onto the per-game stack
  const [dx, dy, dw, dh] = L.nodes.D2;
  const newCard = svgEl('g');
  newCard.appendChild(svgEl('rect', { x: dx, y: dy, width: dw, height: dh, rx: 8 }, 'cf-hl'));
  const nt = svgEl('text', { x: dx + dw / 2, y: dy + dh / 2 + 4, 'text-anchor': 'middle' }, 'cf-title');
  nt.textContent = tx.newCard;
  newCard.appendChild(nt);
  svg.appendChild(newCard);
  gsap.set(newCard, { opacity: 0, y: 30 });

  // query pill
  const [px, py] = L.pill;
  const pw = tx.pillW;
  const pill = svgEl('g');
  const pillRect = svgEl('rect', { x: px - pw / 2, y: py - 10, width: pw, height: 20, rx: 10 }, 'cf-pill');
  pill.appendChild(pillRect);
  const pt = svgEl('text', { x: px, y: py + 4, 'text-anchor': 'middle' }, 'cf-pill-text');
  pt.textContent = tx.query;
  pill.appendChild(pt);
  svg.appendChild(pill);
  gsap.set(pill, { opacity: 0, y: -8 });
  const sp = L.nodes.SPLIT;
  const pillDy = sp[1] + sp[3] / 2 - py;

  const dots = svgEl('g');
  svg.appendChild(dots);

  stage.appendChild(svg);
  // Size the pill to its text now that it is laid out (font size differs per layout).
  const textW = pt.getComputedTextLength();
  if (textW > 0) {
    pillRect.setAttribute('width', String(textW + 22));
    pillRect.setAttribute('x', String(px - (textW + 22) / 2));
  }
  return { groups, nodes, edges, dots, d2Before, d2After, newCard, wm, pill, pillDy, result };
}

function makeSteps(S: Scene, lang: Lang): Step[] {
  const allHl = [
    ...Object.values(S.nodes).map((n) => n.hl),
    ...Object.values(S.edges).map((e) => e.hl)
  ];
  const dim = (t: gsap.core.Timeline, at: number) => t.to(allHl, { opacity: 0, duration: 0.25 }, at);
  const light = (t: gsap.core.Timeline, ns: NodeId[], es: EdgeId[], at: number) =>
    t.to([...ns.map((n) => S.nodes[n].hl), ...es.map((e) => S.edges[e].hl)], { opacity: 1, duration: 0.3 }, at);
  /** Send n dots along an edge; returns the time the last dot arrives. */
  const flow = (t: gsap.core.Timeline, e: EdgeId, at: number, n = 3, gap = 0.22, dur = 0.8): number => {
    const path = S.edges[e].base;
    for (let k = 0; k < n; k++) {
      const dot = svgEl('circle', { cx: 0, cy: 0, r: 4.2 }, 'cf-dot');
      dot.style.opacity = '0';
      S.dots.appendChild(dot);
      const s = at + k * gap;
      t.set(dot, { opacity: 1 }, s);
      t.to(
        dot,
        { duration: dur, ease: 'power1.inOut', motionPath: { path, align: path, alignOrigin: [0.5, 0.5] } },
        s
      );
      t.set(dot, { opacity: 0 }, s + dur);
    }
    return at + (n - 1) * gap + dur;
  };
  const watermark = (t: gsap.core.Timeline, frac: number, at: number) => {
    const { done, mark, x, w } = S.wm;
    t.to(done, { attr: { width: w * frac }, duration: 0.5, ease: 'power2.out' }, at);
    t.to(mark, { attr: { x: x + w * frac - 1.5 }, duration: 0.5, ease: 'power2.out' }, at);
  };
  const cap = TEXT[lang].steps;
  const order: NodeId[] = ['D1', 'D2', 'RAW', 'MV', 'MG', 'AMT', 'SY', 'SPLIT', 'OUT'];

  return [
    {
      caption: cap[0],
      hold: 2,
      build: () => {
        const t = gsap.timeline();
        t.to(S.groups, { opacity: 1, duration: 0.35, stagger: 0.12 }, 0);
        t.to(order.map((n) => S.nodes[n].g), { opacity: 1, duration: 0.35, stagger: 0.08 }, 0.25);
        t.to(Object.values(S.edges).map((e) => e.base), { opacity: 1, duration: 0.3, stagger: 0.04 }, 0.6);
        return t;
      }
    },
    {
      caption: cap[1],
      build: () => {
        const t = gsap.timeline();
        dim(t, 0);
        light(t, ['D1', 'MV', 'AMT', 'RAW'], ['d1mv', 'mvamt', 'd1raw'], 0.1);
        const a = flow(t, 'd1mv', 0.4);
        flow(t, 'd1raw', 0.5, 2, 0.3);
        flow(t, 'mvamt', a - 0.25);
        return t;
      }
    },
    {
      caption: cap[2],
      build: () => {
        const t = gsap.timeline();
        dim(t, 0);
        light(t, ['D2', 'MG', 'SY', 'AMT'], ['d2mg', 'mgsy', 'syamt'], 0.1);
        let a = flow(t, 'd2mg', 0.4);
        a = flow(t, 'mgsy', a - 0.25);
        watermark(t, 0.5, a - 0.1);
        a = flow(t, 'syamt', a + 0.1, 2, 0.25, 0.6);
        watermark(t, 0.75, a + 0.2);
        flow(t, 'syamt', a + 0.4, 2, 0.25, 0.6);
        return t;
      }
    },
    {
      caption: cap[3],
      build: () => {
        const t = gsap.timeline();
        dim(t, 0);
        light(t, ['D2'], [], 0.1);
        t.to(S.newCard, { opacity: 1, y: 0, duration: 0.5, ease: 'back.out(1.6)' }, 0.3);
        t.to(S.newCard, { opacity: 0, duration: 0.35 }, 1.3);
        t.to(S.d2Before, { opacity: 0, duration: 0.25 }, 1.3);
        t.to(S.d2After, { opacity: 1, duration: 0.3 }, 1.4);
        light(t, ['MG'], ['d2mg'], 1.5);
        flow(t, 'd2mg', 1.6, 2, 0.3);
        return t;
      }
    },
    {
      caption: cap[4],
      hold: 3.5,
      build: () => {
        const t = gsap.timeline();
        dim(t, 0);
        t.to(S.pill, { opacity: 1, y: 0, duration: 0.35 }, 0.2);
        t.to(S.pill, { opacity: 0, y: S.pillDy, duration: 0.6, ease: 'power1.in' }, 1.1);
        light(t, ['SPLIT'], [], 1.5);
        light(t, ['AMT', 'RAW'], ['amtsplit', 'rawsplit'], 1.7);
        const p = flow(t, 'amtsplit', 1.9, 5, 0.12, 0.45);
        const q = flow(t, 'rawsplit', 1.9, 2, 0.35, 1.0);
        const r = Math.max(p, q);
        light(t, ['OUT'], ['splitout'], r);
        const s = flow(t, 'splitout', r + 0.1, 3, 0.15, 0.5);
        t.to(S.result, { opacity: 1, duration: 0.4 }, s);
        return t;
      }
    }
  ];
}

export default function mount(block: HTMLElement): void {
  const lang = pageLang();
  const stage = document.createElement('div');
  stage.className = 'cf-stage';
  block.appendChild(stage);

  let stepper: Stepper | null = null;
  let layout: 'wide' | 'narrow' | null = null;

  const build = (next: 'wide' | 'narrow') => {
    const keep = stepper ? stepper.current() : 0;
    const first = stepper === null;
    stepper?.destroy();
    stage.replaceChildren();
    const scene = render(stage, next, lang);
    stepper = mountStepper(block, makeSteps(scene, lang), { lang, startAt: keep, autoplay: first });
  };

  const pick = () => (block.clientWidth < 560 ? 'narrow' : 'wide');
  const ro = new ResizeObserver(() => {
    const next = pick();
    if (next !== layout) {
      layout = next;
      build(next);
    }
  });
  ro.observe(block);
  layout = pick();
  build(layout);

  // Handle for debugging / automated checks (not enumerable, not global).
  Object.defineProperty(block, '__anim', { value: () => stepper, configurable: true });
}
