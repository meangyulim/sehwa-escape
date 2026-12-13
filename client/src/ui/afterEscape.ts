// T4-10: after my team is out (B5), I follow the chaser (or a student still inside) like the teacher's spectator view (teacherWatch.ts),
// but with nothing else on the screen: one line at the top and two arrows. No papers, answers, minimap, section view, controls,
// blackout vignette or heartbeat (the game frame stops while this is active). The server decides who may be followed (CONTRACTS 3-1:
// the chaser {c:0} and students who are neither out nor disconnected); anything else it answers with {c:0}.
import type { PlayerInfo, WatchTarget } from '@sehwa/shared/protocol';
import type { ObjState } from '@sehwa/shared/types';
import { label, ui, type Phase, type RoundNet } from './session';
import type { createSpectatorScene } from './spectatorScene';
import './afterEscape.css';

export interface AfterEscapeOpts {
  root: HTMLElement;
  net: RoundNet;
  me: number;
  players(): readonly PlayerInfo[];
  /** the game's object states (full map) and its change counter: the spectator scene draws doors/lights from them */
  states(): Map<string, ObjState>;
  version(): number;
}

export function createAfterEscape(o: AfterEscapeOpts) {
  const { root, net } = o;
  let layer: HTMLElement | null = null;
  let scene: ReturnType<typeof createSpectatorScene> | undefined;
  let requested: WatchTarget = { c: 0 };
  let ready = false, frame = 0, active = false, ended = false;
  let phase: Phase = 'playing';

  const inside = () => o.players().filter(p => p.id !== o.me && p.state !== 'escaped');
  const count = () => o.players().filter(p => p.state !== 'escaped').length;
  function refresh() {
    const line = layer?.querySelector<HTMLElement>('.after-line');
    if (line) line.textContent = label(ui.afterEscape, count());
    const solo = inside().length === 0;
    layer?.querySelectorAll<HTMLButtonElement>('.after-key').forEach(b => { b.disabled = solo; });
  }
  function follow(target: WatchTarget) {
    requested = target;
    ready = false;
    net.live?.watch(target);
  }
  function cycle(delta: number) {
    const list: WatchTarget[] = [{ c: 0 }, ...inside().map(p => ({ p: p.id }))];
    const at = list.findIndex(t => 'p' in requested ? 'p' in t && t.p === requested.p : 'c' in t);
    follow(list[(Math.max(at, 0) + delta + list.length) % list.length]!);
  }
  function draw(now: number) {
    if (!active) return;
    frame = requestAnimationFrame(draw);
    if (!ready || !scene || !net.live) return;
    const snap = net.live.getInterpolated(now);
    if (!snap) return;
    const state = scene.draw(now, requested, snap, o.players() as PlayerInfo[], phase, o.states(), o.version());
    if (state !== undefined) layer?.classList.add('live');
  }
  async function load() {
    try {
      const { createSpectatorScene } = await import('./spectatorScene');
      if (active && layer && !scene) scene = createSpectatorScene(layer);
    } catch { /* the line and the arrows still work; the picture stays dark */ }
  }

  net.on('roster', () => {
    if (!active) return;
    refresh();
    // the one I follow got out: back to the chaser (the server also answers with watching {c:0})
    if ('p' in requested && !inside().some(p => 'p' in requested && p.id === requested.p)) follow({ c: 0 });
  });
  net.on('watching', m => {
    if (!active) return;
    requested = m.target ?? { c: 0 };
    ready = true;
    scene?.reset();
  });
  net.on('phase', m => { phase = m.phase; });
  // the round is over: the checklist (finale.ts, z-index 40) fades in under this layer while it fades out
  net.on('end', () => {
    if (!active) return;
    ended = true; active = false;
    cancelAnimationFrame(frame);
    layer?.classList.remove('on');
    const l = layer;
    setTimeout(() => { l?.remove(); scene?.dispose(); scene = undefined; }, 1300);
  });
  net.signal.addEventListener('abort', () => {
    active = false; cancelAnimationFrame(frame); layer?.remove(); scene?.dispose();
  }, { once: true });

  return {
    get active() { return active; },
    /** B5 is over (or this tab came back after the team got out): fade in over everything and follow the chaser */
    start() {
      if (active || ended || !net.live || net.signal.aborted) return;
      active = true;
      layer = document.createElement('section');
      layer.className = 'after';
      layer.innerHTML = `<div class="after-bar">
        <button class="after-key prev" aria-label="${ui.prevStudent}">◀</button>
        <p class="after-line" role="status"></p>
        <button class="after-key next" aria-label="${ui.nextStudent}">▶</button></div>`;
      layer.querySelector<HTMLButtonElement>('.prev')!.onclick = () => cycle(-1);
      layer.querySelector<HTMLButtonElement>('.next')!.onclick = () => cycle(1);
      root.append(layer);
      refresh();
      requestAnimationFrame(() => layer?.classList.add('on'));
      follow({ c: 0 });
      frame = requestAnimationFrame(draw);
      void load();
    },
  };
}
