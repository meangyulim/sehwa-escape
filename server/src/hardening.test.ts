// T2-5a: 2단계 리뷰(docs/reviews/2026-12-13-stage2-code.md) '3단계 전에 고칠 것' ①~④ 회귀 테스트.
import { beforeEach, describe, expect, it } from 'vitest';
import { PLAYER, RULES } from '@sehwa/shared/constants';
import { FLOOR_INDEX, segmentsBlock } from '@sehwa/shared/layout';
import { CLOSE, POSTURE_CODE, type S2C } from '@sehwa/shared/protocol';
import type { FloorId, Vec2 } from '@sehwa/shared/types';
import { createChaser } from './chaser';
import { FLOORS, LAYOUT, OBJECTS, type ObjEntry } from './data';
import { Hub } from './hub';
import { HOLD, releaseSpot, type Room, type Session } from './room';
import { SRV } from './tuning';
import { canReach, canThrow, checkMove, clientIp, freshMove, reachPoints } from './validate';

class FakeConn {
  msgs: S2C[] = [];
  closed = false;
  code: number | undefined;
  pings = 0;
  terminated = false;
  buf = 0;
  constructor(readonly ip = '10.0.0.1', readonly heartbeat = false) {
    if (!heartbeat) this.ping = undefined;
  }
  send(d: string) { this.msgs.push(JSON.parse(d) as S2C); }
  close(code?: number) { this.closed = true; this.code = code; }
  buffered() { return this.buf; }
  ping?: () => void = () => { this.pings++; };
  terminate() { this.terminated = true; }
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

function connect(ip?: string, heartbeat = false) { const c = new FakeConn(ip, heartbeat); const s = hub.open(c, now); return { c, s }; }
function send(s: Session, m: object) { hub.message(s, JSON.stringify(m), now); }
function teacher(mode?: 'shared' | 'separate', ip?: string) {
  const t = connect(ip);
  send(t.s, { t: 'hello', room: '', name: '', role: 'teacher', pin: '4321', mode });
  const w = t.c.last('welcome')!;
  return { ...t, code: w.room, room: hub.rooms.get(w.room)! };
}
/** 별명을 안 주면 학생1·학생2… — 같은 별명은 같은 자리(T5-9) */
let nameNo = 0;
function student(code: string, name?: string, heartbeat = false) {
  const st = connect(undefined, heartbeat);
  send(st.s, { t: 'hello', room: code, name: name ?? `학생${++nameNo}`, role: 'student' });
  const w = st.c.last('welcome')!;
  return { ...st, id: w?.you, w };
}
function player(room: Room, id: number) { return room.players.get(id)!; }
/** 교사 '시작' → 낮 한 컷(RULES.INTRO_S, T3-20)을 지나 밤 시계 0초까지 */
function begin(ts: Session) { send(ts, { t: 'admin', cmd: 'start' }); now += RULES.INTRO_S * 1000; hub.tick(now); }
function ticks(n: number) { for (let i = 0; i < n; i++) { now += 100; hub.tick(now); } }
function pose(s: Session, f: FloorId, x: number, z: number, run = 0, crouch = 0) { send(s, { t: 'pose', f, x, z, yaw: 0, run, crouch }); }
function chaserAway(room: Room, wk = 0) { room.chasers.set(wk, createChaser('B1', { x: 60, z: 0 }, 1, 0)); }
function started(n = 1, mode?: 'shared' | 'separate') {
  const t = teacher(mode);
  const ss = Array.from({ length: n }, (_, i) => student(t.code, `s${i}`));
  for (const s of ss) send(t.s, { t: 'setTeam', id: s.id, team: 1 });
  begin(t.s);
  // 시작 자리는 조 교실 좌석(T3-20) — 이 파일의 시나리오는 복도에서 시작한다
  for (const s of ss) t.room.place(t.room.players.get(s.id)!, t.room.spawnSpot(SRV.NIGHT_FLOOR, s.id), 'spawn', now);
  chaserAway(t.room);
  return { t, ss };
}
/** 사물 e 에서 r m 떨어진 점 중 층의 벽이 사물(reachPoints 전부)을 가리는 점 */
function behindWall(e: ObjEntry, r = 1.4): Vec2 | null {
  const walls = FLOORS.get(e.floor)!.walls;
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    const q = { x: e.def.pos.x + Math.cos(a) * r, z: e.def.pos.z + Math.sin(a) * r };
    if (reachPoints(e.def).every((p) => segmentsBlock(walls, q, p)) && !walls.some((w) => near(w, q))) return q;
  }
  return null;
}
function near(w: { a: Vec2; b: Vec2 }, q: Vec2): boolean {   // 점이 벽 선분에서 0.35m 안
  const dx = w.b.x - w.a.x, dz = w.b.z - w.a.z, l = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((q.x - w.a.x) * dx + (q.z - w.a.z) * dz) / l));
  return Math.hypot(w.a.x + dx * t - q.x, w.a.z + dz * t - q.z) < 0.35;
}

