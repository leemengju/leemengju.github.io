/**
 * Off-hours on-call agent, "how one incident runs": the risk-control team's
 * thread on the left, what the on-call session does on the right. Replays the
 * night that started the project as if it happened now. Timings follow the
 * test-channel runs (first reply in 22 s, one fixed check in 24 s, the
 * conclusion in about two minutes); the reply texts are the real fixed texts.
 */
import gsap from 'gsap';
import { el, mountStepper, pageLang, type Step, type Stepper } from './stepper';

interface Text {
  aria: string;
  threadHead: string;
  actsHead: string;
  asker: string;
  bot: string;
  times: [string, string, string];
  question: string;
  shot: string;
  ack: string;
  result: string;
  acts: string[];
  checks: [string, string, string];
  checkTime: string;
  cmpSend: string;
  cmpFixed: string;
  cmpOk: string;
  captions: string[];
}

const TEXT: Record<'zh' | 'en', Text> = {
  zh: {
    aria: '一件事件怎麼跑:左邊是風管的討論串,右邊是值班 AI 做的事',
    threadHead: '風管頻道',
    actsHead: '值班 AI 在做什麼',
    asker: '風管',
    bot: '後台(AI 值班)',
    times: ['23:47', '23:47', '23:49'],
    question: '@後台 後台畫面一片空白,對話也送不出去',
    shot: '截圖',
    ack: '收到,正在查原因',
    result:
      '後台連資料庫不穩。請等幾秒再重新整理;補點、寄信這類會改資料的操作,先查紀錄確認沒成功再重做。超過十分鐘還沒修復,請聯繫 IT 處理',
    acts: [
      'Slack 串接服務發現這則 @,叫醒值班 session',
      '先回「收到」,開始計時:最多查 30 分鐘',
      '讀整串,下載這張截圖來看(只准下載這個頻道列過的圖)',
      '跑固定的唯讀檢查',
      '判成「資料庫不穩」,取出對應的固定文字',
      '技術明細私訊工程師,推到手機',
      '寫紀錄,回去等下一件;白天查到後台 bug 才轉交修正 session'
    ],
    checks: ['錯誤 log 分佈', '各 API 成功與失敗', '資料庫有沒有重啟'],
    checkTime: '24 秒',
    cmpSend: '要送出',
    cmpFixed: '固定文字',
    cmpOk: '逐字相同 ✓ 放行',
    captions: [
      '假設 11-21 那晚的事現在再發生一次:風管在頻道 @後台,附一張空白畫面的截圖。Slack 串接服務發現這則訊息,叫醒值班 session。',
      '<b>22 秒</b>後先回「收到,正在查原因」,從這一刻開始計時。這句也是固定文字,一樣要過 hook。',
      '讀整串、下載風管貼的截圖來看,再跑一輪固定的唯讀檢查:錯誤 log、各 API 的成功與失敗、資料庫有沒有重啟。一輪 <b>24 秒</b>。',
      '依檢查結果判成「資料庫不穩」,取出對應的固定文字。送出前 hook 把內容跟固定文字逐字比對,差一個字就擋下。',
      '約 <b>2 分鐘</b>回結論,告訴風管怎麼辦、找誰。技術明細私訊工程師並推到手機,寫好紀錄,再回去等下一件。'
    ]
  },
  en: {
    aria: 'How one incident runs: the risk-control thread on the left, what the on-call AI does on the right',
    threadHead: 'Risk-control channel',
    actsHead: 'What the on-call AI is doing',
    asker: 'Risk control',
    bot: 'Back office (AI on call)',
    times: ['23:47', '23:47', '23:49'],
    question: "@backoffice The back office is blank and chats won't send",
    shot: 'screenshot',
    ack: 'Got it, looking into the cause',
    result:
      "The back office's database connection is unstable. Wait a few seconds and refresh. For anything that changes data (adding points, sending mail), check the records first and redo it only if it didn't go through. If it isn't fixed after ten minutes, please contact IT.",
    acts: [
      'The Slack relay sees the mention and wakes the on-call session',
      'Reply "got it" first and start the clock: 30 minutes at most',
      'Read the thread and download the screenshot (only images listed in this channel)',
      'Run the fixed read-only checks',
      'Classify it as "database unstable" and pick that fixed text',
      'Send the technical details to the engineer by DM and push to their phone',
      'Write the record and wait for the next one; hand off to the fix session only for a daytime back-office bug'
    ],
    checks: ['error log distribution', 'success and failure per API', 'did the database restart'],
    checkTime: '24 s',
    cmpSend: 'to send',
    cmpFixed: 'fixed text',
    cmpOk: 'identical ✓ released',
    captions: [
      "Suppose the night of Nov 21 happened again today: the risk-control team mentions the back office in their channel with a screenshot of a blank screen. The Slack relay sees it and wakes the on-call session.",
      '<b>22 seconds</b> later it replies "got it, looking into the cause" and starts the clock. That line is a fixed text too, so it goes through the hook as well.',
      'It reads the thread, downloads the screenshot to look at it, then runs one round of fixed read-only checks: the error log, success and failure per API, whether the database restarted. One round takes <b>24 seconds</b>.',
      'From the results it classifies the incident as "database unstable" and picks that fixed text. Before sending, the hook compares the reply with the fixed text character by character; one character off and it is blocked.',
      'In about <b>two minutes</b> the team has an answer: what to do and who to call. The technical details go to the engineer by DM and to their phone, the record is written, and the session goes back to waiting.'
    ]
  }
};

