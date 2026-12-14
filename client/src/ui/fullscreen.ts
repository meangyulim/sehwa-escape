import { ui } from './session';

type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

const doc = document as FsDoc;
const root = document.documentElement as FsEl;

const standalone = () =>
  matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;
const isIPhone = () => /iPhone|iPod/.test(navigator.userAgent);
/** iPhone, iPad (iPadOS reports itself as a Mac with touch). Safari there cannot hold fullscreen, so the game runs with the toolbars visible (T5-29). */
export const isIOS = () => isIPhone() || /iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const supported = () => !!(root.requestFullscreen || root.webkitRequestFullscreen);
const active = () => !!(doc.fullscreenElement || doc.webkitFullscreenElement);

/** Must be called from a user gesture. Failure or lack of support is silent. */
export async function tryFullscreen() {
  if (isIOS() || active() || standalone() || !supported()) return;
  try {
    await (root.requestFullscreen ? root.requestFullscreen({ navigationUI: 'hide' }) : root.webkitRequestFullscreen!());
    await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape');
  } catch {
    // Ignored: the game works without fullscreen.
  }
}

async function exitFullscreen() {
  try { await (doc.exitFullscreen ? doc.exitFullscreen() : doc.webkitExitFullscreen?.()); } catch { /* ignore */ }
}

const ICON_ON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
const ICON_OFF = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>';

const css = `
.fs-btn { position:fixed; z-index:60; top:max(8px,env(safe-area-inset-top)); left:50%; transform:translateX(-50%);
  height:44px; min-width:44px; padding:0 11px; display:flex; align-items:center; justify-content:center; gap:7px;
  border:2px solid rgba(243,238,226,.78); border-radius:22px; color:#f3eee2; background:rgba(14,22,38,.74);
  box-shadow:0 3px 10px rgba(4,8,18,.35); opacity:.62; cursor:pointer; touch-action:manipulation; -webkit-tap-highlight-color:transparent;
  font:700 14px/1 'Sehwa Sans','Noto Sans KR','Apple SD Gothic Neo','Malgun Gothic',sans-serif; letter-spacing:-.01em;
  transition:opacity .15s,transform .08s }
.fs-btn svg { width:20px; height:20px; flex:none }
.fs-btn span { display:none }
@media (hover:hover) { .fs-btn:hover { opacity:.95 } }
.fs-btn:active { opacity:1; transform:translateX(-50%) translateY(2px) }
.fs-btn:focus-visible { outline:3px solid #ffc878; outline-offset:2px; opacity:1 }
/* Entry screen: the same control, labelled, so first-time players find it. */
:root:has(.entry) .fs-btn { padding:0 16px 0 12px; opacity:.86 }
:root:has(.entry) .fs-btn span { display:inline }
.fs-note { position:fixed; z-index:61; top:calc(max(8px,env(safe-area-inset-top)) + 56px); left:50%; transform:translateX(-50%) rotate(-1deg);
  max-width:min(420px,80vw); padding:14px 18px; border-radius:3px; color:#1e2a44; background:#f3eee2;
  box-shadow:inset 0 0 0 1px rgba(150,130,90,.18),0 2px 0 rgba(10,16,30,.25),0 14px 28px -8px rgba(4,8,18,.6);
  font:700 15px/1.45 'Sehwa Sans','Noto Sans KR','Apple SD Gothic Neo','Malgun Gothic',sans-serif; word-break:keep-all; touch-action:manipulation }
.fs-note::before { content:''; position:absolute; top:-11px; left:50%; width:70px; height:22px; margin-left:-35px; transform:rotate(-3deg);
  background:rgba(232,216,172,.86); box-shadow:0 1px 2px rgba(60,40,10,.18) }
.fs-card { text-align:left; width:min(360px,86vw); max-height:calc(100vh - 80px); max-height:calc(100dvh - 80px); overflow:auto; font-size:14px }
.fs-card b { display:block; font-size:16px; margin-bottom:6px }
.fs-card p { margin:0 0 6px } .fs-card .fs-sub { opacity:.72; font-size:13px }
.fs-close { display:block; margin:6px 0 0 auto; min-width:44px; height:44px; padding:0 18px; border:2px solid #1e2a44; border-radius:22px;
  background:transparent; color:#1e2a44; font:inherit; cursor:pointer; touch-action:manipulation }
@media (max-height:480px) { .fs-card { top:calc(max(8px,env(safe-area-inset-top)) + 52px); font-size:13px; width:min(420px,60vw) } }
/* Fullscreen was dropped by the browser (edge swipe etc.): the way back stays visible and labelled. */
.fs-btn.fs-back { opacity:1; padding:0 16px 0 12px; border-color:#ffc878; background:rgba(30,42,68,.92) }
.fs-btn.fs-back span { display:inline }
@media (prefers-reduced-motion:reduce) { .fs-btn { transition:none } }
`;

