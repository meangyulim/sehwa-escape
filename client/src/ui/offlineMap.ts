import { createMinimap, type MapPlayer } from './minimap';

export function mountOfflineMap() {
  const preview = window as Window & { __player?: { pc: MapPlayer } };
  let map: ReturnType<typeof createMinimap> | undefined;
  function tick(now: number) {
    const pc = preview.__player?.pc;
    if (pc) {
      map ??= createMinimap(document.body);
      map.update(now, pc);
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
