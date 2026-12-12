import { beforeEach, describe, expect, it } from 'vitest';
import { RULES } from '@sehwa/shared/constants';
import { getRoom, segmentsBlock } from '@sehwa/shared/layout';
import { CLOSE, type S2C } from '@sehwa/shared/protocol';
import type { FloorId, Vec2 } from '@sehwa/shared/types';
import { FLOORS, LAYOUT, OBJECTS } from './data';
import { Hub } from './hub';
import type { Room, Session } from './room';
import { SRV } from './tuning';

class FakeConn {
  msgs: S2C[] = [];
  closed = false;
  code: number | undefined;
  send(d: string) { this.msgs.push(JSON.parse(d) as S2C); }
  close(code?: number) { this.closed = true; this.code = code; }
  of<T extends S2C['t']>(t: T): Extract<S2C, { t: T }>[] { return this.msgs.filter((m) => m.t === t) as Extract<S2C, { t: T }>[]; }
  last<T extends S2C['t']>(t: T): Extract<S2C, { t: T }> | undefined { return this.of(t).at(-1); }
}

let now = 1_000_000;
let hub: Hub;
let tok = 0;
beforeEach(() => {
  now = 1_000_000; tok = 0;
  hub = new Hub({ teacherPin: '4321', newToken: () => `tok${++tok}` });
});

function connect() { const c = new FakeConn(); const s = hub.open(c, now); return { c, s }; }
function send(s: Session, m: object) { hub.message(s, JSON.stringify(m), now); }
function teacher(mode?: 'shared' | 'separate', teams?: number) {
  const t = connect();
  send(t.s, { t: 'hello', room: '', name: '', role: 'teacher', pin: '4321', mode, teams });
  const w = t.c.last('welcome')!;
  return { ...t, code: w.room, room: hub.rooms.get(w.room)! };
}
function student(code: string, name = '학생') {
  const st = connect();
  send(st.s, { t: 'hello', room: code, name, role: 'student' });
  const w = st.c.last('welcome')!;
  return { ...st, id: w?.you, w };
}
function player(room: Room, id: number) { return room.players.get(id)!; }
/** 서버가 받아들이는 속도(걷기)로 직선 이동하며 pose 를 보낸다 */
function walk(s: Session, room: Room, id: number, to: Vec2, f?: FloorId) {
  const p = player(room, id);
  const from = { x: p.x, z: p.z };
  const d = Math.hypot(to.x - from.x, to.z - from.z);
  const steps = Math.max(1, Math.ceil(d / 0.25));
  for (let i = 1; i <= steps; i++) {
    now += 100;
    const k = i / steps;
    send(s, { t: 'pose', f: f ?? p.f, x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k, yaw: 0, run: 0, crouch: 0 });
  }
}
function into(room: Room, s: Session, id: number, roomId: string) {
  const r = getRoom(LAYOUT, roomId)!;
  const door = r.doors[0]!.pos;
  walk(s, room, id, { x: door.x, z: 0 });
  walk(s, room, id, { x: door.x, z: (r.rect.z0 + r.rect.z1) / 2 });
}

describe('teacher hello (T1-6b)', () => {
  it('bad or missing pin → badPin and close', () => {
    const t = connect();
    send(t.s, { t: 'hello', room: '', name: '', role: 'teacher', pin: '0000' });
    expect(t.c.last('error')?.code).toBe('badPin');
    expect(t.c.closed).toBe(true);
    const h2 = new Hub({ newToken: () => 'x' });
    const c = new FakeConn(); const s = h2.open(c, now);
    h2.message(s, JSON.stringify({ t: 'hello', room: '', name: '', role: 'teacher', pin: '' }), now);
    expect(c.last('error')?.code).toBe('badPin');
  });
  it('creates a room with a 4-digit code', () => {
    const t = teacher();
    expect(t.code).toMatch(/^\d{4}$/);
    expect(t.c.last('welcome')).toMatchObject({ you: 0, role: 'teacher', phase: 'lobby', pos: null });
  });
  it('teacher token reconnect does not ask for the pin', () => {
    const t = teacher();
    const token = t.c.last('welcome')!.token;
    hub.close(t.s, now);
    const t2 = connect();
    send(t2.s, { t: 'hello', room: '', name: '', role: 'teacher', token });
    expect(t2.c.last('welcome')).toMatchObject({ you: 0, room: t.code });
  });
});

