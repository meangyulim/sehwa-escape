// HUD 시안 (ART 6절): 조이스틱 · 버튼 3개(달리기·웅크리기·손) · 조 열쇠 현황 · 타이머만.
// STYLE 6절: 명찰(조 색 띠) + 열쇠고리, 판 없는 타이머, 아이콘 원형 버튼(누르면 내려앉음). 아이콘은 단순 도형(SVG).
import './hud.css';

const ICON = {
  run: '<svg viewBox="0 0 48 48"><circle cx="29" cy="9" r="4.5"/><path d="M20 18l9-2 5 7 6 2M27 17l-5 12 8 6-3 9M22 29l-8 3-4 8" fill="none" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  crouch: '<svg viewBox="0 0 48 48"><circle cx="20" cy="12" r="4.5"/><path d="M18 19l6 9 10 1 2 10M24 28l-8 6 2 7" fill="none" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 44h32" stroke-width="3" stroke-linecap="round" opacity=".5"/></svg>',
  hand: '<svg viewBox="0 0 48 48"><path d="M17 26V12a3 3 0 016 0v11M23 22V9a3 3 0 016 0v13M29 22V11a3 3 0 016 0v15M17 24l-3-4a3 3 0 00-5 3l7 11c2 4 6 7 11 7h2c6 0 10-5 10-11v-4" fill="none" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
// 조 열쇠 현황 = 열쇠고리 그림 (ART 6절·3-4절). 고리에 열쇠 한 개, 열쇠는 세 조각(머리·몸통·이)으로 나뉘어 모은 조각만 채워진다
const KEYRING = `<svg class="keyring" viewBox="0 0 112 44" aria-label="열쇠 조각">
  <circle class="ring" cx="13" cy="22" r="9"/>
  <path class="link" d="M22 22h6"/>
  <g class="piece a"><circle cx="38" cy="22" r="9"/><circle class="hole" cx="38" cy="22" r="3.2"/></g>
  <g class="piece b"><rect x="47" y="18.5" width="34" height="7" rx="2"/></g>
  <g class="piece c"><path d="M81 18.5h22v7h-3v8h-5v-5h-4v7h-5v-10h-5z"/></g>
</svg>`;

export interface Hud {
  el: HTMLElement;
  onJoystick(cb: (x: number, y: number) => void): void;
  onButton(name: 'run' | 'crouch' | 'hand', cb: (down: boolean) => void): void;
  setTimer(sec: number): void;
  setStats(text: string | null): void;
  toast(text: string): void;
  /** 모은 열쇠 조각 (0~3) */
  setKeys(n: number): void;
}

export function createHud(): Hud {
  const el = document.createElement('div');
  el.className = 'hud';
  el.innerHTML = `
    <div class="hud-top">
      <div class="tag keys" style="--color:#3a78d8"><span class="label">3조</span>${KEYRING}</div>
      <div class="spacer"></div>
      <div class="timer"><i class="ico" style="--i:var(--i-clock)"></i><span class="t">24:13</span></div>
    </div>
    <div class="joy"><div class="joy-knob"></div></div>
    <div class="btns">
      <button class="btn run" aria-label="달리기">${ICON.run}<span>달리기</span></button>
      <button class="btn crouch" aria-label="웅크리기">${ICON.crouch}<span>웅크리기</span></button>
      <button class="btn hand" aria-label="조사하기">${ICON.hand}<span>조사</span></button>
    </div>
    <div class="toast paper tape"></div>
    <div class="rotate" role="alert"><div class="rotate-card"><svg viewBox="0 0 64 64" aria-hidden="true"><rect class="ph" x="22" y="8" width="20" height="36" rx="4"/><path class="arc" d="M12 46a22 22 0 0 0 30 10"/><path class="arr" d="M38 51l4 5-6 2"/></svg><p>가로로 돌려 주세요</p><span>화면을 눕히면 시야가 넓어지고 버튼이 캐릭터를 가리지 않아요</span></div></div>
    <pre class="stats"></pre>`;
  document.body.appendChild(el);

  const joy = el.querySelector('.joy') as HTMLElement, knob = el.querySelector('.joy-knob') as HTMLElement;
  let joyCb: (x: number, y: number) => void = () => {};
  let jid: number | null = null;
  const R = 52;
  const move = (e: PointerEvent) => {
    const r = joy.getBoundingClientRect();
    let x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
    const l = Math.hypot(x, y); if (l > R) { x *= R / l; y *= R / l; }
    knob.style.transform = `translate(${x}px, ${y}px)`;
    joyCb(x / R, y / R);
  };
  joy.addEventListener('pointerdown', (e) => { jid = e.pointerId; joy.setPointerCapture(e.pointerId); joy.classList.add('on'); move(e); });
  joy.addEventListener('pointermove', (e) => { if (e.pointerId === jid) move(e); });
  const up = (e: PointerEvent) => { if (e.pointerId !== jid) return; jid = null; joy.classList.remove('on'); knob.style.transform = ''; joyCb(0, 0); };
  joy.addEventListener('pointerup', up); joy.addEventListener('pointercancel', up);

  const stats = el.querySelector('.stats') as HTMLElement;
  const toastEl = el.querySelector('.toast') as HTMLElement;
  const timer = el.querySelector('.t') as HTMLElement;
  let toastT = 0;
  return {
    el,
    onJoystick(cb) { joyCb = cb; },
    onButton(name, cb) {
      const b = el.querySelector(`.btn.${name}`) as HTMLElement;
      b.addEventListener('pointerdown', (e) => { e.stopPropagation(); b.classList.add('on'); cb(true); });
      const off = () => { b.classList.remove('on'); cb(false); };
      b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
    },
    setTimer(sec) {
      const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
      timer.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    },
    setStats(t) { stats.style.display = t ? 'block' : 'none'; if (t) stats.textContent = t; },
    setKeys(n) {
      ['a', 'b', 'c'].forEach((k, i) => el.querySelector(`.piece.${k}`)?.classList.toggle('got', i < n));
    },
    toast(text) {
      toastEl.textContent = text; toastEl.classList.add('show');
      clearTimeout(toastT); toastT = window.setTimeout(() => toastEl.classList.remove('show'), 1800);
    },
  };
}