let mounted = false;
/** A single toggle button for every screen. Hidden when already running as a home-screen app. */
export function mountFullscreenButton() {
  guardGestures();
  if (isIOS()) { document.documentElement.classList.add('ios'); return; }
  if (mounted || standalone()) return;
  mounted = true;
  const style = document.createElement('style');
  style.textContent = css;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'fs-btn';
  document.head.append(style);
  document.body.append(button);
  let note: HTMLElement | undefined;
  let timer = 0;
  let wasOn = false;
  let userExit = false;
  function sync() {
    const on = active();
    if (wasOn && !on && !userExit) button.classList.add('fs-back');
    if (on) button.classList.remove('fs-back');
    wasOn = on; userExit = false;
    const text = on ? ui.exitFullscreen : ui.fullscreen;
    button.innerHTML = `${on ? ICON_OFF : ICON_ON}<span>${text}</span>`;
    button.setAttribute('aria-label', text);
    button.title = text;
  }
  sync();
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);
  button.onclick = () => {
    if (active()) { userExit = true; return void exitFullscreen(); }
    if (supported()) return void tryFullscreen();
    if (note?.isConnected) return void closeNote();
    const hide = ui.iosHide;
    note = document.createElement('div');
    if (isIPhone()) {
      note.className = 'fs-note fs-card';
      note.setAttribute('role', 'dialog');
      note.innerHTML = `<b></b><p></p><p></p><p class="fs-sub"></p><button type="button" class="fs-close"></button>`;
      const [t, q, best, land] = [...note.querySelectorAll('b,p')] as [HTMLElement, HTMLElement, HTMLElement, HTMLElement];
      t.textContent = hide.title;
      q.textContent = `1. ${hide.quick}`;
      best.textContent = `2. ${hide.best}`;
      land.textContent = hide.landscape;
      const close = note.querySelector('button') as HTMLButtonElement;
      close.textContent = hide.close;
      close.onclick = closeNote;
      document.addEventListener('pointerdown', outside, true);
    } else {
      note.className = 'fs-note';
      note.textContent = ui.addToHome;
      note.onclick = closeNote;
      timer = window.setTimeout(closeNote, 7000);
    }
    document.body.append(note);
  };
  function closeNote() {
    note?.remove();
    clearTimeout(timer);
    document.removeEventListener('pointerdown', outside, true);
  }
  function outside(e: Event) {
    if (note && !note.contains(e.target as Node) && e.target !== button && !button.contains(e.target as Node)) closeNote();
  }
}


function scrollableAbove(el: EventTarget | null): boolean {
  for (let n = el as HTMLElement | null; n && n !== document.body; n = n.parentElement) {
    if (n.scrollHeight <= n.clientHeight + 1 && n.scrollWidth <= n.clientWidth + 1) continue;
    const o = getComputedStyle(n);
    if (/(auto|scroll)/.test(o.overflowY + o.overflowX)) return true;
  }
  return false;
}

let guarded = false;
/** Keep drags from leaking to the browser (iOS Safari leaves fullscreen on a downward swipe): cancel touchmove unless a panel scrolls. */
function guardGestures() {
  if (guarded) return;
  guarded = true;
  document.addEventListener('touchmove', e => {
    if (e.cancelable && !scrollableAbove(e.target)) e.preventDefault();
  }, { passive: false });
  for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, e => e.preventDefault());
}