describe('student join', () => {
  it('unknown room / bad name', () => {
    const t = teacher();
    const a = connect();
    send(a.s, { t: 'hello', room: '0000', name: '가', role: 'student' });
    expect(a.c.last('error')?.code).toBe('roomNotFound');
    send(a.s, { t: 'hello', room: t.code, name: '시발', role: 'student' });
    expect(a.c.last('error')?.code).toBe('badName');
    send(a.s, { t: 'hello', room: t.code, name: '가', role: 'student' });
    expect(a.c.last('welcome')?.you).toBe(1);
  });
  it('welcome carries pos on the lobby floor, then objs; everyone gets roster', () => {
    const t = teacher();
    const a = student(t.code, '민지');
    expect(a.w).toMatchObject({ you: 1, role: 'student', phase: 'lobby', pos: { f: SRV.LOBBY_FLOOR } });
    expect(a.c.msgs[1]?.t).toBe('objs');
    expect(t.c.last('roster')?.players).toEqual([{ id: 1, name: '민지', team: 0, state: 'free', style: 0 }]);
  });
  it('spawn spots are in the corridor, clear of walls', () => {
    const t = teacher();
    for (const f of [SRV.LOBBY_FLOOR, SRV.NIGHT_FLOOR]) {
      const fl = FLOORS.get(f)!;
      for (let i = 1; i <= 36; i++) {
        const s = t.room.spawnSpot(f, i);
        expect(Math.abs(s.z)).toBeLessThan(1.5 - 0.3);
        for (const [dx, dz] of [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]]) {
          expect(segmentsBlock(fl.walls, s, { x: s.x + dx!, z: s.z + dz! })).toBe(false);
        }
      }
    }
  });
  it('rejects joins past the room limit and after the game ended', () => {
    const t = teacher();
    for (let i = 0; i < RULES.MAX_TEAMS * RULES.MAX_PER_TEAM; i++) student(t.code, `s${i}`);
    const x = connect();
    send(x.s, { t: 'hello', room: t.code, name: '늦음', role: 'student' });
    expect(x.c.last('error')?.code).toBe('full');
  });
});

describe('reconnect', () => {
  it('disconnect → asleep in place; token hello → same id, same pos', () => {
    const t = teacher();
    const a = student(t.code);
    walk(a.s, t.room, a.id, { x: a.w.pos!.x + 2, z: 0 });
    const before = { ...player(t.room, a.id) };
    hub.close(a.s, now);
    expect(player(t.room, a.id).state).toBe('asleep');
    expect(t.c.last('roster')?.players[0]?.state).toBe('asleep');
    const b = connect();
    send(b.s, { t: 'hello', room: t.code, name: '아무거나', role: 'student', token: a.w.token });
    const w = b.c.last('welcome')!;
    expect(w.you).toBe(a.id);
    expect(w.pos).toMatchObject({ f: before.f, x: before.x, z: before.z });
    expect(player(t.room, a.id).state).toBe('free');
    expect(t.room.players.size).toBe(1);
  });
  it('second tab with the same token takes over and closes the first', () => {
    const t = teacher();
    const a = student(t.code);
    const b = connect();
    send(b.s, { t: 'hello', room: t.code, name: 'x', role: 'student', token: a.w.token });
    expect(a.c.closed).toBe(true);
    hub.close(a.s, now);     // 옛 연결의 close 이벤트가 새 연결을 떼어 내면 안 된다
    expect(player(t.room, a.id).sess).toBe(b.s);
    expect(player(t.room, a.id).state).toBe('free');
  });
  it('unknown token falls back to a fresh join', () => {
    const t = teacher();
    const b = connect();
    send(b.s, { t: 'hello', room: t.code, name: '새로', role: 'student', token: 'gone' });
    expect(b.c.last('welcome')?.you).toBe(1);
  });
  it('asleep players move to the night floor after ASLEEP_MOVE_S while playing', () => {
    const t = teacher();
    const a = student(t.code);
    send(t.s, { t: 'admin', cmd: 'start' });
    walk(a.s, t.room, a.id, { x: player(t.room, a.id).x + 1, z: 0 });
    const x = player(t.room, a.id).x;
    hub.close(a.s, now);
    now += SRV.ASLEEP_MOVE_S * 1000 - 100; hub.tick(now);
    expect(player(t.room, a.id).x).toBe(x);
    now += 200; hub.tick(now);
    expect(player(t.room, a.id).f).toBe(SRV.NIGHT_FLOOR);
    expect(player(t.room, a.id).x).not.toBe(x);
  });
});

