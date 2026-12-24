// T4-10: after my team is out (B5), I follow the chaser (or a student still inside) like the teacher's spectator view (teacherWatch.ts),
// but with little else on the screen: one line at the top, two arrows and the notebook (T5-106: waiting is the time to read it). No answers, minimap, section view, controls,
// blackout vignette or heartbeat (the game frame stops while this is active). The server decides who may be followed (CONTRACTS 3-1:
// the chaser {c:0} and students who are neither out nor disconnected); anything else it answers with {c:0}.
import type { PlayerInfo, WatchTarget } from '@sehwa/shared/protocol';
import type { ObjState } from '@sehwa/shared/types';
import lines from '../../../data/lines.json';
import { onPress } from './press';
import { label, teamName, ui, type Phase, type RoundNet } from './session';
import { createSpectatorScene, type Stage } from './spectatorScene';
import './afterEscape.css';

export interface AfterEscapeOpts {
  root: HTMLElement;
  net: RoundNet;
  me: number;
  /** every team has a school and a chaser of its own (T5-104): mine is empty now, so I look into the ones where somebody still is */
  separate: boolean;
  players(): readonly PlayerInfo[];
  /** the game's object states (full map) and its change counter: the spectator scene draws doors/lights from them */
  states(): Map<string, ObjState>;
  version(): number;
  /** open the notebook over this view: the wait is the time to read (T5-106) */
  book?(): void;
  /** scenes in it nobody on this device has opened yet */
  fresh?(): number;
  /** the game already on this device: this view borrows it and gives the canvas back at the end (T5-104) */
  stage: Stage;
}

export function createAfterEscape(o: AfterEscapeOpts) {
  const { root, net } = o;
  let layer: HTMLElement | null = null;
  let scene: ReturnType<typeof createSpectatorScene> | undefined;
  let requested: WatchTarget = { c: 0 };
  let ready = false, frame = 0, active = false, ended = false;
  let phase: Phase = 'playing';

  /** the state of the doors and lights of a school that is not mine (S objs, obj); null = mine */
  let other: Map<string, ObjState> | null = null, otherV = 0;
  const inside = () => o.players().filter(p => p.id !== o.me && p.state !== 'escaped' && (!o.separate || (p.team > 0 && p.state !== 'asleep')));
  const count = () => o.players().filter(p => p.state !== 'escaped').length;
  function refresh() {
    const line = layer?.querySelector<HTMLElement>('.after-line span');
    if (line) line.textContent = label(ui.afterEscape, count());
    const solo = inside().length === 0;
    layer?.querySelectorAll<HTMLButtonElement>('.after-key').forEach(b => { b.disabled = solo; });
    const who = layer?.querySelector<HTMLElement>('.after-who'), p = 'p' in requested ? o.players().find(q => 'p' in requested && q.id === requested.p) : undefined;
    const team = 'c' in requested ? requested.c : p?.team ?? 0;
    if (who) who.textContent = [team ? teamName(team) : '', 'c' in requested ? ui.chaser : p?.name ?? ''].filter(Boolean).join(' · ');
  }
  function follow(target: WatchTarget) {
    requested = target;
    ready = false;
    net.live?.watch(target);
  }
  function cycle(delta: number) {
    // one school: the chaser, then everybody still in it. A school per team: team by team, her first and then the students
    const list: WatchTarget[] = o.separate
      ? [...new Set(inside().map(p => p.team))].sort((a, b) => a - b).flatMap((t): WatchTarget[] => [{ c: t }, ...inside().filter(p => p.team === t).map(p => ({ p: p.id }))])
      : [{ c: 0 }, ...inside().map(p => ({ p: p.id }))];
    if (!list.length) return;
    const at = list.findIndex(t => 'p' in requested ? 'p' in t && t.p === requested.p : 'c' in t && 'c' in requested && t.c === requested.c);
    follow(list[(Math.max(at, 0) + delta + list.length) % list.length]!);
  }
  function draw(now: number) {
    if (!active) return;
    frame = requestAnimationFrame(draw);
    if (!ready || !scene || !net.live) return;
    const snap = net.live.getInterpolated(now);
    if (!snap) return;
    const state = scene.draw(now, requested, snap, o.players() as PlayerInfo[], phase, other ?? o.states(), other ? otherV : o.version());
    if (state !== undefined) layer?.classList.add('live');
  }
  /** the canvas goes back under the HUD: the morning cut draws on it */
  function giveBack() {
    document.body.classList.remove('watching');
    if (!scene) return;
    scene.dispose(); scene = undefined;
    root.prepend(o.stage.renderer.domElement);
  }

  net.on('roster', () => {
    if (!active) return;
    refresh();
    // the one I follow got out: back to the chaser (the server also answers with watching {c:0})
    if ('p' in requested && !inside().some(p => 'p' in requested && p.id === requested.p)) {
      const was = 'p' in requested ? o.players().find(p => 'p' in requested && p.id === requested.p)?.team : 0;
      follow({ c: o.separate ? was ?? 0 : 0 });      // stay with that team; the server picks another one when nobody is left there
    }
  });
  net.on('watching', m => {
    if (!active) return;
    requested = m.target ?? { c: 0 };
    ready = true;
    scene?.reset();
    refresh();
  });
  net.on('objs', m => { if (active && o.separate) { other = new Map(m.s); otherV++; } });
  net.on('obj', m => { if (active && other) { other.set(m.id, m.state); otherV++; } });
  net.on('phase', m => { phase = m.phase; });
  // the round is over: the checklist (finale.ts, z-index 40) fades in under this layer while it fades out
  net.on('end', () => {
    if (!active) return;
    ended = true; active = false;
    cancelAnimationFrame(frame);
    layer?.classList.remove('on');
    const l = layer;
    setTimeout(() => { giveBack(); l?.remove(); }, 1300);
  });
  net.signal.addEventListener('abort', () => {
    active = false; cancelAnimationFrame(frame); giveBack(); layer?.remove();
  }, { once: true });

  return {
    get active() { return active; },
    /** B5 is over (or this tab came back after the team got out): fade in over everything and follow the chaser */
    start() {
      if (active || ended || !net.live || net.signal.aborted) return;
      active = true; document.body.classList.add('watching');
      layer = document.createElement('section');
      layer.className = 'after';
      layer.innerHTML = `<div class="after-bar">
        <button class="after-key prev" aria-label="${ui.prevStudent}">◀</button>
        <p class="after-line" role="status"><span></span><small class="after-who"></small></p>
        <button class="after-key next" aria-label="${ui.nextStudent}">▶</button></div>${o.book ? `<button class="after-key after-book" ><i></i><span>${lines.ui.memo.book}</span><em hidden></em></button>` : ''}`;
      const book = layer.querySelector<HTMLButtonElement>('.after-book');
      if (book) {
        const n = book.querySelector('em')!, count = () => { const k = o.fresh?.() ?? 0; n.hidden = k <= 0; n.textContent = String(k); };
        onPress(book, () => { o.book?.(); setTimeout(count, 60); }); count();
      }
      layer.querySelector<HTMLButtonElement>('.prev')!.onclick = () => cycle(-1);
      layer.querySelector<HTMLButtonElement>('.next')!.onclick = () => cycle(1);
      root.append(layer);
      refresh();
      requestAnimationFrame(() => layer?.classList.add('on'));
      follow({ c: 0 });
      frame = requestAnimationFrame(draw);
      scene = createSpectatorScene(layer, o.stage, true);
    },
  };
}