// ---------------- ① 끊김·백프레셔·방 정리·재접속 폭주 ----------------
describe('① half-open sockets, back-pressure, room cleanup', () => {
  it('same nickname while the old socket looks connected (T5-9): ping, no answer in NAME_PROBE_MS → old one cut, new tab takes the seat; an answer → badName', () => {
    const t = teacher();
    const a = student(t.code, '갑', true);
    // 태블릿이 갑자기 꺼짐: a 의 소켓은 서버에 살아 있는 것처럼 보인다
    const n = connect(undefined, true);
    send(n.s, { t: 'hello', name: '갑', role: 'student' });
    expect(a.c.pings).toBe(1);
    expect(n.c.of('welcome')).toHaveLength(0);
    expect(n.c.of('error')).toHaveLength(0);
    ticks(SRV.NAME_PROBE_MS / 100 - 1);
    expect(a.c.terminated).toBe(false);
    ticks(2);
    expect(a.c.terminated).toBe(true);
    expect(n.c.last('welcome')).toMatchObject({ you: a.id, token: a.w.token });
    expect(player(t.room, a.id).sess).toBe(n.s);
    expect(t.room.players.size).toBe(1);
    // 이번에는 옛 연결(n)이 살아 있어 pong 으로 답한다 → 거절, n 은 그대로
    const m = connect(undefined, true);
    send(m.s, { t: 'hello', name: '갑', role: 'student' });
    expect(n.c.pings).toBe(1);
    ticks(5);
    hub.pong(n.s);
    ticks(1);
    expect(m.c.last('error')?.code).toBe('badName');
    expect(n.c.terminated).toBe(false);
    expect(player(t.room, a.id).sess).toBe(n.s);
    ticks(SRV.NAME_PROBE_MS / 100);
    expect(m.c.of('welcome')).toHaveLength(0);
    expect(t.room.players.size).toBe(1);
  });
  it('heartbeat: ping every HEARTBEAT_MS; no pong by the next ping → terminate, player asleep', () => {
    const t = teacher();
    const a = student(t.code, '갑', true), b = student(t.code, '을', true);
    ticks(SRV.HEARTBEAT_MS / 100);
    expect(a.c.pings).toBe(1);
    hub.pong(b.s);                                   // b answers, a does not (tablet locked)
    ticks(SRV.HEARTBEAT_MS / 100);
    expect(a.c.terminated).toBe(true);
    expect(player(t.room, a.id).state).toBe('asleep');
    expect(b.c.terminated).toBe(false);
    expect(player(t.room, b.id).state).toBe('free');
    send(b.s, { t: 'greet' });                       // any message also counts as alive
    ticks(SRV.HEARTBEAT_MS / 100);
    expect(b.c.terminated).toBe(false);
  });
  it('a socket whose send buffer passes HARD_BUF is cut even for non-droppable messages', () => {
    const t = teacher();
    const a = student(t.code, '갑'), b = student(t.code, '을');
    a.c.buf = SRV.HARD_BUF + 1;
    const n = a.c.msgs.length;
    send(t.s, { t: 'admin', cmd: 'start' });         // phase·announce·board are not droppable
    expect(a.c.terminated).toBe(true);
    expect(a.c.msgs.length).toBe(n);
    ticks(1);
    expect(player(t.room, a.id).state).toBe('asleep');
    expect(player(t.room, b.id).state).toBe('free');
  });
  it('an ended room is dropped after ENDED_KEEP_MS even with a tab still open (CLOSE.TIMEOUT, tokens forgotten)', () => {
    const t = teacher();
    const a = student(t.code);
    send(t.s, { t: 'admin', cmd: 'start' });
    send(t.s, { t: 'admin', cmd: 'end' });
    ticks(SRV.ENDED_KEEP_MS / 100 - 5);
    expect(hub.rooms.has(t.code)).toBe(true);
    ticks(10);
    expect(hub.rooms.has(t.code)).toBe(false);
    expect(a.c.code).toBe(CLOSE.TIMEOUT);
    expect(t.c.code).toBe(CLOSE.TIMEOUT);
    expect(hub.tokens.size).toBe(0);
  });
  it('mass reconnect: roster goes out once on the next tick, not once per tab', () => {
    const t = teacher();
    const ss = Array.from({ length: 10 }, (_, i) => student(t.code, `s${i}`));
    ticks(1);
    const before = t.c.of('roster').length;
    for (const s of ss) hub.close(s.s, now);
    for (const s of ss) { const c = connect(); send(c.s, { t: 'hello', room: t.code, name: 'x', role: 'student', token: s.w.token }); }
    expect(t.c.of('roster').length).toBe(before);
    ticks(1);
    expect(t.c.of('roster').length).toBe(before + 1);
  });
});