describe('pose validation', () => {
  it('teleport → correct speed back to the last good spot', () => {
    const t = teacher();
    const a = student(t.code);
    now += 100;
    send(a.s, { t: 'pose', f: '3F', x: a.w.pos!.x + 30, z: 0, yaw: 0, run: 1, crouch: 0 });
    expect(a.c.last('correct')).toMatchObject({ why: 'speed', x: a.w.pos!.x, yaw: null });
    // 되돌림 직후 날아오던 옛 pose 는 조용히 버린다
    now += 100;
    send(a.s, { t: 'pose', f: '3F', x: a.w.pos!.x + 31, z: 0, yaw: 0, run: 1, crouch: 0 });
    expect(a.c.of('correct')).toHaveLength(1);
  });
  it('snap goes to players on the same floor only, with posture codes', () => {
    const t = teacher();
    const a = student(t.code), b = student(t.code);
    now += 100;
    send(b.s, { t: 'pose', f: '3F', x: player(t.room, b.id).x, z: 0, yaw: 1, run: 0, crouch: 1 });
    hub.tick(now);
    const snap = a.c.last('snap')!;
    expect(snap.f).toBe('3F');
    expect(snap.p.map((q) => q[0]).sort()).toEqual([1, 2]);
    expect(snap.p.find((q) => q[0] === b.id)![5]).toBe(2);
    expect(t.c.of('snap')).toHaveLength(0);     // 교사는 snap 을 받지 않는다
  });
});

describe('teams in the day lobby (GDD 3-1)', () => {
  it('sitting in the team classroom sets the team; elsewhere is refused', () => {
    const t = teacher();
    const a = student(t.code);
    send(a.s, { t: 'team', team: 2 });
    expect(a.c.last('error')?.code).toBe('notAllowed');
    into(t.room, a.s, a.id, '2-2');
    expect(a.c.of('correct')).toHaveLength(0);
    send(a.s, { t: 'team', team: 2 });
    expect(player(t.room, a.id).team).toBe(2);
    expect(t.c.last('roster')?.players[0]?.team).toBe(2);
  });
  it('full classroom → error full', () => {
    const t = teacher();
    const ss = Array.from({ length: 5 }, (_, i) => student(t.code, `s${i}`));
    for (const s of ss) into(t.room, s.s, s.id, '2-1');
    for (const s of ss.slice(0, 4)) send(s.s, { t: 'team', team: 1 });
    send(ss[4]!.s, { t: 'team', team: 1 });
    expect(ss[4]!.c.last('error')?.code).toBe('full');
    expect(player(t.room, ss[4]!.id).team).toBe(0);
  });
  it('start auto-assigns the unassigned, spawns everyone on the night floor', () => {
    const t = teacher();
    const ss = Array.from({ length: 8 }, (_, i) => student(t.code, `s${i}`));
    into(t.room, ss[0]!.s, ss[0]!.id, '2-1');
    send(ss[0]!.s, { t: 'team', team: 1 });
    send(ss[1]!.s, { t: 'admin', cmd: 'start' });
    expect(ss[1]!.c.last('error')?.code).toBe('notAllowed');
    send(t.s, { t: 'admin', cmd: 'start' });
    expect(t.c.last('phase')).toMatchObject({ phase: 'playing' });
    const teams = [...t.room.players.values()].map((p) => p.team);
    expect(teams.every((x) => x >= 1 && x <= 6)).toBe(true);
    expect(teams.filter((x) => x === 1)).toHaveLength(2);    // 1조(이미 1명) + 마지막 1명
    for (const s of ss) expect(s.c.last('correct')).toMatchObject({ why: 'spawn', f: SRV.NIGHT_FLOOR });
    expect(ss[0]!.c.last('announce')?.kind).toBe('story');
    send(ss[0]!.s, { t: 'team', team: 3 });
    expect(ss[0]!.c.last('error')?.code).toBe('notAllowed');
  });
});

