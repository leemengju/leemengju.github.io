/**
 * ClickHouse win-score migration, "worst pitfall": why curl_multi returned
 * empty responses only in production (libcurl 7.19.7), shown as three
 * step-through scenarios — production with the old loop, test machines with
 * the old loop, production with the fixed loop. The code is the real loop
 * shape (old: do/while on `$running && $status === CURLM_OK`; fixed: drain
 * CURLM_CALL_MULTI_PERFORM first, then the select loop).
 */
import gsap from 'gsap';
import { el, mountStepper, pageLang, switcher, type Lang, type Step, type Stepper } from './stepper';

const GAMES = 5; // games in the batch (illustrative)
const VALUES = ['12,840', '8,215', '30,402', '5,977', '17,360']; // illustrative numbers

const OLD_CODE = [
  'do {',
  '    $status = curl_multi_exec($mh, $running);',
  '    if ($running) curl_multi_select($mh, 1.0);',
  '} while ($running && $status === CURLM_OK);'
];
const FIXED_CODE = [
  'do {',
  '    $status = curl_multi_exec($mh, $running);',
  '} while ($status === CURLM_CALL_MULTI_PERFORM);',
  'while ($running > 0 && $status === CURLM_OK) {',
  '    if (curl_multi_select($mh, 1.0) === -1) usleep(1000);',
  '    do {',
  '        $status = curl_multi_exec($mh, $running);',
  '    } while ($status === CURLM_CALL_MULTI_PERFORM);',
  '}'
];

interface Text {
  aria: string;
  tabs: [string, string, string];
  envOld: string;
  envNew: string;
  readComment: string;
  infoComment: string;
  game: (i: number) => string;
  checkLabel: string;
  empty: string;
  report: [string, string, string, string];
  checks: [string[], string[], string[]];
  captions: [string[], string[], string[]];
}

const STATUS = [
  '—',
  '<span class="cm-warn">-1</span> <small>CURLM_CALL_MULTI_PERFORM</small>',
  '<span class="cm-good">0</span> <small>CURLM_OK</small>'
];
const RUNNING = ['—', '5', '3', '1', '0'];

