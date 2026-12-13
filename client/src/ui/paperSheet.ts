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
    if (!isOpen) return;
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
