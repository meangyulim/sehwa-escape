// Sound control on every screen (SOUND.md "교실에서 누가 무엇을 듣나"): a 44px button beside the fullscreen one.
//   student: speaker -> earphone -> off (earphone = also plays the synced copy of the classroom music), kept on this device
//   teacher: classroom speaker on / off (off until the teacher turns it on before the class)
// Also here: the paper sound for every button marked data-sfx="paper" (one delegated listener, no per-screen wiring).
import { engine, type Mode } from '../audio/engine';
import { ui } from './session';

const ICON = {
  speaker: '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/>',
  earphone: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>',
  off: '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9.5l5 5M22 9.5l-5 5"/>',
} as const;
const svg = (body: string) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const sound = ui.sound as { speaker: string; earphone: string; off: string; teacherOn: string; teacherOff: string };

const css = `
.snd-btn { position:fixed; z-index:60; top:max(8px,env(safe-area-inset-top)); left:calc(50% + 40px);
  height:44px; min-width:44px; padding:0 11px; display:flex; align-items:center; justify-content:center;
  border:2px solid rgba(243,238,226,.78); border-radius:22px; color:#f3eee2; background:rgba(14,22,38,.74);
  box-shadow:0 3px 10px rgba(4,8,18,.35); opacity:.62; cursor:pointer; touch-action:manipulation; -webkit-tap-highlight-color:transparent;
  transition:opacity .15s,transform .08s }
.snd-btn svg { width:22px; height:22px; flex:none }
.snd-btn.off { opacity:.5 }
@media (hover:hover) { .snd-btn:hover { opacity:.95 } }
.snd-btn:active { opacity:1; transform:translateY(2px) }
.snd-btn:focus-visible { outline:3px solid #ffc878; outline-offset:2px; opacity:1 }
/* The entry screen has the labelled fullscreen button in the middle: the sound control waits until the lobby. */
:root:has(.entry) .snd-btn { display:none }
@media (prefers-reduced-motion:reduce) { .snd-btn { transition:none } }
`;

let mounted = false;
export function mountSoundButton(): void {
  if (mounted) return;
  mounted = true;
  const style = document.createElement('style');
  style.textContent = css;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'snd-btn';
  document.head.append(style);
  document.body.append(button);
  const next: Record<Mode, Mode> = { speaker: 'earphone', earphone: 'off', off: 'speaker' };
  function sync() {
    let icon: keyof typeof ICON, text: string, off: boolean;
    if (engine.role === 'teacher') {
      off = !engine.teacherOn; icon = off ? 'off' : 'speaker'; text = off ? sound.teacherOff : sound.teacherOn;
    } else { icon = engine.mode; off = icon === 'off'; text = sound[icon]; }
    button.innerHTML = svg(ICON[icon]);
    button.classList.toggle('off', off);
    button.setAttribute('aria-label', text);
    button.title = text;
  }
  sync();
  engine.onChange(sync);
  button.onclick = () => {
    engine.unlock();
    if (engine.role === 'teacher') engine.setTeacherOn(!engine.teacherOn);
    else engine.setMode(next[engine.mode]);
    // a short answer so the student hears what this setting sounds like (nothing when it is now off)
    if (!engine.silent) engine.play('paper', { length: .3, delay: .05 });
  };
}

let wired = false;
/** data-sfx="paper": the paper sound once per button press, on the device of whoever presses (never on the teacher's speaker). */
export function wireButtonSounds(): void {
  if (wired) return;
  wired = true;
  document.addEventListener('click', e => {
    const hit = (e.target as Element | null)?.closest?.('[data-sfx]');
    if (!hit || (hit as HTMLButtonElement).disabled) return;
    if (hit.getAttribute('data-sfx') === 'paper') engine.play('paper', { length: .38, rate: .96 + Math.random() * .1, db: -2 });
  }, { capture: true });
}