// ---------------- ② 교사 PIN·방 개수 ----------------
describe('② teacher PIN limits and room cap', () => {
  it('PIN_FAIL_MAX wrong pins without a device mark lock the unmarked ones of that IP for PIN_LOCK_MS (even the right pin), not a marked device or another IP', () => {
    for (let i = 0; i < SRV.PIN_FAIL_MAX; i++) send(connect('1.1.1.1').s, { t: 'hello', room: '', name: '', role: 'teacher', pin: String(i) });
    const x = connect('1.1.1.1');
    send(x.s, { t: 'hello', room: '', name: '', role: 'teacher', pin: '4321' });
    expect(x.c.last('error')?.code).toBe('pinLocked');
    expect(x.c.code).toBe(CLOSE.BAD_PIN);
    expect(hub.rooms.size).toBe(0);
    const me = connect('1.1.1.1'); send(me.s, { t: 'hello', room: '', name: '', role: 'teacher', pin: '4321', device: 'mine' });
    expect(me.c.last('welcome')?.role).toBe('teacher');
    expect(teacher(undefined, '2.2.2.2').code).toMatch(/^\d{4}$/);
    now += SRV.PIN_LOCK_MS + 1;
    expect(teacher(undefined, '1.1.1.1').code).toMatch(/^\d{4}$/);
  });
  it('one school = one IP (T5-105): a student guessing on a tablet locks that tablet only; a remembered device needs no PIN even then', () => {
    const wrong = (device: string, k: number) => { for (let i = 0; i < k; i++) send(connect('7.7.7.7').s, { t: 'hello', room: '', name: '', role: 'teacher', pin: '1111', device }); };
    wrong('kid', SRV.PIN_FAIL_MAX);
    const kid = connect('7.7.7.7'); send(kid.s, { t: 'hello', room: '', name: '', role: 'teacher', pin: '4321', device: 'kid' });
    expect(kid.c.last('error')?.code).toBe('pinLocked');
    const me = connect('7.7.7.7'); send(me.s, { t: 'hello', room: '', name: '', role: 'teacher', pin: '4321', device: 'mine' });
    expect(me.c.last('welcome')?.role).toBe('teacher'); expect(me.c.last('welcome')?.pass).toBeUndefined();
    for (let d = 0; d < SRV.PIN_IP_MAX; d++) wrong(`d${d}`, 1);                          // 기기 표시를 바꿔 가며 대입하면 그 IP 가 잠긴다
    const other = connect('7.7.7.7'); send(other.s, { t: 'hello', room: '', name: '', role: 'teacher', pin: '4321', device: 'new' });
    expect(other.c.last('error')?.code).toBe('pinLocked');
    const meAgain = connect('7.7.7.7'); send(meAgain.s, { t: 'hello', room: '', name: '', role: 'teacher', pin: '4321', device: 'mine' });
    expect(meAgain.c.last('welcome')?.role).toBe('teacher');                               // 한 번 들어온 적 있는 기기는 남이 틀린 것과 상관없다
    hub = new Hub({ teacherPin: '4321', newToken: () => `tok${++tok}`, trust: { issue: () => 'good', ok: (p, _n, d) => p === 'good' && d === 'mine' } });
    const k = connect('7.7.7.7'); send(k.s, { t: 'hello', room: '', name: '', role: 'teacher', pin: '4321', device: 'mine', keep: true });
    expect(k.c.last('welcome')?.pass).toBe('good');
    for (let d = 0; d < SRV.PIN_GLOBAL_MAX; d++) wrong(`e${d}`, 1);
    const again = connect('7.7.7.7'); send(again.s, { t: 'hello', room: '', name: '', role: 'teacher', pass: 'good', device: 'mine' });
    expect(again.c.last('welcome')?.role).toBe('teacher');
    const forged = connect('7.7.7.7'); send(forged.s, { t: 'hello', room: '', name: '', role: 'teacher', pass: 'good', device: 'kid2' });
    expect(forged.c.last('error')?.code).toBe('badPin');
  });
  it('PIN_GLOBAL_MAX failures across many IPs lock teacher logins for everyone; token reconnect still works', () => {
    const t = teacher(undefined, '9.9.9.9');
    for (let i = 0; i < SRV.PIN_GLOBAL_MAX; i++) send(connect(`5.5.${i}.1`).s, { t: 'hello', room: '', name: '', role: 'teacher', pin: '0000' });
    const x = connect('8.8.8.8');
    send(x.s, { t: 'hello', room: '', name: '', role: 'teacher', pin: '4321' });
    expect(x.c.last('error')?.code).toBe('pinLocked');
    const back = connect('9.9.9.9');
    send(back.s, { t: 'hello', room: t.code, name: '', role: 'teacher', token: t.c.last('welcome')!.token });
    expect(back.c.last('welcome')?.role).toBe('teacher');
  });
  it('PIN_DAY_MAX a day is per IP: that Wi-Fi is told so (pinClosed), a phone on mobile data still opens the class (T5-105)', () => {
    for (let i = 0; i < SRV.PIN_DAY_MAX; i++) { send(connect('7.7.7.7').s, { t: 'hello', room: '', name: '', role: 'teacher', pin: '1111', device: `x${i}` }); if (i % 25 === 24) now += SRV.PIN_LOCK_MS + SRV.PIN_WINDOW_MS; }
    now += 3_600_000;
    const x = connect('7.7.7.7'); send(x.s, { t: 'hello', room: '', name: '', role: 'teacher', pin: '4321', device: 'mine' });
    expect(x.c.last('error')?.code).toBe('pinClosed');
    const phone = connect('8.8.8.8'); send(phone.s, { t: 'hello', room: '', name: '', role: 'teacher', pin: '4321', device: 'phone' });
    expect(phone.c.last('welcome')?.role).toBe('teacher');
  });
  it('a remembered device that only opens the address joins the ended round while its students are still reading the result (T5-105)', () => {
    hub = new Hub({ teacherPin: '4321', newToken: () => `tok${++tok}`, trust: { issue: () => 'good', ok: (p) => p === 'good' } });
    const t = teacher(), a = student(t.code, '가');
    send(t.s, { t: 'admin', cmd: 'start' }); send(t.s, { t: 'admin', cmd: 'end' });
    const room = hub.current;
    const again = connect('2.2.2.2'); send(again.s, { t: 'hello', room: '', name: '', role: 'teacher', pass: 'good', device: 'mine' });
    expect(again.c.last('welcome')).toMatchObject({ role: 'teacher', phase: 'ended' }); expect(hub.current).toBe(room);
    a.s.conn.close(); hub.close(a.s, now);
    const later = connect('2.2.2.2'); send(later.s, { t: 'hello', room: '', name: '', role: 'teacher', pass: 'good', device: 'mine' });
    expect(later.c.last('welcome')).toMatchObject({ role: 'teacher', phase: 'lobby' }); expect(hub.current).not.toBe(room);
  });
  it('one class per server (T3-17): many PIN teachers share one room; a stuck random source still yields a new code for the next game', () => {
    hub = new Hub({ teacherPin: '4321', newToken: () => `tok${++tok}`, random: () => 0 });
    const codes = new Set<string>();
    for (let i = 0; i < SRV.MAX_ROOMS + 2; i++) codes.add(teacher().code);
    expect(codes.size).toBe(1);
    expect(hub.rooms.size).toBe(1);
    const t = teacher();
    for (let g = 0; g < 3; g++) {
      const before = hub.current!.code;
      send(t.s, { t: 'admin', cmd: 'end' });
      send(t.s, { t: 'admin', cmd: 'new' });
      expect(t.c.last('welcome')!.room).not.toBe(before);   // 바로 앞 판과는 늘 다른 번호(옛 token 과 섞이지 않게 옛 방은 지운다)
      expect(hub.rooms.size).toBe(1);
    }
  });
  it('clientIp trusts CF-Connecting-IP only from the local tunnel', () => {
    expect(clientIp('127.0.0.1', '203.0.113.5')).toBe('203.0.113.5');
    expect(clientIp('::1', ['203.0.113.6'])).toBe('203.0.113.6');
    expect(clientIp('192.168.0.7', '203.0.113.5')).toBe('192.168.0.7');
    expect(clientIp('127.0.0.1', undefined)).toBe('127.0.0.1');
  });
});

