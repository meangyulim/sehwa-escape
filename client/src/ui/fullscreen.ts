import { ui } from './session';

type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

const doc = document as FsDoc;
const root = document.documentElement as FsEl;

const standalone = () =>
  matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;
const supported = () => !!(root.requestFullscreen || root.webkitRequestFullscreen);
const active = () => !!(doc.fullscreenElement || doc.webkitFullscreenElement);

/** Must be called from a user gesture. Failure or lack of support is silent. */
export async function tryFullscreen() {
  if (active() || standalone() || !supported()) return;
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
@media (prefers-reduced-motion:reduce) { .fs-btn { transition:none } }
`;

let mounted = false;
/** A single toggle button for every screen. Hidden when already running as a home-screen app. */
export function mountFullscreenButton() {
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
  function sync() {
    const on = active();
    const text = on ? ui.exitFullscreen : ui.fullscreen;
    button.innerHTML = `${on ? ICON_OFF : ICON_ON}<span>${text}</span>`;
    button.setAttribute('aria-label', text);
    button.title = text;
  }
  sync();
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);
  button.onclick = () => {
    if (active()) return void exitFullscreen();
    if (supported()) return void tryFullscreen();
    note?.remove();
    note = document.createElement('div');
    note.className = 'fs-note';
    note.textContent = ui.addToHome;
    note.onclick = () => note?.remove();
    document.body.append(note);
    clearTimeout(timer);
    timer = window.setTimeout(() => note?.remove(), 7000);
  };
}