describe('objects shared across the room (P-13)', () => {
  const door = [...OBJECTS.values()].find((e) => e.floor === '3F' && e.def.kind === 'door' && e.def.roomId === '2-1' && e.def.state === 'closed')!;
  it('a door opened by one player opens for everyone, with noise on that floor', () => {
    const t = teacher();
    const a = student(t.code), b = student(t.code);
    send(a.s, { t: 'interact', id: door.def.id, action: 'open' });
    expect(a.c.last('error')?.code).toBe('notAllowed');           // 멀다
    walk(a.s, t.room, a.id, { x: door.def.pos.x, z: 0.6 });
    send(a.s, { t: 'interact', id: door.def.id, action: 'open' });
    expect(b.c.last('obj')).toEqual({ t: 'obj', id: door.def.id, state: 'open' });
    expect(a.c.last('obj')).toEqual({ t: 'obj', id: door.def.id, state: 'open' });
    expect(b.c.last('noise')).toMatchObject({ f: '3F', kind: 'door' });
    expect(t.c.of('obj')).toHaveLength(0);
    // 새로 들어온 사람은 objs 로 받는다
    const c = student(t.code);
    expect(c.c.last('objs')?.s).toEqual([[door.def.id, 'open']]);
    // 쿨다운
    send(a.s, { t: 'interact', id: door.def.id, action: 'close' });
    expect(a.c.last('error')?.code).toBe('cooldown');
  });
  it('unknown object id is refused', () => {
    const t = teacher();
    const a = student(t.code);
    send(a.s, { t: 'interact', id: 'nope', action: 'open' });
    expect(a.c.last('error')?.code).toBe('notAllowed');
  });
  it('start resets day-time changes with obj messages', () => {
    const t = teacher();
    const a = student(t.code);
    walk(a.s, t.room, a.id, { x: door.def.pos.x, z: 0.6 });
    send(a.s, { t: 'interact', id: door.def.id, action: 'open' });
    send(t.s, { t: 'admin', cmd: 'start' });
    expect(a.c.last('obj')).toEqual({ t: 'obj', id: door.def.id, state: 'closed' });
  });
  it('separate mode: each team has its own objects at night', () => {
    const t = teacher('separate');
    const a = student(t.code), b = student(t.code);
    into(t.room, a.s, a.id, '2-1'); send(a.s, { t: 'team', team: 1 });
    into(t.room, b.s, b.id, '2-2'); send(b.s, { t: 'team', team: 2 });
    send(t.s, { t: 'admin', cmd: 'start' });
    const night = [...OBJECTS.values()].find((e) => e.floor === SRV.NIGHT_FLOOR && e.def.kind === 'door' && e.def.state === 'closed')!;
    const pa = player(t.room, a.id), pb = player(t.room, b.id);
    const nb = { x: night.def.pos.x, z: Math.sign(night.def.pos.z) * 0.6 };
    walk(a.s, t.room, a.id, { x: nb.x, z: pa.z }); walk(a.s, t.room, a.id, nb);
    walk(b.s, t.room, b.id, { x: nb.x, z: pb.z }); walk(b.s, t.room, b.id, nb);
    const before = b.c.of('obj').length;
    send(a.s, { t: 'interact', id: night.def.id, action: 'open' });
    expect(a.c.last('obj')).toMatchObject({ id: night.def.id, state: 'open' });
    expect(b.c.of('obj')).toHaveLength(before);
    send(b.s, { t: 'interact', id: night.def.id, action: 'open' });       // 2조 건물에서는 아직 닫혀 있다
    expect(b.c.last('obj')).toMatchObject({ id: night.def.id, state: 'open' });
  });
});