function msg(avatar: string, name: string, time: string, bot: boolean): { root: HTMLElement; body: HTMLElement } {
  const root = el('div', `od-msg${bot ? ' od-msg--bot' : ''}`);
  root.appendChild(el('span', 'od-avatar', avatar));
  const main = el('div', 'od-main');
  const head = el('div', 'od-head');
  head.appendChild(el('b', '', name));
  head.appendChild(el('span', 'od-time', time));
  main.appendChild(head);
  const body = el('div', 'od-text');
  main.appendChild(body);
  root.appendChild(main);
  return { root, body };
}

interface Dom {
  narrow: boolean;
  q: HTMLElement;
  ack: HTMLElement;
  res: HTMLElement;
  acts: HTMLElement[];
  actTexts: HTMLElement[];
  check: HTMLElement;
  cmp: HTMLElement;
  shotHl: HTMLElement;
  fill: HTMLElement;
  time: HTMLElement;
  items: HTMLElement[];
  rowSend: HTMLElement;
  rowFixed: HTMLElement;
  ok: HTMLElement;
}

/**
 * wide: thread panel | actions panel. narrow: one column with messages and
 * actions interleaved in time order, so on a phone the story reads top to
 * bottom instead of leaving the actions below the fold.
 */
function render(stage: HTMLElement, tx: Text, zh: boolean, narrow: boolean): Dom {
  const q = msg(zh ? '風' : 'R', tx.asker, tx.times[0], false);
  q.body.textContent = tx.question;
  const shot = el('div', 'od-shot');
  shot.appendChild(el('span', 'od-shot__bar'));
  shot.appendChild(el('span', 'od-shot__label', tx.shot));
  const shotHl = el('span', 'od-shot__hl');
  shot.appendChild(shotHl);
  q.body.parentElement!.appendChild(shot);
  const ack = msg(zh ? '後' : 'B', tx.bot, tx.times[1], true);
  ack.body.textContent = tx.ack;
  const res = msg(zh ? '後' : 'B', tx.bot, tx.times[2], true);
  res.body.textContent = tx.result;

  const actTexts: HTMLElement[] = [];
  const acts = tx.acts.map((text) => {
    const a = el('div', narrow ? 'od-act od-act--inline' : 'od-act');
    const t = el('span', 'od-act__t', text);
    actTexts.push(t);
    a.appendChild(t);
    return a;
  });

  // check row: progress bar + three check names + elapsed time
  const check = el('div', 'od-check');
  const track = el('span', 'od-check__track');
  const fill = el('span', 'od-check__fill');
  track.appendChild(fill);
  const time = el('span', 'od-check__time', tx.checkTime);
  const bar = el('div', 'od-check__bar');
  bar.append(track, time);
  const list = el('ul', 'od-check__list');
  const items = tx.checks.map((c) => {
    const li = el('li', '', c);
    list.appendChild(li);
    return li;
  });
  check.append(bar, list);
  acts[3].appendChild(check);

  // hook compare box
  const cmp = el('div', 'od-cmp');
  const row = (label: string): HTMLElement => {
    const r = el('div', 'od-cmp__row');
    r.appendChild(el('span', 'od-cmp__k', label));
    r.appendChild(el('span', 'od-cmp__v', tx.result));
    cmp.appendChild(r);
    return r;
  };
  const rowSend = row(tx.cmpSend);
  const rowFixed = row(tx.cmpFixed);
  const ok = el('div', 'od-cmp__ok', tx.cmpOk);
  cmp.appendChild(ok);
  acts[4].appendChild(cmp);

  if (narrow) {
    const stream = el('div', 'od-thread od-stream');
    stream.setAttribute('role', 'img');
    stream.setAttribute('aria-label', tx.aria);
    stream.appendChild(el('span', 'od-panel-head', tx.threadHead));
    stream.append(q.root, acts[0], acts[1], ack.root, acts[2], acts[3], acts[4], res.root, acts[5], acts[6]);
    stage.appendChild(stream);
  } else {
    const fig = el('div', 'od-grid');
    fig.setAttribute('role', 'img');
    fig.setAttribute('aria-label', tx.aria);
    const left = el('div', 'od-thread');
    left.appendChild(el('span', 'od-panel-head', tx.threadHead));
    left.append(q.root, ack.root, res.root);
    const right = el('div', 'od-acts');
    right.appendChild(el('span', 'od-panel-head', tx.actsHead));
    right.append(...acts);
    fig.append(left, right);
    stage.appendChild(fig);
  }

  // ---- initial state: empty thread, no actions ----
  gsap.set([q.root, ack.root, res.root], { opacity: 0, y: 10 });
  gsap.set(acts, { opacity: 0, x: 10 });
  gsap.set(fill, { scaleX: 0 });
  gsap.set([time, ...items], { opacity: 0 });
  gsap.set([rowSend, rowFixed, ok], { opacity: 0 });
  gsap.set(shotHl, { opacity: 0 });
  if (narrow) {
    // In the single column, items not shown yet take no space.
    gsap.set([q.root, ack.root, res.root, ...acts], { display: 'none' });
  }

  return {
    narrow,
    q: q.root,
    ack: ack.root,
    res: res.root,
    acts,
    actTexts,
    check,
    cmp,
    shotHl,
    fill,
    time,
    items,
    rowSend,
    rowFixed,
    ok
  };
}

