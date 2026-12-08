/**
 * Off-hours on-call agent, "how the reply evolved": the same question from the
 * risk-control team, answered by four successive versions of the agent.
 * v1 dumps facts; v2 switches to a pre-written fixed text (hook-checked
 * verbatim) and moves the technical detail to a DM; v3 may prepend one cause
 * line; v4 is what it says when it cannot find the cause. The fixed texts are
 * the real ones (no names in them); the facts are the replay of the incident
 * that started the project.
 */
import gsap from 'gsap';
import { el, mountStepper, pageLang, switcher } from './stepper';

interface Text {
  aria: string;
  rail: [string, string, string, string];
  asker: string;
  bot: string;
  qTime: string;
  aTime: string;
  question: string;
  bodies: [string, string, string, string];
  metas: [string, string, string, string];
  whyLabel: string;
  whys: [string, string, string, string];
  captions: [string, string, string, string];
}

const DB_DOWN_ZH =
  '後台連資料庫不穩。請等幾秒再重新整理;補點、寄信這類會改資料的操作,先查紀錄確認沒成功再重做。超過十分鐘還沒修復,請聯繫 IT 處理';
const DB_DOWN_EN =
  "The back office's database connection is unstable. Wait a few seconds and refresh. For anything that changes data (adding points, sending mail), check the records first and redo it only if it didn't go through. If it isn't fixed after ten minutes, please contact IT.";