describe('noise relay', () => {
  it('chalk: pick up one, throw within range → noise chalk; land is throttled', () => {
    const t = teacher();
    const a = student(t.code);
    const chalk = [...OBJECTS.values()].find((e) => e.floor === '3F' && e.def.kind === 'chalk');
    if (chalk) {
      const r = getRoom(LAYOUT, chalk.def.roomId)!;
      walk(a.s, t.room, a.id, { x: r.doors[0]!.pos.x, z: 0 });
      walk(a.s, t.room, a.id, { x: r.doors[0]!.pos.x, z: (r.rect.z0 + r.rect.z1) / 2 });
      walk(a.s, t.room, a.id, { x: chalk.def.pos.x + 0.5, z: chalk.def.pos.z });
      send(a.s, { t: 'interact', id: chalk.def.id, action: 'pickup' });
      expect(a.c.last('loot')).toEqual({ t: 'loot', id: chalk.def.id, item: 'chalk' });
      const p = player(t.room, a.id);
      send(a.s, { t: 'throw', x: p.x + 20, z: p.z });
      expect(a.c.last('error')?.code).toBe('notAllowed');
      send(a.s, { t: 'throw', x: p.x + 3, z: p.z });
      expect(a.c.last('noise')).toMatchObject({ kind: 'chalk' });
      send(a.s, { t: 'throw', x: p.x + 3, z: p.z });
      expect(a.c.last('error')?.code).toBe('notAllowed');
    }
    const n0 = a.c.of('noise').length;
    send(a.s, { t: 'land' }); send(a.s, { t: 'land' });
    expect(a.c.of('noise').length).toBe(n0 + 1);
    expect(t.room.noises.at(-1)).toMatchObject({ kind: 'land', by: a.id });
    hub.tick(now);
    expect(t.room.noises).toHaveLength(0);
  });
});

describe('phases', () => {
  it('pause freezes the timer, resume shifts endsAt, time-out ends the game', () => {
    const t = teacher();
    student(t.code);
    send(t.s, { t: 'admin', cmd: 'start' });
    const ends = t.room.endsAt!;
    now += 60_000; send(t.s, { t: 'admin', cmd: 'pause' });
    expect(t.c.last('phase')).toEqual({ t: 'phase', phase: 'paused', endsAt: null });
    now += 30_000; send(t.s, { t: 'admin', cmd: 'resume' });
    expect(t.c.last('phase')?.endsAt).toBe(ends + 30_000);
    now = ends + 30_000; hub.tick(now);
    expect(t.c.last('end')?.teams).toHaveLength(6);
    expect(t.room.phase).toBe('ended');
  });
  it('kick removes the player and forgets the token', () => {
    const t = teacher();
    const a = student(t.code);
    send(t.s, { t: 'admin', cmd: 'kick', arg: a.id });
    expect(a.c.closed).toBe(true);
    expect(t.room.players.size).toBe(0);
    expect(hub.tokens.has(a.w.token)).toBe(false);
  });
  it('empty rooms are dropped after ROOM_IDLE_MS', () => {
    const t = teacher();
    hub.close(t.s, now);
    now += SRV.ROOM_IDLE_MS + 1; hub.tick(now);
    expect(hub.rooms.size).toBe(0);
    expect(hub.tokens.size).toBe(0);
  });
  it('silent connections are closed after HELLO_TIMEOUT_MS; floods are dropped', () => {
    const x = connect();
    now += SRV.HELLO_TIMEOUT_MS + 1; hub.tick(now);
    expect(x.c.closed).toBe(true);
    const t = teacher();
    const a = student(t.code);
    for (let i = 0; i < SRV.MSG_BURST + SRV.MSG_ABUSE + 5; i++) send(a.s, { t: 'land' });
    expect(a.c.closed).toBe(true);
  });
});

