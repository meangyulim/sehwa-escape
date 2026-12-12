// 브라우저 자체 확대·축소 차단(iPad Safari는 user-scalable=no를 무시한다). 게임 조작 이벤트는 건드리지 않는다.
const opt: AddEventListenerOptions = { passive: false };
const block = (e: Event): void => { e.preventDefault(); };

for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, block, opt);
document.addEventListener('dblclick', block, opt);
addEventListener('wheel', (e) => { if (e.ctrlKey) e.preventDefault(); }, opt);
addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && ['+', '=', '-', '_', '0'].includes(e.key)) e.preventDefault();
}, opt);
// 두 손가락 이상 터치는 핀치로 간주하고 막는다(한 손가락 드래그·조이스틱은 그대로).
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, opt);
export {};
