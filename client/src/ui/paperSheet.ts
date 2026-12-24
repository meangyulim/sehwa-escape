// A paper sheet that lies over the game without stopping it (GDD 7: puzzle / note / memo papers share this).
// Rules: <= 62% wide and 84% high (CSS), never covers the world with a backdrop (only the paper takes touches),
// and anything else pressed - the joystick, the world, a movement key - puts it down within 0.2 s (CSS .15 s).
const CLOSE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Escape']);

export interface PaperSheet {
  el: HTMLElement;
  readonly isOpen: boolean;
  open(): void;
  close(): void;
  toggle(): void;
  dispose(): void;
}
export interface PaperSheetOpts {
  className: string;
  label: string;
  /** elements whose own presses are not "outside" (the button that toggles the sheet) */
  keep?: () => Array<Element | null>;
  onChange?: (open: boolean) => void;
  signal?: AbortSignal;
}

export function createPaperSheet(root: HTMLElement, o: PaperSheetOpts): PaperSheet {
  const el = document.createElement('section');
  el.className = `paper-sheet paper ${o.className}`;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', o.label);
  el.setAttribute('aria-hidden', 'true');
  root.append(el);
  let isOpen = false;
  const set = (v: boolean) => {
    if (v === isOpen) return;
    isOpen = v;
    el.classList.toggle('open', v);
    el.setAttribute('aria-hidden', String(!v));
    o.onChange?.(v);
  };
  const onDown = (e: Event) => {
    if (!isOpen || !e.isTrusted) return;      // 종이 위에서 아래 조작 자리로 넘겨준 손가락(press.ts onTapThrough)은 바깥 누름이 아니다
    const t = e.target as Node | null;
    if (t && (el.contains(t) || o.keep?.().some(k => k?.contains(t)))) return;
    set(false);                       // the press itself still reaches the joystick / world
  };
  const onKey = (e: KeyboardEvent) => { if (isOpen && CLOSE_KEYS.has(e.code)) set(false); };
  const opt = { capture: true, signal: o.signal } as const;
  addEventListener('pointerdown', onDown, opt);
  addEventListener('keydown', onKey, opt);
  return {
    el,
    get isOpen() { return isOpen; },
    open: () => set(true),
    close: () => set(false),
    toggle: () => set(!isOpen),
    dispose() { removeEventListener('pointerdown', onDown, true); removeEventListener('keydown', onKey, true); el.remove(); },
  };
}

/** 교무부장님이 가까우면 종이의 그쪽 가장자리가 호박색으로 물든다(GDD 7절): 9m 에서 0, 5m 에서 최대. 아이콘·글자·깜빡임 없음.
 *  left/right 는 화면 기준 가까운 쪽(둘 다 0 이면 꺼짐). 값은 root 의 CSS 변수라 열려 있는 모든 종이가 같이 받는다 */
export function setEdgeGlow(root: HTMLElement, left: number, right: number): void {
  root.style.setProperty('--edge-l', left.toFixed(2));
  root.style.setProperty('--edge-r', right.toFixed(2));
}
/** 교무부장님 위치 → 가장자리 세기. dist(m)·카메라 오른쪽 방향 성분(dx·rightx + dz·rightz) */
export function edgeGlowOf(dist: number, side: number): { left: number; right: number } {
  const k = Math.max(0, Math.min(1, (9 - dist) / 4));
  return side < 0 ? { left: k, right: 0 } : { left: 0, right: k };
}