const TEXT: Record<Lang, Text> = {
  zh: {
    aria: 'curl_multi 在舊版 libcurl 提早結束的逐步動畫',
    tabs: ['正式機・舊寫法', '測試環境・舊寫法', '正式機・修正後'],
    envOld: 'libcurl 7.19.7（正式機）',
    envNew: 'libcurl ≥ 7.20（本地、測試環境）',
    readComment: '// 讀每支的回應：curl_multi_getcontent()',
    infoComment: '// 用 curl_multi_info_read() 取每支真正的結果碼',
    game: (i) => `遊戲 ${i}`,
    checkLabel: '條件判斷',
    empty: '"" 空回應',
    report: [
      '報表：—',
      '<span class="cm-bad">報表：這批 5 款都沒數字（0 或缺漏）</span>',
      '<span class="cm-good">報表：5 款都有數字</span>',
      '<span class="cm-good">報表：5 款都有數字；整批失敗會丟例外</span>'
    ],
    checks: [
      ['—', '5 && (-1 === 0) → <b class="cm-bad">false</b>，離開迴圈'],
      ['—', '5 && (0 === 0) → <b class="cm-good">true</b>，繼續', '0 && … → false，全部完成'],
      [
        '—',
        '-1 === -1 → true，馬上再呼叫',
        '0 === -1 → false，-1 排乾了',
        '5 > 0 && 0 === 0 → true，繼續',
        '0 > 0 → false，全部完成'
      ]
    ],
    captions: [
      [
        '一批 5 款遊戲（示意）的查詢加進 curl_multi，一起送出。',
        '第一次呼叫 <code>curl_multi_exec</code>。libcurl 7.19.7 遇到不用等網路、可以馬上往下做的步驟，會回 <b>-1</b>（<code>CURLM_CALL_MULTI_PERFORM</code>），意思是「馬上再呼叫我一次」，不是出錯。',
        '迴圈條件要求 <code>$status</code> 等於 <code>CURLM_OK</code>（0）。-1 不是 0，條件不成立，迴圈跑完第一輪就結束了。',
        '查詢其實還沒跑完，程式就開始讀回應：每支都拿到空字串，http=0、errno=0，看起來不像出錯。',
        '空回應被當成單筆失敗，回 null 後跳過，這批遊戲在報表上變成 0 或不見。查詢是一批一批送的，哪一批遇到 -1 就整批落空，所以報表一次缺好幾款，而且時有時無。'
      ],
      [
        '一批 5 款遊戲（示意）的查詢加進 curl_multi，一起送出。程式碼和正式機一模一樣。',
        'libcurl 7.20 以後，可以馬上做的步驟由函式庫自己做完，<code>curl_multi_exec</code> 永遠只回 <b>0</b>（<code>CURLM_OK</code>）。',
        '條件成立，迴圈繼續：select 等網路、exec 往下推，直到 <code>$running</code> 歸 0。',
        '每支都拿到結果，報表正常。本地和測試環境的 libcurl 都 ≥ 7.20，所以怎麼測都正常，只有正式機會壞。'
      ],
      [
        '一批 5 款遊戲（示意）的查詢加進 curl_multi，一起送出。這次是修正後的寫法，跑在同一台正式機上。',
        '先把 -1 排乾：只要回 -1 就馬上再呼叫，回 0 才往下走。',
        '再進等待迴圈：select 等網路、exec 往下推；select 回 -1 時睡 1 毫秒，避免空轉。中途又回 -1，也會在內層排乾。',
        '全部跑完後，用 <code>curl_multi_info_read</code> 取每支真正的結果碼（multi 介面下 <code>curl_errno</code> 常回 0，不可信）。整批都失敗就丟例外，不會再默默顯示成 0。'
      ]
    ]
  },
  en: {
    aria: 'Step-through: curl_multi exiting early on an old libcurl',
    tabs: ['Production · old loop', 'Test env · old loop', 'Production · fixed loop'],
    envOld: 'libcurl 7.19.7 (production)',
    envNew: 'libcurl ≥ 7.20 (local & test)',
    readComment: '// read each response: curl_multi_getcontent()',
    infoComment: '// curl_multi_info_read(): each handle’s real result code',
    game: (i) => `Game ${i}`,
    checkLabel: 'condition',
    empty: '"" (empty)',
    report: [
      'Report: —',
      '<span class="cm-bad">Report: no numbers for these 5 (0 or missing)</span>',
      '<span class="cm-good">Report: all 5 have numbers</span>',
      '<span class="cm-good">Report: all 5 have numbers; a fully failed batch throws</span>'
    ],
    checks: [
      ['—', '5 && (-1 === 0) → <b class="cm-bad">false</b>: loop exits'],
      ['—', '5 && (0 === 0) → <b class="cm-good">true</b>: keep going', '0 && … → false: all done'],
      [
        '—',
        '-1 === -1 → true: call again now',
        '0 === -1 → false: drained',
        '5 > 0 && 0 === 0 → true: keep going',
        '0 > 0 → false: all done'
      ]
    ],
    captions: [
      [
        'A batch of 5 game queries (illustrative) is added to curl_multi and sent together.',
        'First call to <code>curl_multi_exec</code>. On libcurl 7.19.7, when a step can proceed without waiting on the network, it returns <b>-1</b> (<code>CURLM_CALL_MULTI_PERFORM</code>): “call me again right away”. It is not an error.',
        'The loop condition requires <code>$status</code> to equal <code>CURLM_OK</code> (0). -1 isn’t 0, so the condition fails and the loop ends after its first pass.',
        'The queries are still in flight, but the code starts reading responses: every handle returns an empty string with http=0 and errno=0, which doesn’t look like an error.',
        'Each empty response is treated as a single failure, returned as null and skipped, so this batch shows up as 0 or missing. Queries go out in batches, and whichever batch hits -1 loses all its rows — so several games drop at once, and only sometimes.'
      ],
      [
        'A batch of 5 game queries (illustrative) is added to curl_multi and sent together — the exact same code as production.',
        'From libcurl 7.20 on, the library finishes those immediate steps itself, so <code>curl_multi_exec</code> only ever returns <b>0</b> (<code>CURLM_OK</code>).',
        'The condition holds and the loop keeps going: select waits on the network, exec moves things forward, until <code>$running</code> reaches 0.',
        'Every handle gets its result and the report is fine. Local and test machines all run libcurl ≥ 7.20, so every test passed — only production broke.'
      ],
      [
        'A batch of 5 game queries (illustrative) is added to curl_multi and sent together — this time with the fixed loop, on the same production machine.',
        'Drain the -1 first: as long as it returns -1, call it again immediately; move on only once it returns 0.',
        'Then the wait loop: select waits on the network and exec moves things forward; if select returns -1, sleep 1 ms to avoid a busy loop. A -1 mid-way is drained by the inner loop too.',
        'When everything finishes, <code>curl_multi_info_read</code> gives each handle’s real result code (<code>curl_errno</code> often returns 0 under the multi interface). If the whole batch fails, an exception is thrown instead of quietly showing 0.'
      ]
    ]
  }
};

interface Dom {
  lineHl: HTMLElement[];
  rows: HTMLElement[];
  fills: HTMLElement[];
  bads: HTMLElement[];
  status: ReturnType<typeof switcher>;
  running: ReturnType<typeof switcher>;
  check: ReturnType<typeof switcher>;
  res: Array<ReturnType<typeof switcher>>;
  report: ReturnType<typeof switcher>;
}

