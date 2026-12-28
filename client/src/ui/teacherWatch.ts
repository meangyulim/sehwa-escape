import type { PlayerInfo, WatchTarget } from '@sehwa/shared/protocol';
import type { ObjState } from '@sehwa/shared/types';
import { engine } from '../audio/engine';
import type { GameNet } from '../net';
import { colorOf, rooms, teamName, ui, type Phase, type RoundNet } from './session';
import type { createSpectatorScene } from './spectatorScene';
import './teacherWatch.css';

export function teacherWatch(desk: HTMLElement, live: GameNet, net: RoundNet, everyone: () => PlayerInfo[], phase: () => Phase, only: () => number = () => 0,
  /** following somebody has begun or ended: which window of this computer sounds may change (oneVoice.ts) */
  onShow: () => void = () => undefined) {
  /** ◀ ▶ stay inside the team that is picked on the map (T5-104) */
  const roster = () => { const t = only(), all = everyone(); return t ? all.filter(p => p.team === t) : all; };
  const panel = document.createElement('div');
  panel.className = 'watch';
  panel.setAttribute('role','region');
  panel.setAttribute('aria-label',ui.watch);
  panel.innerHTML = `<div class="watch-bar">
    <button class="key back" data-sfx="paper">← ${ui.backToMap}</button>
    <button class="key prev" aria-label="${ui.prevStudent}">◀</button>
    <div class="tag" role="status"><span></span><b></b><strong></strong><small></small></div>
    <button class="key next" aria-label="${ui.nextStudent}">▶</button>
    <div class="watch-patrol"><button class="key amber">${ui.chaser}</button>
      <div class="worlds paper" hidden></div></div>
  </div><p class="watch-wait" role="status"></p>`;
  desk.append(panel);
  const get = (s: string) => panel.querySelector<HTMLElement>(s)!;
  const worlds = get('.worlds');
  const back = get('.back');
  const tag = get('.tag');
  const patrol = get('.amber');
  const prev = panel.querySelector<HTMLButtonElement>('.prev')!;
  const next = panel.querySelector<HTMLButtonElement>('.next')!;
  const wait = get('.watch-wait');
  let requested: WatchTarget | null = null;
  let ready = false;
  let frame = 0;
  let scene: ReturnType<typeof createSpectatorScene> | undefined;
  let options: number[] = [];
  let states = new Map<string,ObjState>();
  let revision = 0;
  let scroll = 0;

  function close() {
    if (!requested) return;
    requested = null;
    cancelAnimationFrame(frame);
    worlds.hidden = true;
    desk.classList.remove('spectating');
    document.body.classList.remove('watching');
    desk.scrollTop = scroll;
    live.unwatch();
    scene?.sound?.leave();
    engine.setPaused(false); engine.setShow(''); onShow();
  }
  function describe(target: WatchTarget, floor = '', state = ui.noPositions) {
    const p = 'p' in target ? everyone().find(p => p.id === target.p) : undefined;
    const team = 'c' in target ? target.c : p?.team ?? 0;
    const fields = ['c' in target && !team ? '' : teamName(team),
      'c' in target ? ui.chaser : p?.name ?? '', floor, state];
    tag.style.setProperty('--color', 'c' in target ? 'var(--amber)' : colorOf(team));
    fields.forEach((text,i) => {
      const el = tag.children[i]!;
      if (el.textContent !== text) el.textContent = text;
    });
    prev.disabled = next.disabled = roster().length < (p ? 2 : 1);
  }
  function draw(now: number) {
    if (!requested) return;
    frame = requestAnimationFrame(draw);
    if (!ready || !scene) return;
    const snap = live.getInterpolated(now);
    if (!snap) return;
    engine.setPaused(rooms.get('p' in requested ? everyone().find(p => p.id === (requested as { p: number }).p)?.team ?? 0 : requested.c)?.live?.phase === 'paused');
    const state = scene.draw(now,requested,snap,everyone(),phase(),states,revision);
    if (state !== undefined) {
      describe(requested,snap.f,state);
      panel.classList.add('live');
    }
  }
  // The school is built while the class plays its first minute (T5-104): building it on the first press left the desk black for ten seconds,
  // with nothing said, and that read as 'spectating does not work'.
  let building = false, built = 0;
  const say = () => { wait.textContent = built < 1 ? ui.watchLoading.replace('{n}', String(Math.round(built*100))) : ui.noPositions; };
  async function build() {
    if (building || scene) return;
    building = true; say();
    try {
      const { buildStage, createSpectatorScene } = await import('./spectatorScene');
      const stage = await buildStage({ signal: net.signal, hurry: () => !!requested, progress: p => { built = p; say(); } });
      if (stage) scene = createSpectatorScene(panel,stage);
    } catch {
      close();
      desk.querySelectorAll('[role=alert]').forEach(a => { a.textContent = ui.watchFail; });
    } finally { building = false; }
  }
  function watch(target: WatchTarget) {
    if (phase() === 'ended') return;
    if (!requested) {
      engine.setShow('watch'); onShow();
      scroll = desk.scrollTop;
      desk.classList.add('spectating');
      document.body.classList.add('watching');
      back.focus({preventScroll:true});
      frame = requestAnimationFrame(draw);
    }
    requested = target;
    ready = false;
    worlds.hidden = true;
    panel.classList.remove('live');
    describe(target);
    void build();
    live.watch(target);
  }
  function cycle(delta: number) {
    const people = roster();
    if (!requested || !people.length) return;
    const id = 'p' in requested ? requested.p : null;
    const i = people.findIndex(p => p.id === id);
    const start = i < 0 && delta < 0 ? 0 : i;
    watch({p:people[(start+delta+people.length)%people.length]!.id});
  }
  prev.onclick = () => cycle(-1);
  next.onclick = () => cycle(1);
  back.onclick = close;
  patrol.onclick = () => {
    if (only()) return watch({c:only()});
    if (options.length <= 1) return watch({c:options[0] ?? 0});
    worlds.hidden = !worlds.hidden;
  };
  window.addEventListener('keydown', e => {
    if (requested && e.key === 'Escape') close();
  }, { signal: net.signal });
  net.signal.addEventListener('abort', () => {
    requested = null;
    cancelAnimationFrame(frame);
    document.body.classList.remove('watching');
    scene?.dispose();
  }, { once:true });
  net.on('overview', m => {
    const ids = m.c.map(c => c[1]).sort((a,b) => a-b);
    if (ids.join() === options.join()) return;
    options = ids;
    worlds.hidden = true;
    patrol.textContent = ui.chaser + (ids.length > 1 ? ' ▾' : '');
    worlds.replaceChildren(...ids.map(c => {
      const b = document.createElement('button');
      b.className = 'key';
      b.textContent = teamName(c);
      b.onclick = () => watch({c});
      return b;
    }));
  });
  net.on('watching', ({target,gone}) => {
    if (gone) return close();
    const wanted = requested;
    ready = !!(wanted && target && ('p' in wanted
      ? 'p' in target && wanted.p === target.p : 'c' in target && wanted.c === target.c));
    if (ready) scene?.reset();
  });
  net.on('objs', m => { states = new Map(m.s); revision++; });
  net.on('obj', m => { states.set(m.id,m.state); revision++; if (requested) scene?.sound?.obj(m.id,m.state); });
  net.on('noise', m => { if (requested) scene?.sound?.noise(m.f,{ x:m.x, z:m.z },m.kind); });
  net.on('error', m => { if (m.code === 'notAllowed' && !ready) close(); });
  net.on('end', close);
  net.on('phase', m => { if (m.phase === 'ended') close(); else if (m.phase !== 'lobby') void build(); });
  if (phase() !== 'lobby' && phase() !== 'ended') void build();
  /** prepare = build the school now: somebody has started to play, the teacher may press a name soon */
  return { watch, prepare: () => { void build(); } };
}