// ---------------- ③ 늦은 입장·재접속 복구 ----------------
describe('③ late join and reconnect state', () => {
  it('joining after start → the smallest team among those playing (T3-20: empty teams are not in the game), night floor, roster', () => {
    const t = teacher();
    const ss = Array.from({ length: 4 }, (_, i) => student(t.code, `s${i}`));
    for (const [i, team] of [1, 1, 2, 3].entries()) send(ss[i]!.s, { t: 'team', team });
    begin(t.s);
    const late = student(t.code, '지각');
    const p = player(t.room, late.id);
    expect(p.team).toBe(2);
    expect(p.f).toBe(SRV.NIGHT_FLOOR);
    expect(late.w.pos?.f).toBe(SRV.NIGHT_FLOOR);
    ticks(1);
    expect(t.c.last('roster')?.players.find((q) => q.id === late.id)?.team).toBe(2);
  });
  it('separate mode: the late joiner gets the objs of their team world; a night setTeam re-syncs objects', () => {
    const t = teacher('separate');
    const a = student(t.code, '갑'), b = student(t.code, '을'), c = student(t.code, '병');
    send(a.s, { t: 'team', team: 1 }); send(b.s, { t: 'team', team: 1 }); send(c.s, { t: 'team', team: 2 });
    begin(t.s);
    const door = [...OBJECTS.values()].find((e) => e.def.kind === 'door' && e.def.state === 'closed' && e.floor === SRV.NIGHT_FLOOR)!;
    t.room.worlds.get(2)!.states.set(door.def.id, 'open');
    const late = student(t.code, '지각');
    expect(player(t.room, late.id).team).toBe(2);
    expect(late.c.last('objs')?.s).toContainEqual([door.def.id, 'open']);
    send(t.s, { t: 'setTeam', id: a.id, team: 2 });
    expect(player(t.room, a.id).team).toBe(2);
    expect(a.c.last('obj')).toEqual({ t: 'obj', id: door.def.id, state: 'open' });
  });
  it('token reconnect restores the chalk in hand (loot) and the board', () => {
    const { t, ss: [a] } = started(1);
    const p = player(t.room, a!.id);
    p.chalk = 'some-chalk';
    hub.close(a!.s, now);
    const c = connect();
    send(c.s, { t: 'hello', room: t.code, name: 'x', role: 'student', token: a!.w.token });
    expect(c.c.last('loot')).toEqual({ t: 'loot', id: 'some-chalk', item: 'chalk' });
    expect(c.c.last('board')?.teams).toHaveLength(t.room.teams);
  });
});