function render(stage: HTMLElement, scenario: 0 | 1 | 2, tx: Text): Dom {
  const fixed = scenario === 2;
  const code = fixed ? [...FIXED_CODE, tx.infoComment] : [...OLD_CODE, tx.readComment];

  const grid = el('div', 'cm-grid');

  // code panel
  const codePanel = el('div', 'cm-panel');
  codePanel.appendChild(el('span', `cm-env${scenario === 1 ? '' : ' cm-env--old'}`, scenario === 1 ? tx.envNew : tx.envOld));
  const pre = el('pre', 'cm-code');
  const lineHl: HTMLElement[] = [];
  code.forEach((line, i) => {
    const ln = el('span', 'cm-ln');
    const hl = el('span', 'cm-ln__hl');
    ln.appendChild(hl);
    ln.appendChild(el('span', 'cm-ln__no', String(i + 1)));
    ln.appendChild(el('span', `cm-ln__code${line.startsWith('//') ? ' cm-ln__code--comment' : ''}`, line));
    pre.appendChild(ln);
    lineHl.push(hl);
  });
  codePanel.appendChild(pre);
  grid.appendChild(codePanel);

  // state panel
  const statePanel = el('div', 'cm-panel');
  const vars = el('div', 'cm-vars');
  const status = switcher(STATUS);
  const running = switcher(RUNNING);
  const check = switcher(tx.checks[scenario]);
  for (const [name, sw] of [
    ['$status', status],
    ['$running', running],
    [tx.checkLabel, check]
  ] as const) {
    vars.appendChild(el('span', 'cm-vars__name', name));
    const v = el('span', 'cm-vars__val');
    v.appendChild(sw.root);
    vars.appendChild(v);
  }
  statePanel.appendChild(vars);

  const handles = el('div', 'cm-handles');
  const rows: HTMLElement[] = [];
  const fills: HTMLElement[] = [];
  const bads: HTMLElement[] = [];
  const res: Array<ReturnType<typeof switcher>> = [];
  for (let i = 0; i < GAMES; i++) {
    const row = el('div', 'cm-h');
    row.style.opacity = '0';
    row.appendChild(el('span', '', tx.game(i + 1)));
    const track = el('span', 'cm-h__track');
    const fill = el('span', 'cm-h__fill');
    const bad = el('span', 'cm-h__bad');
    bad.style.opacity = '0';
    track.appendChild(fill);
    track.appendChild(bad);
    row.appendChild(track);
    const r = switcher(['…', `<span class="cm-bad">${tx.empty}</span>`, `<span class="cm-good">${VALUES[i]}</span>`], 'cm-h__res');
    row.appendChild(r.root);
    handles.appendChild(row);
    rows.push(row);
    fills.push(fill);
    bads.push(bad);
    res.push(r);
  }
  statePanel.appendChild(handles);
  const report = switcher(tx.report);
  const rep = el('div', 'cm-report');
  rep.appendChild(report.root);
  statePanel.appendChild(rep);
  grid.appendChild(statePanel);

  stage.appendChild(grid);
  return { lineHl, rows, fills, bads, status, running, check, res, report };
}