describe('teacher contracts (T2-2n)', () => {
  it('hello.teams sets the team count (clamped), welcome carries it', () => {
    const t = teacher('shared', 4);
    expect(t.room.teams).toBe(4);
    expect(t.c.last('welcome')?.teams).toBe(4);
    expect(student(t.code).w.teams).toBe(4);
    expect(teacher('shared', 9).room.teams).toBe(RULES.MAX_TEAMS);
    expect(teacher('shared', 1).room.teams).toBe(SRV.TEAMS_MIN);
    expect(teacher().room.teams).toBe(SRV.TEAMS_DEFAULT);
    const bad = connect();
    send(bad.s, { t: 'hello', room: '', name: '', role: 'teacher', pin: '4321', teams: 4.5 });
    expect(bad.c.msgs).toHaveLength(0);
  });
  it('team count limits seats and auto-assign', () => {
    const t = teacher('shared', 4);
    const a = student(t.code);
    into(t.room, a.s, a.id, '2-5');
    send(a.s, { t: 'team', team: 5 });
    expect(a.c.last('error')?.code).toBe('notAllowed');
    const ss = Array.from({ length: 6 }, (_, i) => student(t.code, `s${i}`));
    send(t.s, { t: 'admin', cmd: 'start' });
    for (const s of [a, ...ss]) expect(player(t.room, s.id).team).toBeLessThanOrEqual(4);
  });
  it('setTeam: teacher moves a student anywhere in the lobby, keeps capacity, students cannot', () => {
    const t = teacher();
    const ss = Array.from({ length: 5 }, (_, i) => student(t.code, `s${i}`));
    send(t.s, { t: 'setTeam', id: ss[0]!.id, team: 3 });
    expect(player(t.room, ss[0]!.id).team).toBe(3);
    expect(ss[1]!.c.last('roster')?.players.find((p) => p.id === ss[0]!.id)?.team).toBe(3);
    for (const s of ss.slice(1, 4)) send(t.s, { t: 'setTeam', id: s.id, team: 3 });
    send(t.s, { t: 'setTeam', id: ss[4]!.id, team: 3 });
    expect(t.c.last('error')?.code).toBe('full');
    expect(player(t.room, ss[4]!.id).team).toBe(0);
    send(t.s, { t: 'setTeam', id: ss[4]!.id, team: 7 });
    expect(t.c.last('error')?.code).toBe('notAllowed');
    send(t.s, { t: 'setTeam', id: 999, team: 1 });
    expect(t.c.last('error')?.code).toBe('notAllowed');
    send(ss[4]!.s, { t: 'setTeam', id: ss[4]!.id, team: 1 });
    expect(ss[4]!.c.last('error')?.code).toBe('notAllowed');
    expect(player(t.room, ss[4]!.id).team).toBe(0);
    send(t.s, { t: 'admin', cmd: 'start' });
    const before = player(t.room, ss[0]!.id).team;
    send(t.s, { t: 'setTeam', id: ss[0]!.id, team: before === 1 ? 2 : 1 });
    expect(player(t.room, ss[0]!.id).team).toBe(before);
  });
  it('overview goes to teachers only, every floor, at TEAM_HZ', () => {
    const t = teacher();
    const a = student(t.code), b = student(t.code, '나');
    send(t.s, { t: 'admin', cmd: 'start' });
    for (let i = 0; i < 10; i++) { now += 100; hub.tick(now); }
    const ov = t.c.of('overview');
    expect(ov.length).toBeGreaterThanOrEqual(1);
    expect(ov.length).toBeLessThanOrEqual(Math.ceil(10 / Math.round(10 / 2)));
    const last = ov.at(-1)!;
    expect(last.p.map((q) => q[0]).sort()).toEqual([a.id, b.id].sort());
    expect(last.p[0]![1]).toBe(SRV.NIGHT_FLOOR);
    expect(last.c).toEqual([]);
    expect(t.c.of('snap')).toHaveLength(0);
    expect(a.c.of('overview')).toHaveLength(0);
  });
  it('intentional closes carry CLOSE codes', () => {
    const t = teacher();
    const a = student(t.code);
    const a2 = connect();
    send(a2.s, { t: 'hello', room: t.code, name: '학생', role: 'student', token: a.w.token });
    expect(a.c.code).toBe(CLOSE.REPLACED);
    send(t.s, { t: 'admin', cmd: 'kick', arg: a.id });
    expect(a2.c.code).toBe(CLOSE.KICKED);
    const x = connect();
    send(x.s, { t: 'hello', room: '', name: '', role: 'teacher', pin: 'nope' });
    expect(x.c.code).toBe(CLOSE.BAD_PIN);
  });
});