// ---------------- ④ 서버 권한 ----------------
describe('④ authority holes', () => {
  it('after a server move, stale poses from before are ignored until one lands near the new spot', () => {
    const { t, ss: [a] } = started(1);
    const p = player(t.room, a!.id);
    const spot = { f: p.f, x: p.x, z: p.z };
    pose(a!.s, spot.f, spot.x + 2.5, spot.z);             // an old pose, 2.5 m away: inside the run budget, no wall
    expect(player(t.room, a!.id).x).toBe(spot.x);
    expect(a!.c.of('correct').filter((m) => m.why === 'speed')).toHaveLength(0);
    now += SRV.ANCHOR_RESEND_MS;
    pose(a!.s, spot.f, spot.x + 2.5, spot.z);
    expect(a!.c.last('correct')).toMatchObject({ x: spot.x, z: spot.z, why: 'speed' });   // still lost → say it again
    now += 100; pose(a!.s, spot.f, spot.x + 0.2, spot.z);
    expect(player(t.room, a!.id).x).toBeCloseTo(spot.x + 0.2);
  });
  it('release spots are farther than ANCHOR_R from every hold-room seat (stale caught poses cannot pass)', () => {
    for (let i = 1; i <= 30; i++) {
      const r = releaseSpot(i);
      expect(Math.hypot(r.x - (HOLD.rect.x0 + HOLD.rect.x1) / 2, r.z - (HOLD.rect.z0 + HOLD.rect.z1) / 2)).toBeGreaterThan(SRV.ANCHOR_R + 1);
    }
  });
  it('"walking" or "crouching" faster than that pace is not trusted: the server treats it as running', () => {
    const { t, ss: [a] } = started(1);
    const p = player(t.room, a!.id);
    let x = p.x;
    for (let i = 0; i < 30; i++) { now += 100; x += 0.45; pose(a!.s, p.f, x, p.z, 0, 0); }   // 4.5 m/s with run 0
    expect(player(t.room, a!.id).run).toBe(true);
    ticks(SRV.SOLO_SNAP_EVERY);   // 혼자인 층은 SOLO_SNAP_EVERY 틱에 한 번
    expect(a!.c.last('snap')!.p.find((q) => q[0] === a!.id)![5]).toBe(POSTURE_CODE.RUN);
    for (let i = 0; i < 30; i++) { now += 100; x -= 0.2; pose(a!.s, p.f, x, p.z, 0, 1); }    // 2 m/s "crouching"
    expect(player(t.room, a!.id).crouch).toBe(false);
    expect(player(t.room, a!.id).run).toBe(false);
    for (let i = 0; i < 30; i++) { now += 100; x += 0.1; pose(a!.s, p.f, x, p.z, 0, 1); }    // 1 m/s crouching is fine
    expect(player(t.room, a!.id).crouch).toBe(true);
  });
  it('while eating (EAT_S) the player stays put and cannot hide, interact or throw', () => {
    const { t, ss: [a] } = started(1);
    const p = player(t.room, a!.id);
    p.eatingUntil = now + SRV.CORRECT_GRACE_MS + 500; p.eatAt = { f: p.f, x: p.x, z: p.z }; p.chalk = 'c';
    const x0 = p.x;
    now += SRV.CORRECT_GRACE_MS; pose(a!.s, p.f, x0 + 0.8, p.z);
    expect(player(t.room, a!.id).x).toBe(x0);
    expect(a!.c.last('correct')).toMatchObject({ why: 'speed', x: x0 });
    send(a!.s, { t: 'throw', x: x0 + 1, z: p.z });
    expect(a!.c.last('error')?.code).toBe('notAllowed');
    expect(player(t.room, a!.id).chalk).toBe('c');
    now += PLAYER.EAT_S * 1000;
    pose(a!.s, p.f, x0 + 0.8, p.z);
    expect(player(t.room, a!.id).x).toBeCloseTo(x0 + 0.8);
  });
  it('objects and hide spots behind a wall are out of reach even within REACH', () => {
    const { t, ss: [a] } = started(1);
    const pick = (kind: string) => {
      for (const e of OBJECTS.values()) if (e.def.kind === kind) { const q = behindWall(e); if (q) return { e, q }; }
      throw new Error(`no ${kind} behind a wall`);
    };
    const h = pick('hideSpot');
    t.room.place(player(t.room, a!.id), { f: h.e.floor, ...h.q, yaw: 0 }, 'spawn', now);
    send(a!.s, { t: 'hide', spot: h.e.def.id });
    expect(a!.c.last('error')?.code).toBe('notAllowed');
    expect(player(t.room, a!.id).state).toBe('free');
    const s = pick('lightSwitch');
    t.room.place(player(t.room, a!.id), { f: s.e.floor, ...s.q, yaw: 0 }, 'spawn', now);
    const n = a!.c.of('obj').length;
    send(a!.s, { t: 'interact', id: s.e.def.id, action: s.e.def.state === 'on' ? 'off' : 'on' });
    expect(a!.c.last('error')?.code).toBe('notAllowed');
    expect(a!.c.of('obj').length).toBe(n);
  });
  it('every object can be reached from its own side (no false refusals)', () => {
    for (const e of OBJECTS.values()) {
      const walls = FLOORS.get(e.floor)!.walls;
      const from = reachPoints(e.def).map((q) => ({ f: e.floor, x: q.x + (q.x - e.def.pos.x), z: q.z + (q.z - e.def.pos.z) }));
      if (from.length === 1 && from[0]!.x === e.def.pos.x && from[0]!.z === e.def.pos.z) from[0] = { f: e.floor, x: e.def.pos.x + e.def.dir.x * 0.6, z: e.def.pos.z + e.def.dir.z * 0.6 };
      expect(from.some((q) => canReach(q, e.floor, e.def, walls)), e.def.id).toBe(true);
    }
  });
  it('chalk cannot be thrown through a wall', () => {
    const fl = FLOORS.get(SRV.NIGHT_FLOOR)!;
    const r = fl.rooms.find((q) => q.type === 'classroom')!;
    const inside = { x: (r.rect.x0 + r.rect.x1) / 2, z: (r.rect.z0 + r.rect.z1) / 2 };
    const across = { x: inside.x, z: 0 };                              // corridor centre, behind the classroom wall
    expect(canThrow(inside, across)).toBe(true);
    expect(canThrow(inside, across, fl.walls)).toBe(segmentsBlock(fl.walls, inside, across) ? false : true);
    expect(segmentsBlock(fl.walls, inside, across) || r.doors.length > 0).toBe(true);
    expect(canThrow(inside, { x: inside.x + 3, z: inside.z }, fl.walls)).toBe(!segmentsBlock(fl.walls, inside, { x: inside.x + 3, z: inside.z }));
  });
  it('floor change: refused through the stairwell side wall, allowed on every nav stair link', () => {
    const fl = LAYOUT.floors.find((f) => f.stairs.length > 0 && LAYOUT.floors.some((g) => FLOOR_INDEX[g.id] === FLOOR_INDEX[f.id] + 1 && g.stairs.length > 0))!;
    const up = LAYOUT.floors.find((g) => FLOOR_INDEX[g.id] === FLOOR_INDEX[fl.id] + 1)!;
    const s = up.stairs.find((q) => fl.stairs.some((r) => r.x0 === q.x0 && r.z0 === q.z0))!;
    const zm = (s.z0 + s.z1) / 2;
    const outside = { x: s.x0 - 0.2, z: zm }, inside = { x: s.x0 + 0.3, z: zm };
    expect(segmentsBlock(fl.walls, outside, inside)).toBe(true);        // the stairwell side wall is between them
    expect(checkMove(FLOORS, freshMove(fl.id, outside.x, outside.z, now), up.id, inside.x, inside.z, now + 100).ok).toBe(false);
    let n = 0;
    for (const a of LAYOUT.nav) for (const j of a.links) {
      const b = LAYOUT.nav[j]!;
      if (a.floor === b.floor) continue;
      n++;
      expect(checkMove(FLOORS, freshMove(a.floor, a.pos.x, a.pos.z, now), b.floor, b.pos.x, b.pos.z, now + 1000).ok, `${a.id}→${b.id}`).toBe(true);
    }
    expect(n).toBeGreaterThan(0);
  });
  it('hide: one person per spot, roster shows it, and walking around while hidden comes out', () => {
    const { t, ss: [a, b] } = started(2);
    const spot = [...OBJECTS.values()].find((e) => e.floor === SRV.NIGHT_FLOOR && e.def.kind === 'hideSpot')!;
    const at = { f: spot.floor, x: spot.def.pos.x + spot.def.dir.x * 0.5, z: spot.def.pos.z + spot.def.dir.z * 0.5, yaw: 0 };
    t.room.place(player(t.room, a!.id), at, 'spawn', now);
    t.room.place(player(t.room, b!.id), at, 'spawn', now);
    send(a!.s, { t: 'hide', spot: spot.def.id });
    expect(player(t.room, a!.id).state).toBe('hidden');
    send(b!.s, { t: 'hide', spot: spot.def.id });
    expect(b!.c.last('error')?.code).toBe('notAllowed');
    ticks(1);
    expect(t.c.last('roster')?.players.find((q) => q.id === a!.id)?.state).toBe('hidden');
    // shuffle back and forth inside reach: more than HIDE_TRAVEL in total → out
    for (let i = 0; i < 20 && player(t.room, a!.id).state === 'hidden'; i++) { now += 100; pose(a!.s, at.f, at.x + (i % 2 ? 0 : 0.25), at.z); }
    expect(player(t.room, a!.id).state).toBe('free');
  });
  it('pause cancels a rescue in progress (the hold must be pressed again after resume)', () => {
    const { t, ss: [a, b] } = started(2);
    const pa = player(t.room, a!.id);
    t.room.chasers.set(0, createChaser(pa.f, { x: pa.x - 1, z: pa.z }, 1, 0)); ticks(1);
    expect(player(t.room, a!.id).state).toBe('caught');
    chaserAway(t.room);
    const c0 = { x: (HOLD.rect.x0 + HOLD.rect.x1) / 2, z: (HOLD.rect.z0 + HOLD.rect.z1) / 2 };
    t.room.place(player(t.room, b!.id), { f: HOLD.floor, ...c0, yaw: 0 }, 'spawn', now);
    send(b!.s, { t: 'rescue', target: a!.id, hold: true });
    ticks(10);
    send(t.s, { t: 'admin', cmd: 'pause' });
    now += 5000;
    send(t.s, { t: 'admin', cmd: 'resume' });
    ticks(RULES.RESCUE_HOLD_S * 10 + 5);
    expect(player(t.room, a!.id).state).toBe('caught');
  });
  it('greet is ignored at every phase (T3-20: no day patrol)', () => {
    const t = teacher();
    const a = student(t.code);
    send(a.s, { t: 'greet' }); ticks(3);
    expect(t.room.chasers.size).toBe(0);
    begin(t.s);
    send(a.s, { t: 'greet' }); ticks(3);
    expect(a.c.of('chaserSay')).toHaveLength(0);
  });
});
