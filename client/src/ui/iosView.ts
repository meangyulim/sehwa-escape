// iPhone / iPad: Safari gives web pages no fullscreen (only videos), so its bars stay over the game (T5-29). Two ways are left, both Apple's own
// menus, and the page can only show how (T5-99): "도구 막대 가리기" for this tab, or the home-screen icon, which opens with no bars at all.
// The menu order differs by Safari version (Apple's iPhone guide, 18 / 26 / 27), so the card names the steps of the phone it is on.
// Inside KakaoTalk and other apps neither exists: the first step there is to open Safari.
// T5-108 (12/24, the teacher: "아이폰으로 접속시 전체화면에 대한 안내가 처음부터 나와야할듯"): the card is the first thing an iPhone sees, whichever way it is held.
// It used to wait for landscape and almost a second, so whoever scanned the QR code upright only met 'turn your phone'.
import { ui } from './session';

export type Shell = 'safari' | 'kakao' | 'inapp' | 'other';
/** which browser this is: Safari itself, KakaoTalk, another app's built-in view, or another browser app (Chrome, Edge …) */
export function shellOf(ua: string): Shell {
  if (/KAKAOTALK/i.test(ua)) return 'kakao';
  if (/NAVER\(|Instagram|FBAN|FBAV|Line\/|DaumApps|everytime/i.test(ua)) return 'inapp';
  if (/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|Whale\//.test(ua)) return 'other';
  return /Version\/\d+/.test(ua) && /Safari\//.test(ua) ? 'safari' : 'inapp';
}
/** Safari's own version ("Version/26.1" → 26): the OS number in the string is frozen on new phones */
export const safariMajor = (ua: string): number => Number(/Version\/(\d+)/.exec(ua)?.[1] ?? 0);
/** order of the "hide toolbar" menu: aa = 가가 button (17 and older), more = page button → ⋯ (18, 26), page = page button only (27 on) */
export const menuOf = (major: number): 'aa' | 'more' | 'page' => (major && major < 18 ? 'aa' : major >= 27 ? 'page' : 'more');
/** Are the bars taking room? Landscape only (in portrait the page asks to be turned). iOS reports screen.* in portrait numbers whatever the way up.
 *  Anything short of the full height counts: a needless button is better than a missing one (bar heights differ by version and layout) */
export function barsShown(w: number, h: number, sw: number, sh: number): boolean {
  return w > h && h < Math.min(sw, sh) - 4;
}

/** the same upright: bars at the top and the bottom leave about four fifths of the height */
export const barsTall = (w: number, h: number, sw: number, sh: number): boolean => w <= h && h < Math.max(sw, sh) * .92;

const svg = (body: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const PIC = {
  aa: '<span class="iv-aa" aria-hidden="true">가<small>가</small></span>',
  page: svg('<rect x="4" y="4" width="16" height="10" rx="2.5"/><path d="M4 18h16M4 21.5h10"/>'),
  more: svg('<circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/>'),
  hide: svg('<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" transform="rotate(180 12 12)"/>'),
  share: svg('<path d="M8 9H6v12h12V9h-2M12 15V3M8.5 6.5 12 3l3.5 3.5"/>'),
  add: svg('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/>'),
  turn: svg('<rect x="3" y="2.5" width="7.5" height="13" rx="1.8"/><rect x="9.5" y="14" width="13" height="7.5" rx="1.8" fill="#e6edf6"/><path d="M13.5 5.5c3.2.2 5 1.7 5.4 4.7M16.4 8.4l2.5 2.1 2-2.5"/>'),
  icon: `<img src="${import.meta.env.BASE_URL}apple-touch-icon.png" alt="" draggable="false">`,
} as const;
type Step = readonly [keyof typeof PIC, string];

const css = `
.iv { position:fixed; inset:0; z-index:62; display:grid; place-items:center; padding:max(6px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(6px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left)); background:rgba(6,10,20,.72) }
.iv-card { box-sizing:border-box; width:min(680px,100%); max-height:100%; overflow:auto; padding:12px 16px 10px; border-radius:5px; color:#1e2a44; background:#f3eee2; box-shadow:0 14px 34px rgba(4,8,18,.6);
  font:600 14px/1.4 'Sehwa Sans','Apple SD Gothic Neo','Malgun Gothic',sans-serif; word-break:keep-all; touch-action:pan-y }
.iv-card * { touch-action:pan-y }
.iv-card h3 { margin:0 0 8px; font-size:18px; line-height:1.25 }
.iv-ways { display:grid; grid-template-columns:1fr 1fr; gap:10px }
.iv-ways.one { grid-template-columns:1fr }
.iv-way { padding:9px 11px; border-radius:5px; background:#fffaf0; box-shadow:inset 0 0 0 1.5px rgba(30,42,68,.16) }
.iv-way.best { box-shadow:inset 0 0 0 2px #c98a2b }
.iv-way b { display:block; margin-bottom:5px; font-size:15px } .iv-way.best b { color:#8f5a0c }
.iv-way ol { margin:0; padding:0; list-style:none }
.iv-way li { display:flex; align-items:center; gap:9px; min-height:33px }
.iv-way li>span:first-child { flex:none; display:grid; place-items:center; width:32px; height:28px; border-radius:7px; color:#0a62c9; background:#e6edf6 }
.iv-way li svg { width:20px; height:20px } .iv-way li img { width:26px; height:26px; border-radius:6px }
.iv-aa { font:700 15px/1 system-ui,sans-serif } .iv-aa small { font-size:11px }
.iv-way p { margin:5px 0 0; font-size:12.5px; font-weight:500; opacity:.75 }
.iv-foot { display:flex; justify-content:flex-end; gap:10px; margin-top:9px }
.iv-foot button { min-height:44px; padding:0 20px; border:2px solid #1e2a44; border-radius:22px; background:transparent; color:#1e2a44; font:inherit; font-size:15px; cursor:pointer; touch-action:manipulation }
.iv-foot button.go { border-color:#1e2a44; background:#1e2a44; color:#f3eee2 }
.fs-btn[hidden] { display:none }
/* upright: one way under the other, larger, and the turn comes first (the bar does not stay hidden through a turn) */
.iv-way li.turn { display:none }
@media (orientation:portrait) { .iv { padding:12px } .iv-card { padding:18px 16px 14px; font-size:16px } .iv-card h3 { font-size:21px; margin-bottom:12px } .iv-way li.turn { display:flex }
  .iv-way { padding:12px 13px } .iv-way b { font-size:17px } .iv-way li { min-height:40px } .iv-way p { font-size:14px } .iv-foot { margin-top:14px } .iv-foot button { flex:1; min-height:50px; font-size:17px } }
@media (orientation:portrait) and (max-height:620px) { .iv-card { padding:12px 14px 10px; font-size:15px } .iv-card h3 { font-size:19px; margin-bottom:8px } .iv-way { padding:8px 11px } .iv-way li { min-height:34px } .iv-way p { font-size:13px } .iv-foot { margin-top:9px } .iv-foot button { min-height:46px } }
@media (max-width:560px) { .iv-ways { grid-template-columns:1fr } }
`;

const T = ui.iosHide;

function way(head: string, steps: readonly Step[], note: string, best: boolean): HTMLElement {
  const box = document.createElement('section'); box.className = `iv-way${best ? ' best' : ''}`;
  const b = document.createElement('b'); b.textContent = head;
  const ol = document.createElement('ol');
  for (const [pic, text] of steps) {
    const li = document.createElement('li'), i = document.createElement('span'), t = document.createElement('span');
    if (pic === 'turn') li.className = 'turn';
    i.innerHTML = PIC[pic]; t.textContent = text; li.append(i, t); ol.append(li);
  }
  const p = document.createElement('p'); p.textContent = note;
  box.append(b, ol, p);
  return box;
}

export interface IosGuide {
  /** open the card by itself if the bars are in the way (now, or as soon as they are) */
  open(): void;
  /** resolves when nothing is in front of the game any more */
  closed(): Promise<void>;
}
/** The button (same place and look as the fullscreen one elsewhere) and the card */
export function mountIosView(o: { css: string; icon: string; iPhone: boolean }): IosGuide {
  const ua = navigator.userAgent, shell = shellOf(ua), major = safariMajor(ua);
  const style = document.createElement('style'); style.textContent = o.css + css;
  const button = document.createElement('button'); button.type = 'button'; button.className = 'fs-btn';
  button.innerHTML = `${o.icon}<span></span>`; button.querySelector('span')!.textContent = T.button;
  button.setAttribute('aria-label', T.button);
  document.head.append(style); document.body.append(button);
  let card: HTMLElement | undefined, openH = 0, wide = false;
  let away: (() => void)[] = [];
  const shown = () => barsShown(innerWidth, innerHeight, screen.width, screen.height);
  const close = () => { card?.remove(); card = undefined; for (const f of away) f(); away = []; };
  function open(): void {
    if (card) return close();
    const title = o.iPhone ? T.title : T.titlePad, ways = document.createElement('div'); ways.className = 'iv-ways';
    const foot = document.createElement('div'); foot.className = 'iv-foot';
    const act = (text: string, on: () => void, go = false) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; if (go) b.className = 'go'; b.onclick = on; foot.append(b); };
    if (shell === 'kakao' || shell === 'inapp') {
      const p = document.createElement('p'); p.textContent = shell === 'kakao' ? T.kakao : T.inapp; p.style.margin = '0'; ways.append(p);
      if (shell === 'kakao') act(T.openSafari, () => { location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(location.href)}`; }, true);
    } else {
      if (shell === 'safari' && o.iPhone) {
        const m = menuOf(major);
        ways.append(way(T.quickHead, [['turn', T.stepTurn], ...(m === 'aa' ? [['aa', T.stepAa]] : [['page', T.stepPage]]) as Step[], ...(m === 'more' ? [['more', T.stepMore]] as Step[] : []), ['hide', T.stepHide]], T.quickNote, false));
      }
      ways.append(way(T.homeHead, [['share', T.stepShare], ['add', major >= 26 ? T.stepAddApp : T.stepAdd], ['icon', T.stepIcon]], T.homeNote, true));
    }
    if (ways.childElementCount === 1) ways.classList.add('one');
    act(T.close, close);
    card = document.createElement('div'); card.className = 'iv'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', title);
    const paper = document.createElement('div'); paper.className = 'iv-card';
    const h = document.createElement('h3'); h.textContent = title;
    paper.append(h, ways, foot); card.append(paper);
    card.addEventListener('pointerdown', e => { if (e.target === card) close(); });
    document.body.append(card); openH = innerHeight; wide = innerWidth > innerHeight;
  }
  button.onclick = open;
  // hidden the bars: the card has done its work, and the button is not needed until they come back
  const sync = () => {
    const full = innerWidth > innerHeight && !shown();
    button.hidden = full && shell === 'safari';
    if (!card) return;
    if (wide !== innerWidth > innerHeight) { wide = !wide; openH = innerHeight; if (full) close(); }      // turned: measure again, and nothing to do if the bars are gone
    else if (wide && innerHeight >= openH + 20) close();
  };
  addEventListener('resize', sync); sync();
  let asked = false;
  return {
    open() {
      const first = () => {
        if (asked || !(shown() || barsTall(innerWidth, innerHeight, screen.width, screen.height))) return;
        asked = true; removeEventListener('resize', first);
        if (!card) open();
      };
      addEventListener('resize', first); first();
    },
    closed: () => (card ? new Promise<void>(r => { away.push(r); }) : Promise.resolve()),
  };
}
