// Sound control on every screen (SOUND.md "교실에서 누가 무엇을 듣나"): a 44px button beside the fullscreen one.
//   student: on from the start (T5-107) -> effects only (no music) -> off -> on (one mix; whatever the device is connected to plays it), kept in this tab.
//            The browser holds the sound back until the first touch of the page, whatever it is; the title tune is ready by then (T5-85)
//   teacher: classroom speaker on / off (optional extra: every device already plays everything; off by default)
// Also here: the paper sound for every button marked data-sfx="paper" (one delegated listener, no per-screen wiring).
import { engine, type Mode } from '../audio/engine';
import { ui } from './session';

const ICON = {
  on: '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/>',
  fx: '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.2 10.2a3 3 0 0 1 0 3.6"/>',
  off: '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9.5l5 5M22 9.5l-5 5"/>',
} as const;
const svg = (body: string) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const sound = ui.sound as { on: string; fx: string; off: string; fxHint: string; teacherOn: string; teacherOff: string; hint: string; ask: string };

const css = `
.snd-btn { position:fixed; z-index:60; top:max(8px,env(safe-area-inset-top)); left:calc(50% + 40px);
  height:44px; min-width:44px; padding:0 11px; display:flex; align-items:center; justify-content:center;
  border:2px solid rgba(243,238,226,.78); border-radius:22px; color:#f3eee2; background:rgba(14,22,38,.74);
  box-shadow:0 3px 10px rgba(4,8,18,.35); opacity:.62; cursor:pointer; touch-action:manipulation; -webkit-tap-highlight-color:transparent;
  transition:opacity .15s,transform .08s }
.snd-btn svg { width:22px; height:22px; flex:none }
.snd-btn.off { opacity:.5 }
/* while off the button says '소리 켜기' in words (somebody else's tablet may have been switched off by hand) */
.snd-btn.ask { opacity:1; gap:6px; padding:0 14px 0 10px; border-color:#ffc878; color:#ffe2b0; font:700 15px/1 system-ui,"Malgun Gothic",sans-serif }
.snd-btn.ask span { white-space:nowrap }
/* Teacher desk (R-3: every device plays everything, so the classroom speaker is an optional extra and off is normal):
   a calm icon toggle, words only in title/aria-label. On = amber icon, the one hint that the room speaker is playing too.
   The header keeps stamp + clock left and start/pause/end right, so the free strip is LEFT of the centred fullscreen
   button: the toggle sits there at every width and never reaches the keys. */
.snd-btn.teacher { left:auto; right:calc(50% + 30px) }
.snd-btn.teacher.on { opacity:.9; color:#ffc878; border-color:rgba(255,200,120,.85) }
.snd-hint { position:fixed; z-index:61; top:calc(max(8px,env(safe-area-inset-top)) + 52px); left:calc(50% + 40px); max-width:min(320px,calc(50vw - 48px));
  padding:9px 12px; border-radius:12px; background:rgba(14,22,38,.92); color:#f3eee2; border:1px solid rgba(243,238,226,.4);
  font:13px/1.4 system-ui,"Malgun Gothic",sans-serif; pointer-events:none; opacity:0; transition:opacity .2s }
.snd-hint.show { opacity:1 }
@media (hover:hover) { .snd-btn:hover { opacity:.95 } }
.snd-btn:active { opacity:1; transform:translateY(2px) }
.snd-btn:focus-visible { outline:3px solid #ffc878; outline-offset:2px; opacity:1 }
/* The entry screen has the labelled fullscreen button in the middle (about 128px wide): the sound control sits right of it, narrow screens stack it below. */
:root:has(.entry) .snd-btn:not(.teacher) { left:calc(50% + 74px) }
:root:has(.entry) .snd-btn.teacher { display:none }
:root:has(.entry) .snd-hint { left:calc(50% + 74px); max-width:min(300px,calc(50vw - 84px)) }
@media (max-width:440px) { :root:has(.entry) .snd-btn:not(.teacher), :root:has(.entry) .snd-hint { left:auto; right:12px } }
@media (max-height:345px) and (orientation:landscape) {      /* next to the fullscreen button on the picture (fullscreen.ts) */
  :root:has(.entry) .snd-btn:not(.teacher) { top:auto; bottom:max(12px,env(safe-area-inset-bottom)); left:calc(max(5vw,env(safe-area-inset-left)) + 120px) }
  :root:has(.entry) .snd-hint { top:auto; bottom:calc(max(12px,env(safe-area-inset-bottom)) + 54px); left:max(5vw,env(safe-area-inset-left)) } }
/* while it asks, one word; once it answered, a small mark that the music is off */
.snd-btn.fx { gap:2px }
.snd-btn.fx b { font:700 17px/1 system-ui,sans-serif; text-decoration:line-through 2px }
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
  const hint = document.createElement('div');
  hint.className = 'snd-hint'; hint.setAttribute('role', 'status');
  document.head.append(style);
  document.body.append(button, hint);
  let hintTimer = 0;
  const showHint = (text: string) => {
    hint.textContent = text; hint.classList.add('show');
    clearTimeout(hintTimer); hintTimer = window.setTimeout(() => hint.classList.remove('show'), 5000);
  };
  const next: Record<Mode, Mode> = { off: 'on', on: 'fx', fx: 'off' };
  function sync() {
    let icon: keyof typeof ICON, text: string, off: boolean;
    if (engine.role === 'teacher') {
      off = !engine.teacherOn; icon = off ? 'off' : 'on'; text = off ? sound.teacherOff : sound.teacherOn;
    } else { icon = engine.mode; off = icon === 'off'; text = sound[icon]; }
    const teacher = engine.role === 'teacher';
    const ask = !teacher && off;
    button.innerHTML = svg(ICON[icon]) + (ask ? `<span>${sound.ask}</span>` : icon === 'fx' ? '<b aria-hidden="true">♪</b>' : '');
    button.classList.toggle('ask', ask);
    button.classList.toggle('fx', icon === 'fx');
    button.classList.toggle('off', off && !ask);
    button.classList.toggle('teacher', teacher);
    button.classList.toggle('on', teacher && !off);
    button.setAttribute('aria-label', text);
    button.title = text;
  }
  sync();
  engine.onChange(sync);
  button.onclick = () => {
    const first = engine.fresh && !engine.silent;      // nothing was heard before this press: it lets the sound out and switches nothing off (T5-107)
    engine.unlock();
    if (engine.role === 'teacher') { if (!first || !engine.showing) engine.setTeacherOn(!engine.teacherOn); }
    else if (!first) engine.setMode(next[engine.mode]);
    // a short answer that is audible on THIS setting (nothing when it is now off): teacher = the bell, student = a personal sound
    hint.classList.remove('show');
    if (engine.silent) return;
    if (engine.role === 'teacher') engine.playSoon('bell', { level: .6 });
    else {
      engine.playSoon('paper', { length: .3, delay: .05 });
      showHint(engine.mode === 'fx' ? sound.fxHint : sound.hint);
    }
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
