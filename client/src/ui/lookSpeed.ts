// 회전 빠르기 고르기(T5-129): 밤 화면 위, 소리 단추 옆의 둥근 단추. 누르면 그 줄에 '느리게 · 보통 · 빠르게' 띠가 펴진다.
// 띠를 편 채로 걷고 둘러볼 수 있다: 바꿔 가며 손에 맞춘다. 고른 값은 이 기기에 남는다(player/look.ts). 멈추거나 막는 것은 없다.
import lines from '../../../data/lines.json';
import { lookLevel } from '../player';
import './lookSpeed.css';

const T = lines.ui.look;
/** 띠를 이만큼(ms) 만지지 않으면 접는다 */
const FOLD_MS = 20000;
const ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.500 13.500C5 9.800 8.200 8 12 8s7 1.800 8.500 5.500"/><path d="M2.500 8.500l1 5 4.800-1.400M21.500 8.500l-1 5-4.800-1.400"/><circle cx="12" cy="15.500" r="1.600" fill="currentColor" stroke="none"/></svg>';

export function createLookSpeed(root: HTMLElement, signal: AbortSignal): void {
  const open = document.createElement('button'), bar = document.createElement('div');
  open.type = 'button'; open.className = 'look-btn'; open.innerHTML = ICON; open.title = T.title; open.setAttribute('aria-label', T.title); open.setAttribute('aria-expanded', 'false');
  bar.className = 'look-bar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', T.title);
  bar.innerHTML = `<b>${T.label}</b>${T.levels.map((t, i) => `<button type="button" data-i="${i}">${t}</button>`).join('')}<button type="button" class="shut" aria-label="${T.close}">✕</button>`;
  root.append(open, bar);
  const picks = [...bar.querySelectorAll<HTMLButtonElement>('[data-i]')];
  let timer = 0;
  const show = (on: boolean): void => {
    bar.classList.toggle('on', on); open.setAttribute('aria-expanded', String(on));
    clearTimeout(timer); if (on) timer = window.setTimeout(() => show(false), FOLD_MS);
  };
  const mark = (): void => picks.forEach((b, i) => { b.setAttribute('aria-pressed', String(i === lookLevel.value)); });
  open.onclick = () => { mark(); show(true); };
  bar.onclick = (e) => {
    const b = (e.target as Element).closest('button'); if (!b) return;
    if (b.dataset.i === undefined) return show(false);
    lookLevel.set(Number(b.dataset.i)); mark(); show(true);
  };
  signal.addEventListener('abort', () => { clearTimeout(timer); open.remove(); bar.remove(); }, { once: true });
}
