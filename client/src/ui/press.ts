/** 단추 누르기(T5-92): 누른 채 손이 조금 미끄러져 단추 밖에서 떼어도 눌린 것으로 친다. 브라우저 click 은 누른 곳과 뗀 곳이 다르면 사라지고,
 *  단추가 눌리며 3~4px 내려앉아 가장자리에서 자주 그랬다(12/23 선생님: "클릭 한번에 안눌리는 경우"). 키보드·보조기기의 click(detail 0)은 그대로 */
const SLIP = 26, TAP_SLIP = 18;

export function onPress(b: HTMLElement, on: () => void): void {
  let id = -1;
  b.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; id = e.pointerId; try { b.setPointerCapture(id); } catch { /* 이미 뗐다 */ } });
  b.addEventListener('pointerup', (e) => {
    if (e.pointerId !== id) return;
    id = -1;
    const r = b.getBoundingClientRect();
    if (e.clientX > r.left - SLIP && e.clientX < r.right + SLIP && e.clientY > r.top - SLIP && e.clientY < r.bottom + SLIP) on();
  });
  b.addEventListener('pointercancel', () => { id = -1; });
  b.addEventListener('click', (e) => { if (e.detail === 0) on(); });
}

/** 지금 손가락이 닿아 있는 종이들(onTapThrough) */
const held = new Map<HTMLElement, number>();
/** 떠 있던 종이를 ms 뒤에 치운다. 거기서 밀기 시작한 엄지가 아직 닿아 있으면 뗄 때까지 안 보이게만 둔다:
 *  손가락이 처음 닿은 것이 문서에서 사라지면 아이폰은 그 손가락의 소식을 창에 알려 주지 않을 수 있다 → 걷던 채로 멈추지 않는다(T5-111) */
export function dropPaper(el: HTMLElement, ms: number): void {
  el.style.pointerEvents = 'none';
  const go = (): void => { if (held.get(el)) setTimeout(go, 300); else el.remove(); };
  setTimeout(go, ms);
}

/** 화면 위에 떠 있는 종이(물건 이름표·그림 한 장)는 조이스틱과 둘러보기 자리 위에 놓인다. 걸으려고 댄 엄지까지 누른 것으로 치면 걷는 대신 분필을 줍고 문이 열린다(T5-109).
 *  → 제자리에서 톡 누른 것만 누름이다. 손을 대는 순간 그 아래 조작 자리에도 같은 손가락을 넘겨서, 밀면 그대로 걷거나 둘러본다.
 *  on 은 누른 자리(화면 좌표)를, onDrag 는 밀기 시작했을 때 한 번 받는다(지도는 이때 덮는다, T5-110) */
export function onTapThrough(b: HTMLElement, on: (x: number, y: number) => void, onDrag?: () => void): void {
  b.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    follow(b, e, on, onDrag);
  });
  b.addEventListener('click', (e) => { if (e.detail !== 0) return; const r = b.getBoundingClientRect(); on(r.x + r.width / 2, r.y + r.height / 2); });
}
/** 손가락 하나를 떠날 때까지 따라가며 톡 누른 것과 민 것을 가르고, 그 아래 조작 자리에도 넘긴다. when = 바로 넘기지 않고, 움직일 때 이 말이 참이면 그 자리에서 */
function follow(b: HTMLElement, e: PointerEvent, on: (x: number, y: number) => void, onDrag?: () => void, when?: () => boolean): void {
  const { pointerId: id, clientX: x, clientY: y } = e, off = new AbortController(), opt = { capture: true, signal: off.signal } as const;
  let far = 0, wait = when;
  held.set(b, (held.get(b) ?? 0) + 1);
  off.signal.addEventListener('abort', () => { const n = (held.get(b) ?? 1) - 1; if (n > 0) held.set(b, n); else held.delete(b); }, { once: true });
  const hand = (at: PointerEvent): void => { zoneAt(at.clientX, at.clientY)?.dispatchEvent(new PointerEvent('pointerdown', { pointerId: id, pointerType: e.pointerType, isPrimary: e.isPrimary, button: 0, buttons: 1, clientX: at.clientX, clientY: at.clientY, bubbles: true, cancelable: true })); };
  addEventListener('pointermove', (m) => {
    if (m.pointerId !== id) return;
    const was = far; far = Math.max(far, Math.hypot(m.clientX - x, m.clientY - y));
    if (was < TAP_SLIP && far >= TAP_SLIP) onDrag?.();
    if (wait?.()) { wait = undefined; hand(m); }
  }, opt);
  addEventListener('pointerup', (u) => { if (u.pointerId !== id) return; off.abort(); if (far < TAP_SLIP) on(x, y); }, opt);
  addEventListener('pointercancel', (u) => { if (u.pointerId === id) off.abort(); }, opt);
  if (!wait) hand(e);
}
const zoneAt = (x: number, y: number): Element | undefined => document.elementsFromPoint(x, y).find((q) => q.classList.contains('tc-zone'));

/** 왼손 엄지가 놓이는 자리: 화면 너비의 이만큼까지 */
const THUMB = .36;
/** 펴 둔 종이(문제·노트·옆에 붙인 단서)가 폰에서는 조이스틱 자리까지 덮는다. 쫓기는데 왼쪽을 밀어도 종이만 만져졌다(12/24 선생님: "작동키를 누르고 나면 또 먹통이돼").
 *  → 왼손 엄지 자리에서 밀면 종이를 덮고 그대로 걷는다. 다른 데 댄 손가락은 종이가 덮인 뒤에 움직이면 둘러보기가 된다(T5-111).
 *  단추·문제 장치·더 읽을 것이 남은 글은 제 일을 한다. tap = 톡 눌렀을 때(붙인 단서는 크게) */
export function onPushAway(el: HTMLElement, sheet: { readonly isOpen: boolean; close(): void }, tap: () => void = () => undefined): void {
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.defaultPrevented) return;
    const own = busy(e.target as Element, el), hand = e.pointerType !== 'mouse', walk = !own && hand && e.clientX < innerWidth * THUMB && !!zoneAt(e.clientX, e.clientY)?.classList.contains('tc-L');
    follow(el, e, own ? () => undefined : tap, walk ? () => sheet.close() : undefined, walk ? undefined : () => hand && !sheet.isOpen);
  });
}
/** 손가락이 닿은 곳이 제 일을 하는 곳인가 */
function busy(t: Element, el: HTMLElement): boolean {
  for (let n: Element | null = t; n; n = n.parentElement) {
    if (n !== el && n.matches('button, input, select, textarea, a, .dv > svg, .dv > canvas')) return true;
    if (n.scrollHeight - n.clientHeight > 2 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return true;
    if (n === el) break;
  }
  return false;
}

/** 바퀴·다이얼을 '톡 누름'으로 볼 것인가: 짧게 눌렀고 끈 거리가 반 칸이 안 된다 */
export function isTap(heldMs: number, dragged: number, step: number): boolean { return heldMs < 350 ? Math.abs(dragged) < step * 0.5 : Math.abs(dragged) < step * 0.12; }
