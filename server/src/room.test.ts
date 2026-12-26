import { beforeEach, describe, expect, it } from 'vitest';
import { CHASER, DIFFICULTY, RULES, SCORE, STORY, STYLE } from '@sehwa/shared/constants';
import { LIST } from '@sehwa/shared/story';
import { STYLE_BIT } from '@sehwa/shared/protocol';
import { FLOOR_INDEX, getRoom, hallTour, roomCenter, segmentsBlock, stairGeom } from '@sehwa/shared/layout';
import { CHASER_STATE, CLOSE, type S2C } from '@sehwa/shared/protocol';
import type { FloorId, Vec2 } from '@sehwa/shared/types';
import { createChaser } from './chaser';
import { FLOORS, LAYOUT, LINES, OBJECTS, PUZZLES, QUIZ } from './data';
import { startClue } from './variant';
import { pickQuiz, pickVariant } from './puzzles';
import { keyLineOrder, memoSkeleton, memoView } from '@sehwa/shared/memo';
import { Hub } from './hub';
import { BUILDING } from './data';
import { HOLD, HOLD_SEATS, SEAT_YAW, doorSpot, releaseSpot, seatSpot, seatYaw, type Player, type Room, type Session } from './room';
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

/** 서버에는 지금 수업이 하나뿐(T3-17) — 방을 따로 여러 개 만들어 보려면 Hub 를 새로 */
function freshHub() { hub = new Hub({ teacherPin: '4321', newToken: () => `tok${++tok}` }); }
function connect() { const c = new FakeConn(); const s = hub.open(c, now); return { c, s }; }
function hubSess(room: Room, id: number) { return room.players.get(id)!.sess!; }
function send(s: Session, m: object) { hub.message(s, JSON.stringify(m), now); }
function teacher(mode?: 'shared' | 'separate', teams?: number) {
  const t = connect();
  send(t.s, { t: 'hello', room: '', name: '', role: 'teacher', pin: '4321', mode, teams });
  const w = t.c.last('welcome')!;
  return { ...t, code: w.room, room: hub.rooms.get(w.room)! };
}
/** 별명을 안 주면 학생1·학생2… — 같은 별명은 같은 자리(T5-9)라 서로 다른 학생은 다른 별명 */
let nameNo = 0;
function student(code: string, name?: string) {
  const st = connect();
  send(st.s, { t: 'hello', room: code, name: name ?? `학생${++nameNo}`, role: 'student' });
  const w = st.c.last('welcome')!;
  return { ...st, id: w?.you, w };
}
function player(room: Room, id: number) { return room.players.get(id)!; }
/** 퍼즐 보상 아이템은 조 공동(T4-0 ⑧): 그 학생 조에 넣는다 */
function giveItem(room: Room, id: number, item: string) { room.prog(player(room, id).team).items.push(item); }
/** 교사 '시작' → 낮 한 컷(RULES.INTRO_S, T3-20)을 지나 밤 시계 0초까지 */
function begin(ts: Session) { send(ts, { t: 'admin', cmd: 'start' }); now += RULES.INTRO_S * 1000; hub.tick(now); }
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
  it('room code is ignored (T3-17) / bad name', () => {
    const t = teacher();
    const a = connect();
    send(a.s, { t: 'hello', room: t.code, name: '시발', role: 'student' });
    expect(a.c.last('error')?.code).toBe('badName');
    send(a.s, { t: 'hello', room: '0000', name: '가', role: 'student' });
    expect(a.c.last('welcome')).toMatchObject({ you: 1, room: t.code });
  });
  it('welcome carries pos on the lobby floor, then objs; everyone gets roster on the next tick', () => {
    const t = teacher();
    const a = student(t.code, '민지');
    expect(a.w).toMatchObject({ you: 1, role: 'student', phase: 'lobby', pos: { f: SRV.LOBBY_FLOOR } });
    expect(a.c.msgs[1]?.t).toBe('objs');
    expect(t.c.last('roster')).toBeUndefined();   // 재접속 폭주 때 한 턴에 몰리지 않게 다음 틱에(T2-5a ①)
    now += 100; hub.tick(now);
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
    for (let i = 0; i < RULES.MAX_PLAYERS; i++) student(t.code, `s${i}`);
    const x = connect();
    send(x.s, { t: 'hello', room: t.code, name: '늦음', role: 'student' });
    expect(x.c.last('error')?.code).toBe('full');
  });
});