const TEXT: Record<'zh' | 'en', Text> = {
  zh: {
    aria: '同一個問題,回覆的四個版本',
    rail: ['v1 · 11-23 上午', 'v2 · 11-23 下午', 'v3 · 11-24', 'v4 · 查不出原因時'],
    asker: '風管',
    bot: '後台(AI 值班)',
    qTime: '00:02',
    aTime: '00:04',
    question: '@後台 剛剛後台畫面一直空白,對話也送不出去,現在好像好了,是怎麼了?',
    bodies: [
      '23:45–23:56 後台錯誤 233 筆,大多是連不上資料庫\n這段時間約 2 成請求失敗,23:56 之後恢復\n資料庫沒有重啟過',
      DB_DOWN_ZH,
      `<span class="od-cause">原因:後台和資料庫之間的連線中斷,23:56 之後已經恢復。</span>\n${DB_DOWN_ZH}`,
      '查不到原因,請直接連繫後台'
    ],
    metas: [
      'AI 自己整理的事實清單',
      '<span class="od-ok">✓</span> 固定文字,hook 逐字比對才放行 · 筆數等明細改私訊工程師',
      '<span class="od-ok">✓</span> 原因行:有把握才寫 · 限 80 字 · 不准網址、長數字、程式碼',
      '<span class="od-ok">✓</span> 從收到起最多查 30 分鐘,查不出就回這一句'
    ],
    whyLabel: '被什麼推的',
    whys: [
      '第一版:把查到的事實照實回報。',
      '風管看完 v1 還是不知道要做什麼。他們要的是「怎麼辦、找誰」,不是 log。',
      '判錯案例裡記下的「原因」,正是風管想知道的。',
      '原本回 <s class="od-strike">等上班再處理</s>。半夜叫風管等到上班,等於沒回。'
    ],
    captions: [
      '<b>v1</b>:第一版把查到的事實照實貼回頻道:時段、錯誤筆數、失敗比例。資訊都對,但風管看完還是不知道下一步要做什麼。',
      '<b>v2</b>:改成我事先寫好的固定文字,告訴風管「怎麼辦、找誰」。送出前 hook 逐字比對,一個字不同就擋下;筆數這類技術明細改私訊工程師。',
      '<b>v3</b>:有把握時,固定文字前可以多一行原因。這一行同樣過 hook:限 80 字,不准網址、長數字與程式碼。',
      '<b>v4</b>:查不出原因時,原本回「等上班再處理」。改成請風管直接連繫後台,並且從收到起最多查 30 分鐘,不讓他們一直等。'
    ]
  },
  en: {
    aria: 'One question, four versions of the reply',
    rail: ['v1 · Nov 23 AM', 'v2 · Nov 23 PM', 'v3 · Nov 24', 'v4 · no cause found'],
    asker: 'Risk control',
    bot: 'Back office (AI on call)',
    qTime: '00:02',
    aTime: '00:04',
    question:
      "@backoffice The back office was blank for a while and chats wouldn't send. Looks fine now. What happened?",
    bodies: [
      '23:45–23:56: 233 back-office errors, mostly failed database connections\nAbout 20% of requests failed in that window; recovered after 23:56\nThe database did not restart',
      DB_DOWN_EN,
      `<span class="od-cause">Cause: the back office lost its connection to the database; it has been fine since 23:56.</span>\n${DB_DOWN_EN}`,
      "Couldn't find the cause. Please contact the back-office team directly."
    ],
    metas: [
      'A fact list the AI wrote itself',
      '<span class="od-ok">✓</span> Fixed text, released only if the hook finds it verbatim · counts and details go to the engineer by DM',
      '<span class="od-ok">✓</span> Cause line: only when confident · max 80 characters · no URLs, long numbers or code',
      '<span class="od-ok">✓</span> At most 30 minutes from the first reply; if nothing is found, send this line'
    ],
    whyLabel: 'What pushed the change',
    whys: [
      'First version: report what was found, as is.',
      "After v1 the team still didn't know what to do. They wanted \"what now, and who to call\", not logs.",
      'The "cause" recorded in each misjudged case was exactly what the team wanted to know.',
      'It used to say <s class="od-strike">We\'ll look into it during office hours</s>. At midnight, "wait until morning" is no answer.'
    ],
    captions: [
      '<b>v1</b>: the first version posted the facts it found: the time window, the error count, the failure rate. All correct, and the team still had no idea what to do next.',
      '<b>v2</b>: switched to fixed texts I wrote in advance, saying what to do and who to call. Before sending, a hook compares the reply with the fixed text character by character and blocks any difference; counts and details go to the engineer by DM.',
      '<b>v3</b>: when the agent is confident, it may add one cause line in front of the fixed text. That line goes through the hook too: at most 80 characters, no URLs, long numbers or code.',
      '<b>v4</b>: when no cause is found, it used to say "we\'ll look into it during office hours". Now it asks the team to contact us directly, and it gives up after 30 minutes at most so nobody is left waiting.'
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

export default function mount(block: HTMLElement): void {
  const lang = pageLang();
  const tx = TEXT[lang];

  const fig = el('div', 'od-fig');
  fig.setAttribute('role', 'img');
  fig.setAttribute('aria-label', tx.aria);

  const rail = el('div', 'od-rail');
  const pillBg = tx.rail.map((label) => {
    const p = el('span', 'od-pill');
    const bg = el('span', 'od-pill__bg');
    p.appendChild(bg);
    p.appendChild(el('span', 'od-pill__t', label));
    rail.appendChild(p);
    return bg;
  });
  fig.appendChild(rail);

  const thread = el('div', 'od-thread');
  const q = msg(lang === 'zh' ? '風' : 'R', tx.asker, tx.qTime, false);
  q.body.textContent = tx.question;
  thread.appendChild(q.root);

  const a = msg(lang === 'zh' ? '後' : 'B', tx.bot, tx.aTime, true);
  const bodies = switcher(tx.bodies, 'od-sw');
  a.body.appendChild(bodies.root);
  const metas = switcher(tx.metas, 'od-meta');
  a.body.parentElement!.appendChild(metas.root);
  thread.appendChild(a.root);
  fig.appendChild(thread);

  const why = el('div', 'od-why');
  why.appendChild(el('span', 'od-why__label', tx.whyLabel));
  const whys = switcher(tx.whys, 'od-why__text');
  why.appendChild(whys.root);
  fig.appendChild(why);

  block.appendChild(fig);

  // Initial state: only the question is on screen.
  gsap.set(a.root, { opacity: 0, y: 10 });
  gsap.set(why, { opacity: 0 });
  gsap.set(pillBg, { opacity: 0 });

  const steps = tx.captions.map((caption, k) => ({
    caption,
    hold: k === 0 ? 3 : 3.6,
    build: () => {
      const t = gsap.timeline();
      t.to(
        pillBg.filter((_, i) => i !== k),
        { opacity: 0, duration: 0.2 },
        0
      );
      t.to(pillBg[k], { opacity: 1, duration: 0.25 }, 0);
      if (k === 0) {
        t.to(a.root, { opacity: 1, y: 0, duration: 0.45 }, 0.25);
        t.to(why, { opacity: 1, duration: 0.3 }, '>-0.1');
      } else {
        bodies.show(t, k, 0.15);
        metas.show(t, k, '<');
        whys.show(t, k, '<');
      }
      return t;
    }
  }));

  const stepper = mountStepper(block, steps, { lang });
  Object.defineProperty(block, '__anim', { value: () => stepper, configurable: true });
}