function makeSteps(D: Dom, scenario: 0 | 1 | 2, tx: Text): Step[] {
  type T = gsap.core.Timeline;
  const hl = (t: T, lines: number[], at: number) => {
    t.to(D.lineHl, { opacity: 0, duration: 0.12 }, at);
    if (lines.length) t.to(lines.map((n) => D.lineHl[n - 1]), { opacity: 1, duration: 0.18 }, at + 0.05);
  };
  const bars = (t: T, fracs: number[], at: number, dur = 0.6) =>
    D.fills.forEach((f, i) => t.to(f, { scaleX: fracs[i], duration: dur, ease: 'power1.out' }, at + i * 0.06));
  const results = (t: T, state: number, at: number) => D.res.forEach((r, i) => r.show(t, state, at + i * 0.1));
  const cap = tx.captions[scenario];

  const send: Step = {
    caption: cap[0],
    hold: 1.8,
    build: () => {
      const t = gsap.timeline();
      hl(t, [], 0);
      t.to(D.rows, { opacity: 1, duration: 0.3, stagger: 0.08 }, 0);
      D.running.show(t, 1, 0.5);
      return t;
    }
  };

  if (scenario === 0) {
    return [
      send,
      {
        caption: cap[1],
        hold: 3.2,
        build: () => {
          const t = gsap.timeline();
          hl(t, [2], 0);
          bars(t, [0.12, 0.08, 0.14, 0.1, 0.12], 0.3, 0.5);
          D.status.show(t, 1, 0.8);
          return t;
        }
      },
      {
        caption: cap[2],
        hold: 3,
        build: () => {
          const t = gsap.timeline();
          hl(t, [4], 0);
          D.check.show(t, 1, 0.5);
          return t;
        }
      },
      {
        caption: cap[3],
        hold: 3,
        build: () => {
          const t = gsap.timeline();
          hl(t, [5], 0);
          t.to(D.bads, { opacity: 1, duration: 0.3, stagger: 0.06 }, 0.3);
          results(t, 1, 0.4);
          return t;
        }
      },
      {
        caption: cap[4],
        hold: 4,
        build: () => {
          const t = gsap.timeline();
          hl(t, [], 0);
          D.report.show(t, 1, 0.3);
          return t;
        }
      }
    ];
  }

  if (scenario === 1) {
    return [
      send,
      {
        caption: cap[1],
        hold: 2.6,
        build: () => {
          const t = gsap.timeline();
          hl(t, [2], 0);
          bars(t, [0.15, 0.12, 0.16, 0.1, 0.14], 0.3, 0.5);
          D.status.show(t, 2, 0.8);
          return t;
        }
      },
      {
        caption: cap[2],
        hold: 2.4,
        build: () => {
          const t = gsap.timeline();
          hl(t, [4], 0);
          D.check.show(t, 1, 0.2);
          hl(t, [3], 0.7);
          hl(t, [2], 1.1);
          bars(t, [0.55, 0.6, 0.45, 0.7, 0.5], 1.2);
          D.running.show(t, 2, 1.7);
          hl(t, [4], 2.0);
          hl(t, [3], 2.4);
          hl(t, [2], 2.8);
          bars(t, [1, 1, 1, 1, 1], 2.9);
          D.running.show(t, 4, 3.6);
          hl(t, [4], 3.8);
          D.check.show(t, 2, 4.0);
          return t;
        }
      },
      {
        caption: cap[3],
        hold: 4,
        build: () => {
          const t = gsap.timeline();
          hl(t, [5], 0);
          results(t, 2, 0.3);
          D.report.show(t, 2, 1.0);
          return t;
        }
      }
    ];
  }

  return [
    send,
    {
      caption: cap[1],
      hold: 2.6,
      build: () => {
        const t = gsap.timeline();
        hl(t, [2], 0);
        D.status.show(t, 1, 0.3);
        hl(t, [3], 0.9);
        D.check.show(t, 1, 1.0);
        hl(t, [2], 1.7);
        bars(t, [0.15, 0.12, 0.16, 0.1, 0.14], 1.8, 0.5);
        D.status.show(t, 2, 2.0);
        hl(t, [3], 2.5);
        D.check.show(t, 2, 2.6);
        return t;
      }
    },
    {
      caption: cap[2],
      hold: 2.6,
      build: () => {
        const t = gsap.timeline();
        hl(t, [4], 0);
        D.check.show(t, 3, 0.2);
        hl(t, [5], 0.7);
        hl(t, [7], 1.1);
        bars(t, [0.4, 0.5, 0.35, 0.6, 0.45], 1.2);
        D.status.show(t, 1, 1.5);
        hl(t, [8], 1.8);
        hl(t, [7], 2.1);
        D.status.show(t, 2, 2.3);
        D.running.show(t, 2, 2.5);
        hl(t, [5], 2.9);
        hl(t, [7], 3.2);
        bars(t, [1, 1, 1, 1, 1], 3.3);
        D.running.show(t, 4, 3.9);
        hl(t, [4], 4.1);
        D.check.show(t, 4, 4.3);
        return t;
      }
    },
    {
      caption: cap[3],
      hold: 4,
      build: () => {
        const t = gsap.timeline();
        hl(t, [10], 0);
        results(t, 2, 0.3);
        D.report.show(t, 3, 1.0);
        return t;
      }
    }
  ];
}

export default function mount(block: HTMLElement): void {
  const lang = pageLang();
  const tx = TEXT[lang];

  const tabs = el('div', 'cm-tabs');
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', tx.aria);
  const stage = el('div', 'cm-stage');
  block.appendChild(tabs);
  block.appendChild(stage);

  let stepper: Stepper | null = null;
  const buttons = tx.tabs.map((label, i) => {
    const b = el('button', 'cm-tab', label);
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.addEventListener('click', () => show(i as 0 | 1 | 2, true));
    tabs.appendChild(b);
    return b;
  });

  function show(k: 0 | 1 | 2, playNow: boolean): void {
    buttons.forEach((b, i) => b.setAttribute('aria-selected', String(i === k)));
    stepper?.destroy();
    stage.replaceChildren();
    const dom = render(stage, k, tx);
    stepper = mountStepper(block, makeSteps(dom, k, tx), { lang, playNow, autoplay: !playNow && stepper === null });
  }
  show(0, false);

  Object.defineProperty(block, '__anim', { value: () => stepper, configurable: true });
}
