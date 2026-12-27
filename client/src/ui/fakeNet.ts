// A single demo room per origin. Teacher controls also work across two preview tabs.
// Only simulated state crosses the channel. Never forward hello, PIN or tokens.
import { DIFFICULTIES, DIFFICULTY_DEFAULT, NET, RULES, WORLD, type Difficulty } from '@sehwa/shared/constants';
import { nextState } from '@sehwa/shared/interactables';
import lines from '../../../data/lines.json';
import type { C2S, PlayerInfo, PoseTuple, S2C, TeamRoom, TeamStatus } from '@sehwa/shared/protocol';
import { duration, floor, full, label, members, ui, type Message, type Net, type Phase } from './session';

type DemoEvent = Message<'phase' | 'roster' | 'intro'> | { t: 'count'; count: number; difficulty: Difficulty } |
  { t: 'position'; point: PoseTuple } | { t: 'sync' } | { t: 'new'; room: string };
const door = floor.rooms.find(r => r.id === '2-1')!.doors[0]!.pos;
const spawn = { f: floor.id, x: door.x - .68, z: -.65, yaw: -2.83 };
const sample = (): PlayerInfo[] => [0,1,1,2,2,2,3,3,4,4,4,4,5,5,6,6,6].map((team, i) =>
  ({ id: i+1, team, name: label(ui.demoStudent, i+1), state: 'free', style: 0 }));

