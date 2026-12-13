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
  width:44px; height:44px; padding:0; display:grid; place-items:center; border:1px solid rgba(243,238,226,.28); border-radius:12px;
  color:#f3eee2; background:rgba(14,22,38,.55); opacity:.7; cursor:pointer; touch-action:manipulation; -webkit-tap-highlight-color:transparent }
.fs-btn:active { opacity:1 }
.fs-btn:focus-visible { outline:3px solid #ffc878 }
.fs-note { position:fixed; z-index:61; top:calc(max(8px,env(safe-area-inset-top)) + 52px); left:50%; transform:translateX(-50%) rotate(-1deg);
  max-width:min(420px,80vw); padding:12px 16px; border-radius:6px; color:#1e2a44; background:#f3eee2; box-shadow:0 8px 20px rgba(4,8,18,.5);
  font:700 15px/1.45 'Sehwa Sans','Noto Sans KR','Apple SD Gothic Neo','Malgun Gothic',sans-serif; touch-action:manipulation }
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
    button.innerHTML = on ? ICON_OFF : ICON_ON;
    const text = on ? ui.exitFullscreen : ui.fullscreen;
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