describe('reconnect', () => {
  it('disconnect → asleep in place; token hello → same id, same pos', () => {
    const { t, ss: [s0] } = started(1);
    const a = { ...s0!, w: s0!.c.last('welcome')! };
    walk(a.s, t.room, a.id, { x: player(t.room, a.id).x + 2, z: 0 });
    const before = { ...player(t.room, a.id) };
    hub.close(a.s, now);
    expect(player(t.room, a.id).state).toBe('asleep');
    now += 100; hub.tick(now);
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
  it('asleep players move back to their start seat after ASLEEP_MOVE_S while playing', () => {
    const { t, ss: [a] } = started(1);
    const x = player(t.room, a!.id).x;
    hub.close(a!.s, now);
    now += SRV.ASLEEP_MOVE_S * 1000 - 100; hub.tick(now);
    expect(player(t.room, a!.id).x).toBe(x);
    now += 200; hub.tick(now);
    expect(player(t.room, a!.id)).toMatchObject(seatSpot(1, 0)!);
  });
});

describe('same nickname = same seat (T5-9, GDD 3-2 P-28)', () => {
  it('caught at night, tab closed → new tab without token, same nickname → same id·team·desk·style·caught·pos, no late, one roster line', () => {
    const { t, ss: [a] } = started(2);
    const pa = player(t.room, a!.id);
    pa.style = 3; pa.spares = 2;   // 틴트 봐주기(T5-34)를 다 써서 교무실로
    chaserAt(t.room, a!.id); ticks(1);
    expect(pa.state).toBe('caught');
    const before = { team: pa.team, desk: pa.desk, style: pa.style, f: pa.f, x: pa.x, z: pa.z, token: pa.token };
    hub.close(a!.s, now);
    chaserAway(t.room); ticks(2);
    const c = connect();
    send(c.s, { t: 'hello', name: 'S0', role: 'student' });              // 대소문자는 같은 별명
    const w = c.c.last('welcome')!;
    expect(w).toMatchObject({ you: a!.id, token: before.token, phase: 'playing', pos: { f: before.f, x: before.x, z: before.z } });
    expect(w.late).toBeUndefined();                                       // 돌아올 때 연출 없음
    expect(t.room.players.size).toBe(2);
    expect(pa).toMatchObject({ team: before.team, desk: before.desk, style: before.style, state: 'caught' });
    expect(pa.sess).toBe(c.s);
    expect(c.c.last('caught')).toMatchObject({ id: a!.id });
    ticks(1);
    expect(t.c.last('roster')!.players.filter((q) => q.name === 's0')).toHaveLength(1);
  });
  it('free and asleep → same nickname wakes the same seat; exit-majority members stay 2 (no ghost seat)', () => {
    const { t, ss: [, b] } = started(2);
    const pb = player(t.room, b!.id);
    hub.close(b!.s, now);
    expect(pb.state).toBe('asleep');
    const c = connect();
    send(c.s, { t: 'hello', name: 's1', role: 'student' });
    expect(c.c.last('welcome')?.you).toBe(b!.id);
    expect(pb.state).toBe('free');
    expect([...t.room.players.values()].filter((q) => q.team === 1 && q.state !== 'asleep')).toHaveLength(2);
  });
  it('the nickname is in use by a connected tab → badName, no new seat, the first tab is not touched (NFC/NFD alike)', () => {
    const t = teacher();
    const a = student(t.code, '영희');
    for (const name of ['영희', '영희'.normalize('NFD')]) {
      const x = connect();
      send(x.s, { t: 'hello', name, role: 'student' });
      expect(x.c.last('error')?.code).toBe('badName');
      expect(x.c.of('welcome')).toHaveLength(0);
    }
    expect(a.c.closed).toBe(false);
    expect(t.room.players.size).toBe(1);
    expect(player(t.room, a.id).sess).toBe(a.s);
  });
  it('lobby: closed tab comes back with the same nickname → same seat and chosen team', () => {
    const t = teacher();
    const a = student(t.code, '민지');
    send(a.s, { t: 'team', team: 3 });
    hub.close(a.s, now);
    const b = student(t.code, '민지');
    expect(b.id).toBe(a.id);
    expect(player(t.room, a.id).team).toBe(3);
    expect(t.room.players.size).toBe(1);
  });
  it('a student who stays disconnected keeps one line in the roster at the end (B6)', () => {
    const { t, ss: [a] } = started(2);
    hub.close(a!.s, now);
    send(t.s, { t: 'admin', cmd: 'end' });
    ticks(2);
    expect(t.c.last('roster')!.players.map((q) => q.name).sort()).toEqual(['s0', 's1']);
  });
});

describe('pose validation', () => {
  it('teleport → correct speed back to the last good spot', () => {
    const { ss: [a] } = started(1);
    const p0 = { ...a!.c.last('correct')! };
    walk(a!.s, hub.current!, a!.id, { x: p0.x + 0.2, z: p0.z });   // 자리 맞춤(anchor) 풀기
    const at = { x: player(hub.current!, a!.id).x, z: player(hub.current!, a!.id).z };
    const n = a!.c.of('correct').length;
    now += SRV.CORRECT_GRACE_MS;
    send(a!.s, { t: 'pose', f: SRV.NIGHT_FLOOR, x: at.x + 30, z: at.z, yaw: 0, run: 1, crouch: 0 });
    expect(a!.c.last('correct')).toMatchObject({ why: 'speed', x: at.x, yaw: null });
    // 되돌림 직후 날아오던 옛 pose 는 조용히 버린다
    now += 100;
    send(a!.s, { t: 'pose', f: SRV.NIGHT_FLOOR, x: at.x + 31, z: at.z, yaw: 0, run: 1, crouch: 0 });
    expect(a!.c.of('correct')).toHaveLength(n + 1);
  });
  it('snap goes to players on the same floor only, with posture codes', () => {
    const { t, ss: [a, b] } = started(2);
    now += 100;
    send(b!.s, { t: 'pose', f: SRV.NIGHT_FLOOR, x: player(t.room, b!.id).x, z: player(t.room, b!.id).z, yaw: 1, run: 0, crouch: 1 });
    hub.tick(now);
    const snap = a!.c.last('snap')!;
    expect(snap.f).toBe(SRV.NIGHT_FLOOR);
    expect(snap.p.map((q) => q[0]).sort()).toEqual([1, 2]);
    expect(snap.p.find((q) => q[0] === b!.id)![5]).toBe(2);
    expect(t.c.of('snap')).toHaveLength(0);     // 교사는 snap 을 받지 않는다
  });
});

describe('team cards in the waiting screen (GDD 3-1, T3-20)', () => {
  it('a card sets the team from anywhere; another card moves; out-of-range is refused', () => {
    const t = teacher();
    const a = student(t.code);
    send(a.s, { t: 'team', team: 2 });
    expect(player(t.room, a.id).team).toBe(2);
    expect(t.c.last('roster')?.players[0]?.team).toBe(2);
    send(a.s, { t: 'team', team: 5 });
    expect(player(t.room, a.id).team).toBe(5);
    send(a.s, { t: 'team', team: 7 });
    expect(a.c.last('error')?.code).toBe('notAllowed');
    expect(player(t.room, a.id).team).toBe(5);
  });
  it('full card → error full (capacity = RULES.MAX_PER_TEAM, T5-105)', () => {
    const t = teacher();
    const ss = Array.from({ length: 7 }, (_, i) => student(t.code, `s${i}`));
    for (const s of ss.slice(0, 6)) send(s.s, { t: 'team', team: 1 });
    send(ss[6]!.s, { t: 'team', team: 1 });
    expect(ss[6]!.c.last('error')?.code).toBe('full');
    expect(player(t.room, ss[6]!.id).team).toBe(0);
  });
  it('start puts the unassigned into the open rooms (fewest first), opening more so that nobody sits six to a room; team is fixed afterwards', () => {
    const t = teacher();
    const ss = Array.from({ length: 8 }, (_, i) => student(t.code, `s${i}`));
    send(ss[0]!.s, { t: 'team', team: 1 });
    send(ss[1]!.s, { t: 'admin', cmd: 'start' });
    expect(ss[1]!.c.last('error')?.code).toBe('notAllowed');
    send(t.s, { t: 'admin', cmd: 'start' });
    expect(t.c.last('phase')).toMatchObject({ phase: 'intro', endsAt: null });
    const teams = [...t.room.players.values()].map((p) => p.team);
    expect(teams.every((x) => x >= 1 && x <= 6)).toBe(true);
    expect(teams.filter((x) => x === 1)).toHaveLength(4); expect(teams.filter((x) => x === 2)).toHaveLength(4);    // 8명 = 방 둘에 넷씩
    for (const s of ss) expect(s.c.last('correct')).toMatchObject({ why: 'spawn', f: SRV.NIGHT_FLOOR });
    send(ss[0]!.s, { t: 'team', team: 3 });
    expect(ss[0]!.c.last('error')?.code).toBe('notAllowed');
  });
});

describe('students make the rooms (T5-105)', () => {
  const setup = (c: { last(t: 'setup'): Extract<S2C, { t: 'setup' }> | undefined }) => c.last('setup')!;
  it('makeTeam: name and difficulty, the maker leads and is inside; the pressed place if it is free; an empty room closes; the lead passes on', () => {
    const t = teacher('separate'), a = student(t.code, 'a'), b = student(t.code, 'b'), c = student(t.code, 'c');
    expect(a.w.rooms).toEqual([]);
    send(a.s, { t: 'makeTeam', name: ' 별똥별 ', level: 'normal', team: 3 });
    expect(player(t.room, a.id).team).toBe(3);
    expect(setup(t.c).rooms).toEqual([{ team: 3, name: '별똥별', level: 'normal', head: a.id }]);
    send(c.s, { t: 'makeTeam', name: '별똥별', level: 'easy' }); expect(c.c.last('error')?.code).toBe('nameTaken');
    send(c.s, { t: 'makeTeam', name: '3조', level: 'easy' }); expect(c.c.last('error')?.code).toBe('nameTaken');
    send(c.s, { t: 'makeTeam', name: '아주아주아주긴이름이에요', level: 'easy' }); expect(c.c.last('error')?.code).toBe('badTeamName');
    send(c.s, { t: 'makeTeam', name: '', level: 'gentle', team: 3 });                 // 누른 자리가 찼다 → 가장 앞의 빈 자리
    expect(player(t.room, c.id).team).toBe(1);
    send(b.s, { t: 'team', team: 3 });
    send(b.s, { t: 'editTeam', team: 3, name: '달' }); expect(b.c.last('error')?.code).toBe('notAllowed');   // 방장만
    send(a.s, { t: 'editTeam', team: 3, name: '달', level: 'hard' });
    expect(setup(b.c).rooms).toContainEqual({ team: 3, name: '달', level: 'hard', head: a.id });
    send(a.s, { t: 'team', team: 1 });                                                // 방장이 나갔다
    expect(setup(b.c).rooms).toContainEqual({ team: 3, name: '달', level: 'hard', head: b.id });
    send(b.s, { t: 'makeTeam', name: '해', level: 'easy', team: 5 });                 // 혼자 있던 방은 닫힌다
    expect(setup(b.c).rooms!.map((r) => r.team)).toEqual([1, 5]);
    hub.close(b.s, now); now += SRV.HEAD_AWAY_MS + 2000;                              // 혼자면 넘길 사람이 없다
    ticks(20); expect(setup(a.c).rooms!.find((r) => r.team === 5)!.head).toBe(b.id);
  });
  it('the teacher opens rooms ahead (they stay when empty), renames any, and at most `teams` rooms exist', () => {
    const t = teacher('separate', 4), a = student(t.code, 'a');
    send(t.s, { t: 'admin', cmd: 'rooms' });
    expect(setup(a.c).rooms!.map((r) => r.team)).toEqual([1, 2, 3, 4]);
    send(a.s, { t: 'makeTeam', name: '별', level: 'easy' }); expect(a.c.last('error')?.code).toBe('full');
    send(a.s, { t: 'team', team: 2 }); send(a.s, { t: 'team', team: 1 });
    expect(setup(a.c).rooms).toHaveLength(4); expect(setup(a.c).rooms![0]!.head).toBe(a.id);
    send(t.s, { t: 'editTeam', team: 4, name: '넷째' }); expect(setup(a.c).rooms![3]).toMatchObject({ name: '넷째', head: 0 });
    send(t.s, { t: 'admin', cmd: 'difficulty', arg: 'gentle' }); expect(setup(a.c).rooms!.every((r) => r.level === 'gentle')).toBe(true);
  });
  it('each team plays against a chaser of its own difficulty; the teacher eases one in the night; stars count the easiest it was', () => {
    const t = teacher('separate'), a = student(t.code, 'a'), b = student(t.code, 'b');
    send(a.s, { t: 'makeTeam', name: '별', level: 'hard' }); send(b.s, { t: 'makeTeam', name: '달', level: 'hard' });
    begin(t.s);
    expect(t.room.chasers.get(1)!.tune).toEqual(DIFFICULTY.hard);
    send(b.s, { t: 'editTeam', team: 2, level: 'gentle' }); expect(b.c.last('error')?.code).toBe('notAllowed');   // 시작한 뒤에는 학생이 못 바꾼다
    send(t.s, { t: 'editTeam', team: 2, level: 'easy' });
    expect(t.room.chasers.get(2)!.tune).toEqual(DIFFICULTY.easy); expect(t.room.chasers.get(1)!.tune).toEqual(DIFFICULTY.hard);
    expect(setup(b.c).rooms).toContainEqual({ team: 2, name: '달', level: 'easy', head: b.id });
    send(t.s, { t: 'editTeam', team: 2, level: 'hard' });
    chaserAway(t.room, 1); chaserAway(t.room, 2);
    const e = roomCenter(getRoom(LAYOUT, '1f-door-main')!);
    for (const x of [a, b]) { t.room.prog(player(t.room, x.id).team).keys.push('A', 'B', 'C'); t.room.place(player(t.room, x.id), { f: '1F', x: e.x, z: e.z, yaw: 0 }, 'spawn', now); send(x.s, { t: 'useExit' }); }
    expect(t.room.statusOf(1)).toMatchObject({ escapedRank: 1, stars: 2 }); expect(t.room.statusOf(2).stars).toBeUndefined();
    expect(t.c.of('announce').filter((m) => m.kind === 'escape')[0]!.text).toBe('별 조가 중앙현관을 열었다!');
  });
  it('names (review): any N조 is taken, my own room does not block its name when I start over, "$" and a name ending in 조 read right', () => {
    const t = teacher('separate', 10), a = student(t.code, 'a');
    send(a.s, { t: 'makeTeam', name: '10조', level: 'easy', team: 3 }); expect(a.c.last('error')?.code).toBe('nameTaken');
    send(a.s, { t: 'makeTeam', name: '별', level: 'easy', team: 3 }); send(a.s, { t: 'makeTeam', name: '별', level: 'hard', team: 5 });
    expect(setup(a.c).rooms).toEqual([{ team: 5, name: '별', level: 'hard', head: a.id }]);
    const say = (name: string) => { t.room.teamRooms.get(5)!.name = name; (t.room as unknown as { escape(n: number, at: number): void }).escape(5, now); return t.c.of('announce').filter((m) => m.kind === 'escape').at(-1)!.text; };
    expect(say('$&$$')).toBe('$&$$ 조가 중앙현관을 열었다!'); expect(say('번개조')).toBe('번개조가 중앙현관을 열었다!');
  });
  it('fewer rooms (review): a room with students keeps its name and level in a free place; not fewer than the rooms in use', () => {
    const t = teacher('separate', 6), a = student(t.code, 'a'), b = student(t.code, 'b');
    send(t.s, { t: 'admin', cmd: 'rooms' });
    send(a.s, { t: 'team', team: 6 }); send(b.s, { t: 'team', team: 2 }); send(t.s, { t: 'editTeam', team: 6, name: '별', level: 'hard' });
    send(t.s, { t: 'admin', cmd: 'teams', arg: 2 });
    expect(player(t.room, a.id).team).toBe(1); expect(player(t.room, b.id).team).toBe(2);
    expect(setup(a.c)).toMatchObject({ teams: 2, rooms: [{ team: 1, name: '별', level: 'hard', head: a.id }, { team: 2, name: '' }] });
    send(t.s, { t: 'admin', cmd: 'teams', arg: 1 }); expect(t.c.last('error')?.code).toBe('roomsInUse'); expect(t.room.teams).toBe(2);
  });
  it('nobody is left alone (review): one late student takes a sixth seat instead of a room of their own; a class that chose nothing is spread out', () => {
    const count = (sizes: number[], none: number) => {
      freshHub(); const t = teacher('separate', 10);
      sizes.forEach((n, i) => { for (let k = 0; k < n; k++) send(student(t.code, `s${i}${k}`).s, { t: 'team', team: i + 1 }); });
      for (let k = 0; k < none; k++) student(t.code, `n${k}`);
      begin(t.s);
      const c = Array(10).fill(0) as number[]; for (const p of t.room.players.values()) c[p.team - 1]!++;
      return c.filter(Boolean);
    };
    expect(count([6, 6, 6, 6, 5], 1)).toEqual([6, 6, 6, 6, 6]);
    expect(count([6, 6, 6, 6, 6], 1)).toEqual([6, 6, 6, 6, 6, 1]);                        // 자리가 정말 없으면 연다
    expect(count([], 27)).toEqual([5, 5, 5, 4, 4, 4]); expect(count([], 2)).toEqual([2]);
    expect(count([4], 6)).toEqual([5, 5]);
  });
  it('stars count the night only: a difficulty raised during the day cut is the difficulty (review)', () => {
    const t = teacher('separate'), a = student(t.code, 'a');
    send(a.s, { t: 'makeTeam', name: '별', level: 'easy' });
    send(t.s, { t: 'admin', cmd: 'start' }); send(t.s, { t: 'editTeam', team: 1, level: 'hard' }); expect(t.room.teamRooms.get(1)!.low).toBe('easy');
    now += RULES.INTRO_S * 1000 + 200; ticks(2);
    expect(t.room.phase).toBe('playing'); expect(t.room.teamRooms.get(1)!.low).toBe('hard');
  });
});

describe('objects shared across the room (P-13)', () => {
  const door = [...OBJECTS.values()].find((e) => e.floor === SRV.NIGHT_FLOOR && e.def.kind === 'door' && e.def.roomId === '3-1' && e.def.state === 'closed')!;
  const nearDoor = (room: Room, id: number) => {
    const p = player(room, id), nb = { x: door.def.pos.x, z: Math.sign(door.def.pos.z) * 0.6 };
    walk(hubSess(room, id), room, id, { x: nb.x, z: p.z }); walk(hubSess(room, id), room, id, nb);
  };
  it('a door opened by one player opens for everyone, with noise on that floor', () => {
    const { t, ss: [a, b] } = started(2);
    send(a!.s, { t: 'interact', id: door.def.id, action: 'open' });
    expect(a!.c.last('error')?.code).toBe('notAllowed');           // 멀다
    nearDoor(t.room, a!.id);
    send(a!.s, { t: 'interact', id: door.def.id, action: 'open' });
    expect(b!.c.last('obj')).toEqual({ t: 'obj', id: door.def.id, state: 'open' });
    expect(a!.c.last('obj')).toEqual({ t: 'obj', id: door.def.id, state: 'open' });
    expect(b!.c.last('noise')).toMatchObject({ f: SRV.NIGHT_FLOOR, kind: 'door' });
    expect(t.c.of('obj')).toHaveLength(0);
    // 새로 들어온 사람은 objs 로 받는다
    const c = student(t.code);
    expect(c.c.last('objs')?.s).toEqual([[door.def.id, 'open']]);
    // 쿨다운
    send(a!.s, { t: 'interact', id: door.def.id, action: 'close' });
    expect(a!.c.last('error')?.code).toBe('cooldown');
  });
  it('unknown object id is refused', () => {
    const { ss: [a] } = started(1);
    send(a!.s, { t: 'interact', id: 'nope', action: 'open' });
    expect(a!.c.last('error')?.code).toBe('notAllowed');
  });
  it('waiting screen and day cut: object input is silently dropped (T3-20)', () => {
    const t = teacher();
    const a = student(t.code);
    send(a.s, { t: 'interact', id: door.def.id, action: 'open' });
    send(t.s, { t: 'admin', cmd: 'start' });
    t.room.place(player(t.room, a.id), { f: door.floor, x: door.def.pos.x, z: Math.sign(door.def.pos.z) * 0.6, yaw: 0 }, 'spawn', now);
    send(a.s, { t: 'interact', id: door.def.id, action: 'open' });
    expect(a.c.of('obj')).toHaveLength(0);
    expect(a.c.of('error')).toHaveLength(0);
  });
  it('separate mode: each team has its own objects at night', () => {
    const t = teacher('separate');
    const a = student(t.code), b = student(t.code);
    send(a.s, { t: 'team', team: 1 });
    send(b.s, { t: 'team', team: 2 });
    begin(t.s);
    for (const q of [a, b]) t.room.place(player(t.room, q.id), t.room.spawnSpot(SRV.NIGHT_FLOOR, q.id), 'spawn', now);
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
  it('chalk: pick up one, throw within range → noise chalk; an old client\'s land is ignored (T5-54)', () => {
    const { t, ss: [a0] } = started(1);
    const a = a0!;
    const chalk = [...OBJECTS.values()].find((e) => e.floor === SRV.NIGHT_FLOOR && e.def.kind === 'chalk');
    if (chalk) {
      const r = getRoom(LAYOUT, chalk.def.roomId)!;
      walk(a.s, t.room, a.id, { x: r.doors[0]!.pos.x, z: player(t.room, a.id).z });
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
    const n0 = a.c.of('noise').length, e0 = a.c.of('error').length;
    send(a.s, { t: 'land' }); send(a.s, { t: 'land' });
    expect(a.c.of('noise').length).toBe(n0);
    expect(a.c.of('error').length).toBe(e0);
    hub.tick(now);
    expect(t.room.noises).toHaveLength(0);
  });
});

describe('phases', () => {
  it('pause freezes the timer, resume shifts endsAt, time-out ends the game', () => {
    const t = teacher();
    student(t.code);
    begin(t.s);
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
    expect(teacher('shared', 99).room.teams).toBe(4);   // 지금 수업에 붙는 교사의 teams 는 무시(T3-17)
    freshHub(); expect(teacher('shared', 99).room.teams).toBe(RULES.MAX_TEAMS);
    freshHub(); expect(teacher('shared', 0).room.teams).toBe(SRV.TEAMS_MIN);
    freshHub(); expect(teacher().room.teams).toBe(SRV.TEAMS_DEFAULT);
    const bad = connect();
    send(bad.s, { t: 'hello', room: '', name: '', role: 'teacher', pin: '4321', teams: 4.5 });
    expect(bad.c.msgs).toHaveLength(0);
  });
  it('team count limits seats and auto-assign', () => {
    const t = teacher('shared', 4);
    const a = student(t.code);
    send(a.s, { t: 'team', team: 5 });
    expect(a.c.last('error')?.code).toBe('notAllowed');
    const ss = Array.from({ length: 6 }, (_, i) => student(t.code, `s${i}`));
    begin(t.s);
    for (const s of [a, ...ss]) expect(player(t.room, s.id).team).toBeLessThanOrEqual(4);
  });
  it('setTeam: teacher moves a student anywhere, ignoring capacity (T3-20); students cannot', () => {
    const t = teacher();
    const ss = Array.from({ length: 5 }, (_, i) => student(t.code, `s${i}`));
    send(t.s, { t: 'setTeam', id: ss[0]!.id, team: 3 });
    expect(player(t.room, ss[0]!.id).team).toBe(3);
    expect(ss[1]!.c.last('roster')?.players.find((p) => p.id === ss[0]!.id)?.team).toBe(3);
    for (const s of ss.slice(1, 4)) send(t.s, { t: 'setTeam', id: s.id, team: 3 });
    send(t.s, { t: 'setTeam', id: ss[4]!.id, team: 3 });              // 정원(4)을 넘겨도 된다
    expect(player(t.room, ss[4]!.id).team).toBe(3);
    expect(t.c.of('error')).toHaveLength(0);
    send(t.s, { t: 'setTeam', id: ss[4]!.id, team: 7 });
    expect(t.c.last('error')?.code).toBe('notAllowed');
    send(t.s, { t: 'setTeam', id: 999, team: 1 });
    expect(t.c.last('error')?.code).toBe('notAllowed');
    send(ss[4]!.s, { t: 'setTeam', id: ss[4]!.id, team: 1 });
    expect(ss[4]!.c.last('error')?.code).toBe('notAllowed');
    expect(player(t.room, ss[4]!.id).team).toBe(3);
    begin(t.s);
    const before = player(t.room, ss[0]!.id).team;
    send(t.s, { t: 'setTeam', id: ss[0]!.id, team: before === 1 ? 2 : 1 });   // 밤에도 옮길 수 있다(T2-5a ③)
    expect(player(t.room, ss[0]!.id).team).toBe(before === 1 ? 2 : 1);
    send(t.s, { t: 'admin', cmd: 'end' });
    send(t.s, { t: 'setTeam', id: ss[0]!.id, team: before });
    expect(t.c.last('error')?.code).toBe('notAllowed');
  });
  it('overview goes to teachers only, every floor, at TEAM_HZ (not while waiting)', () => {
    const t = teacher();
    const a = student(t.code), b = student(t.code, '나');
    for (let i = 0; i < 10; i++) { now += 100; hub.tick(now); }
    expect(t.c.of('overview')).toHaveLength(0);                       // 대기 중에는 위치가 없다(T3-20)
    begin(t.s);
    for (let i = 0; i < 10; i++) { now += 100; hub.tick(now); }
    const ov = t.c.of('overview');
    expect(ov.length).toBeGreaterThanOrEqual(1);
    expect(ov.length).toBeLessThanOrEqual(Math.ceil(10 / Math.round(10 / 2)));
    const last = ov.at(-1)!;
    expect(last.p.map((q) => q[0]).sort()).toEqual([a.id, b.id].sort());
    expect(last.p[0]![1]).toBe(SRV.NIGHT_FLOOR);
    expect(last.c).toHaveLength(1);
    expect(last.c[0]!.slice(0, 2)).toEqual([HOLD.floor, 0]);   // 밤 교무부장님은 대기 방(교무실)에서 시작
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

// ---------------- T2-3 추격자·잡힘·구출 ----------------
const chaserLines = LINES.chaser as Record<string, string[]>;
function ticks(n: number) { for (let i = 0; i < n; i++) { now += 100; hub.tick(now); } }
/** 이 플레이어 바로 앞(dx m 서쪽)에서 동쪽을 보는 밤 교무부장님을 둔다 */
function chaserAt(room: Room, id: number, dx = 1, wk = 0) {
  const p = player(room, id);
  room.chasers.set(wk, createChaser(p.f, { x: p.x - dx, z: p.z }, 1, 0));
}
/** 교무부장님을 아무도 없는 층으로 치운다 */
function chaserAway(room: Room, wk = 0) { room.chasers.set(wk, createChaser('B1', { x: 60, z: 0 }, 1, 0)); }
function started(n = 1, mode?: 'shared' | 'separate') {
  const t = teacher(mode);
  const ss = Array.from({ length: n }, (_, i) => student(t.code, `s${i}`));
  for (const s of ss) send(t.s, { t: 'setTeam', id: s.id, team: 1 });
  begin(t.s);
  // 밤 시작 자리는 조 교실(nightSpot) — 이 파일의 시나리오는 복도에서 시작한다
  for (const s of ss) t.room.place(t.room.players.get(s.id)!, t.room.spawnSpot(SRV.NIGHT_FLOOR, s.id), 'spawn', now);
  return { t, ss };
}

describe('no day patrol (T3-20)', () => {
  it('waiting: no chaser, no snap/team/chaserHint; poses and greet are dropped', () => {
    const t = teacher();
    const a = student(t.code), b = student(t.code, '친구');
    expect(t.room.chasers.size).toBe(0);
    const p0 = { ...player(t.room, a.id) };
    now += 100;
    send(a.s, { t: 'pose', f: p0.f, x: p0.x + 0.3, z: p0.z, yaw: 0, run: 1, crouch: 0 });
    send(a.s, { t: 'greet' });
    ticks(20);
    expect(player(t.room, a.id)).toMatchObject({ x: p0.x, z: p0.z });
    for (const q of [a, b]) for (const k of ['snap', 'team', 'chaserHint', 'chaserSay', 'correct'] as const) expect(q.c.of(k)).toHaveLength(0);
  });
});

describe('night chaser, caught, released (T2-3)', () => {
  it('start: one PATROL chaser per world from the hold room; separate mode = one per team that has members', () => {
    const { t } = started(2);
    expect([...t.room.chasers.keys()]).toEqual([0]);
    expect(t.room.chasers.get(0)).toMatchObject({ mode: 'PATROL', floor: HOLD.floor });
    freshHub();
    const s = started(2, 'separate');
    expect([...s.t.room.chasers.keys()]).toEqual([1]);                // 0명인 조는 그 판에 없는 조(GDD 3-1)
    freshHub();
    const t3 = teacher('separate');
    const x = student(t3.code, 'x'), y = student(t3.code, 'y');
    send(x.s, { t: 'team', team: 1 }); send(y.s, { t: 'team', team: 3 });
    begin(t3.s);
    expect([...t3.room.chasers.keys()]).toEqual([1, 3]);
    send(t3.s, { t: 'setTeam', id: y.id, team: 5 });                  // 교사가 빈 조로 옮기면 그 세계 교무부장님이 교무실에 생긴다
    expect(t3.room.chasers.get(5)).toMatchObject({ floor: HOLD.floor });
  });
  it('snap.c on the same floor with the chase target; chaserHint at 1Hz', () => {
    const { t, ss: [a] } = started(1);
    chaserAt(t.room, a!.id, 5);
    now += 100; hub.tick(now);
    const c = a!.c.last('snap')!.c!;
    expect(c[3]).toBe(CHASER_STATE.CHASE);
    expect(c[4]).toBe(a!.id);
    const p = player(t.room, a!.id);
    t.room.chasers.set(0, createChaser(p.f, { x: p.x - 10, z: p.z }, 1, Math.PI));   // 10m 뒤, 등을 돌림
    ticks(10);
    expect(a!.c.last('chaserHint')).toEqual({ t: 'chaserHint', floor: SRV.NIGHT_FLOOR, near: true });
    chaserAway(t.room); ticks(10);
    expect(a!.c.last('chaserHint')).toEqual({ t: 'chaserHint', floor: 'B1', near: false });
  });
  it('caught: hold room, −50, caught to everyone, poses ignored; standUp only after releaseAt', () => {
    const { t, ss: [a] } = started(1);
    chaserAt(t.room, a!.id);
    const at = now + 100;
    ticks(1);
    const p = player(t.room, a!.id);
    expect(p.state).toBe('caught');
    const caught = t.c.last('caught')!;
    expect(caught).toMatchObject({ id: a!.id, releaseAt: at + RULES.SELF_RELEASE_S * 1000 });
    expect(chaserLines.caught).toContain(caught.line);
    expect(caught.clue).toBeUndefined();   // 대기석 달력 clue 는 잡힌 본인에게만(T4-0 ③)
    expect(a!.c.last('caught')).toEqual({ ...caught, clue: expect.stringContaining('달력') });
    expect(a!.c.last('correct')).toMatchObject({ f: HOLD.floor, why: 'caught' });
    expect(p.x).toBeGreaterThan(HOLD.rect.x0); expect(p.x).toBeLessThan(HOLD.rect.x1);
    expect(p.z).toBeGreaterThan(HOLD.rect.z0); expect(p.z).toBeLessThan(HOLD.rect.z1);
    ticks(2);   // roster·board 는 다음 틱들에
    expect(t.c.last('roster')!.players[0]!.state).toBe('caught');
    expect(t.c.last('board')!.teams[0]!.score).toBe(SCORE.CAUGHT);
    // 잡힌 사람의 pose 는 무시
    const x = p.x;
    now += 100; send(a!.s, { t: 'pose', f: p.f, x: x + 0.2, z: p.z, yaw: 0, run: 0, crouch: 0 });
    expect(player(t.room, a!.id).x).toBe(x);
    // 일어나기: releaseAt 전에는 거절
    chaserAway(t.room);
    send(a!.s, { t: 'standUp' });
    expect(a!.c.last('error')?.code).toBe('notAllowed');
    now = caught.releaseAt; hub.tick(now);
    send(a!.s, { t: 'standUp' });
    expect(t.c.last('rescued')).toEqual({ t: 'rescued', id: a!.id, by: null });
    expect(a!.c.last('correct')).toMatchObject({ f: HOLD.floor, why: 'release' });
    expect(Math.abs(player(t.room, a!.id).z)).toBeLessThan(1.5);     // 대기 방 문 앞 복도
    expect(player(t.room, a!.id).state).toBe('free');
  });
  it('release grace: not caught for RESCUE_GRACE_S, then catchable again', () => {
    const { t, ss: [a] } = started(1);
    chaserAt(t.room, a!.id); ticks(1);
    now = t.c.last('caught')!.releaseAt;
    send(a!.s, { t: 'standUp' });
    chaserAt(t.room, a!.id);
    ticks(Math.floor(CHASER.RESCUE_GRACE_S * 10) - 5);
    expect(player(t.room, a!.id).state).toBe('free');
    now += 600;
    chaserAt(t.room, a!.id); ticks(1);
    expect(player(t.room, a!.id).state).toBe('caught');
  });
  it('rescue: teammate in the hold room holds RESCUE_HOLD_S → rescued by, +30; others cannot', () => {
    const t = teacher();
    const a = student(t.code, '갑'), b = student(t.code, '을'), c = student(t.code, '병');
    send(t.s, { t: 'setTeam', id: a.id, team: 1 }); send(t.s, { t: 'setTeam', id: b.id, team: 1 }); send(t.s, { t: 'setTeam', id: c.id, team: 2 });
    begin(t.s);
    chaserAt(t.room, a.id); ticks(1);
    expect(player(t.room, a.id).state).toBe('caught');
    chaserAway(t.room);
    // 대기 방 밖에서는 안 됨
    send(b.s, { t: 'rescue', target: a.id, hold: true });
    expect(b.c.last('error')?.code).toBe('notAllowed');
    const c0 = { ...roomCenterOf() };
    t.room.place(player(t.room, b.id), { f: HOLD.floor, x: c0.x, z: c0.z, yaw: 0 }, 'spawn', now);
    t.room.place(player(t.room, c.id), { f: HOLD.floor, x: c0.x, z: c0.z, yaw: 0 }, 'spawn', now);
    send(c.s, { t: 'rescue', target: a.id, hold: true });                // 다른 조
    expect(c.c.last('error')?.code).toBe('notAllowed');
    send(b.s, { t: 'rescue', target: a.id, hold: true });
    ticks(RULES.RESCUE_HOLD_S * 10 - 2);
    expect(player(t.room, a.id).state).toBe('caught');
    send(b.s, { t: 'rescue', target: a.id, hold: false });               // 손을 떼면 처음부터
    ticks(5);
    send(b.s, { t: 'rescue', target: a.id, hold: true });
    ticks(RULES.RESCUE_HOLD_S * 10 - 2);
    expect(player(t.room, a.id).state).toBe('caught');
    ticks(3);
    expect(t.c.last('rescued')).toEqual({ t: 'rescued', id: a.id, by: b.id });
    expect(a.c.last('correct')).toMatchObject({ why: 'release' });
    ticks(2);
    expect(t.c.last('board')!.teams[0]!.score).toBe(SCORE.CAUGHT + SCORE.RESCUE);
  });
  it('rescue held while the friend is still wiping starts counting when the wipe is done; repeats do not restart it (T5-92)', () => {
    const t = teacher(), a = student(t.code, '갑'), b = student(t.code, '을');
    send(t.s, { t: 'setTeam', id: a.id, team: 1 }); send(t.s, { t: 'setTeam', id: b.id, team: 1 });
    begin(t.s); chaserAt(t.room, a.id); ticks(1); chaserAway(t.room);
    const pa = player(t.room, a.id), c0 = roomCenterOf(); pa.style = STYLE_BIT.EARRING; pa.wipeSince = now;
    t.room.place(player(t.room, b.id), { f: HOLD.floor, x: c0.x, z: c0.z, yaw: 0 }, 'spawn', now);
    send(b.s, { t: 'rescue', target: a.id, hold: true });
    expect(player(t.room, b.id).rescue).not.toBeNull();
    ticks(STYLE.EARRING_OFF_S * 10 + 2);
    expect(pa.style & STYLE_BIT.EARRING).toBe(0); expect(pa.state).toBe('caught');
    ticks(20); send(b.s, { t: 'rescue', target: a.id, hold: true });        // 클라가 되풀이해 알려도
    ticks(RULES.RESCUE_HOLD_S * 10 - 19);
    expect(t.c.last('rescued')).toEqual({ t: 'rescued', id: a.id, by: b.id });
  });
  it('pause stops the cocoa: resume re-sends caught with releaseAt shifted', () => {
    const { t, ss: [a] } = started(1);
    chaserAt(t.room, a!.id); ticks(1);
    const r0 = t.c.last('caught')!.releaseAt;
    send(t.s, { t: 'admin', cmd: 'pause' });
    now += 30_000;
    send(t.s, { t: 'admin', cmd: 'resume' });
    expect(a!.c.last('caught')!.releaseAt).toBe(r0 + 30_000);
    now = r0 + 1000;
    send(a!.s, { t: 'standUp' });
    expect(a!.c.last('error')?.code).toBe('notAllowed');
  });
  it('disconnected (asleep) players are never caught', () => {
    const { t, ss: [a] } = started(1);
    hub.close(a!.s, now);
    chaserAt(t.room, a!.id); ticks(5);
    expect(player(t.room, a!.id).state).toBe('asleep');
  });
});

describe('T5-56: rescue from anywhere in the waiting room', () => {
  it('far corner of the hold room (any distance from the seat): RESCUE_HOLD_S frees the teammate; just outside the room does not', () => {
    const t = teacher();
    const a = student(t.code, '갑'), b = student(t.code, '을');
    send(t.s, { t: 'setTeam', id: a.id, team: 1 }); send(t.s, { t: 'setTeam', id: b.id, team: 1 });
    begin(t.s);
    chaserAt(t.room, a.id); ticks(1);
    expect(player(t.room, a.id).state).toBe('caught');
    chaserAway(t.room);
    const R = HOLD.rect, pa = player(t.room, a.id);
    const corners = [[R.x0 + 0.4, R.z0 + 0.4], [R.x1 - 0.4, R.z0 + 0.4], [R.x0 + 0.4, R.z1 - 0.4]].sort((p, q) => Math.hypot(q[0]! - pa.x, q[1]! - pa.z) - Math.hypot(p[0]! - pa.x, p[1]! - pa.z));
    const [fx, fz] = corners[0]!;
    expect(Math.hypot(fx! - pa.x, fz! - pa.z)).toBeGreaterThan(15);           // 대기석에서 먼 구석
    t.room.place(player(t.room, b.id), { f: HOLD.floor, x: R.x0 - 0.4, z: fz!, yaw: 0 }, 'spawn', now);   // 서쪽 벽 바로 밖
    send(b.s, { t: 'rescue', target: a.id, hold: true });
    expect(player(t.room, b.id).rescue).toBeNull();      // 문턱: 오류 없이 넘기고 시작하지 않는다(T5-92)
    t.room.place(player(t.room, b.id), { f: HOLD.floor, x: fx!, z: fz!, yaw: 0 }, 'spawn', now);
    send(b.s, { t: 'rescue', target: a.id, hold: true });
    ticks(RULES.RESCUE_HOLD_S * 10 + 1);
    expect(t.c.last('rescued')).toEqual({ t: 'rescued', id: a.id, by: b.id });
  });
});

function roomCenterOf() { return { x: (HOLD.rect.x0 + HOLD.rect.x1) / 2, z: (HOLD.rect.z0 + HOLD.rect.z1) / 2 }; }

describe('hide (CONTRACTS 3절 4)', () => {
  const spot = [...OBJECTS.values()].find((e) => e.floor === SRV.NIGHT_FLOOR && e.def.kind === 'hideSpot')!;
  it('hide at a reachable spot; refused when far; moving away unhides', () => {
    const { t, ss: [a] } = started(1);
    chaserAway(t.room);
    send(a!.s, { t: 'hide', spot: spot.def.id });
    expect(a!.c.last('error')?.code).toBe('notAllowed');                 // 멀다
    const p = player(t.room, a!.id);
    t.room.place(p, { f: spot.floor, x: spot.def.pos.x + spot.def.dir.x * 0.5, z: spot.def.pos.z + spot.def.dir.z * 0.5, yaw: 0 }, 'spawn', now);
    send(a!.s, { t: 'hide', spot: spot.def.id });
    expect(player(t.room, a!.id).state).toBe('hidden');
    send(a!.s, { t: 'hide', spot: null });
    expect(player(t.room, a!.id).state).toBe('free');
    // 숨은 뒤 손 닿는 거리 밖으로 움직이면 나온 것
    const d = spot.def.dir;
    send(a!.s, { t: 'hide', spot: spot.def.id });
    expect(player(t.room, a!.id).state).toBe('hidden');
    walk(a!.s, t.room, a!.id, { x: p.x + d.x * 2.5, z: p.z + d.z * 2.5 });
    expect(player(t.room, a!.id).state).toBe('free');
  });

  /** 은신처 바로 앞의 학생 a 와, 2m 앞에서 그쪽을 보는 교무부장님 */
  function inFront() {
    const { t, ss: [a] } = started(1);
    const p = player(t.room, a!.id), d = spot.def.dir;
    t.room.place(p, { f: spot.floor, x: spot.def.pos.x + d.x * 0.5, z: spot.def.pos.z + d.z * 0.5, yaw: 0 }, 'spawn', now);
    t.room.chasers.set(0, createChaser(spot.floor, { x: p.x + d.x * 2, z: p.z + d.z * 2 }, 1, Math.atan2(-d.z, -d.x)));
    return { t, a: a! };
  }

  it('hiding in front of the chaser is allowed: sawHide, then it comes, opens HIDE_OPEN_S and takes that student (T3-69)', () => {
    const { t, a } = inFront();
    const errors = a.c.of('error').length;
    send(a.s, { t: 'hide', spot: spot.def.id });
    expect(a.c.of('error').length).toBe(errors);                          // 오류 글자 없음
    expect(player(t.room, a.id).state).toBe('hidden');
    ticks(1);
    expect(a.c.last('chaserSay')).toMatchObject({ f: spot.floor, key: 'sawHide', to: a.id, line: chaserLines.sawHide![0] });
    expect(t.room.chasers.get(0)).toMatchObject({ mode: 'CHASE', target: a.id });
    for (let i = 0; i < 60 && player(t.room, a.id).state !== 'caught'; i++) ticks(1);
    const [start, end] = a.c.of('hideOpen');
    expect(start).toMatchObject({ f: spot.floor, spot: spot.def.id, why: 'seen', step: 'start' });
    expect(end).toMatchObject({ f: spot.floor, spot: spot.def.id, why: 'seen', step: 'end', found: a.id });
    expect(player(t.room, a.id).state).toBe('caught');
    expect(a.c.last('caught')).toMatchObject({ id: a.id, line: chaserLines.foundHide![0] });
    expect(start!.step === 'start' && start!.doneAt).toBeGreaterThan(now - 1000);
  });

  it('pause freezes the opening; resume resends start with the later doneAt, then end comes (T3-69)', () => {
    const { t, a } = inFront();
    send(a.s, { t: 'hide', spot: spot.def.id });
    for (let i = 0; i < 40 && !a.c.of('hideOpen').length; i++) ticks(1);
    const s0 = a.c.last('hideOpen');
    expect(s0).toMatchObject({ step: 'start' });
    ticks(5);                                                             // 0.5초 열림
    send(t.s, { t: 'admin', cmd: 'pause' });
    ticks(100);                                                           // 10초 멈춤
    expect(player(t.room, a.id).state).toBe('hidden');
    send(t.s, { t: 'admin', cmd: 'resume' });
    const s1 = a.c.last('hideOpen');
    expect(s1).toMatchObject({ step: 'start', spot: spot.def.id });
    const left = s1!.step === 'start' ? s1!.doneAt - now : -1;
    expect(left).toBeGreaterThan((CHASER.HIDE_OPEN_S - 0.7) * 1000);
    expect(left).toBeLessThanOrEqual((CHASER.HIDE_OPEN_S - 0.4) * 1000);
    ticks(15);
    expect(a.c.last('hideOpen')).toMatchObject({ step: 'end', found: a.id });
    expect(player(t.room, a.id).state).toBe('caught');
  });
});

describe('broadcast lure (T3-2, CONTRACTS 3절 7)', () => {
  const studio = getRoom(LAYOUT, '1f-broadcast')!;
  const inStudio = (room: Room, id: number) =>
    room.place(player(room, id), { f: studio.floor, x: (studio.rect.x0 + studio.rect.x1) / 2, z: (studio.rect.z0 + studio.rect.z1) / 2, yaw: 0 }, 'spawn', now);
  it('needs night, the studio and the key; then announce + chaser lured to that floor; cooldown per world', () => {
    const { t, ss: [a] } = started(1);
    chaserAway(t.room);
    send(a!.s, { t: 'broadcast', floor: '4F' });
    expect(a!.c.last('error')?.code).toBe('notAllowed');                 // 방송실 밖
    inStudio(t.room, a!.id);
    send(a!.s, { t: 'broadcast', floor: '4F' });
    expect(a!.c.last('error')?.msg).toContain('열쇠');                   // 열쇠 없음
    giveItem(t.room, a!.id, 'broadcastKey');
    const errs = a!.c.of('error').length;
    send(a!.s, { t: 'broadcast', floor: '4F' });
    expect(a!.c.of('error')).toHaveLength(errs);
    const ann = a!.c.last('announce')!;
    expect(ann).toMatchObject({ kind: 'broadcast', floor: '4F' });
    expect(ann.text).toContain('4층');
    expect(t.c.last('announce')?.kind).toBe('broadcast');                // 교사도 받는다
    ticks(1);
    expect(t.room.chasers.get(0)).toMatchObject({ mode: 'SUSPECT', lure: { floor: '4F' } });
    send(a!.s, { t: 'broadcast', floor: '2F' });
    expect(a!.c.last('error')?.code).toBe('cooldown');
    ticks(RULES.BROADCAST_COOLDOWN_S * 10);
    inStudio(t.room, a!.id);
    send(a!.s, { t: 'broadcast', floor: '2F' });
    expect(a!.c.last('announce')?.floor).toBe('2F');
  });
  it('separate mode: only that team world hears it and only its chaser moves', () => {
    const t = teacher('separate');
    const a = student(t.code, 'a'), b = student(t.code, 'b');
    send(t.s, { t: 'setTeam', id: a.id, team: 1 }); send(t.s, { t: 'setTeam', id: b.id, team: 2 });
    begin(t.s);
    inStudio(t.room, a.id);
    giveItem(t.room, a.id, 'broadcastKey');
    send(a.s, { t: 'broadcast', floor: '4F' });
    expect(a.c.last('announce')?.kind).toBe('broadcast');
    expect(b.c.last('announce')?.kind).not.toBe('broadcast');
    ticks(1);
    expect(t.room.chasers.get(1)!.lure?.floor).toBe('4F');
    expect(t.room.chasers.get(2)!.lure).toBeNull();
  });
  it('Q-9: twice per team (third refused), remaining count in board.broadcastsLeft, other teams keep theirs', () => {
    const t = teacher();
    const a = student(t.code, 'a'), b = student(t.code, 'b');
    send(t.s, { t: 'setTeam', id: a.id, team: 1 }); send(t.s, { t: 'setTeam', id: b.id, team: 2 });
    begin(t.s);
    chaserAway(t.room);
    const left = (team: number) => a.c.last('board')!.teams.find((q) => q.team === team)!.broadcastsLeft;
    expect(left(1)).toBe(RULES.BROADCASTS_PER_TEAM);
    for (const q of [a, b]) { inStudio(t.room, q.id); giveItem(t.room, q.id, 'broadcastKey'); }
    for (let i = 0; i < RULES.BROADCASTS_PER_TEAM; i++) {
      inStudio(t.room, a.id);
      const n = a.c.of('announce').length;
      send(a.s, { t: 'broadcast', floor: '4F' });
      expect(a.c.of('announce')).toHaveLength(n + 1);
      ticks(2);
      expect(left(1)).toBe(RULES.BROADCASTS_PER_TEAM - i - 1);
      ticks(RULES.BROADCAST_COOLDOWN_S * 10);
    }
    inStudio(t.room, a.id);
    const n = a.c.of('announce').length;
    send(a.s, { t: 'broadcast', floor: '4F' });
    expect(a.c.last('error')).toMatchObject({ code: 'notAllowed' });
    expect(a.c.of('announce')).toHaveLength(n);
    expect(left(2)).toBe(RULES.BROADCASTS_PER_TEAM);                     // 다른 조는 그대로
    inStudio(t.room, b.id);
    send(b.s, { t: 'broadcast', floor: '2F' });
    expect(b.c.last('announce')).toMatchObject({ kind: 'broadcast', floor: '2F' });
    ticks(2);
    expect(left(2)).toBe(RULES.BROADCASTS_PER_TEAM - 1);
    const late = student(t.code, 'c');                                    // 새로 들어온 사람도 board 로 받는다
    expect(late.c.last('board')!.teams.find((q) => q.team === 1)!.broadcastsLeft).toBe(0);
  });
  it('lines.broadcast: 1~3 lines, each with {floor} (Q-9, lines _note)', () => {
    const l = (LINES as unknown as { broadcast: string[] }).broadcast;
    expect(l.length).toBeGreaterThanOrEqual(1);
    expect(l.length).toBeLessThanOrEqual(3);
    for (const s of l) expect(s).toContain('{floor}');
  });
  it('dropped while waiting (T3-20)', () => {
    const t = teacher();
    const a = student(t.code);
    inStudio(t.room, a.id);
    giveItem(t.room, a.id, 'broadcastKey');
    send(a.s, { t: 'broadcast', floor: '4F' });
    expect(a.c.of('announce')).toHaveLength(0);
  });
});

describe('building-wide chaser (T3-2, GDD 5절 P-24)', () => {
  it('night spawn: team n starts at a seat in 5F classroom 3-n', () => {
    const t = teacher();
    const a = student(t.code, 'a'), b = student(t.code, 'b');
    send(t.s, { t: 'setTeam', id: a.id, team: 1 }); send(t.s, { t: 'setTeam', id: b.id, team: 2 });
    begin(t.s);
    for (const [q, room] of [[a, '3-1'], [b, '3-2']] as const) {
      const r = getRoom(LAYOUT, room)!, p = player(t.room, q.id);
      expect(p.f).toBe(SRV.NIGHT_FLOOR);
      expect(p.x > r.rect.x0 && p.x < r.rect.x1 && p.z > r.rect.z0 && p.z < r.rect.z1).toBe(true);
      expect(q.c.last('correct')).toMatchObject({ f: SRV.NIGHT_FLOOR, x: p.x, z: p.z, why: 'spawn' });
    }
  });
  it('first OPENING_S: never on the night floor even if everyone is there; afterwards it comes', () => {
    const { t } = started(3);
    const floors = new Set<string>();
    for (let i = 0; i < CHASER.OPENING_S * 10 - 5; i++) { now += 100; hub.tick(now); floors.add(t.room.chasers.get(0)!.floor); }
    expect(floors.has(SRV.NIGHT_FLOOR)).toBe(false);
    expect(t.room.chasers.get(0)!.floor).toBe('4F');
    let came = false;
    for (let i = 0; i < 1200 && !came; i++) { now += 100; hub.tick(now); came = t.room.chasers.get(0)!.floor === SRV.NIGHT_FLOOR; }
    expect(came).toBe(true);
  });
  it('a chaser inside a stairwell shows in the snap of the floor just above/below', () => {
    const { t, ss: [a, b] } = started(2);
    const st = FLOORS.get('4F')!.stairs[1]!;
    t.room.place(player(t.room, b!.id), { ...t.room.spawnSpot('2F', b!.id) }, 'spawn', now);
    const g = stairGeom(st);
    t.room.chasers.set(0, createChaser('4F', { x: g.xUp, z: g.zFlightNode }, 1, 0));   // 4층의 올라가는 계단
    now += 100; hub.tick(now);
    expect(a!.c.last('snap')!.f).toBe(SRV.NIGHT_FLOOR);
    expect(a!.c.last('snap')!.c).not.toBeNull();                  // 5층에서 계단실의 교무부장님이 보인다
    expect(a!.c.last('snap')!.cf).toBe(-1);                       // 한 층 아래에 있다(T3-10)
    expect(b!.c.last('snap')!.c).toBeNull();                      // 두 층 아래는 아니다
    t.room.chasers.set(0, createChaser('4F', { x: g.cx, z: g.zEntryNode }, 1, 0));   // 입구 구역은 5층 바닥에 가려진다(T3-10 ①)
    now += 100; hub.tick(now);
    expect(a!.c.last('snap')!.c).toBeNull();
    t.room.chasers.set(0, createChaser('4F', { x: g.xDown, z: g.zFlightNode }, 1, 0));   // 내려가는 계단은 3층 쪽에서만
    now += 100; hub.tick(now);
    expect(a!.c.last('snap')!.c).toBeNull();
    t.room.chasers.set(0, createChaser('4F', { x: 60, z: 0 }, 1, 0));
    now += 100; hub.tick(now);
    expect(a!.c.last('snap')!.c).toBeNull();                      // 복도에 있으면 5층에서는 안 보인다
  });
  it('hide capacity (default 1): a full spot answers ui.hideFull', () => {
    const { t, ss: [a, b] } = started(2);
    chaserAway(t.room);
    const spot = [...OBJECTS.values()].find((e) => e.floor === SRV.NIGHT_FLOOR && e.def.kind === 'hideSpot')!;
    const at = { f: spot.floor, x: spot.def.pos.x + spot.def.dir.x * 0.5, z: spot.def.pos.z + spot.def.dir.z * 0.5, yaw: 0 };
    for (const q of [a!, b!]) t.room.place(player(t.room, q.id), at, 'spawn', now);
    send(a!.s, { t: 'hide', spot: spot.def.id });
    expect(player(t.room, a!.id).state).toBe('hidden');
    send(b!.s, { t: 'hide', spot: spot.def.id });
    expect(b!.c.last('error')?.msg).toBe((LINES.ui as { hideFull: string }).hideFull);
  });
});

describe('hold seats & hide capacity (T3-4 data)', () => {
  it('caught players sit in holdSeats order; a freed seat is reused; release spots are far from every seat', () => {
    expect(HOLD_SEATS.length).toBeGreaterThanOrEqual(2);
    const { t, ss: [a, b, c] } = started(3);
    for (const q of [a!, b!]) { chaserAt(t.room, q.id); ticks(1); }
    expect(player(t.room, a!.id)).toMatchObject({ state: 'caught', seat: 0 });
    expect(player(t.room, b!.id)).toMatchObject({ state: 'caught', seat: 1 });
    expect(player(t.room, a!.id).x).toBeCloseTo(HOLD_SEATS[0]!.x, 1);
    now += RULES.SELF_RELEASE_S * 1000; send(a!.s, { t: 'standUp' });
    expect(player(t.room, a!.id).seat).toBeNull();
    chaserAt(t.room, c!.id); ticks(1);
    expect(player(t.room, c!.id).seat).toBe(0);
    for (let i = 1; i <= 30; i++) for (const s of HOLD_SEATS) expect(Math.hypot(releaseSpot(i).x - s.x, releaseSpot(i).z - s.z)).toBeGreaterThan(SRV.ANCHOR_R + 0.5);
  });
  it('a caught player looks at the calendar behind the slat screen from every seat (T5-82, T5-131)', () => {
    const l = BUILDING.holdLook!, r = HOLD.rect, at = { x: r.x0 + l.u * (r.x1 - r.x0), z: r.z0 + l.v * (r.z1 - r.z0) };
    for (const q of HOLD_SEATS) {
      const yaw = seatYaw(q.x, q.z), fx = -Math.sin(yaw), fz = -Math.cos(yaw), dx = at.x - q.x, dz = at.z - q.z;
      expect((fx * dx + fz * dz) / Math.hypot(dx, dz)).toBeGreaterThan(0.999);
    }
    const { t, ss: [a] } = started(1);
    chaserAt(t.room, a!.id); ticks(1);
    expect(a!.c.last('correct')?.yaw).toBeCloseTo(seatYaw(HOLD_SEATS[0]!.x, HOLD_SEATS[0]!.z), 1);
  });
  it('a spot with capacity 2 takes two, the third gets ui.hideFull', () => {
    const fl = FLOORS.get(SRV.NIGHT_FLOOR)!;
    const h = fl.hideSpots.find((q) => q.capacity === 2) ?? [...FLOORS.values()].flatMap((f) => f.hideSpots).find((q) => q.capacity === 2);
    if (!h) return;   // 정원 2 은신처가 데이터에 없으면 건너뜀
    const e = OBJECTS.get(h.id)!;
    const { t, ss } = started(3);
    t.room.chasers.set(0, createChaser(e.floor === 'B1' ? '6F' : 'B1', { x: 20, z: 0 }, 1, 0));
    const at = { f: e.floor, x: e.def.pos.x + e.def.dir.x * 0.5, z: e.def.pos.z + e.def.dir.z * 0.5, yaw: 0 };
    for (const q of ss) t.room.place(player(t.room, q.id), at, 'spawn', now);
    for (const q of ss) send(q.s, { t: 'hide', spot: h.id });
    expect(ss.map((q) => player(t.room, q.id).state)).toEqual(['hidden', 'hidden', 'free']);
    expect(ss[2]!.c.last('error')?.msg).toBe((LINES.ui as { hideFull: string }).hideFull);
  });
});

describe('3단계 리뷰(T3-10)', () => {
  it('④ 대기 방·방송실 벽 바로 바깥(0.25m)에서는 구출·방송이 안 된다', () => {
    const t = teacher();
    const a = student(t.code, '갑'), b = student(t.code, '을');
    send(t.s, { t: 'setTeam', id: a.id, team: 1 }); send(t.s, { t: 'setTeam', id: b.id, team: 1 });
    begin(t.s);
    chaserAt(t.room, a.id); ticks(1);
    expect(player(t.room, a.id).state).toBe('caught');
    chaserAway(t.room);
    const c0 = roomCenterOf();
    for (const out of [{ x: c0.x, z: HOLD.rect.z0 - 0.25 }, { x: c0.x, z: HOLD.rect.z1 + 0.25 }, { x: HOLD.rect.x0 - 0.25, z: c0.z }, { x: HOLD.rect.x1 + 0.25, z: c0.z }]) {
      t.room.place(player(t.room, b.id), { f: HOLD.floor, ...out, yaw: 0 }, 'spawn', now);
      send(b.s, { t: 'rescue', target: a.id, hold: true });
      expect(player(t.room, b.id).rescue).toBeNull();
    }
    const studio = getRoom(LAYOUT, '1f-broadcast')!;
    t.room.place(player(t.room, b.id), { f: studio.floor, x: (studio.rect.x0 + studio.rect.x1) / 2, z: studio.rect.z0 - 0.25, yaw: 0 }, 'spawn', now);
    giveItem(t.room, b.id, 'broadcastKey');
    const n = b.c.of('error').length;
    send(b.s, { t: 'broadcast', floor: '4F' });
    expect(b.c.of('error').length).toBe(n + 1);
    expect(b.c.last('error')?.code).toBe('notAllowed');
  });
  it('④ separate: 잡힌 학생을 다른 조로 옮기면 새 세계의 빈 대기석에 앉힌다', () => {
    const t = teacher('separate');
    const a = student(t.code, '갑'), c = student(t.code, '병');
    send(t.s, { t: 'setTeam', id: a.id, team: 1 }); send(t.s, { t: 'setTeam', id: c.id, team: 2 });
    begin(t.s);
    chaserAt(t.room, a.id, 1, 1); chaserAt(t.room, c.id, 1, 2); ticks(1);
    expect(player(t.room, a.id).state).toBe('caught');
    expect(player(t.room, c.id).state).toBe('caught');
    expect(player(t.room, a.id).seat).toBe(player(t.room, c.id).seat);   // 세계마다 첫 자리
    send(t.s, { t: 'setTeam', id: a.id, team: 2 });
    const pa = player(t.room, a.id), pc = player(t.room, c.id);
    expect(pa.seat).not.toBe(pc.seat);
    expect(Math.hypot(pa.x - pc.x, pa.z - pc.z)).toBeGreaterThan(0.3);
  });
  it('⑤ chaserHint 는 바뀔 때만: 같은 상태면 다시 안 보내고, 교무부장님 층이 바뀌면 바로 보낸다', () => {
    const { t, ss: [a] } = started(1);
    chaserAway(t.room);
    ticks(2);
    const n = a!.c.of('chaserHint').length;
    expect(a!.c.last('chaserHint')).toMatchObject({ floor: 'B1', near: false });
    ticks(30);
    expect(a!.c.of('chaserHint').length).toBe(n);
    t.room.chasers.set(0, createChaser('2F', { x: 60, z: 0 }, 1, 0));
    ticks(1);
    expect(a!.c.last('chaserHint')).toMatchObject({ floor: '2F' });
  });
  it('⑤ 혼자인 층(교무부장님도 안 보임)의 snap 은 SOLO_SNAP_EVERY 틱에 한 번', () => {
    const { t, ss: [a] } = started(1);
    chaserAway(t.room);
    ticks(1);
    const n = a!.c.of('snap').length;
    ticks(SRV.SOLO_SNAP_EVERY * 4);
    expect(a!.c.of('snap').length - n).toBe(4);
  });
});

describe('teacher spectating (T3-16)', () => {
  const snapsOf = (c: FakeConn) => c.of('snap');
  it('watch a student: watching + objs, then that floor every tick (even alone); teacher is never in p', () => {
    const { t, ss: [a] } = started(1);
    chaserAway(t.room);
    ticks(1);
    send(t.s, { t: 'watch', target: { p: a!.id } });
    expect(t.c.last('watching')).toEqual({ t: 'watching', target: { p: a!.id }, world: 0 });
    expect(t.c.last('objs')).toBeDefined();
    const n = snapsOf(t.c).length, na = snapsOf(a!.c).length;
    ticks(SRV.SOLO_SNAP_EVERY * 2);
    expect(snapsOf(t.c).length - n).toBe(SRV.SOLO_SNAP_EVERY * 2);   // 교사에게는 그 한 명이 볼거리 → 10Hz
    expect(snapsOf(a!.c).length - na).toBe(2);                        // 학생 본인의 혼자 줄이기는 그대로
    const s = t.c.last('snap')!;
    expect(s.f).toBe(SRV.NIGHT_FLOOR);
    expect(s.p.map((q) => q[0])).toEqual([a!.id]);
    expect(t.room.players.size).toBe(1);
  });
  it('follows the target to another floor; switching to the chaser on an empty floor; unwatch stops snaps', () => {
    const { t, ss: [a, b] } = started(2);
    chaserAway(t.room);
    send(t.s, { t: 'watch', target: { p: a!.id } });
    ticks(1);
    expect(t.c.last('snap')!.f).toBe(SRV.NIGHT_FLOOR);
    t.room.place(player(t.room, a!.id), t.room.spawnSpot('2F', a!.id), 'spawn', now);
    ticks(1);
    expect(t.c.last('snap')).toMatchObject({ f: '2F' });
    expect(t.c.last('snap')!.p.map((q) => q[0])).toEqual([a!.id]);
    send(t.s, { t: 'watch', target: { c: 0 } });
    expect(t.c.last('watching')).toEqual({ t: 'watching', target: { c: 0 }, world: 0 });
    ticks(1);
    const s = t.c.last('snap')!;
    expect(s.f).toBe('B1');
    expect(s.p).toEqual([]);
    expect(s.c).not.toBeNull();
    expect(b!.c.of('watching')).toHaveLength(0);
    send(t.s, { t: 'watch', target: null });
    expect(t.c.last('watching')).toEqual({ t: 'watching', target: null, world: null });
    const n = snapsOf(t.c).length;
    ticks(5);
    expect(snapsOf(t.c).length).toBe(n);
  });
  it('students cannot watch; unknown targets and malformed messages are refused', () => {
    const { t, ss: [a] } = started(1);
    send(a!.s, { t: 'watch', target: { c: 0 } });
    expect(a!.c.last('error')).toMatchObject({ code: 'notAllowed' });
    send(t.s, { t: 'watch', target: { p: 99 } });
    expect(t.c.last('error')).toMatchObject({ code: 'notAllowed' });
    send(t.s, { t: 'watch', target: { c: 5 } });
    expect(t.c.of('error')).toHaveLength(2);
    send(t.s, { t: 'watch', target: { p: a!.id, c: 0 } });   // 모양이 틀리면 조용히 버린다(parseC2S)
    send(t.s, { t: 'watch', target: 'chaser' });
    expect(t.c.of('watching')).toHaveLength(0);
    expect(t.c.of('error')).toHaveLength(2);
  });
  it('an asleep target is still followed; a kicked target ends the watch (gone)', () => {
    const { t, ss: [a] } = started(1);
    send(t.s, { t: 'watch', target: { p: a!.id } });
    hub.close(a!.s, now);
    ticks(1);
    expect(player(t.room, a!.id).state).toBe('asleep');
    expect(t.c.last('snap')!.p.map((q) => q[0])).toEqual([a!.id]);
    send(t.s, { t: 'admin', cmd: 'kick', arg: a!.id });
    ticks(1);
    expect(t.c.last('watching')).toEqual({ t: 'watching', target: null, world: null, gone: true });
    const n = snapsOf(t.c).length;
    ticks(3);
    expect(snapsOf(t.c).length).toBe(n);
  });
  it('separate: snaps and obj of the watched world only; moving the student to another team switches world (watching + objs)', () => {
    const t = teacher('separate');
    const a = student(t.code, '갑'), b = student(t.code, '을');
    send(t.s, { t: 'setTeam', id: a.id, team: 1 }); send(t.s, { t: 'setTeam', id: b.id, team: 2 });
    send(t.s, { t: 'watch', target: { c: 0 } });               // 대기 중에는 따라갈 것이 없다(T3-20)
    expect(t.c.last('error')?.code).toBe('notAllowed');
    begin(t.s);
    send(t.s, { t: 'watch', target: { c: 0 } });               // separate 밤에는 세계 0 이 없다
    expect(t.c.of('error')).toHaveLength(2);
    for (const q of [a, b]) t.room.place(player(t.room, q.id), t.room.spawnSpot(SRV.NIGHT_FLOOR, q.id), 'spawn', now);
    chaserAway(t.room, 1); chaserAway(t.room, 2);
    send(t.s, { t: 'watch', target: { p: a.id } });
    expect(t.c.last('watching')).toMatchObject({ world: 1 });
    ticks(1);
    expect(t.c.last('snap')!.p.map((q) => q[0])).toEqual([a.id]);   // 같은 층이지만 2조 세계의 을은 없다
    const night = [...OBJECTS.values()].find((e) => e.floor === SRV.NIGHT_FLOOR && e.def.kind === 'door' && e.def.state === 'closed')!;
    const pb = player(t.room, b.id), nb = { x: night.def.pos.x, z: Math.sign(night.def.pos.z) * 0.6 };
    walk(b.s, t.room, b.id, { x: nb.x, z: pb.z }); walk(b.s, t.room, b.id, nb);
    const before = t.c.of('obj').length;
    send(b.s, { t: 'interact', id: night.def.id, action: 'open' });
    expect(b.c.last('obj')).toMatchObject({ id: night.def.id, state: 'open' });
    expect(t.c.of('obj')).toHaveLength(before);                      // 2조 세계의 사물은 안 받는다
    send(t.s, { t: 'setTeam', id: a.id, team: 2 });
    ticks(1);
    expect(t.c.last('watching')).toEqual({ t: 'watching', target: { p: a.id }, world: 2 });
    expect(t.c.last('objs')!.s).toContainEqual([night.def.id, 'open']);
    expect(t.c.last('snap')!.p.map((q) => q[0]).sort()).toEqual([a.id, b.id].sort());
    send(t.s, { t: 'watch', target: { c: 1 } });
    expect(t.c.last('watching')).toMatchObject({ target: { c: 1 }, world: 1 });
    ticks(1);
    expect(t.c.last('snap')).toMatchObject({ f: 'B1', p: [] });
  });
  describe('escaped students follow too (T4-10, P-27)', () => {
    const EXIT = getRoom(LAYOUT, '1f-door-main')!;
    function escapeTeam1(mode: 'shared' | 'separate' = 'shared') {
      const t = teacher(mode);
      const a = student(t.code, 'a'), b = student(t.code, 'b'), c = student(t.code, 'c');
      send(t.s, { t: 'setTeam', id: a.id, team: 1 }); send(t.s, { t: 'setTeam', id: b.id, team: 2 }); send(t.s, { t: 'setTeam', id: c.id, team: 2 });
      begin(t.s);
      chaserAway(t.room, mode === 'separate' ? 1 : 0); if (mode === 'separate') chaserAway(t.room, 2);
      send(a.s, { t: 'watch', target: { c: 0 } });                                  // 아직 안 나갔으면 거부
      expect(a.c.last('error')?.code).toBe('notAllowed');
      t.room.prog(1).keys.push('A', 'B', 'C');
      const e = roomCenter(EXIT);
      t.room.place(player(t.room, a.id), { f: EXIT.floor, x: e.x, z: e.z, yaw: 0 }, 'spawn', now);
      send(a.s, { t: 'useExit' });
      expect(player(t.room, a.id).state).toBe('escaped');
      return { t, a, b, c };
    }
    it('follows a remaining student: that floor only (snap, noise), no objs; escaped/asleep targets fall back to the chaser', () => {
      const { t, a, b } = escapeTeam1();
      t.room.place(player(t.room, b.id), t.room.spawnSpot('2F', b.id), 'spawn', now);
      const no = a.c.of('objs').length;
      send(a.s, { t: 'watch', target: { p: b.id } });
      expect(a.c.last('watching')).toEqual({ t: 'watching', target: { p: b.id }, world: 0 });
      expect(a.c.of('objs')).toHaveLength(no);
      const ns = a.c.of('snap').length;
      ticks(3);
      const snaps = a.c.of('snap').slice(ns);
      expect(snaps).toHaveLength(3);
      expect(snaps.every((s) => s.f === '2F')).toBe(true);                         // 자기 몸이 있는 1층 snap 은 안 받는다
      now += 1000;
      const door = [...OBJECTS.values()].find((e) => e.floor === '2F' && e.def.kind === 'door' && e.def.state === 'closed')!.def;
      t.room.place(player(t.room, b.id), { f: '2F', x: door.pos.x + door.dir.x * 0.5, z: door.pos.z + door.dir.z * 0.5, yaw: 0 }, 'spawn', now);
      send(b.s, { t: 'interact', id: door.id, action: 'open' });
      expect(a.c.last('noise')).toMatchObject({ f: '2F', kind: 'door' });
      expect(t.room.players.get(a.id)!.f).toBe(EXIT.floor);
      send(a.s, { t: 'watch', target: { p: a.id } });                              // 탈출한 학생은 대상이 아니다 → 교무부장님
      expect(a.c.last('watching')).toEqual({ t: 'watching', target: { c: 0 }, world: 0 });
      send(a.s, { t: 'watch', target: { p: b.id } });
      hub.close(b.s, now);                                                          // 따라가던 학생이 끊김 → 교무부장님으로
      ticks(1);
      expect(a.c.last('watching')).toEqual({ t: 'watching', target: { c: 0 }, world: 0 });
      expect(a.c.last('snap')).toMatchObject({ f: 'B1', p: [] });
      send(a.s, { t: 'watch', target: null });
      expect(a.c.last('watching')).toEqual({ t: 'watching', target: null, world: null });
      hub.close(a.s, now);
      expect(t.room.watches.size).toBe(0);
    });
    it('a school per team (T5-104): the team that is out looks into the school of a team still inside, with its doors; never into an empty one', () => {
      const { t, a, b, c } = escapeTeam1('separate');
      const door = [...OBJECTS.values()].find((e) => e.floor === '2F' && e.def.kind === 'door' && e.def.state === 'closed')!.def;
      t.room.place(player(t.room, b.id), { f: '2F', x: door.pos.x + door.dir.x * 0.5, z: door.pos.z + door.dir.z * 0.5, yaw: 0 }, 'spawn', now);
      send(b.s, { t: 'interact', id: door.id, action: 'open' });
      send(a.s, { t: 'watch', target: { c: 1 } });                                  // 내 학교는 비었다 → 아직 누가 있는 조의 교무부장님
      expect(a.c.last('watching')).toEqual({ t: 'watching', target: { c: 2 }, world: 2 });
      expect(a.c.last('objs')!.s).toContainEqual([door.id, 'open']);                // 그 학교의 문
      ticks(1); expect(a.c.last('snap')).toMatchObject({ f: 'B1' });
      send(a.s, { t: 'watch', target: { p: b.id } }); ticks(1);
      expect(a.c.last('snap')!.p.map((q) => q[0])).toEqual([b.id]);
      now += 1000; send(b.s, { t: 'interact', id: door.id, action: 'close' });
      expect(a.c.last('obj')).toMatchObject({ id: door.id, state: 'closed' });      // 남의 학교지만 따라가는 동안은 받는다
      const n = b.c.of('obj').length; expect(b.c.of('obj')).toHaveLength(n);
      hub.close(b.s, now); ticks(1);
      expect(a.c.last('watching')).toMatchObject({ target: { c: 2 } });             // c 가 아직 있다
      send(a.s, { t: 'watch', target: { p: a.id } }); expect(a.c.last('watching')).toMatchObject({ target: { c: 2 } });
      send(c.s, { t: 'watch', target: { c: 1 } }); expect(c.c.last('error')?.code).toBe('notAllowed');   // 아직 안 나간 학생은 못 본다
      hub.close(c.s, now); ticks(1);                                                // 남은 사람이 모두 끊겼다: 보던 곳에 머물고, 같은 말을 틱마다 되풀이하지 않는다
      const said = a.c.of('watching').length; ticks(20);
      expect(a.c.of('watching').length).toBe(said); expect(a.c.last('watching')).toMatchObject({ target: { c: 2 } });
    });
    it('following a team keeps to that team while somebody is still in it, and nobody is put into a team that is already out (T5-104)', () => {
      const { t, a, b, c } = escapeTeam1('separate');
      send(t.s, { t: 'setTeam', id: c.id, team: 3 });
      const d = student(t.code, 'd');                                               // 늦게 온 학생: 가장 적은 조는 1조(다 나감)지만 거기에는 넣지 않는다
      expect(player(t.room, d.id).team).not.toBe(1); expect(player(t.room, d.id).state).toBe('free');
      send(t.s, { t: 'setTeam', id: d.id, team: 3 });
      send(t.s, { t: 'setTeam', id: b.id, team: 1 });
      expect(player(t.room, b.id).team).toBe(2); expect(t.c.last('error')?.code).toBe('notAllowed');
      send(a.s, { t: 'watch', target: { p: c.id } }); expect(a.c.last('watching')).toMatchObject({ world: 3 });
      hub.close(c.s, now); ticks(1);
      expect(a.c.last('watching')).toMatchObject({ target: { c: 3 }, world: 3 });   // 2조가 아니라 보던 3조에
    });
  });

  it('watch is per connection: a teacher token reconnect starts without it', () => {
    const { t, ss: [a] } = started(1);
    send(t.s, { t: 'watch', target: { p: a!.id } });
    hub.close(t.s, now);
    expect(t.room.watches.size).toBe(0);
    const t2 = connect();
    send(t2.s, { t: 'hello', room: t.code, name: '', role: 'teacher', token: t.c.last('welcome')!.token });
    expect(t2.c.last('welcome')).toBeDefined();
    ticks(2);
    expect(t2.c.of('snap')).toHaveLength(0);
  });
});

describe('one class per server (T3-17)', () => {
  it('no class → student waits with noClass (connection kept, hello timeout restarts); teacher opens → student joins', () => {
    const a = connect();
    send(a.s, { t: 'hello', name: '가', role: 'student' });
    expect(a.c.last('error')?.code).toBe('noClass');
    expect(a.c.closed).toBe(false);
    now += SRV.HELLO_TIMEOUT_MS - 1000; hub.tick(now);
    send(a.s, { t: 'hello', name: '가', role: 'student' });          // 클라 net 이 몇 초마다 다시
    expect(a.c.of('error')).toHaveLength(2);
    now += SRV.HELLO_TIMEOUT_MS - 1000; hub.tick(now);
    expect(a.c.closed).toBe(false);                                   // 다시 보낼 때마다 시간 제한을 새로 센다
    const t = teacher();
    send(a.s, { t: 'hello', name: '가', role: 'student' });
    expect(a.c.last('welcome')).toMatchObject({ you: 1, role: 'student', room: t.code, phase: 'lobby' });
    expect(hub.current).toBe(t.room);
  });
  it('a second PIN teacher (or a teacher reconnect) joins the same unfinished class, never a new room', () => {
    const t = teacher('shared', 4);
    const a = student('');
    begin(t.s);
    const t2 = teacher('separate', 6);
    expect(t2.code).toBe(t.code);
    expect(t2.room.mode).toBe('shared');
    expect(t2.c.last('welcome')).toMatchObject({ phase: 'playing', teams: 4, mode: 'shared' });
    hub.close(t.s, now);
    const back = connect();
    send(back.s, { t: 'hello', name: '', role: 'teacher', token: t.c.last('welcome')!.token });
    expect(back.c.last('welcome')?.room).toBe(t.code);
    expect(hub.rooms.size).toBe(1);
    expect(player(t.room, a.id).sess).toBe(a.s);
  });
  it('ended → students wait (noClass); admin new only after the end, moves everyone connected into a fresh lobby', () => {
    const t = teacher('shared', 5);
    const a = student('', '가'), b = student('', '나'), c = student('', '다');
    send(t.s, { t: 'admin', cmd: 'new' });
    expect(t.c.last('error')?.code).toBe('notAllowed');              // 판이 끝나기 전엔 안 됨
    send(a.s, { t: 'admin', cmd: 'new' });
    expect(a.c.last('error')?.code).toBe('notAllowed');              // 학생은 안 됨
    begin(t.s);
    hub.close(c.s, now);                                              // 다는 끊긴 채(졸음)
    send(t.s, { t: 'admin', cmd: 'end' });
    const late = connect();
    send(late.s, { t: 'hello', name: '늦음', role: 'student' });
    expect(late.c.last('error')?.code).toBe('noClass');
    send(t.s, { t: 'admin', cmd: 'new', arg: 4 });
    const room = hub.current!;
    expect(room).not.toBe(t.room);
    expect(hub.rooms.size).toBe(1);                                   // 끝난 판은 바로 정리
    expect(room.teams).toBe(4);
    expect(room.mode).toBe('shared');
    expect(room.phase).toBe('lobby');
    const tw = t.c.last('welcome')!, aw = a.c.last('welcome')!;
    expect(tw).toMatchObject({ role: 'teacher', room: room.code, phase: 'lobby', teams: 4 });
    expect(aw).toMatchObject({ role: 'student', room: room.code, phase: 'lobby', pos: { f: SRV.LOBBY_FLOOR } });
    expect(aw.token).not.toBe(a.w.token);
    expect(b.c.last('welcome')?.room).toBe(room.code);
    expect([...room.players.values()].map((p) => [p.name, p.team])).toEqual([['가', 0], ['나', 0]]);
    // 새 판에서도 교사 명령이 듣는다
    send(t.s, { t: 'setTeam', id: aw.you, team: 2 });
    expect(room.players.get(aw.you)!.team).toBe(2);
    // 끊겼던 다: 옛 token 은 사라졌고 새로 들어온다(이름은 클라 net 이 기억)
    const c2 = connect();
    send(c2.s, { t: 'hello', name: '다', role: 'student', token: c.w.token });
    expect(c2.c.last('welcome')).toMatchObject({ room: room.code, you: 3 });
    send(late.s, { t: 'hello', name: '늦음', role: 'student' });
    expect(late.c.last('welcome')?.room).toBe(room.code);
    send(t.s, { t: 'admin', cmd: 'new' });
    expect(t.c.last('error')?.code).toBe('notAllowed');              // 새 판은 아직 안 끝남
  });
  it('a PIN teacher after the end opens the next class too (same move)', () => {
    const t = teacher();
    const a = student('');
    begin(t.s);
    send(t.s, { t: 'admin', cmd: 'end' });
    const t2 = teacher('shared', 4);
    expect(t2.code).not.toBe(t.code);
    expect(a.c.last('welcome')?.room).toBe(t2.code);
    expect(t.c.last('welcome')?.room).toBe(t2.code);
    expect(t2.room.teams).toBe(4);
  });
  it('late joiner at night: fewest-member team among the live ones, outside that team\'s start-room front door, 5s grace, welcome.late', () => {
    const t = teacher('shared', 4);
    const ss = ['가', '나', '다'].map((n) => student('', n));
    send(t.s, { t: 'setTeam', id: ss[0]!.id, team: 1 });
    send(t.s, { t: 'setTeam', id: ss[1]!.id, team: 1 });
    send(t.s, { t: 'setTeam', id: ss[2]!.id, team: 3 });
    begin(t.s);
    const x = student('', '늦음');
    const p = player(t.room, x.id);
    expect(p.team).toBe(3);                                           // 2·4조는 0명 = 그 판에 없는 조
    expect(x.w).toMatchObject({ phase: 'playing', late: true, pos: doorSpot(3, x.id) });
    const r = getRoom(LAYOUT, SRV.NIGHT_ROOMS[2]!)!;
    expect(x.w.pos!.f).toBe(SRV.NIGHT_FLOOR);
    expect(Math.abs(x.w.pos!.z)).toBeLessThan(1.5);                   // 복도
    expect(x.w.pos!.x).toBeGreaterThan(r.rect.x0); expect(x.w.pos!.x).toBeLessThan((r.rect.x0 + r.rect.x1) / 2);   // 앞문(칠판 쪽)
    expect(x.c.of('intro')).toHaveLength(0);
    expect(x.w.clue).toBe(startClue(PUZZLES, t.code, 3));             // 컷을 못 봐도 자기 조 주번 clue(T3-21b)
    expect(x.w.clue).toBeTruthy();
    chaserAt(t.room, x.id); ticks(Math.floor(CHASER.RESCUE_GRACE_S * 10) - 5);
    expect(p.state).toBe('free');                                     // 풀려날 때와 같은 무적
    now += 600; chaserAt(t.room, x.id); ticks(1);
    expect(p.state).toBe('caught');
    // 다시 붙으면(재접속) late 가 아니다
    const y = student('', '또');
    hub.close(y.s, now);
    const y2 = connect();
    send(y2.s, { t: 'hello', name: '또', role: 'student', token: y.w.token });
    expect(y2.c.last('welcome')?.late).toBeUndefined();
    expect(y2.c.last('welcome')?.clue).toBe(startClue(PUZZLES, t.code, player(t.room, y.w.you).team));   // 새로고침해도 clue
  });
  it('welcome.clue only at night for students: none in lobby/intro welcomes, none for the teacher; follows a night team move (T3-21b)', () => {
    const t = teacher('shared', 4);
    const a = student('', '가');
    expect(a.w.clue).toBeUndefined();                                 // 대기
    send(t.s, { t: 'setTeam', id: a.id, team: 2 });
    send(t.s, { t: 'admin', cmd: 'start' });
    const b = student('', '나');
    expect(b.w.phase).toBe('intro');
    expect(b.w.clue).toBeUndefined();                                 // 컷 도중은 S intro 가 clue 를 준다
    now += RULES.INTRO_S * 1000; hub.tick(now);
    expect(t.room.phase).toBe('playing');
    send(t.s, { t: 'setTeam', id: a.id, team: 4 });                   // 밤에 옮김 → 다시 붙으면 새 조 clue
    hub.close(a.s, now);
    const a2 = connect();
    send(a2.s, { t: 'hello', name: '가', role: 'student', token: a.w.token });
    expect(a2.c.last('welcome')).toMatchObject({ phase: 'playing', clue: startClue(PUZZLES, t.code, 4) });
    const t2 = connect();
    send(t2.s, { t: 'hello', name: '선생님', role: 'teacher', token: t.c.last('welcome')!.token });
    expect(t2.c.last('welcome')?.clue).toBeUndefined();
  });
  it('seats and the chaser start are the same every game: k-th member of team n = 5F 3-n classroomSeats[k], chaser = 2F main office center', () => {
    expect(SRV.NIGHT_FLOOR).toBe('5F');
    expect(HOLD.id).toBe('2f-main-office');
    expect(HOLD.floor).toBe('2F');
    const t = teacher('shared', 6);
    const ss = Array.from({ length: 8 }, (_, i) => student('', `s${i}`));
    const runGame = () => {
      const room = hub.current!;
      ss.forEach((s, i) => send(t.s, { t: 'setTeam', id: s.c.last('welcome')!.you, team: i < 6 ? i + 1 : 1 }));
      send(t.s, { t: 'admin', cmd: 'start' });
      const spots = ss.map((s) => s.c.last('correct')!);
      const c0 = room.chasers.get(0)!;
      const chaser = { floor: c0.floor, x: c0.pos.x, z: c0.pos.z };
      send(t.s, { t: 'admin', cmd: 'end' });
      return { spots, chaser };
    };
    const g1 = runGame();
    g1.spots.forEach((sp, i) => {
      const team = i < 6 ? i + 1 : 1, k = i === 6 ? 1 : i === 7 ? 2 : 0;
      const r = getRoom(LAYOUT, `3-${team}`)!;
      expect(r.floor).toBe('5F');
      expect(sp).toMatchObject({ why: 'spawn', ...seatSpot(team, k)! });
      expect(sp.x > r.rect.x0 && sp.x < r.rect.x1 && sp.z > r.rect.z0 && sp.z < r.rect.z1).toBe(true);
      // 칠판(서쪽 −x)을 본다 — 클라 yaw 규약: 앞 = (−sin yaw, −cos yaw) (T3-21b)
      expect(-Math.sin(sp.yaw!)).toBeCloseTo(-1, 2);
      expect(-Math.cos(sp.yaw!)).toBeCloseTo(0, 2);
      expect(sp.yaw).toBeCloseTo(SEAT_YAW, 2);
    });
    expect(new Set(g1.spots.slice(0, 1).concat(g1.spots.slice(6)).map((q) => `${q.x},${q.z}`)).size).toBe(3);   // 1조 세 명은 서로 다른 좌석
    const hc = roomCenter(HOLD);
    expect(g1.chaser).toEqual({ floor: '2F', x: hc.x, z: hc.z });
    send(t.s, { t: 'admin', cmd: 'new' });
    const g2 = runGame();
    expect(g2.spots).toEqual(g1.spots);
    expect(g2.chaser).toEqual(g1.chaser);
  });
});

describe('start flow: waiting → day cut INTRO_S → night (T3-20, P-26)', () => {
  const lockerClues = PUZZLES.find((q) => q.roomId === '@start')!.variants!.map((v) => v.clue);
  it('start → phase intro (timer stopped) + intro {ts, at, nightAt, clue of that team}; teacher gets no clue', () => {
    const t = teacher();
    const a = student(t.code, '가'), b = student(t.code, '나');
    send(a.s, { t: 'team', team: 1 }); send(b.s, { t: 'team', team: 2 });
    const at = now;
    send(t.s, { t: 'admin', cmd: 'start' });
    expect(t.room.phase).toBe('intro');
    expect(a.c.last('phase')).toEqual({ t: 'phase', phase: 'intro', endsAt: null });
    for (const [q, team] of [[a, 1], [b, 2]] as const) {
      const m = q.c.last('intro')!;
      expect(m).toEqual({ t: 'intro', ts: at, at, nightAt: at + RULES.INTRO_S * 1000, clue: startClue(PUZZLES, t.code, team) });
      expect(lockerClues).toContain(m.clue);
    }
    expect(t.c.last('intro')).toEqual({ t: 'intro', ts: at, at, nightAt: at + RULES.INTRO_S * 1000 });
    expect(a.c.of('announce')).toHaveLength(0);                       // 프롤로그(B0)는 밤 시계 0초에
  });
  describe('waiting for devices that are still building the 3D (C load, T5-85)', () => {
    const loads = (c: FakeConn) => c.last('roster')!.players.map((p) => p.load);
    it('start waits until every announced device is ready, telling everyone how many are left', () => {
      const t = teacher();
      const a = student(t.code), b = student(t.code), old = student(t.code);     // old = a client that never announces: not waited for
      send(a.s, { t: 'load', pct: 0 }); send(b.s, { t: 'load', pct: 0 });
      hub.tick(now += 100);
      expect(loads(t.c)).toEqual([0, 0, undefined]);
      send(t.s, { t: 'admin', cmd: 'start' });
      expect(t.room.phase).toBe('lobby');
      const until = now + RULES.READY_WAIT_S * 1000;
      for (const q of [t, a, b, old]) expect(q.c.last('starting')).toEqual({ t: 'starting', left: 2, until });
      now += 3000;
      send(a.s, { t: 'load', pct: 100 });
      expect(b.c.last('starting')).toEqual({ t: 'starting', left: 1, until });
      hub.tick(now += 100);
      expect(loads(t.c)).toEqual([undefined, 0, undefined]);
      send(b.s, { t: 'load', pct: 100 });
      expect(t.room.phase).toBe('intro');
      expect(a.c.last('intro')).toMatchObject({ at: now, nightAt: now + RULES.INTRO_S * 1000 });     // the cut starts when the last one is ready
      expect(loads(t.c)).toEqual([undefined, undefined, undefined]);
    });
    it('gives up after READY_WAIT_S; a second start, or the slow device leaving, starts at once', () => {
      const wait = () => { freshHub(); const t = teacher(), a = student(t.code), b = student(t.code); send(a.s, { t: 'load', pct: 40 }); send(t.s, { t: 'admin', cmd: 'start' }); expect(t.room.phase).toBe('lobby'); return { t, a, b }; };
      const x = wait();
      hub.tick(now += RULES.READY_WAIT_S * 1000 - 1); expect(x.t.room.phase).toBe('lobby');
      hub.tick(now += 1); expect(x.t.room.phase).toBe('intro');
      const y = wait();
      send(y.t.s, { t: 'admin', cmd: 'start' }); expect(y.t.room.phase).toBe('intro');
      const z = wait();
      hub.close(z.a.s, now); hub.tick(now += 100); expect(z.t.room.phase).toBe('intro');
      const e = wait();
      send(e.t.s, { t: 'admin', cmd: 'end' }); hub.tick(now += RULES.READY_WAIT_S * 2000); expect(e.t.room.phase).toBe('ended');     // ended while waiting stays ended
    });
    it('a reconnect forgets the old state; outside the lobby load is ignored; odd values are dropped', () => {
      const t = teacher(), a = student(t.code);
      send(a.s, { t: 'load', pct: 10 });
      const again = connect(); send(again.s, { t: 'hello', name: '', role: 'student', token: a.w!.token });
      expect(player(t.room, a.id).load).toBeNull();
      for (const pct of [-1, 101, 1.5, '3', null]) send(again.s, { t: 'load', pct });
      expect(player(t.room, a.id).load).toBeNull();
      send(t.s, { t: 'admin', cmd: 'start' }); expect(t.room.phase).toBe('intro');
      send(again.s, { t: 'load', pct: 5 }); expect(player(t.room, a.id).load).toBeNull();
    });
  });
  it('five minutes before the end: one announce timeWarn with her line (STORY B4); a pause moves it', () => {
    const t = teacher(), a = student(t.code);
    begin(t.s);
    const warns = () => a.c.of('announce').filter((m) => m.kind === 'timeWarn');
    now = t.room.endsAt! - RULES.TIME_WARN_MIN * 60_000 - 1; hub.tick(now); expect(warns()).toHaveLength(0);
    send(t.s, { t: 'admin', cmd: 'pause' }); now += 60_000; hub.tick(now); expect(warns()).toHaveLength(0);
    send(t.s, { t: 'admin', cmd: 'resume' }); hub.tick(now); expect(warns()).toHaveLength(0);
    hub.tick(now += 1); expect(warns()).toEqual([{ t: 'announce', kind: 'timeWarn', text: (LINES.chaser as Record<string, string[]>).fiveMin![0] }]);
    hub.tick(now += 1000); expect(warns()).toHaveLength(1);
    expect(t.c.of('announce').filter((m) => m.kind === 'timeWarn')).toHaveLength(1);     // the class speaker chimes too
  });
  it('during the cut: input dropped, pause refused, the chaser stands in the main office; at nightAt the night clock starts', () => {
    const t = teacher();
    const a = student(t.code);
    send(t.s, { t: 'admin', cmd: 'start' });
    const nightAt = a.c.last('intro')!.nightAt;
    const seat = { ...player(t.room, a.id) };
    const hc = roomCenter(HOLD);
    for (let i = 0; i < 5; i++) {
      now += 100;
      send(a.s, { t: 'pose', f: seat.f, x: seat.x + 0.2 * (i + 1), z: seat.z, yaw: 0, run: 0, crouch: 0 });
      send(a.s, { t: 'land' });
      hub.tick(now);
    }
    expect(player(t.room, a.id)).toMatchObject({ x: seat.x, z: seat.z });
    expect(a.c.of('noise')).toHaveLength(0);
    send(t.s, { t: 'admin', cmd: 'pause' });
    expect(t.c.last('error')?.code).toBe('notAllowed');
    expect(t.room.phase).toBe('intro');
    while (now + 100 < nightAt) { now += 100; hub.tick(now); }
    expect(t.room.chasers.get(0)).toMatchObject({ floor: HOLD.floor, pos: hc });
    expect(t.room.endsAt).toBeNull();
    now += 100; hub.tick(now);
    expect(t.room.phase).toBe('playing');
    expect(a.c.last('phase')).toEqual({ t: 'phase', phase: 'playing', endsAt: nightAt + RULES.GAME_MIN * 60_000 });
    expect(a.c.last('announce')?.kind).toBe('story');
    ticks(20);
    expect(t.room.chasers.get(0)!.pos).not.toEqual(hc);              // 밤부터 움직인다
  });
  it('joining during the cut: auto team among live teams, next free seat, welcome phase intro + intro (late in the cut), no late flag', () => {
    const t = teacher('shared', 4);
    const a = student(t.code, '가'), b = student(t.code, '나');
    send(a.s, { t: 'team', team: 2 }); send(b.s, { t: 'team', team: 2 });
    const c = student(t.code, '다');
    send(c.s, { t: 'team', team: 4 });
    send(t.s, { t: 'admin', cmd: 'start' });
    const at = now;
    now += 5000; hub.tick(now);
    const x = student(t.code, '컷중');
    expect(player(t.room, x.id).team).toBe(4);                        // 1·3조는 0명이라 없다, 4조(1명) < 2조(2명)
    expect(x.w).toMatchObject({ phase: 'intro', endsAt: null, pos: seatSpot(4, 1) });
    expect(x.w.late).toBeUndefined();
    expect(x.c.last('intro')).toEqual({ t: 'intro', ts: now, at, nightAt: at + RULES.INTRO_S * 1000, clue: startClue(PUZZLES, t.code, 4) });
    // 컷 도중 재접속: intro 를 다시 받는다
    hub.close(a.s, now);
    const a2 = connect();
    send(a2.s, { t: 'hello', name: '가', role: 'student', token: a.c.last('welcome')!.token });
    expect(a2.c.last('intro')).toMatchObject({ at, clue: startClue(PUZZLES, t.code, 2) });
    expect(a2.c.last('welcome')?.pos).toEqual(seatSpot(2, 0));
    // 교사 재접속도
    hub.close(t.s, now);
    const t2 = connect();
    send(t2.s, { t: 'hello', name: '', role: 'teacher', token: t.c.last('welcome')!.token });
    expect(t2.c.last('intro')).toEqual({ t: 'intro', ts: now, at, nightAt: at + RULES.INTRO_S * 1000 });
  });
  it('teacher moves a student during the cut: next seat in the new team, intro again with the new clue', () => {
    const t = teacher();
    const a = student(t.code, '가'), b = student(t.code, '나');
    send(a.s, { t: 'team', team: 1 }); send(b.s, { t: 'team', team: 3 });
    send(t.s, { t: 'admin', cmd: 'start' });
    send(t.s, { t: 'setTeam', id: a.id, team: 3 });
    expect(player(t.room, a.id)).toMatchObject({ team: 3, desk: 1, ...seatSpot(3, 1)! });
    expect(a.c.last('correct')).toMatchObject({ why: 'spawn', ...seatSpot(3, 1)! });
    expect(a.c.last('intro')?.clue).toBe(startClue(PUZZLES, t.code, 3));
  });
  it('teacher changes the room count and mode while waiting (setup to all); a room with students moves to a free place; fixed after start', () => {
    const t = teacher('shared', 6);
    const a = student(t.code, '가'), b = student(t.code, '나');
    send(a.s, { t: 'team', team: 6 }); send(b.s, { t: 'team', team: 2 });
    send(t.s, { t: 'admin', cmd: 'teams', arg: 4 });
    expect(t.room.teams).toBe(4);
    expect(a.c.last('setup')).toMatchObject({ t: 'setup', teams: 4, mode: 'shared', difficulty: 'easy' });
    expect(a.c.last('roster')!.players.map((p) => p.team)).toEqual([1, 2]);      // 6번 방 → 앞의 빈자리 1번(T5-105)
    send(t.s, { t: 'admin', cmd: 'teams', arg: 1 });                                // 학생이 있는 방보다 적게는 못 줄인다
    expect(t.c.last('error')?.code).toBe('roomsInUse'); expect(t.room.teams).toBe(4);
    send(t.s, { t: 'admin', cmd: 'teams', arg: 99 });                // 범위 밖은 가까운 값
    expect(t.room.teams).toBe(RULES.MAX_TEAMS);
    send(t.s, { t: 'admin', cmd: 'mode', arg: 'separate' });
    expect(b.c.last('setup')).toMatchObject({ t: 'setup', teams: RULES.MAX_TEAMS, mode: 'separate', difficulty: 'easy' });
    send(t.s, { t: 'admin', cmd: 'mode', arg: 'both' });
    expect(t.c.last('error')?.code).toBe('notAllowed');
    send(a.s, { t: 'admin', cmd: 'teams', arg: 4 });
    expect(a.c.last('error')?.code).toBe('notAllowed');
    expect(student(t.code, '다').w).toMatchObject({ teams: RULES.MAX_TEAMS, mode: 'separate' });
    send(t.s, { t: 'admin', cmd: 'start' });
    const n = t.c.of('error').length;
    send(t.s, { t: 'admin', cmd: 'teams', arg: 4 });
    send(t.s, { t: 'admin', cmd: 'mode', arg: 'shared' });
    expect(t.c.of('error')).toHaveLength(n + 2);
    expect(t.room).toMatchObject({ teams: RULES.MAX_TEAMS, mode: 'separate' });
  });
  it('difficulty (T3-28): default easy, teacher changes it while waiting (setup + welcome), the night chaser uses it, fixed after start, kept on admin new', () => {
    const t = teacher('shared', 6);
    const a = student(t.code, '가');
    expect(t.room.difficulty).toBe('easy');
    expect(t.c.last('welcome')).toMatchObject({ difficulty: 'easy' });
    expect(a.w).toMatchObject({ difficulty: 'easy' });
    send(t.s, { t: 'admin', cmd: 'difficulty', arg: 'hard' });
    expect(a.c.last('setup')).toEqual({ t: 'setup', teams: 6, mode: 'shared', difficulty: 'hard', rooms: [] });
    send(t.s, { t: 'admin', cmd: 'difficulty', arg: 'insane' });
    expect(t.c.last('error')?.code).toBe('notAllowed');
    send(a.s, { t: 'admin', cmd: 'difficulty', arg: 'easy' });
    expect(a.c.last('error')?.code).toBe('notAllowed');                // 학생은 안 됨
    expect(student(t.code, '나').w).toMatchObject({ difficulty: 'hard' });   // 늦게 온 학생도 같은 값
    begin(t.s);
    expect(t.room.chasers.get(0)!.tune).toEqual(DIFFICULTY.hard);
    const n = t.c.of('error').length;
    send(t.s, { t: 'admin', cmd: 'difficulty', arg: 'normal' });       // 밤에는 안 됨
    send(t.s, { t: 'admin', cmd: 'pause' });
    send(t.s, { t: 'admin', cmd: 'difficulty', arg: 'normal' });       // 일시정지 중에도 안 됨
    expect(t.c.of('error')).toHaveLength(n + 2);
    expect(t.room.difficulty).toBe('hard');
    send(t.s, { t: 'admin', cmd: 'end' });
    send(t.s, { t: 'admin', cmd: 'new' });
    expect(hub.current!.difficulty).toBe('hard');                      // 새 판은 그대로
    expect(t.c.last('welcome')).toMatchObject({ phase: 'lobby', difficulty: 'hard' });
  });
  it('end during the cut: the night never starts', () => {
    const t = teacher();
    student(t.code);
    send(t.s, { t: 'admin', cmd: 'start' });
    send(t.s, { t: 'admin', cmd: 'end' });
    now += RULES.INTRO_S * 1000 + 100; hub.tick(now);
    expect(t.room.phase).toBe('ended');
    expect(t.c.of('phase').map((m) => m.phase)).toEqual(['intro', 'ended']);
  });
});

describe('first five minutes: code puzzle, team rewards, teamStatus, exit (T4-1a)', () => {
  const LOCKER = PUZZLES.find((q) => q.id === 'p-5f-locker')!;
  const EXIT_ROOM = getRoom(LAYOUT, '1f-door-main')!;
  /** 1조 a·b, 2조 c. 밤 시작 자리 = 각 조 시작 교실 좌석(5층 3-1·3-2). 교무부장님은 멀리 */
  function night() {
    const t = teacher();
    const a = student(t.code, 'a'), b = student(t.code, 'b'), c = student(t.code, 'c');
    send(t.s, { t: 'setTeam', id: a.id, team: 1 }); send(t.s, { t: 'setTeam', id: b.id, team: 1 }); send(t.s, { t: 'setTeam', id: c.id, team: 2 });
    begin(t.s);
    chaserAway(t.room);
    return { t, a, b, c };
  }
  const answerOf = (code: string, team: number) => pickVariant(LOCKER, code, team)!.answer as string;
  const afterWelcome = (c: FakeConn) => c.msgs[c.msgs.map((m) => m.t).lastIndexOf('welcome') + 1];
  function toExit(room: Room, id: number, dx = 0) {
    const c = roomCenter(EXIT_ROOM);
    room.place(player(room, id), { f: EXIT_ROOM.floor, x: c.x + dx, z: c.z, yaw: 0 }, 'spawn', now);
  }

  it('memo skeleton in every student welcome; empty teamStatus to each student when the night begins', () => {
    const { t, a, c } = night();
    expect(a.w.memo).toEqual(memoSkeleton(PUZZLES));
    expect(JSON.stringify(a.w.memo)).not.toContain(answerOf(t.code, 1));   // 정답·단서 없음
    expect(t.c.last('welcome')!.memo).toEqual(memoSkeleton(PUZZLES));      // 교사 화면의 조별 '지금 할 일'(T5-104). 답은 없다
    expect(a.c.last('teamStatus')!.status).toMatchObject({ team: 1, keys: [], solved: [], items: [], notes: [], escapedRank: null });
    expect(c.c.last('teamStatus')!.status.team).toBe(2);
    expect(t.c.of('teamStatus')).toHaveLength(0);
  });

  it('teammate A solves the locker → A gets the reward paper, B gets flashlight in the same teamStatus, other team unchanged', () => {
    const { t, a, b, c } = night();
    send(a.s, { t: 'puzzleOpen', id: LOCKER.id });
    expect(a.c.last('puzzle')).toEqual({ t: 'puzzle', id: LOCKER.id, prompt: LOCKER.prompt, clue: startClue(PUZZLES, t.code, 1), len: 4 });
    const cBefore = c.c.last('teamStatus')!;
    const nc = c.c.msgs.length;
    send(a.s, { t: 'puzzleTry', id: LOCKER.id, answer: '0000' === answerOf(t.code, 1) ? '9999' : '0000' });
    expect(a.c.last('puzzleResult')).toEqual({ t: 'puzzleResult', id: LOCKER.id, ok: false });
    send(a.s, { t: 'puzzleTry', id: LOCKER.id, answer: answerOf(t.code, 1) });   // 너무 빨리
    expect(a.c.last('error')?.code).toBe('cooldown');
    now += SRV.PUZZLE_TRY_MS;
    send(a.s, { t: 'puzzleTry', id: LOCKER.id, answer: answerOf(t.code, 1) });
    expect(a.c.last('puzzleResult')).toEqual({ t: 'puzzleResult', id: LOCKER.id, ok: true, reward: { item: 'flashlight', note: 'n1', lead: LOCKER.lead } });
    const sa = a.c.last('teamStatus')!.status, sb = b.c.last('teamStatus')!.status;
    expect(sb).toEqual(sa);
    expect(sb).toMatchObject({ team: 1, solved: [LOCKER.id], items: ['flashlight'], notes: ['n1'], keys: [] });
    expect(sb.score).toBe(SCORE.PUZZLE + (LOCKER.reward.score ?? 0));
    expect(c.c.last('teamStatus')).toEqual(cBefore);
    expect(c.c.msgs.slice(nc).some((m) => m.t === 'teamStatus' || m.t === 'puzzleResult')).toBe(false);
    ticks(1);
    expect(c.c.last('board')!.teams.find((q) => q.team === 2)).toMatchObject({ items: [], solved: [], score: 0 });
    // 조가 이미 풀었다 → B 가 열어도 거부. 2조는 자기 교실에서 자기 변형으로
    now += 1000;
    send(b.s, { t: 'puzzleOpen', id: LOCKER.id });
    expect(b.c.last('error')?.code).toBe('notAllowed');
    send(c.s, { t: 'puzzleOpen', id: LOCKER.id });
    expect(c.c.last('puzzle')!.clue).toBe(startClue(PUZZLES, t.code, 2));
  });

  it('server checks: outside the room, unknown id, requires, caught student', () => {
    const { t, a } = night();
    send(a.s, { t: 'puzzleOpen', id: 'nope' });
    expect(a.c.last('error')?.code).toBe('notAllowed');
    send(a.s, { t: 'puzzleOpen', id: 'p-4f-piano' });                       // 다른 방
    expect(a.c.last('error')?.code).toBe('notAllowed');
    const before = a.c.of('puzzle').length;
    t.room.place(player(t.room, a.id), t.room.spawnSpot(SRV.NIGHT_FLOOR, a.id), 'spawn', now);   // 5층 복도(교실 밖)
    send(a.s, { t: 'puzzleOpen', id: LOCKER.id });
    send(a.s, { t: 'puzzleTry', id: LOCKER.id, answer: answerOf(t.code, 1) });
    expect(a.c.of('puzzle')).toHaveLength(before);
    expect(a.c.of('puzzleResult')).toHaveLength(0);
    // 잡힌 학생: standUp 말고는 notAllowed, pose 는 조용히
    chaserAt(t.room, a.id); ticks(1);
    expect(player(t.room, a.id).state).toBe('caught');
    const ne = a.c.of('error').length;
    for (const m of [{ t: 'puzzleOpen', id: LOCKER.id }, { t: 'useExit' }, { t: 'land' }, { t: 'hide', spot: 'x' }]) send(a.s, m);
    expect(a.c.of('error').slice(ne).map((e) => e.code)).toEqual(['notAllowed', 'notAllowed', 'notAllowed', 'notAllowed']);
  });

  it('third wrong answer of the team makes a puzzleFail noise at the student', () => {
    const { t, a, b } = night();
    const wrong = answerOf(t.code, 1) === '0000' ? '9999' : '0000';
    for (const s of [a, b, a]) { now += SRV.PUZZLE_TRY_MS; send(s.s, { t: 'puzzleTry', id: LOCKER.id, answer: wrong }); }
    const n = b.c.of('noise').filter((q) => q.kind === 'puzzleFail');
    expect(n).toHaveLength(1);
    expect(n[0]).toMatchObject({ f: SRV.NIGHT_FLOOR, x: player(t.room, a.id).x });
  });

  it('flashlight on/off is per student, counts only once the team has it, survives a reload, and a new night starts lit (T5-89)', () => {
    const { t, a, b } = night(), dark = (id: number) => t.room.chaserPlayer(player(t.room, id), now).dark;
    send(a.s, { t: 'flash', on: false });
    expect(dark(a.id)).toBeUndefined();                       // 아직 손전등이 없다: 지금까지와 같다
    now += SRV.PUZZLE_TRY_MS;
    send(a.s, { t: 'puzzleTry', id: LOCKER.id, answer: answerOf(t.code, 1) });
    expect(dark(a.id)).toBe(true);
    expect(dark(b.id)).toBeUndefined();                       // 조원은 켜 둔 채
    const r = connect();
    send(r.s, { t: 'hello', name: 'a', role: 'student', token: a.w.token });
    expect(r.c.last('welcome')!.flash).toBe(false);
    send(r.s, { t: 'flash', on: true });
    expect(dark(a.id)).toBeUndefined();
    send(r.s, { t: 'flash', on: 1 } as never);                // 모양이 틀린 값은 버린다
    expect(dark(a.id)).toBeUndefined();
    expect(b.w.flash).toBeUndefined();
  });

  it('late joiner 3 minutes into the night and token reconnect get the team status right after welcome', () => {
    const { t, a } = night();
    now += SRV.PUZZLE_TRY_MS;
    send(a.s, { t: 'puzzleTry', id: LOCKER.id, answer: answerOf(t.code, 1) });
    now += 180_000; hub.tick(now);
    const d = student(t.code, 'd');
    expect(d.w.late).toBe(true);
    expect(d.w.memo).toEqual(memoSkeleton(PUZZLES));
    const team = player(t.room, d.id).team;
    expect(afterWelcome(d.c)).toEqual({ t: 'teamStatus', status: t.room.statusOf(team) });
    // a 새로고침(token 재접속): 손전등이 처음부터 켜지게
    const r = connect();
    send(r.s, { t: 'hello', name: 'a', role: 'student', token: a.w.token });
    expect(afterWelcome(r.c)).toMatchObject({ t: 'teamStatus', status: { team: 1, items: ['flashlight'] } });
    // 밤에 교사가 2조로 옮기면 새 조 진행
    send(t.s, { t: 'setTeam', id: a.id, team: 2 });
    expect(r.c.last('teamStatus')!.status).toMatchObject({ team: 2, items: [] });
  });

  it('broadcast key is team property: a teammate who did not solve can use it', () => {
    const { t, a, b } = night();
    t.room.prog(1).items.push('broadcastKey');
    const studio = getRoom(LAYOUT, '1f-broadcast')!;
    const c = roomCenter(studio);
    t.room.place(player(t.room, b.id), { f: studio.floor, x: c.x, z: c.z, yaw: 0 }, 'spawn', now);
    send(b.s, { t: 'broadcast', floor: '3F' });
    expect(b.c.last('announce')).toMatchObject({ kind: 'broadcast', floor: '3F' });
    expect(a.c.last('announce')).toMatchObject({ kind: 'broadcast' });
  });

  it('exit: needs 3 keys (BONUS counts) and a majority of the team in the hall; whole team escapes; last team out ends the game', () => {
    const { t, a, b, c } = night();
    toExit(t.room, a.id);
    send(a.s, { t: 'useExit' });
    expect(a.c.last('error')).toMatchObject({ code: 'notAllowed', msg: expect.stringContaining('열쇠') });
    t.room.prog(1).keys.push('A', 'BONUS', 'C');
    send(a.s, { t: 'useExit' });                                                // b 는 5층 → 1/2 는 과반 아님
    expect(a.c.last('error')).toMatchObject({ code: 'notAllowed', msg: expect.stringContaining('절반') });
    toExit(t.room, b.id, 0.4);
    send(a.s, { t: 'useExit' });
    expect(a.c.last('announce')).toMatchObject({ kind: 'escape' });
    expect(c.c.last('announce')).toMatchObject({ kind: 'escape' });
    expect([player(t.room, a.id).state, player(t.room, b.id).state]).toEqual(['escaped', 'escaped']);
    const s1 = b.c.last('teamStatus')!.status;
    expect(s1.escapedRank).toBe(1);
    expect(s1.score).toBe(SCORE.ESCAPE[0]);
    expect(t.c.last('board')!.teams[0]!.escapedRank).toBe(1);
    expect(t.room.phase).toBe('playing');                                      // 2조가 남았다
    // 2조 혼자: 1/1 과반
    t.room.prog(2).keys.push('A', 'B', 'C');
    toExit(t.room, c.id);
    send(c.s, { t: 'useExit' });
    expect(c.c.last('teamStatus')!.status.escapedRank).toBe(2);
    expect(t.room.phase).toBe('ended');
    expect(t.c.last('end')!.teams[1]!.score).toBe(SCORE.ESCAPE[1]);
  });

  it('solo walk-through with only what the client is told: wake at the seat → chalkboard clue → locker → flashlight', () => {
    const t = teacher('shared', 4);
    const me = student(t.code, '나');
    begin(t.s);
    chaserAway(t.room);
    const clue = me.c.last('intro')!.clue!;                                     // 칠판 구석 '오늘 주번 ○번, ○번'
    expect(me.c.last('correct')).toMatchObject({ f: '5F', why: 'spawn' });     // 시작 교실 좌석에서 깨어남
    const code = (clue.match(/\d+/g) ?? []).slice(0, 2).map((n) => n.padStart(2, '0')).join('');
    send(me.s, { t: 'puzzleOpen', id: LOCKER.id });
    expect(me.c.last('puzzle')!.prompt).toBe(LOCKER.prompt);
    now += SRV.PUZZLE_TRY_MS;
    send(me.s, { t: 'puzzleTry', id: LOCKER.id, answer: code });
    expect(me.c.last('puzzleResult')).toMatchObject({ ok: true, reward: { item: 'flashlight' } });
    expect(memoView(me.c.last('teamStatus')!.status, me.w.memo!).now).toMatchObject({ kind: 'row', row: { line: keyLineOrder(1)[0] } });
  });
});

describe('three key pieces: she comes running (T5-96)', () => {
  function threeKeys() {
    const t = teacher(), a = student(t.code, 'a'), b = student(t.code, 'b'), c = student(t.code, 'c');
    send(t.s, { t: 'setTeam', id: a.id, team: 1 }); send(t.s, { t: 'setTeam', id: b.id, team: 1 }); send(t.s, { t: 'setTeam', id: c.id, team: 2 });
    begin(t.s); chaserAway(t.room); ticks(1);
    const at = getRoom(LAYOUT, '1f-chem')!, m = roomCenter(at);
    t.room.place(player(t.room, a.id), { f: at.floor, x: m.x, z: m.z, yaw: 0 }, 'spawn', now);
    t.room.prog(1).solved.push('p-5f-locker', 'p-2f-tray'); t.room.prog(1).keys.push('A', 'B');
    const q = PUZZLES.find((p) => p.id === 'p-1f-indicator')!;
    send(a.s, { t: 'puzzleTry', id: q.id, answer: pickVariant(q, t.code, 1)!.answer });
    return { t, a, b, c };
  }
  const storyOver = (c: { of(t: 'announce'): { kind: string }[] }) => { for (let i = 0; i < 400 && !c.of('announce').some((m) => m.kind === 'rush'); i++) ticks(1); };
  const rushOf = (c: { of(t: 'announce'): { kind: string; text: string; floor?: string }[] }) => c.of('announce').filter((m) => m.kind === 'rush');
  it('only that team hears it, once, with the floor she is on; after RUSH_WAIT_S she heads for their floor', () => {
    const { t, a, b, c } = threeKeys();
    expect(a.c.last('puzzleResult')).toMatchObject({ ok: true, reward: { key: 'C' } });
    // T5-125: first the last picture and the list of tonight, and only then does she come
    expect(rushOf(a.c)).toHaveLength(0); storyOver(a.c); expect(a.c.of('story').map((m) => m.id)).toEqual(['p-1f-indicator', LIST]); expect(b.c.of('story')).toEqual(a.c.of('story')); expect(c.c.of('story')).toHaveLength(0);
    expect(rushOf(a.c)).toHaveLength(1); expect(rushOf(b.c)).toHaveLength(1); expect(rushOf(c.c)).toHaveLength(0);
    expect(rushOf(a.c)[0]!.text).not.toContain('{'); expect(rushOf(a.c)[0]!.floor).toBe(t.room.chasers.get(0)!.floor);
    ticks(CHASER.RUSH_WAIT_S * 10 - 2);
    expect(t.room.chasers.get(0)!.lure).toBeNull();
    ticks(4);
    const s = t.room.chasers.get(0)!;
    expect(s.mode).toBe('SUSPECT'); expect(s.lure).toMatchObject({ until: null }); expect(s.tasks[0]).toMatchObject({ k: 'go', fast: true });
    expect(s.lure!.floor).toBe(player(t.room, a.id).f);
    const m2 = roomCenter(getRoom(LAYOUT, '3-1')!), at0 = s.suspectAt!.pos.x;
    t.room.place(player(t.room, a.id), { f: '5F', x: m2.x, z: m2.z, yaw: 0 }, 'spawn', now); ticks(30);
    expect(t.room.chasers.get(0)!.suspectAt?.pos.x ?? at0).toBe(at0);          // 따라다니지 않는다: 처음 그 자리로만
    t.room.prog(1).keys.push('BONUS'); ticks(5);
    expect(rushOf(a.c)).toHaveLength(1);
  });
  it('a broadcast turns her away', () => {
    const { t, a, b } = threeKeys(); storyOver(a.c);
    ticks(CHASER.RUSH_WAIT_S * 10 + 2);
    const studio = getRoom(LAYOUT, '1f-broadcast')!, m = roomCenter(studio);
    t.room.place(player(t.room, b.id), { f: studio.floor, x: m.x, z: m.z, yaw: 0 }, 'spawn', now);
    giveItem(t.room, b.id, 'broadcastKey');
    send(b.s, { t: 'broadcast', floor: '6F' }); ticks(45);
    expect(t.room.chasers.get(0)!.lure?.floor).toBe('6F');
  });
  it('nobody free to run to: she is not told where they hide', () => {
    const { t, a, b } = threeKeys(); storyOver(a.c);
    for (const x of [a, b]) player(t.room, x.id).state = 'hidden';
    ticks(CHASER.RUSH_WAIT_S * 10 + 5);
    expect(t.room.chasers.get(0)!.lure).toBeNull();
  });
});

describe('story time: the whole team reads one picture at the same moment and is left alone (T5-125)', () => {
  const LOCK = PUZZLES.find((p) => p.id === 'p-5f-locker')!;
  function night(separate: boolean) {
    const t = teacher(), a = student(t.code, 'a'), b = student(t.code, 'b'), c = student(t.code, 'c');
    if (separate) send(t.s, { t: 'admin', cmd: 'mode', arg: 'separate' });
    send(t.s, { t: 'setTeam', id: a.id, team: 1 }); send(t.s, { t: 'setTeam', id: b.id, team: 1 }); send(t.s, { t: 'setTeam', id: c.id, team: 2 });
    begin(t.s); chaserAway(t.room); ticks(1);
    return { t, a, b, c, wk: separate ? 1 : 0 };
  }
  const solve = (r: Room, id: number, puzzle = LOCK) => { (r as unknown as { solve(p: Player, q: typeof LOCK): void }).solve(player(r, id), puzzle); };
  const M = (ticksN: number) => ticksN / 10;
  it('one message, the same times for both, nothing for the others; the lock opens first', () => {
    const { t, a, b, c } = night(true); solve(t.room, a.id); ticks(1);
    const m = a.c.last('story')!;
    expect(m).toMatchObject({ id: LOCK.id, ts: now }); expect(m.at - now).toBe(STORY.LEAD_S * 1000); expect((m.until - m.at) / 1000).toBeGreaterThanOrEqual(STORY.MIN_S); expect((m.until - m.at) / 1000).toBeLessThanOrEqual(STORY.MAX_S);
    expect(b.c.last('story')).toEqual(m); expect(c.c.of('story')).toHaveLength(0);
    ticks(200); expect(a.c.of('story')).toHaveLength(1);
  });
  it('a school of their own: she stands still in the middle of a chase, and goes on CALM_S after the page has closed', () => {
    const { t, a, b, wk } = night(true), hall = { f: '4F' as const, x: 40, z: 0, yaw: 0 };
    t.room.place(player(t.room, a.id), hall, 'spawn', now); t.room.place(player(t.room, b.id), { ...hall, f: '6F' }, 'spawn', now);
    t.room.chasers.set(wk, createChaser('4F', { x: 58, z: 0 }, 3, Math.PI)); for (let i = 0; i < 40 && t.room.chasers.get(wk)!.mode !== 'CHASE'; i++) ticks(1);
    expect(t.room.chasers.get(wk)!.mode).toBe('CHASE');
    solve(t.room, b.id); ticks(1); const from = { ...t.room.chasers.get(wk)!.pos }, m = a.c.last('story')!; let still = 0;
    while (t.room.chasers.get(wk)!.pos.x === from.x && still < 400) { ticks(1); still++; }
    expect(now).toBeGreaterThanOrEqual(m.until + STORY.CALM_S * 1000); expect(now).toBeLessThan(m.until + STORY.CALM_S * 1000 + 400); expect(M(still)).toBeLessThan(14);
    expect(t.room.chasers.get(wk)!.mode).toBe('CHASE'); expect(player(t.room, a.id).state).toBe('free');
  });
  it('one building for all: she goes on with the others and does not see the ones who read', () => {
    const { t, a, wk } = night(false); solve(t.room, a.id); ticks(1);
    const m = a.c.last('story')!; expect(player(t.room, a.id).graceUntil).toBe(m.until + STORY.CALM_S * 1000);
    const c = t.room.chasers.get(wk)!, t0 = c.t; ticks(20); expect(t.room.chasers.get(wk)!.t).toBeGreaterThan(t0 + 1.5);
  });
  it('two solved at once: one after the other, without a gap', () => {
    const { t, a, b } = night(true); solve(t.room, a.id); ticks(5); solve(t.room, b.id, PUZZLES.find((p) => p.id === 'p-4f-piano')!); ticks(200);
    const [x, y] = a.c.of('story'); expect([x!.id, y!.id]).toEqual(['p-5f-locker', 'p-4f-piano']); expect(y!.at - x!.until).toBeGreaterThanOrEqual(0); expect(y!.at - x!.until).toBeLessThanOrEqual(150);
  });
  it('a teammate has just been caught: their scene first', () => {
    const { t, a, b } = night(true); (t.room as unknown as { catchPlayer(p: Player, n: number): void }).catchPlayer(player(t.room, b.id), now); solve(t.room, a.id);
    ticks(20); expect(a.c.of('story')).toHaveLength(0); ticks(20); expect(a.c.of('story')).toHaveLength(1);
  });
  it('back in the middle: what is left. A pause moves the end, and the page hears of it before the night goes on', () => {
    const { t, a } = night(true); solve(t.room, a.id); ticks(30); const m = a.c.last('story')!;
    send(t.s, { t: 'admin', cmd: 'pause' }); ticks(300); send(t.s, { t: 'admin', cmd: 'resume' });
    const again = a.c.last('story')!; expect(again.until - m.until).toBe(30_000); expect(again.until - again.ts).toBe(m.until - (m.ts + 2900));
    const types = a.c.msgs.map((q) => q.t); expect(types.lastIndexOf('story')).toBeLessThan(types.lastIndexOf('phase'));
    const re = connect(); send(re.s, { t: 'hello', room: '', name: 'a', role: 'student', token: a.w.token }); expect(re.c.last('story')).toMatchObject({ id: LOCK.id, until: again.until });
  });
  it('the hall: the picture waits until she has looked and gone; she walks on while they read', () => {
    const { t, a, wk } = night(true), HALL = PUZZLES.find((p) => p.id === 'p-4f-hall')!, spot = LAYOUT.floors.flatMap((f) => f.hideSpots).find((h) => h.id === 'm45-hall-h1')!, hall = getRoom(LAYOUT, 'm45-hall')!;
    t.room.place(player(t.room, a.id), { f: '4F', x: spot.pos.x, z: spot.pos.z, yaw: 0 }, 'spawn', now); solve(t.room, a.id, HALL); now += 400; send(a.s, { t: 'hide', spot: spot.id });
    const inn = () => { const c = t.room.chasers.get(wk)!; return c.floor === '4F' && c.pos.z < hall.rect.z1 && c.pos.x < hall.rect.x1; };
    let came = false; for (let i = 0; i < 900 && !a.c.of('story').length; i++) { ticks(1); if (inn()) came = true; }
    expect(came).toBe(true); expect(inn()).toBe(false); expect(a.c.last('story')).toMatchObject({ id: HALL.id }); expect(player(t.room, a.id).state).toBe('hidden');
    const at = { ...t.room.chasers.get(wk)!.pos }, f = t.room.chasers.get(wk)!.floor; ticks(20); const c = t.room.chasers.get(wk)!; expect(c.floor !== f || Math.hypot(c.pos.x - at.x, c.pos.z - at.z) > .5).toBe(true);
    expect(player(t.room, a.id).graceUntil).toBeGreaterThan(a.c.last('story')!.until);
  });
  it('lit the hall and ran out: the picture does not wait for the visit', () => {
    const { t, a } = night(true), HALL = PUZZLES.find((p) => p.id === 'p-4f-hall')!, m = roomCenter(getRoom(LAYOUT, 'm45-hall')!);
    t.room.place(player(t.room, a.id), { f: '4F', x: m.x, z: m.z, yaw: 0 }, 'spawn', now); solve(t.room, a.id, HALL); ticks(10); expect(a.c.of('story')).toHaveLength(0);
    t.room.place(player(t.room, a.id), { f: '4F', x: 60, z: 0, yaw: 0 }, 'spawn', now); ticks(8); expect(a.c.of('story')).toHaveLength(1);
  });
});

describe('puzzle engines: sequence, quiz, sync (T4-1)', () => {
  const byId = (id: string) => PUZZLES.find((q) => q.id === id)!;
  const PIANO = byId('p-4f-piano'), PC = byId('p-2f-pc'), SWITCH = byId('p-3f-switch');
  function night() {
    const t = teacher();
    const a = student(t.code, 'a'), b = student(t.code, 'b'), c = student(t.code, 'c');
    send(t.s, { t: 'setTeam', id: a.id, team: 1 }); send(t.s, { t: 'setTeam', id: b.id, team: 1 }); send(t.s, { t: 'setTeam', id: c.id, team: 2 });
    begin(t.s);
    chaserAway(t.room);
    return { t, a, b, c };
  }
  function into(room: Room, id: number, roomId: string, dx = 0) {
    const r = getRoom(LAYOUT, roomId)!;
    const c = roomCenter(r);
    room.place(player(room, id), { f: r.floor, x: c.x + dx, z: c.z, yaw: 0 }, 'spawn', now);
  }

  it('sequence: clue only in the clue room, options only at the piano; requires; right order → the program for the hall', () => {
    const { t, a, b } = night();
    const v = pickVariant(PIANO, t.code, 1)!;
    into(t.room, a.id, '4f-council');
    send(a.s, { t: 'puzzleOpen', id: PIANO.id });
    expect(a.c.last('error')).toMatchObject({ code: 'notAllowed', msg: expect.stringContaining('잠겨') });   // 사물함 먼저
    t.room.prog(1).solved.push('p-5f-locker');
    now += 1000;
    send(a.s, { t: 'puzzleOpen', id: PIANO.id });
    expect(a.c.last('puzzle')).toEqual({ t: 'puzzle', id: PIANO.id, prompt: PIANO.prompt, card: v.card });   // 학생회실: 메모 그림만(풀어 쓴 글은 보내지 않는다)
    send(a.s, { t: 'puzzleTry', id: PIANO.id, answer: v.answer });                                    // 학생회실에서는 못 누름
    expect(a.c.last('error')?.code).toBe('notAllowed');
    into(t.room, b.id, '4f-music');
    send(b.s, { t: 'puzzleOpen', id: PIANO.id });
    expect(b.c.last('puzzle')).toEqual({ t: 'puzzle', id: PIANO.id, prompt: PIANO.prompt, options: PIANO.options });
    const wrong = [...(v.answer as string[])].reverse();
    send(b.s, { t: 'puzzleTry', id: PIANO.id, answer: wrong });
    expect(b.c.last('puzzleResult')).toEqual({ t: 'puzzleResult', id: PIANO.id, ok: false });
    now += SRV.PUZZLE_TRY_MS;
    send(b.s, { t: 'puzzleTry', id: PIANO.id, answer: v.answer });
    expect(b.c.last('puzzleResult')).toEqual({ t: 'puzzleResult', id: PIANO.id, ok: true, reward: { item: 'program', note: 'n2', lead: PIANO.lead } });
    expect(a.c.last('teamStatus')!.status).toMatchObject({ keys: [], items: ['program'], solved: ['p-5f-locker', PIANO.id] });
  });

  it('quiet peek (T5-74): the clue picture only, before its turn too; never an error, nothing from the wrong room', () => {
    const { t, a } = night();
    const v = pickVariant(PIANO, t.code, 1)!;
    const errs = a.c.of('error').length;
    send(a.s, { t: 'puzzleOpen', id: PIANO.id, peek: true });                                          // 아직 시작 교실
    expect(a.c.last('puzzle')).toBeUndefined();
    send(a.s, { t: 'puzzleOpen', id: 'p-5f-locker', peek: true });                                         // 주번 번호는 그림이 없어 글로(칠판에 적는다)
    expect(a.c.last('puzzle')).toEqual({ t: 'puzzle', id: 'p-5f-locker', prompt: '', clue: startClue(PUZZLES, t.code, 1), peek: true });
    into(t.room, a.id, '4f-council');
    send(a.s, { t: 'puzzleOpen', id: PIANO.id, peek: true });                                          // 사물함을 안 풀었어도 메모는 벽에 있다
    expect(a.c.last('puzzle')).toEqual({ t: 'puzzle', id: PIANO.id, prompt: '', card: v.card, peek: true });
    into(t.room, a.id, '4f-music');
    send(a.s, { t: 'puzzleOpen', id: PIANO.id, peek: true });
    expect(a.c.of('puzzle')).toHaveLength(2);
    expect(a.c.of('error')).toHaveLength(errs);
  });

  it('how-to hint (T5-74): only after RULES.HINT_AFTER_FAILS misses of that team, then also when opened again', () => {
    const { t, a, b } = night();
    const v = pickVariant(PIANO, t.code, 1)!, wrong = [...(v.answer as string[])].reverse();
    t.room.prog(1).solved.push('p-5f-locker');
    into(t.room, a.id, '4f-music'); into(t.room, b.id, '4f-music', 0.5);
    for (let i = 1; i <= RULES.HINT_AFTER_FAILS; i++) {
      now += SRV.PUZZLE_TRY_MS;
      send(a.s, { t: 'puzzleTry', id: PIANO.id, answer: wrong });
      expect(a.c.last('puzzleResult')!.hint).toBe(i < RULES.HINT_AFTER_FAILS ? undefined : PIANO.hint);
    }
    send(b.s, { t: 'puzzleOpen', id: PIANO.id });
    expect(b.c.last('puzzle')!.hint).toBe(PIANO.hint);
  });

  it('quiz: questions and choices without answers, all must be right, third miss is loud', () => {
    const { t, a, b } = night();
    t.room.prog(1).solved.push('p-5f-locker');
    into(t.room, a.id, '2f-computer');
    send(a.s, { t: 'puzzleOpen', id: PC.id });
    const items = pickQuiz(PC, QUIZ, t.code, 1);
    const m = a.c.last('puzzle')!;
    expect(m.quiz).toEqual(items.map((x) => ({ q: x.q, choices: x.choices })));
    expect(m.quiz).toHaveLength(PC.quizCount!);
    expect(JSON.stringify(m)).not.toContain('answer');
    const right = items.map((x) => x.answer);
    const wrong = right.map((n, i) => (i === 0 ? (n + 1) % items[0]!.choices.length : n));
    for (let i = 0; i < RULES.QUIZ_FAILS_TO_NOISE; i++) { now += SRV.PUZZLE_TRY_MS; send(a.s, { t: 'puzzleTry', id: PC.id, answer: wrong }); }
    expect(a.c.of('puzzleResult').filter((r) => !r.ok)).toHaveLength(RULES.QUIZ_FAILS_TO_NOISE);
    expect(a.c.of('noise').filter((n) => n.kind === 'puzzleFail')).toHaveLength(1);
    now += SRV.PUZZLE_TRY_MS;
    send(a.s, { t: 'puzzleTry', id: PC.id, answer: right.map(String) });         // 문자열 번호는 틀림
    expect(a.c.last('puzzleResult')!.ok).toBe(false);
    now += SRV.PUZZLE_TRY_MS;
    send(a.s, { t: 'puzzleTry', id: PC.id, answer: right });
    expect(a.c.last('puzzleResult')).toEqual({ t: 'puzzleResult', id: PC.id, ok: true, reward: {} });      // 옛 교지: 열쇠 줄이 아니라 이야기(T5-102)
    expect(b.c.last('teamStatus')!.status.solved).toContain(PC.id);
  });

  it('sync: two teammates press in 2-3 and 1-5 within the window → both get the reward paper; others do not count', () => {
    const { t, a, b, c } = night();
    for (const g of [1, 2]) t.room.prog(g).solved.push('p-5f-locker');
    const [r1, r2] = SWITCH.syncRoomIds!;
    into(t.room, a.id, r1); into(t.room, b.id, r2); into(t.room, c.id, r2, 0.5);
    send(a.s, { t: 'puzzleOpen', id: SWITCH.id });
    expect(a.c.last('puzzle')).toEqual({ t: 'puzzle', id: SWITCH.id, prompt: SWITCH.prompt });
    send(b.s, { t: 'puzzleOpen', id: SWITCH.id });                                // 다른 쪽 방에서도 열림
    expect(b.c.last('puzzle')?.id).toBe(SWITCH.id);
    send(a.s, { t: 'puzzleTry', id: SWITCH.id, answer: 'x' });                    // sync 는 puzzleTry 로 못 품
    expect(a.c.last('error')?.code).toBe('notAllowed');
    send(a.s, { t: 'syncPress', id: SWITCH.id, roomId: r2, down: true });          // 서 있는 방이 아닌 스위치
    expect(a.c.last('error')?.code).toBe('notAllowed');
    const na = a.c.msgs.length;
    send(a.s, { t: 'syncPress', id: SWITCH.id, roomId: r1, down: true });
    send(a.s, { t: 'syncPress', id: SWITCH.id, roomId: r1, down: false });         // 손 떼도 누름은 남는다(손 뗌에는 답 없음)
    expect(a.c.msgs.slice(na)).toEqual([{ t: 'syncWait', puzzle: SWITCH.id, room: r1, until: now + SRV.SYNC_WINDOW_MS }]);
    now += 1000;
    const d = student(t.code, 'd');                                                  // 2조 두 번째(밤 입장 → 인원 적은 조) — c 가 혼자 풀지 않게(Q-16 ②)
    expect(player(t.room, d.id).team).toBe(2);
    send(c.s, { t: 'syncPress', id: SWITCH.id, roomId: r2, down: true });          // 2조는 1조 누름과 안 맞음
    expect(c.c.of('puzzleResult')).toHaveLength(0);
    now += SRV.SYNC_WINDOW_MS + 1;                                                   // a 의 누름이 지났다
    send(b.s, { t: 'syncPress', id: SWITCH.id, roomId: r2, down: true });
    expect(b.c.of('puzzleResult')).toHaveLength(0);
    now += 1000;
    send(a.s, { t: 'syncPress', id: SWITCH.id, roomId: r1, down: true });
    const reward = { item: 'boxNote', note: 'n3', lead: SWITCH.lead };
    expect(a.c.last('puzzleResult')).toEqual({ t: 'puzzleResult', id: SWITCH.id, ok: true, reward });
    expect(b.c.last('puzzleResult')).toEqual({ t: 'puzzleResult', id: SWITCH.id, ok: true, reward });
    expect(t.room.statusOf(1)).toMatchObject({ items: ['boxNote'], score: SCORE.PUZZLE + SWITCH.reward.score! });
    expect(t.room.statusOf(2).solved).toEqual(['p-5f-locker']);
    send(b.s, { t: 'syncPress', id: SWITCH.id, roomId: r2, down: true });          // 이미 풂
    expect(b.c.last('error')?.code).toBe('notAllowed');
  });

  it('syncWait (T4-1b): a lone press → same team only (presser included) gets {room, until}; after the window one cancel', () => {
    const { t, a, b, c } = night();
    for (const g of [1, 2]) t.room.prog(g).solved.push('p-5f-locker');
    const [r1] = SWITCH.syncRoomIds!;
    into(t.room, a.id, r1);
    const t0 = now;
    send(a.s, { t: 'syncPress', id: SWITCH.id, roomId: r1, down: true });
    const wait = { t: 'syncWait', puzzle: SWITCH.id, room: r1, until: t0 + SRV.SYNC_WINDOW_MS };
    expect(a.c.of('syncWait')).toEqual([wait]);
    expect(b.c.of('syncWait')).toEqual([wait]);
    expect(c.c.of('syncWait')).toEqual([]);                                         // 다른 조는 안 받음
    expect(t.c.of('syncWait')).toEqual([]);                                         // 교사도 안 받음
    now = t0 + SRV.SYNC_WINDOW_MS; hub.tick(now);                                  // 창 끝(포함)까지는 취소 없음
    expect(a.c.of('syncWait')).toHaveLength(1);
    now += 1; hub.tick(now);
    const cancel = { t: 'syncWait', puzzle: SWITCH.id, room: '', until: 0 };
    expect(a.c.of('syncWait')).toEqual([wait, cancel]);
    expect(b.c.of('syncWait')).toEqual([wait, cancel]);
    expect(c.c.of('syncWait')).toEqual([]);
    now += 1000; hub.tick(now);                                                     // 취소는 한 번만
    expect(a.c.of('syncWait')).toHaveLength(2);
    expect(t.room.statusOf(1).solved).not.toContain(SWITCH.id);
  });

  it('syncWait (T4-1b): the second press in the other room solves — no new wait, no cancel later', () => {
    const { t, a, b, c } = night();
    for (const g of [1, 2]) t.room.prog(g).solved.push('p-5f-locker');
    const [r1, r2] = SWITCH.syncRoomIds!;
    into(t.room, a.id, r1); into(t.room, b.id, r2);
    send(a.s, { t: 'syncPress', id: SWITCH.id, roomId: r1, down: true });
    now += 1500;
    send(b.s, { t: 'syncPress', id: SWITCH.id, roomId: r2, down: true });
    expect(a.c.of('syncWait')).toHaveLength(1);                                    // 첫 누름의 기다림만
    expect(b.c.of('syncWait')).toHaveLength(1);
    expect(b.c.last('puzzleResult')).toMatchObject({ id: SWITCH.id, ok: true });   // 풀림이 대기를 끝낸다
    expect(a.c.last('teamStatus')!.status.solved).toContain(SWITCH.id);
    now += SRV.SYNC_WINDOW_MS * 2; hub.tick(now);
    expect(a.c.of('syncWait')).toHaveLength(1);                                    // 취소가 따로 오지 않음
    expect(b.c.of('syncWait')).toHaveLength(1);
    expect(c.c.of('syncWait')).toEqual([]);
  });

  it('sync solo (Q-16 ②, T4-10): once the teammate is disconnected, the only connected student solves with one press', () => {
    const { t, a, b } = night();
    t.room.prog(1).solved.push('p-5f-locker');
    const [r1] = SWITCH.syncRoomIds!;
    into(t.room, a.id, r1);
    send(a.s, { t: 'syncPress', id: SWITCH.id, roomId: r1, down: true });          // b 가 연결돼 있으면 기다림
    expect(a.c.of('puzzleResult')).toHaveLength(0);
    hub.close(b.s, now);
    now += 1000;
    send(a.s, { t: 'syncPress', id: SWITCH.id, roomId: r1, down: true });
    expect(a.c.last('puzzleResult')).toMatchObject({ id: SWITCH.id, ok: true, reward: { item: 'boxNote' } });
    expect(t.room.statusOf(1).solved).toContain(SWITCH.id);
  });

  // ---- 한 명 더 (T5-102) ----
  it('a clue paper in hand: nothing before it is found, then anywhere, for every teammate', () => {
    const { t, a, b } = night();
    const HALL = byId('p-4f-hall'), v = pickVariant(HALL, t.code, 1)!;
    into(t.room, a.id, 'm45-hall');
    send(a.s, { t: 'puzzleOpen', id: HALL.id, peek: true });
    expect(a.c.last('puzzle')).toBeUndefined();                                      // 조작대 앞이어도 순서표를 아직 못 얻었다
    t.room.prog(1).solved.push('p-5f-locker', PIANO.id);
    send(b.s, { t: 'puzzleOpen', id: HALL.id, peek: true });                         // 5층에 있는 조원
    expect(b.c.last('puzzle')).toEqual({ t: 'puzzle', id: HALL.id, prompt: '', card: v.card, peek: true });
    send(a.s, { t: 'puzzleOpen', id: HALL.id });
    expect(a.c.last('puzzle')).toMatchObject({ card: v.card, options: HALL.options });
  });

  it('a clue one of the team looked at is in everybody\'s hands, until it is used (T5-106)', () => {
    const { t, a, b, c } = night();
    const v = pickVariant(PIANO, t.code, 1)!;
    t.room.prog(1).solved.push('p-5f-locker'); t.room.prog(2).solved.push('p-5f-locker');
    into(t.room, a.id, '4f-council');
    send(a.s, { t: 'puzzleOpen', id: PIANO.id });                                    // 그림을 편 것이 아니라 방에서 물었을 뿐(옛 클라)
    expect(t.room.statusOf(1).clues).toBeUndefined();
    send(b.s, { t: 'puzzleOpen', id: PIANO.id, peek: true });
    expect(b.c.last('puzzle')).toBeUndefined();                                      // 아직 아무도 안 봤다
    send(a.s, { t: 'puzzleOpen', id: PIANO.id, clue: true });
    expect(a.c.last('puzzle')).toMatchObject({ card: v.card });
    expect(b.c.last('teamStatus')!.status.clues).toEqual([PIANO.id]);                // 조원 모두에게 알린다
    send(b.s, { t: 'puzzleOpen', id: PIANO.id, peek: true });
    expect(b.c.last('puzzle')).toEqual({ t: 'puzzle', id: PIANO.id, prompt: '', card: v.card, peek: true });
    const n = b.c.of('puzzle').length; player(t.room, b.id).state = 'hidden';        // 숨어 있는 조원에게도(띠는 '단서는 노트에'라고 말한다)
    send(b.s, { t: 'puzzleOpen', id: PIANO.id, peek: true });
    expect(b.c.of('puzzle')).toHaveLength(n + 1); player(t.room, b.id).state = 'free';
    send(c.s, { t: 'puzzleOpen', id: PIANO.id, peek: true });                        // 다른 조는 그대로
    expect(c.c.last('puzzle')).toBeUndefined(); expect(t.room.statusOf(2).clues).toBeUndefined();
    into(t.room, b.id, '4f-music'); now += SRV.PUZZLE_TRY_MS;
    send(b.s, { t: 'puzzleOpen', id: PIANO.id });
    expect(b.c.last('puzzle')).toMatchObject({ card: v.card, options: PIANO.options });   // 장치 옆에 붙일 그림
    send(b.s, { t: 'puzzleTry', id: PIANO.id, answer: v.answer });
    expect(t.room.statusOf(1).clues).toBeUndefined();                                // 다 쓴 단서는 치운다
  });
  it('a clue cannot be shared from the wrong room', () => {
    const { t, a } = night();
    t.room.prog(1).solved.push('p-5f-locker');
    into(t.room, a.id, '4f-music');
    send(a.s, { t: 'puzzleOpen', id: PIANO.id, clue: true });
    expect(a.c.last('puzzle')!.card).toBeUndefined(); expect(t.room.statusOf(1).clues).toBeUndefined();
  });

  it('the tray is loud every single time it is wrong', () => {
    const { t, a } = night();
    t.room.prog(1).solved.push('p-5f-locker');
    into(t.room, a.id, 'm25-cafeteria');
    for (let i = 0; i < 2; i++) { now += SRV.PUZZLE_TRY_MS; send(a.s, { t: 'puzzleTry', id: 'p-2f-tray', answer: ['밥', '밥', '밥', '밥', '밥'] }); }
    expect(a.c.of('noise').filter((n) => n.kind === 'puzzleFail')).toHaveLength(2);
  });

  it('the hall lit up: after VISIT_WAIT_S she comes to look at that room once, not at the students', () => {
    const { t, a } = night();
    const HALL = byId('p-4f-hall'), hall = getRoom(LAYOUT, 'm45-hall')!;
    t.room.prog(1).solved.push('p-5f-locker', PIANO.id);
    into(t.room, a.id, 'm45-hall');
    send(a.s, { t: 'puzzleTry', id: HALL.id, answer: pickVariant(HALL, t.code, 1)!.answer });
    expect(a.c.last('puzzleResult')).toMatchObject({ ok: true, reward: { key: 'A' } });
    expect(t.c.last('board')!.teams[0]!.keys).toEqual(['A']);                        // 열쇠는 순위표에 바로
    into(t.room, a.id, '3-1');
    ticks(CHASER.VISIT_WAIT_S * 10 - 2);
    expect(t.room.chasers.get(0)!.lure).toBeNull();
    ticks(5);
    const s = t.room.chasers.get(0)!;
    expect(s.suspectAt!.floor).toBe(hall.floor);
    expect(s.suspectAt!.pos.x).toBeGreaterThan(hall.rect.x0); expect(s.suspectAt!.pos.x).toBeLessThan(hall.rect.x1); expect(s.suspectAt!.pos.z).toBeLessThan(hall.rect.z1);
    let inside = -1, left = -1;                                                      // 정말 들어왔다가, 다시 나간다
    for (let i = 0; i < 1500 && left < 0; i++) {
      ticks(1);
      const c = t.room.chasers.get(0)!, here = c.floor === hall.floor && c.pos.x > hall.rect.x0 && c.pos.x < hall.rect.x1 && c.pos.z > hall.rect.z0 && c.pos.z < hall.rect.z1;
      if (here && inside < 0) inside = i; else if (!here && inside >= 0) left = i;
    }
    expect(inside).toBeGreaterThan(0); expect(left).toBeGreaterThan(inside);
  });

  it('the visit walks past the stage and up to the slit where students hide, opens nothing and leaves (T5-106)', () => {
    const { t, a, b } = night();
    const HALL = byId('p-4f-hall'), hall = getRoom(LAYOUT, 'm45-hall')!, tour = hallTour(LAYOUT, 'm45-hall')!;
    t.room.prog(1).solved.push('p-5f-locker', PIANO.id);
    into(t.room, a.id, 'm45-hall');
    const east = tour.spots.find((q) => q.id.endsWith('-h2'))!, spot = LAYOUT.floors.flatMap((f) => f.hideSpots).find((h) => h.id === east.id)!;
    send(a.s, { t: 'puzzleTry', id: HALL.id, answer: pickVariant(HALL, t.code, 1)!.answer });
    for (const x of [a, b]) { t.room.place(player(t.room, x.id), { f: hall.floor, x: spot.pos.x, z: spot.pos.z, yaw: 0 }, 'spawn', now); now += 400; send(x.s, { t: 'hide', spot: east.id }); }
    expect(player(t.room, a.id).state).toBe('hidden'); expect(player(t.room, b.id).state).toBe('hidden');      // 한 막 틈에 넷까지
    const d = (p: { x: number; z: number }, q: { x: number; z: number }) => Math.hypot(p.x - q.x, p.z - q.z);
    let inAt = -1, outAt = -1, stage = 0, near = 0, closest = 99, west = 99;
    for (let i = 0; i < 2400 && outAt < 0; i++) {
      ticks(1);
      const c = t.room.chasers.get(0)!, here = c.floor === hall.floor && c.pos.x > hall.rect.x0 && c.pos.x < hall.rect.x1 && c.pos.z > hall.rect.z0 && c.pos.z < hall.rect.z1;
      if (!here) { if (inAt >= 0) outAt = i; continue; }
      if (inAt < 0) inAt = i;
      if (d(c.pos, tour.stage.pos) < 0.3) stage++;
      if (d(c.pos, east.at.pos) < 0.3) near++;
      closest = Math.min(closest, d(c.pos, spot.pos)); west = Math.min(west, d(c.pos, tour.spots[0]!.at.pos));
    }
    const S = 10;      // ticks() 는 1초에 열 번
    expect(stage / S).toBeGreaterThan(CHASER.VISIT_STAGE_S - 0.3); expect(near / S).toBeGreaterThan(CHASER.VISIT_PEEK_S - 0.3);      // 무대 앞과 막 앞에 머문다
    expect(closest).toBeGreaterThan(2.4); expect(west).toBeGreaterThan(6);                                                          // 코앞까지이되 열 만큼은 아니고, 빈 막에는 안 간다
    expect((outAt - inAt) / S).toBeGreaterThan(18); expect((outAt - inAt) / S).toBeLessThan(34);
    expect(player(t.room, a.id).state).toBe('hidden'); expect(player(t.room, b.id).state).toBe('hidden');
    expect(a.c.of('hideOpen')).toHaveLength(0);
  });

  // T5-119·121 (12/25 선생님): 숨으면 바로 오고, 다녀가면 멀리 가서 한동안 오지 않는다
  const HALL_R = getRoom(LAYOUT, 'm45-hall')!, inHallNow = (room: Room) => { const c = room.chasers.get(0)!; return c.floor === HALL_R.floor && c.pos.x > HALL_R.rect.x0 && c.pos.x < HALL_R.rect.x1 && c.pos.z > HALL_R.rect.z0 && c.pos.z < HALL_R.rect.z1; };
  const hideIn = (n: ReturnType<typeof night>, who: { s: Session; id: number }, i: 1 | 2 = 1) => { const spot = LAYOUT.floors.flatMap((f) => f.hideSpots).find((h) => h.id === `m45-hall-h${i}`)!; n.t.room.place(player(n.t.room, who.id), { f: '4F', x: spot.pos.x, z: spot.pos.z, yaw: 0 }, 'spawn', now); now += 400; send(who.s, { t: 'hide', spot: spot.id }); expect(player(n.t.room, who.id).state).toBe('hidden'); };
  const lightHall = (n: ReturnType<typeof night>) => { const HALL = byId('p-4f-hall'); n.t.room.prog(1).solved.push('p-5f-locker', PIANO.id); into(n.t.room, n.a.id, 'm45-hall'); send(n.a.s, { t: 'puzzleTry', id: HALL.id, answer: pickVariant(HALL, n.t.code, 1)!.answer }); expect(n.a.c.last('puzzleResult')).toMatchObject({ ok: true }); };
  const comes = (room: Room, max: number) => { for (let i = 1; i <= max * 10; i++) { ticks(1); if (inHallNow(room)) return i / 10; } return Infinity; };

  it('everyone in the hall has hidden: she is at the door a few seconds later, wherever she was (T5-119)', () => {
    const n = night(); lightHall(n); into(n.t.room, n.b.id, 'm45-hall', 3);
    ticks(20); hideIn(n, n.a); ticks(20); expect(n.t.room.chasers.get(0)!.floor).toBe('B1');      // 아직 뛰는 조원이 있다: 기다려 준다
    hideIn(n, n.b, 2); const s = comes(n.t.room, 20);
    expect(s).toBeGreaterThan(1.5); expect(s).toBeLessThan(CHASER.VISIT_NEAR_S + CHASER.DOOR_OPEN_S + 1);
    ticks(250); for (const x of [n.a, n.b]) expect(player(n.t.room, x.id).state).toBe('hidden');
  });
  it('hiding late, when she is already running: the rest of the way is cut short', () => {
    const n = night(); lightHall(n); ticks((CHASER.VISIT_WAIT_S + 3) * 10); expect(n.t.room.chasers.get(0)!.mode).toBe('SUSPECT'); expect(n.t.room.chasers.get(0)!.floor).toBe('B1');
    hideIn(n, n.a); expect(comes(n.t.room, 20)).toBeLessThan(CHASER.VISIT_NEAR_S + CHASER.DOOR_OPEN_S + 1);
  });
  it('nobody hides: she comes running all the way, as before', () => { const m = night(); lightHall(m); expect(comes(m.t.room, 60)).toBeGreaterThan(15); });
  it.each([['a student on the way in', { f: '4F' as const, x: 30, z: 0 }], ['a student looking at her now', { f: 'B1' as const, x: 72, z: 0 }]])('she does not appear out of nothing: %s, so she runs from where she is', (_name, at) => {
      const n = night(); lightHall(n); n.t.room.place(player(n.t.room, n.c.id), { ...at, yaw: 0 }, 'spawn', now); player(n.t.room, n.c.id).graceUntil = now + 1e9;
      if (at.f === 'B1') n.t.room.chasers.set(0, createChaser('B1', { x: 60, z: 0 }, 1, Math.PI));
      hideIn(n, n.a); const before = n.t.room.chasers.get(0)!.floor; ticks(3); expect(n.t.room.chasers.get(0)!.floor).toBe(before); expect(n.t.room.chasers.get(0)!.mode).toBe('SUSPECT');      // 기다림은 끝났다
  });
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('after the visit she shuts the door a student left open, walks two floors away and does not come back for a while (T5-121), seed %i', (seed) => {
    const n = night(), w = n.t.room; w.chasers.set(0, createChaser('B1', { x: 60, z: 0 }, seed * 7919, 0)); lightHall(n); (w as unknown as { world(k: number): { states: Map<string, string> } }).world(0).states.set('m45-hall-door1', 'open');
    hideIn(n, n.a); expect(comes(w, 20)).toBeLessThan(8); let left = 0; for (let i = 1; i < 600 && !left; i++) { ticks(1); if (!inHallNow(w)) left = i; } expect(left).toBeGreaterThan(0);
    let again = 0, on4 = 0, far = false; for (let i = 0; i < CHASER.VISIT_AWAY_S * 10; i++) { ticks(1); if (inHallNow(w)) again++; const f = w.chasers.get(0)!.floor; if (f === '4F') on4++; if (Math.abs(FLOOR_INDEX[f] - FLOOR_INDEX['4F']) >= CHASER.VISIT_FAR) far = true; }
    expect(again).toBe(0); expect(on4 / 10).toBeLessThan(15); expect(far).toBe(true); expect((w as unknown as { world(k: number): { states: Map<string, string> } }).world(0).states.get('m45-hall-door1') ?? 'closed').toBe('closed');
  });

  it('the hall as the third key: she is announced and comes running, but to the lit hall, and walks the same way past the hiding students (T5-106)', () => {
    const { t, a, b } = night();
    const HALL = byId('p-4f-hall'), hall = getRoom(LAYOUT, 'm45-hall')!, tour = hallTour(LAYOUT, 'm45-hall')!;
    t.room.prog(1).solved.push('p-5f-locker', PIANO.id); t.room.prog(1).keys.push('B', 'C');
    into(t.room, a.id, 'm45-hall');
    const west = tour.spots.find((q) => q.id.endsWith('-h1'))!, spot = LAYOUT.floors.flatMap((f) => f.hideSpots).find((h) => h.id === west.id)!;
    send(a.s, { t: 'puzzleTry', id: HALL.id, answer: pickVariant(HALL, t.code, 1)!.answer });
    expect(a.c.of('announce').filter((m) => m.kind === 'rush')).toHaveLength(1);
    for (const x of [a, b]) { t.room.place(player(t.room, x.id), { f: hall.floor, x: spot.pos.x, z: spot.pos.z, yaw: 0 }, 'spawn', now); now += 400; send(x.s, { t: 'hide', spot: west.id }); }
    let stage = 0, near = 0;
    for (let i = 0; i < 1500; i++) { ticks(1); const c = t.room.chasers.get(0)!; if (c.floor !== hall.floor) continue; if (Math.hypot(c.pos.x - tour.stage.pos.x, c.pos.z - tour.stage.pos.z) < 0.3) stage++; if (Math.hypot(c.pos.x - west.at.pos.x, c.pos.z - west.at.pos.z) < 0.3) near++; }
    expect(stage).toBeGreaterThan(20); expect(near).toBeGreaterThan(20);
    expect(player(t.room, a.id).state).toBe('hidden'); expect(a.c.of('hideOpen')).toHaveLength(0);
  });

  it('the door asks a team that knows who the crescent is; the others simply leave', () => {
    const { t, a, b, c } = night();
    for (const g of [1, 2]) t.room.prog(g).keys.push('A', 'B', 'C');
    t.room.prog(1).solved.push('p-1f-library'); t.room.prog(2).solved.push('p-b1-earth');
    for (const x of [a, b, c]) into(t.room, x.id, '1f-door-main');
    send(a.s, { t: 'useExit' });
    const until = now + SRV.EXIT_ASK_MS;
    expect(a.c.last('exitAsk')).toEqual({ t: 'exitAsk', until }); expect(b.c.last('exitAsk')).toEqual({ t: 'exitAsk', until });
    expect(player(t.room, a.id).graceUntil).toBeGreaterThanOrEqual(until);          // 묻는 동안은 잡히지 않는다
    expect(t.room.statusOf(1).escapedRank).toBeNull();
    send(c.s, { t: 'useExit' });
    expect(c.c.of('exitAsk')).toHaveLength(0); expect(t.room.statusOf(2)).toMatchObject({ escapedRank: 1 }); expect(t.room.statusOf(2).answered).toBeUndefined();
    send(b.s, { t: 'useExit', answer: true });
    expect(t.room.statusOf(1)).toMatchObject({ escapedRank: 2, answered: true });
    expect(t.c.last('end')!.teams.find((x) => x.team === 1)!.answered).toBe(true);
  });

  it('asking again gives no more grace, and a phone that was offline at the end still gets the ending', () => {
    const { t, a, b } = night();
    t.room.prog(1).keys.push('A', 'B', 'C'); t.room.prog(1).solved.push('p-2f-pc');
    for (const x of [a, b]) into(t.room, x.id, '1f-door-main');
    send(a.s, { t: 'useExit' });
    const first = player(t.room, a.id).graceUntil;
    now += 20_000; send(a.s, { t: 'useExit' });
    expect(player(t.room, a.id).graceUntil).toBe(first); expect(a.c.of('exitAsk')).toHaveLength(2);
    hub.close(b.s, now);
    send(t.s, { t: 'admin', cmd: 'end' });
    const { c: back, s: s2 } = connect(); send(s2, { t: 'hello', name: 'b', role: 'student', token: b.w.token });
    expect(back.last('end')?.teams).toHaveLength(t.room.teams);
  });

  it('leaving without an answer is still an escape', () => {
    const { t, a, b } = night();
    t.room.prog(1).keys.push('A', 'B', 'C'); t.room.prog(1).solved.push('p-2f-pc');
    for (const x of [a, b]) into(t.room, x.id, '1f-door-main');
    send(a.s, { t: 'useExit' }); send(a.s, { t: 'useExit', answer: false });
    expect(t.room.statusOf(1).escapedRank).toBe(1); expect(t.room.statusOf(1).answered).toBeUndefined();
  });
});
