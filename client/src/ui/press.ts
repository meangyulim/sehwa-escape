/** 단추 누르기(T5-92): 누른 채 손이 조금 미끄러져 단추 밖에서 떼어도 눌린 것으로 친다. 브라우저 click 은 누른 곳과 뗀 곳이 다르면 사라지고,
 *  단추가 눌리며 3~4px 내려앉아 가장자리에서 자주 그랬다(12/23 선생님: "클릭 한번에 안눌리는 경우"). 키보드·보조기기의 click(detail 0)은 그대로 */
const SLIP = 26;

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

/** 바퀴·다이얼을 '톡 누름'으로 볼 것인가: 짧게 눌렀고 끈 거리가 반 칸이 안 된다 */
export function isTap(heldMs: number, dragged: number, step: number): boolean { return heldMs < 350 ? Math.abs(dragged) < step * 0.5 : Math.abs(dragged) < step * 0.12; }