export function fakeNet(): Net & { count: number; move(id: number, team: number): void } {
  const channel = new BroadcastChannel('sehwa-lobby-preview');
  const events = new EventTarget();
  let players = sample();
  let phase: Phase = 'lobby', endsAt: number | null = null, remaining = duration * 1000;
  let teacher = false, mode: 'shared' | 'separate' = 'separate', introTimer = 0;
  let difficulty: Difficulty = DIFFICULTY_DEFAULT;
  let list: TeamRoom[] = ['별똥별 수비대', '', '야자파', '', '교지편집부'].map((name, i) => ({ team: i+1, name, level: DIFFICULTIES[(i+1) % 4]!, head: players.find(p => p.team === i+1)?.id ?? 0 }));
  players = players.map(p => p.team === 6 ? { ...p, team: 0 } : p);
  let room = '3026';
  let point: PoseTuple = [1, spawn.x, spawn.z, spawn.yaw, 0, 0];
  const objects = new Map(floor.objects.map(o => [o.id, { ...o }]));
  function emit(m: S2C) {
    events.dispatchEvent(new CustomEvent(m.t, { detail: m }));
  }
  function post(m: DemoEvent) { channel.postMessage(m); }
  function publish(m: Message<'roster' | 'phase'>) { post(m); emit(m); if (m.t === 'phase') emit(setup()); }
  function board(): TeamStatus[] {
    return Array.from({ length: net.count }, (_, i) => ({
      team: i+1, keys: [], solved: [], score: 0, escapedRank: null
    }));
  }
  /** the desk lists rooms by their own games (T5-143); in this preview they all play the one demo game */
  const shownRooms = (): TeamRoom[] => list.map(r => phase === 'lobby' || phase === 'ended' ? r : { ...r, live: { phase, at: endsAt === null ? null : endsAt - duration * 1000, endsAt } });
  const setup = (): Message<'setup'> => ({ t: 'setup', teams: net.count, mode, difficulty, rooms: shownRooms() });
  function sync() {
    post({ t: 'count', count: net.count, difficulty });
    post({ t: 'roster', players });
    post({ t: 'phase', phase, endsAt });
  }
  function finish() { emit({ t: 'end', teams: board() }); }
  function welcome() {
    emit({ t: 'welcome', players, role: teacher ? 'teacher' : 'student', room, token: '', phase, endsAt,
      pos: teacher ? null : spawn, you: teacher ? 0 : 1, teams: net.count, mode, difficulty, rooms: shownRooms() });
    emit({ t: 'board', teams: board() });
  }
  function newRound(next: string) {
    room = next;
    phase = 'lobby';
    remaining = duration * 1000;
    endsAt = null;
    clearTimeout(introTimer);
    players = players.map(p => ({ ...p, team: 0 }));
    point = [1, spawn.x, spawn.z, spawn.yaw, 0, 0];
    for (const o of floor.objects) objects.set(o.id, { ...o });
    welcome();
  }
  channel.onmessage = ({ data: m }: MessageEvent<DemoEvent>) => {
    if (m.t === 'sync') { if (teacher) sync(); }
    else if (m.t === 'new') newRound(m.room);
    else if (m.t === 'position') point = m.point;
    else if (m.t === 'count') { net.count = m.count; difficulty = m.difficulty; emit(setup()); }
    else if (m.t === 'intro') emit(m);
    else if (m.t === 'roster') { players = m.players; emit(m); }
    else {
      const start = phase !== 'playing' && phase !== 'paused' && m.phase === 'playing';
      phase = m.phase; endsAt = m.endsAt; emit(m);
      if (start) emit({ t:'announce', kind:'story', text:lines.prologue.join('\n') });
      if (phase === 'ended') finish();
    }
  };
  function move(id: number, team: number) {
    const p = players.find(p => p.id === id);
    if (!p || phase !== 'lobby' || team < 1 || team > net.count || p.team === team) return;
    if (full(players, team)) {
      emit({ t: 'error', code: 'full', msg: ui.teamFull });
      return;
    }
    players = players.map(student => student.id === id ? { ...student, team } : student);
    publish({ t: 'roster', players });
  }
  const barred: PlayerInfo[] = [];
  function admin(cmd: Extract<C2S, { t: 'admin' }>['cmd'], arg?: string | number) {
    if (!teacher) return;
    if (cmd === 'new' && phase === 'ended') {
      newRound(String(Number(room) + 1));
      post({ t:'new', room });
      return;
    }
    if (cmd === 'kick' || cmd === 'bar') {      // T5-117
      const out = players.find(p => p.id === Number(arg));
      players = players.filter(p => p !== out); publish({ t: 'roster', players });
      if (out && cmd === 'bar') { barred.push(out); emit({ t: 'barred', names: barred.map(p => p.name) }); }
      return;
    }
    if (cmd === 'unbar') { barred.length = 0; emit({ t: 'barred', names: [] }); return; }
    if (cmd === 'teams' && phase === 'lobby') {
      net.count = Math.min(RULES.MAX_TEAMS, Math.max(1, Number(arg) || RULES.MAX_TEAMS));
      players = players.map(p => p.team > net.count ? { ...p, team: 0 } : p);
      post({ t: 'count', count: net.count, difficulty });
      emit(setup());
      publish({ t: 'roster', players });
      return;
    }
    if (cmd === 'rooms' && phase === 'lobby') {
      for (let n = 1; n <= net.count; n++) if ((arg === undefined || arg === n) && !list.some(r => r.team === n)) list = [...list, { team: n, name: '', level: difficulty, head: 0 }];
      list = [...list].sort((a, b) => a.team - b.team); emit(setup());
      return;
    }
    if (cmd === 'mode' && phase === 'lobby') {
      mode = arg === 'separate' ? 'separate' : 'shared';
      emit(setup());
      return;
    }
    if (cmd === 'difficulty' && phase === 'lobby' && (DIFFICULTIES as readonly unknown[]).includes(arg)) {   // T3-28
      difficulty = arg as Difficulty;
      post({ t: 'count', count: net.count, difficulty });
      emit(setup());
      return;
    }
    if (cmd === 'start' && phase === 'lobby') {
      for (const p of players.filter(p => !p.team)) {
        p.team = board().sort((a,b) => members(players,a.team).length - members(players,b.team).length)[0]!.team;
      }
      publish({ t: 'roster', players });
      // GDD 3-2: waiting screen -> day cut (INTRO_S) -> night. The real server sends intro, then phase playing at nightAt.
      const now = Date.now(), nightAt = now + RULES.INTRO_S * 1000;
      const intro: Message<'intro'> = { t: 'intro', ts: now, at: now, nightAt };
      phase = 'intro'; endsAt = null;
      post(intro); emit(intro);
      publish({ t: 'phase', phase, endsAt });
      clearTimeout(introTimer);
      introTimer = window.setTimeout(() => {
        if (phase !== 'intro') return;
        phase = 'playing'; endsAt = Date.now() + remaining;
        publish({ t: 'phase', phase, endsAt });
      }, RULES.INTRO_S * 1000);
      return;
    } else if (cmd === 'pause' && phase === 'playing') {
      remaining = endsAt! - Date.now();
    } else if (!(cmd === 'resume' && phase === 'paused') && cmd !== 'end') return;
    phase = cmd === 'end' ? 'ended' : cmd === 'pause' ? 'paused' : 'playing';
    endsAt = phase === 'playing' ? Date.now() + remaining : null;
    publish({ t: 'phase', phase, endsAt });
    if (phase === 'ended') finish();
  }
  function snapshot() {
    if (phase === 'paused' || phase === 'ended') return;
    if (teacher && endsAt && Date.now() >= endsAt) { admin('end'); return; }
    const t = performance.now() / 1000;
    const p: PoseTuple[] = teacher ? [point] : [];
    for (const { id, team } of players.slice(1)) {
      if (!team) continue;
      const { x0, x1, z0 } = floor.rooms.find(r => r.id === '2-' + team)!.rect;
      const index = members(players,team).findIndex(m => m.id === id);
      p.push([id, x0+(x1-x0)*(index%2 ? .7 : .4), z0+2.6+Math.floor(index/2)*3, 1.57, 0, 0]);
    }
    const x = WORLD.L * (.5 + .45 * Math.sin(t / 24 - 1));
    emit({ t: 'snap', f: floor.id, ts: Date.now(), p, c: [x, 0, Math.cos(t / 24 - 1) > 0 ? Math.PI/2 : -Math.PI/2, 0, 0] });
  }
  const net = {
    count: 6, move,
    connect() {},
    on<K extends S2C['t']>(type: K, handler: (m: Message<K>) => void) {
      const listener = (e: Event) => handler((e as CustomEvent).detail);
      events.addEventListener(type, listener);
      return () => events.removeEventListener(type, listener);
    },
    send(m: C2S) {
      switch (m.t) {
        case 'hello':
          teacher = m.role === 'teacher';
          players.forEach(p => { if (p.team > net.count) p.team = 0; });
          welcome();
          if (teacher) sync(); else post({ t: 'sync' });
          setInterval(snapshot, 1000 / NET.TICK_HZ);
          break;
        case 'team': move(1, m.team); break;
        case 'style': case 'look':      // in front of the mirror (T5-118)
          players = players.map(p => p.id === 1 ? { ...p, ...(m.t === 'look' ? { look: m.look } : { style: m.style }) } : p);
          publish({ t: 'roster', players }); break;
        case 'makeTeam': {
          const team = m.team && !list.some(r => r.team === m.team) ? m.team : Array.from({ length: net.count }, (_, i) => i+1).find(n => !list.some(r => r.team === n));
          if (!team) { emit({ t: 'error', code: 'full', msg: '' }); break; }
          if (m.name && list.some(r => r.name === m.name)) { emit({ t: 'error', code: 'nameTaken', msg: '' }); break; }
          list = [...list, { team, name: m.name, level: m.level, head: 1 }].sort((a, b) => a.team - b.team);
          emit(setup()); move(1, team); break;
        }
        case 'editTeam': list = list.map(r => r.team === m.team ? { ...r, name: m.name ?? r.name, level: m.level ?? r.level } : r); emit(setup()); break;
        case 'admin': admin(m.cmd, m.arg); break;
        case 'pose':
          point = [1, m.x, m.z, m.yaw, 0, 0];
          post({ t: 'position', point });
          break;
        case 'interact': {
          const obj = objects.get(m.id);
          if (!obj) break;
          const state = nextState(obj.kind, obj.state, m.action);
          if (state) { obj.state = state; emit({ t: 'obj', id: obj.id, state }); }
        }
      }
    }
  };
  return net;
}
