// 화면에 새로 붙인 것을 서서히 나타나게 하기(T5-127, 12/26 선생님: "이펙트가 매끄럽지 않고 그냥 퍽 올라오네").
// 붙이고 requestAnimationFrame 한 번 뒤에 클래스를 더하면 크롬은 처음 모습(투명)을 한 번도 계산하지 않은 채 끝 모습만 보고 전환을 건너뛴다. 사파리는 해 준다.
// 그래서 여기서 처음 모습을 먼저 계산시키고 클래스를 더한다. 새로 붙인 것에 클래스를 더해 나타나게 할 때는 늘 이것을 쓴다.
export function appear(e: HTMLElement | null | undefined, cls = 'on'): void {
  if (!e) return;
  void e.offsetWidth;
  e.classList.add(cls);
}

const kept = new Map<string, HTMLImageElement>();
/** 곧 나올 그림을 미리 받아 둔다. 붙들고 있어야 브라우저가 버리지 않는다 */
export function preload(urls: readonly string[]): void {
  for (const u of urls) if (!kept.has(u)) { const i = new Image(); i.decoding = 'async'; i.src = u; kept.set(u, i); }
}
/** 그림을 다 받아 그릴 수 있게 되면(늦으면 ms 까지만 기다리고) fn. 흰 종이가 먼저 뜨고 그림이 뒤늦게 차는 일을 막는다 */
export function whenReady(img: HTMLImageElement, ms: number, fn: () => void): void {
  let done = false;
  const go = () => { if (done) return; done = true; clearTimeout(t); fn(); };
  const t = setTimeout(go, ms);
  img.decode().then(go, go);
}
