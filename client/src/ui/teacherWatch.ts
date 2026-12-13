import type { PlayerInfo, WatchTarget } from '@sehwa/shared/protocol';
import type { ObjState } from '@sehwa/shared/types';
import type { GameNet } from '../net';
import { colors, teamName, ui, type Phase, type RoundNet } from './session';
import type { createSpectatorScene } from './spectatorScene';
import './teacherWatch.css';

export function teacherWatch(desk: HTMLElement, live: GameNet, net: RoundNet, roster: () => PlayerInfo[], phase: () => Phase) {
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
  </div>`;
  desk.append(panel);
  const get = (s: string) => panel.querySelector<HTMLElement>(s)!;
  const worlds = get('.worlds');
  const back = get('.back');
  const tag = get('.tag');
  const patrol = get('.amber');
  const prev = panel.querySelector<HTMLButtonElement>('.prev')!;
  const next = panel.querySelector<HTMLButtonElement>('.next')!;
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
    desk.scrollTop = scroll;
    live.unwatch();
  }
  function describe(target: WatchTarget, floor = '', state = ui.noPositions) {
    const p = 'p' in target ? roster().find(p => p.id === target.p) : undefined;
    const team = 'c' in target ? target.c : p?.team ?? 0;
    const fields = ['c' in target && !team ? '' : teamName(team),
      'c' in target ? ui.chaser : p?.name ?? '', floor, state];
    tag.style.setProperty('--color', 'c' in target ? 'var(--amber)' : colors[team]!);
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
    const state = scene.draw(now,requested,snap,roster(),phase(),states,revision);
    if (state !== undefined) {
      describe(requested,snap.f,state);
      panel.classList.add('live');
    }
  }
  async function load() {
    try {
      const { createSpectatorScene } = await import('./spectatorScene');
      if (requested && !scene) scene = createSpectatorScene(panel);
    } catch {
      close();
      desk.querySelector('[role=alert]')!.textContent = ui.notAllowed;
    }
  }
  function watch(target: WatchTarget) {
    if (phase() === 'ended') return;
    if (!requested) {
      scroll = desk.scrollTop;
      desk.classList.add('spectating');
      back.focus({preventScroll:true});
      frame = requestAnimationFrame(draw);
    }
    requested = target;
    ready = false;
    worlds.hidden = true;
    panel.classList.remove('live');
    describe(target);
    if (!scene) void load();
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
    if (options.length <= 1) return watch({c:options[0] ?? 0});
    worlds.hidden = !worlds.hidden;
  };
  window.addEventListener('keydown', e => {
    if (requested && e.key === 'Escape') close();
  }, { signal: net.signal });
  net.signal.addEventListener('abort', () => {
    requested = null;
    cancelAnimationFrame(frame);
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
  net.on('obj', m => { states.set(m.id,m.state); revision++; });
  net.on('error', m => { if (m.code === 'notAllowed' && !ready) close(); });
  net.on('end', close);
  net.on('phase', m => { if (m.phase === 'ended') close(); });
  return {watch};
}