function makeSteps(d: Dom, tx: Text): Step[] {
  // x = an action (slides in from the right); otherwise a message (rises).
  const show = (t: gsap.core.Timeline, targets: HTMLElement | HTMLElement[], at: gsap.Position, x = true): void => {
    if (d.narrow) t.set(targets, { display: x ? 'block' : 'grid' }, at);
    t.to(targets, { opacity: 1, ...(x ? { x: 0 } : { y: 0 }), duration: 0.4, stagger: 0.25 }, at);
  };
  // Earlier actions fade back; in the single column they also fold to one
  // line so the newest item stays near the controls.
  const dim = (t: gsap.core.Timeline, upTo: number): void => {
    t.to(d.acts.slice(0, upTo), { opacity: 0.5, duration: 0.3 }, 0);
    if (!d.narrow) return;
    t.set(
      d.actTexts.slice(0, upTo),
      { display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
      0
    );
    const folded = [upTo > 3 ? d.check : null, upTo > 4 ? d.cmp : null].filter((e): e is HTMLElement => e !== null);
    if (folded.length) t.set(folded, { display: 'none' }, 0);
  };

  const builds = [
    // 1. question arrives, session woken
    () => {
      const t = gsap.timeline();
      show(t, d.q, 0, false);
      show(t, d.acts[0], 0.6);
      return t;
    },
    // 2. ack in 22 s
    () => {
      const t = gsap.timeline();
      dim(t, 1);
      show(t, d.acts[1], 0.1);
      show(t, d.ack, 0.6, false);
      return t;
    },
    // 3. read the screenshot, run the checks
    () => {
      const t = gsap.timeline();
      dim(t, 2);
      show(t, d.acts[2], 0.1);
      t.to(d.shotHl, { opacity: 1, duration: 0.3 }, 0.4);
      show(t, d.acts[3], 0.9);
      t.to(d.fill, { scaleX: 1, duration: 1.4, ease: 'none' }, 1.2);
      t.to(d.items, { opacity: 1, duration: 0.25, stagger: 0.42 }, 1.25);
      t.to(d.time, { opacity: 1, duration: 0.3 }, '>');
      t.to(d.shotHl, { opacity: 0, duration: 0.3 }, '<');
      return t;
    },
    // 4. classify, hook compares verbatim
    () => {
      const t = gsap.timeline();
      dim(t, 4);
      show(t, d.acts[4], 0.1);
      t.to(d.rowSend, { opacity: 1, duration: 0.3 }, 0.6);
      t.to(d.rowFixed, { opacity: 1, duration: 0.3 }, 1.0);
      t.to(d.ok, { opacity: 1, duration: 0.3 }, 1.6);
      return t;
    },
    // 5. conclusion, DM, back to waiting
    () => {
      const t = gsap.timeline();
      dim(t, 5);
      show(t, d.res, 0.1, false);
      show(t, [d.acts[5], d.acts[6]], 0.7);
      return t;
    }
  ];
  return builds.map((build, k) => ({ caption: tx.captions[k], build, hold: k === 2 || k === 3 ? 3.4 : 3 }));
}

export default function mount(block: HTMLElement): void {
  const lang = pageLang();
  const tx = TEXT[lang];
  const zh = lang === 'zh';
  const stage = el('div', 'od-stage');
  block.appendChild(stage);

  let stepper: Stepper | null = null;
  let narrow: boolean | null = null;

  const build = (n: boolean) => {
    const keep = stepper ? stepper.current() : 0;
    const first = stepper === null;
    stepper?.destroy();
    stage.replaceChildren();
    block.classList.toggle('od-narrow', n);
    const dom = render(stage, tx, zh, n);
    stepper = mountStepper(block, makeSteps(dom, tx), { lang, startAt: keep, autoplay: first });
  };

  const pick = () => block.clientWidth < 560;
  const ro = new ResizeObserver(() => {
    const n = pick();
    if (n !== narrow) {
      narrow = n;
      build(n);
    }
  });
  ro.observe(block);
  narrow = pick();
  build(narrow);

  Object.defineProperty(block, '__anim', { value: () => stepper, configurable: true });
}
