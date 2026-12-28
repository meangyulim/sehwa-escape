// T5-143: 자유롭게 하는 수업. 방마다 따로 시작·끝, 한 판 더, 늦게 들어가기, 교사의 방별 조작, 앞 화면, 반별 기록.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { RULES, seatNo } from '@sehwa/shared/constants';
import { getRoom } from '@sehwa/shared/layout';
import type { S2C, TeamRoom } from '@sehwa/shared/protocol';
import { HIDDEN } from '@sehwa/shared/story';
import { Board, readSaved, type Opened, type Saved, type Shelf } from './board';
import { LAYOUT, SPECIALS } from './data';
import { Hall } from './hall';
import { Hub } from './hub';
import type { Session } from './room';
import { fileShelf } from './shelf';
import { SRV } from './tuning';

class FakeConn {
  msgs: S2C[] = []; closed = false; code: number | undefined; ip = '10.0.0.1';
  send(d: string) { this.msgs.push(JSON.parse(d) as S2C); }
  close(code?: number) { this.closed = true; this.code = code; }
  of<T extends S2C['t']>(t: T) { return this.msgs.filter((m) => m.t === t) as Extract<S2C, { t: T }>[]; }
  last<T extends S2C['t']>(t: T) { return this.of(t).at(-1); }
  clear() { this.msgs = []; }
}
function memShelf(): Shelf & { all: Map<string, Saved> } {
  const all = new Map<string, Saved>(); let opened: Opened | null = null;
  return { all, opened: () => opened, setOpened: (v) => { opened = v; }, names: () => [...all.keys()], load: (n) => { const v = all.get(n); return v ? structuredClone(v) : null; }, save: (v) => { all.set(v.name, structuredClone(v)); }, drop: (n) => { all.delete(n); } };
}

let now = 1_000_000, tok = 0, hub: Hub, shelf: ReturnType<typeof memShelf>;
const fresh = () => { now = 1_000_000; tok = 0; shelf = memShelf(); hub = new Hub({ teacherPin: '4321', newToken: () => `tok${++tok}`, shelf }); };
beforeEach(fresh);
const send = (s: Session, m: object) => hub.message(s, JSON.stringify(m), now);
const connect = () => { const c = new FakeConn(); return { c, s: hub.open(c, now) }; };
const hall = () => hub.current as Hall;
function teacher(o: object = {}) { const t = connect(); send(t.s, { t: 'hello', role: 'teacher', name: '', pin: '4321', mode: 'free', ...o }); if (!('screen' in o) && hub.current instanceof Hall && hub.current.state === 'closed') send(t.s, { t: 'admin', cmd: 'open' }); return t; }
/** entering the desk alone: nothing is opened */
function enter() { const t = connect(); send(t.s, { t: 'hello', role: 'teacher', name: '', pin: '4321', mode: 'free' }); return t; }
function student(name: string, token?: string) {
  const c = connect();
  send(c.s, { t: 'hello', role: 'student', name, ...(token ? { token } : {}) });
  const w = c.c.last('welcome');
  return { ...c, id: w?.you ?? 0, w };
}
const wait = (ms: number) => { for (let t = 0; t < ms; t += 100) { now += 100; hub.tick(now); } };
/** 컷을 지나 밤까지 */
const night = () => { now += RULES.INTRO_S * 1000; hub.tick(now); hub.tick((now += 100)); };
const make = (a: { s: Session }, name = '', level = 'easy') => send(a.s, { t: 'makeTeam', name, level });
const rooms = (c: FakeConn): TeamRoom[] => { const m = c.msgs.filter((x) => (x.t === 'setup' || x.t === 'welcome') && x.rooms).at(-1); return (m as { rooms: TeamRoom[] }).rooms; };
const game = (team: number) => hall().games.get(team)!;
/** 그 방을 정답 없이 끝까지: 열쇠를 채우고 현관에 세운다 */
function goHome(team: number, ids: number[]) {
  const g = game(team), exit = getRoom(LAYOUT, SPECIALS.find((q) => q.kind === 'exit')!.roomId)!;
  g.progress.set(team, { ...g.prog(team), keys: ['A', 'B', 'C'] });
  for (const id of ids) { const p = g.players.get(id)!; p.f = exit.floor; p.x = (exit.rect.x0 + exit.rect.x1) / 2; p.z = (exit.rect.z0 + exit.rect.z1) / 2; }
}

describe('free class (T5-143): rooms start and end by themselves', () => {
  it('each press of 방 만들기 is a new room, and only the head starts it', () => {
    const t = teacher(), a = student('가온'), b = student('나래'), c = student('다솜');
    expect(a.w).toMatchObject({ free: true, phase: 'lobby', rooms: [] });
    make(a, '달빛'); make(b); send(c.s, { t: 'team', team: 1 });
    expect(rooms(t.c).map((r) => [r.team, r.name, r.head])).toEqual([[1, '달빛', a.id], [2, '', b.id]]);
    send(c.s, { t: 'go' });
    expect(c.c.last('error')?.code).toBe('notAllowed'); expect(hall().games.size).toBe(0);
    c.c.clear(); a.c.clear();
    send(a.s, { t: 'go' });
    // 화면을 다시 짓지 않게 welcome 은 오지 않는다: 같은 판 번호로 컷만
    expect(a.c.of('welcome')).toHaveLength(0);
    expect(a.c.last('phase')?.phase).toBe('intro'); expect(a.c.last('intro')?.clue).toBeTruthy();
    expect(c.c.last('phase')?.phase).toBe('intro');
    expect(b.c.of('phase')).toHaveLength(0);
    expect(game(1).players.size).toBe(2); expect(game(1).mode).toBe('separate');
    wait(1200);
    expect(rooms(b.c).find((r) => r.team === 1)?.live?.phase).toBe('intro');
    night();
    expect(game(1).phase).toBe('playing'); expect(hall().phase).toBe('lobby');
    expect(game(1).chasers.size).toBe(1);
    send(b.s, { t: 'go' }); expect(game(2).phase).toBe('intro'); expect(game(2).code).not.toBe(game(1).code);
  });

  it('team 11 starts in the classroom of team 1 and a number no open room or record uses is taken first', () => {
    teacher();
    const all = Array.from({ length: 12 }, (_, i) => student(`학생${i}`));
    for (const a of all) make(a);
    expect([...hall().teamRooms.keys()]).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    expect(seatNo(11)).toBe(1);
    send(all[0]!.s, { t: 'go' }); send(all[10]!.s, { t: 'go' });
    const one = game(1).players.get(all[0]!.id)!, eleven = game(11).players.get(all[10]!.id)!;
    expect([eleven.f, eleven.x, eleven.z]).toEqual([one.f, one.x, one.z]);
    expect(game(11).teamStatus().map((s) => s.team)).toEqual([11]);
  });

  it('after the end: one more round in the same room, or back to choosing; the finds stay', () => {
    const t = teacher(), a = student('가온'), b = student('나래');
    make(a, '달빛'); send(b.s, { t: 'team', team: 1 }); send(a.s, { t: 'go' }); night();
    const g1 = game(1);
    hall()['gameHost'].solved(g1, 'p-2f-tray', now);
    expect(t.c.last('news')?.news).toMatchObject({ kind: 'scene', team: 1, name: '달빛', id: 'd1' });
    send(t.s, { t: 'admin', cmd: 'end', arg: 1 });
    expect(a.c.last('end')?.teams).toHaveLength(1); expect(hall().games.size).toBe(0);
    const before = a.w!.room;
    a.c.clear(); send(a.s, { t: 'back', stay: true });
    const w = a.c.last('welcome')!;
    expect(w.phase).toBe('lobby'); expect(w.room).not.toBe(before); expect(w.you).toBe(a.id);
    expect(w.players.find((p) => p.id === a.id)?.team).toBe(1); expect(w.players.find((p) => p.id === b.id)?.after).toBe(true);
    expect(w.rooms![0]).toMatchObject({ team: 1, name: '달빛', head: a.id, found: { s: ['d1'], t: [] } });
    // 새 판은 새 답, 진행은 처음부터
    send(a.s, { t: 'go' });
    expect(game(1)).not.toBe(g1); expect(game(1).prog(1).solved).toEqual([]); expect(game(1).players.size).toBe(1);
    // 늦게 결과를 닫은 조원은 하고 있는 판으로
    send(b.s, { t: 'back', stay: true }); wait(SRV.JOIN_WAIT_MS + 300);
    expect(game(1).players.has(b.id)).toBe(true);
    // 방을 고르러 가면 조가 없다
    night(); send(a.s, { t: 'back', stay: false });
    expect(hall().players.get(a.id)?.team).toBe(0); expect(game(1).players.size).toBe(1);
  });

  it('when the head is still on the results, another member who came back can press start', () => {
    const t = teacher(), a = student('가온'), b = student('나래');
    make(a); send(b.s, { t: 'team', team: 1 }); send(a.s, { t: 'go' }); night(); send(t.s, { t: 'admin', cmd: 'end' });
    send(b.s, { t: 'back', stay: true });
    expect(b.c.last('welcome')!.rooms![0]!.head).toBe(b.id);
    send(b.s, { t: 'go' }); expect(game(1).players.has(b.id)).toBe(true); expect(game(1).players.has(a.id)).toBe(false);
    // 방장은 그대로다: 돌아오면 다시 방장
    expect(hall().teamRooms.get(1)!.head).toBe(a.id);
  });

  it('joining a running room waits until that device has built the school, then a late welcome with the same round', () => {
    teacher(); const a = student('가온'), b = student('나래');
    make(a); send(a.s, { t: 'go' }); night();
    send(b.s, { t: 'load', pct: 10 }); send(b.s, { t: 'team', team: 1 }); b.c.clear();
    wait(5000); expect(game(1).players.has(b.id)).toBe(false);
    send(b.s, { t: 'load', pct: 100 }); wait(200);
    const w = b.c.last('welcome')!;
    expect(w).toMatchObject({ phase: 'playing', late: true, room: b.w!.room, you: b.id });
    expect(w.clue).toBeTruthy(); expect(game(1).players.get(b.id)!.graceUntil).toBeGreaterThan(now);
  });

  it('a device that dropped out while its room started comes back into the running game', () => {
    teacher(); const a = student('가온'), b = student('나래');
    make(a); send(b.s, { t: 'team', team: 1 }); hub.close(b.s, now); send(a.s, { t: 'go' }); night();
    const again = student('나래', b.w!.token);
    expect(again.w).toMatchObject({ phase: 'playing', room: b.w!.room, you: b.id });
  });

  it('leaving midway: the empty game is folded, its room disappears, what it found stays and can be reopened', () => {
    const t = teacher(), a = student('가온'), b = student('나래');
    make(a, '달빛'); send(a.s, { t: 'go' }); night(); hall()['gameHost'].solved(game(1), 'p-2f-tray', now);
    send(a.s, { t: 'back', stay: false }); wait(1100);
    expect(hall().games.size).toBe(0); expect(hall().teamRooms.size).toBe(0);
    expect(rooms(t.c)).toEqual([expect.objectContaining({ team: 1, name: '달빛', kept: true, found: { s: ['d1'], t: [] } })]);
    make(b); expect(hall().players.get(b.id)!.team).toBe(2);      // 기록이 있는 번호는 비켜 간다
    send(a.s, { t: 'team', team: 1 }); expect(rooms(a.c)[0]).toMatchObject({ team: 1, name: '달빛', head: a.id }); expect(rooms(a.c)[0]!.kept).toBeUndefined();
    send(a.s, { t: 'back', stay: false }); make(a, '달빛'); expect(hall().players.get(a.id)!.team).toBe(1);      // 같은 이름으로 만들어도 이어진다
    send(a.s, { t: 'team', team: 57 }); expect(a.c.last('error')?.code).toBe('notAllowed');
  });

  it('a phone that locks on the results keeps its seat for a while, and comes back to its room', () => {
    teacher(); const a = student('가온'), b = student('나래');
    make(a, '달빛'); send(b.s, { t: 'team', team: 1 }); send(a.s, { t: 'go' }); night();
    goHome(1, [a.id, b.id]); send(a.s, { t: 'useExit' }); wait(12_000);
    expect(hall().games.size).toBe(0); expect(a.c.last('phase')?.phase).toBe('ended');
    hub.close(a.s, now); wait(60_000);
    const again = student('가온', a.w!.token);      // 새로고침한 화면: 결과를 이어 보지 않고 대기실로(lobby.ts begin 이 back 을 보낸다)
    expect(again.w).toMatchObject({ you: a.id, phase: 'ended' });
    send(again.s, { t: 'back', stay: true });
    expect(again.c.last('welcome')).toMatchObject({ you: a.id, phase: 'lobby' }); expect(hall().players.get(a.id)!.team).toBe(1);
    send(again.s, { t: 'back', stay: true }); expect(again.c.of('welcome')).toHaveLength(2);      // 두 번 와도 한 번
    hub.close(b.s, now); wait(SRV.HALL_AWAY_MS + 2000); expect(hall().players.has(b.id)).toBe(false);
  });

  it('the desk hears the day cut and the night of a room without anything else happening', () => {
    const t = teacher(), a = student('가온'); make(a); send(a.s, { t: 'load', pct: 100 }); send(a.s, { t: 'go' }); wait(1500);
    expect(rooms(t.c)[0]!.live?.phase).toBe('intro');
    night(); wait(1500); expect(rooms(t.c)[0]!.live?.phase).toBe('playing');
  });

  it('while the head reads the results, whoever pressed start can press it again to go at once', () => {
    const t = teacher(), a = student('가온'), b = student('나래');
    make(a); send(b.s, { t: 'team', team: 1 }); send(a.s, { t: 'go' }); night(); send(t.s, { t: 'admin', cmd: 'end' });
    send(b.s, { t: 'back', stay: true }); send(b.s, { t: 'load', pct: 20 }); send(b.s, { t: 'go' });
    expect(game(1).phase).toBe('lobby'); wait(300); expect(rooms(b.c)[0]!.head).toBe(b.id);
    send(b.s, { t: 'go' }); expect(game(1).phase).toBe('intro');
  });

  it('a room whose students all dropped is folded, and students gone from the hall free their room', () => {
    teacher(); const a = student('가온'), b = student('나래');
    make(a); make(b); send(a.s, { t: 'go' }); night(); hub.close(a.s, now); hub.close(b.s, now);
    wait(Math.max(SRV.GAME_AWAY_MS, SRV.HALL_AWAY_MS) + 2000);
    expect(hall().games.size).toBe(0); expect(hall().players.size).toBe(0); expect(hall().teamRooms.size).toBe(0);
    expect(student('가온').w).toMatchObject({ phase: 'lobby', free: true });
    const c = student('다솜'); make(c); send(c.s, { t: 'go' }); night(); hub.close(c.s, now); wait(SRV.GAME_AWAY_MS + 2000);
    expect(hall().teamRooms.size).toBe(0);
  });

  it('a full night from the moment that room started, and the way out ends only that room', () => {
    const t = teacher(), a = student('가온'), b = student('나래');
    make(a); make(b); send(a.s, { t: 'go' }); night(); wait(60_000); send(b.s, { t: 'go' }); night();
    expect(game(2).endsAt! - game(1).endsAt!).toBeGreaterThan(60_000);
    goHome(1, [a.id]); send(a.s, { t: 'useExit' });
    if (hall().games.has(1)) { send(a.s, { t: 'useExit', answer: false }); }
    expect(hall().games.has(1)).toBe(false); expect(game(2).phase).toBe('playing');
    const s = a.c.last('end')!.teams[0]!;
    expect(s.escapedRank).toBe(1); expect(s.outS).toBeGreaterThan(60); expect(t.c.last('news')?.news).toMatchObject({ kind: 'home', team: 1 });
  });
});

describe('free class: the teacher', () => {
  it('start for all seats the undecided; pause, resume and end by room', () => {
    const t = teacher(), a = student('가온'), b = student('나래'), c = student('다솜');
    make(a); make(b); send(t.s, { t: 'admin', cmd: 'start' });
    expect(hall().games.size).toBe(2); expect([1, 2]).toContain(hall().players.get(c.id)!.team); night();
    send(t.s, { t: 'admin', cmd: 'pause', arg: 2 });
    expect(game(1).phase).toBe('playing'); expect(game(2).phase).toBe('paused');
    expect(rooms(t.c).find((r) => r.team === 2)!.live).toMatchObject({ phase: 'paused', endsAt: null }); expect(rooms(t.c).find((r) => r.team === 2)!.live!.leftMs).toBeGreaterThan(1000);
    send(t.s, { t: 'admin', cmd: 'pause' }); send(t.s, { t: 'admin', cmd: 'resume' });
    expect([game(1).phase, game(2).phase]).toEqual(['playing', 'playing']);
    send(t.s, { t: 'admin', cmd: 'end', arg: 1 }); expect([...hall().games.keys()]).toEqual([2]);
    send(t.s, { t: 'admin', cmd: 'teams', arg: 4 }); expect(t.c.last('error')?.code).toBe('notAllowed');
  });

  it('hold blocks new starts, open lifts it, finish ends every room and closes the door', () => {
    const t = teacher(), a = student('가온'), b = student('나래');
    make(a); make(b); send(a.s, { t: 'go' }); night();
    send(t.s, { t: 'admin', cmd: 'hold' }); expect(b.c.last('klass')?.state).toBe('held');
    send(b.s, { t: 'go' }); expect(b.c.last('error')?.code).toBe('held'); expect(hall().games.size).toBe(1);
    send(t.s, { t: 'admin', cmd: 'open' }); send(b.s, { t: 'go' }); expect(hall().games.size).toBe(2);
    send(t.s, { t: 'admin', cmd: 'finish' });
    expect(hall().games.size).toBe(0); expect(a.c.last('end')).toBeTruthy(); expect(hall().state).toBe('done');
    expect(student('라온').c.last('error')?.code).toBe('noClass');
    send(a.s, { t: 'back', stay: true }); send(a.s, { t: 'go' }); expect(a.c.last('error')?.code).toBe('held');
  });

  it('kick, move and watch reach a student inside a game', () => {
    const t = teacher(), a = student('가온'), b = student('나래'), c = student('다솜');
    make(a); make(b); send(c.s, { t: 'team', team: 1 }); send(a.s, { t: 'go' }); night(); wait(1200);
    expect(t.c.last('overview')!.p.map((q) => q[0]).sort()).toEqual([a.id, c.id].sort()); expect(t.c.last('overview')!.c[0]![1]).toBe(1);
    send(t.s, { t: 'watch', target: { p: a.id } }); expect(t.c.last('watching')).toMatchObject({ target: { p: a.id }, world: 1 });
    wait(300); expect(t.c.last('snap')).toBeTruthy();
    send(t.s, { t: 'setTeam', id: c.id, team: 2 });
    expect(game(1).players.has(c.id)).toBe(false); expect(c.c.last('welcome')?.phase).toBe('lobby'); expect(hall().players.get(c.id)!.team).toBe(2);
    send(t.s, { t: 'admin', cmd: 'kick', arg: a.id });
    expect(a.c.last('kicked')).toBeTruthy(); expect(hall().games.size).toBe(0); expect(hall().players.has(a.id)).toBe(false); expect(t.c.last('watching')?.target).toBe(null);
  });

  it('level and name of a running room change at once for that room', () => {
    const t = teacher(), a = student('가온'); make(a, '달빛'); send(a.s, { t: 'go' }); night();
    const was = game(1).chasers.get(1)!.tune; a.c.clear();
    send(t.s, { t: 'editTeam', team: 1, level: 'gentle' }); expect(game(1).chasers.get(1)!.tune).not.toEqual(was);
    send(t.s, { t: 'editTeam', team: 1, name: '별빛' }); expect(a.c.last('setup')!.rooms![0]).toMatchObject({ name: '별빛', level: 'gentle' });
  });
});

describe('free class: the screen at the front', () => {
  it('gets rooms, finds and news but no nicknames or places, and its commands are ignored', () => {
    const t = teacher(), scr = teacher({ screen: true }), a = student('가온');
    expect(scr.c.last('welcome')).toMatchObject({ players: [], free: true, role: 'teacher' });
    make(a, '달빛'); send(a.s, { t: 'go' }); night(); wait(1500);
    hall()['gameHost'].solved(game(1), 'p-4f-piano', now); wait(1200);
    expect(rooms(scr.c)[0]).toMatchObject({ team: 1, name: '달빛', live: { phase: 'playing' }, found: { s: ['d2'], t: [] } });
    expect(scr.c.last('news')?.news).toMatchObject({ kind: 'scene', id: 'd2' });
    expect(scr.c.of('roster')).toHaveLength(0); expect(scr.c.of('overview')).toHaveLength(0);
    expect(JSON.stringify(scr.c.msgs)).not.toContain('가온');
    send(scr.s, { t: 'admin', cmd: 'finish' }); expect(hall().state).toBe('open');
    send(scr.s, { t: 'admin', cmd: 'new' }); expect(hall().games.size).toBe(1);
    expect(t.c.last('board')!.teams.map((x) => x.team)).toEqual([1]);
    hub.close(scr.s, now); expect(hall().screens.size).toBe(0);
  });

  it('a hidden teacher counts only from inside that room, once per room', () => {
    const t = teacher(), a = student('가온'); make(a); send(a.s, { t: 'go' }); night();
    const p = game(1).players.get(a.id)!, r = getRoom(LAYOUT, HIDDEN.chem!)!;
    send(a.s, { t: 'found', who: 'chem' }); expect(hall().board.recs.size).toBe(0);
    p.f = r.floor; p.x = (r.rect.x0 + r.rect.x1) / 2; p.z = (r.rect.z0 + r.rect.z1) / 2;
    send(a.s, { t: 'found', who: 'constructor' }); send(a.s, { t: 'found', who: 'chem' }); send(a.s, { t: 'found', who: 'chem' });
    expect(hall().board.recs.get(1)!.t).toEqual(['chem']); expect(t.c.of('news').filter((m) => m.news.kind === 'teacher')).toHaveLength(1);
    expect(a.c.last('setup')!.rooms![0]!.found!.t).toEqual(['chem']);
  });

  it('the last answer marks the eighth scene and the crescent', () => {
    const t = teacher(), a = student('가온'); make(a, '달빛'); send(a.s, { t: 'go' }); night();
    hall()['gameHost'].solved(game(1), 'answer', now);
    expect(hall().board.found(1)).toEqual({ s: ['d8'], t: [], moon: true }); expect(t.c.last('news')?.news.kind).toBe('moon');
  });
});

describe('free class: from lesson to lesson', () => {
  it('a class name keeps rooms and finds without a single nickname; the next lesson continues', () => {
    const t = teacher(), a = student('가온'); send(t.s, { t: 'admin', cmd: 'class', arg: ' 2학년 3반 ' });
    expect(t.c.last('klass')).toMatchObject({ name: '2학년 3반', state: 'open' });
    make(a, '달빛'); send(a.s, { t: 'go' }); night(); hall()['gameHost'].solved(game(1), 'p-2f-tray', now);
    send(t.s, { t: 'admin', cmd: 'finish' });
    expect(shelf.all.get('2학년 3반')!.rooms).toEqual([{ team: 1, name: '달빛', s: ['d1'], t: [] }]); expect(JSON.stringify([...shelf.all.values()])).not.toContain('가온');
    const old = hall(); send(t.s, { t: 'admin', cmd: 'new', arg: '2학년 4반' });
    expect(hall()).not.toBe(old); expect(a.c.last('kicked')?.over).toBe(true); expect(a.c.closed).toBe(true);
    expect(t.c.last('klass')).toMatchObject({ name: '2학년 4반', state: 'open' }); expect(rooms(t.c)).toEqual([]);
    send(t.s, { t: 'admin', cmd: 'new', arg: '2학년 3반' });
    expect(rooms(t.c)).toEqual([expect.objectContaining({ team: 1, name: '달빛', kept: true })]); expect(t.c.last('klass')!.names).toContain('2학년 3반');
    const b = student('나래'); make(b); expect(hall().players.get(b.id)!.team).toBe(2);
    expect(hub.rooms.size).toBe(1);
  });

  it('a tablet that slept through the next class does not join it by itself', () => {
    const t = teacher(), a = student('가온'); make(a); hub.close(a.s, now);
    send(t.s, { t: 'admin', cmd: 'new', arg: '' });
    const again = student('가온', a.w!.token);
    expect(again.w).toBeUndefined(); expect(again.c.last('kicked')?.over).toBe(true); expect(again.c.closed).toBe(true); expect(hall().players.size).toBe(0);
    expect(student('가온').w).toMatchObject({ phase: 'lobby' });
  });

  it('a room that is open but has found nothing yet picks up its own old record when the class gets its name', () => {
    shelf.all.set('3반', { name: '3반', at: 1, rooms: [{ team: 1, name: '별빛', s: ['d1'], t: [] }, { team: 2, name: '달빛', s: ['d2'], t: ['pe'] }, { team: 3, name: '', s: ['d3'], t: [] }] });
    const t = teacher(), a = student('가온'), b = student('나래'), c = student('다솜'); make(a, '달빛'); make(b, '구름'); make(c);
    send(t.s, { t: 'admin', cmd: 'class', arg: '3반' });
    const r = rooms(t.c);
    expect(r.filter((q) => q.name === '달빛')).toEqual([expect.objectContaining({ team: 1, found: { s: ['d2'], t: ['pe'] }, head: a.id })]);
    expect(r.find((q) => q.team === 2)).toMatchObject({ name: '구름' }); expect(r.find((q) => q.team === 2)!.found).toBeUndefined();
    expect(r.find((q) => q.team === 3)).toMatchObject({ name: '', head: c.id, found: { s: ['d3'], t: [] } });
    expect(r.filter((q) => q.kept).map((q) => q.name)).toEqual(['별빛']);
  });

  it('naming the class after rooms have begun joins the old records without mixing rooms', () => {
    shelf.all.set('3반', { name: '3반', at: 1, rooms: [{ team: 1, name: '별빛', s: ['d1'], t: [] }, { team: 2, name: '달빛', s: ['d2'], t: ['pe'] }, { team: 3, name: '', s: ['d3'], t: [] }] });
    const t = teacher(), a = student('가온'), b = student('나래'); make(a, '달빛'); make(b, '구름');
    send(a.s, { t: 'go' }); night(); hall()['gameHost'].solved(game(1), 'p-4f-hall', now);
    send(t.s, { t: 'admin', cmd: 'class', arg: '3반' });
    const r = hall().board.recs;
    expect(r.get(1)).toMatchObject({ name: '달빛', s: ['d4', 'd2'], t: ['pe'] });
    expect([...r.values()].find((q) => q.name === '별빛')!.team).toBeGreaterThan(2); expect(r.get(3)).toMatchObject({ name: '' });
    send(t.s, { t: 'admin', cmd: 'class', arg: '4반' }); expect(t.c.last('error')?.code).toBe('notAllowed');
    send(t.s, { t: 'admin', cmd: 'clear' }); expect(shelf.all.size).toBe(0); expect(rooms(t.c).every((q) => !q.found)).toBe(true);
  });

  it('the file: written beside and swapped in, bad content is put aside, unknown ids are dropped', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'classes-')), file = join(dir, 'a', 'classes.json');
    try {
      const s = fileShelf(file); s.save({ name: '3반', at: 5, rooms: [{ team: 1, name: '달빛', s: ['d1'], t: ['geo'] }] }); s.save({ name: '4반', at: 6, rooms: [] }); await s.done();
      expect(fileShelf(file).names()).toEqual(['4반', '3반']); expect(fileShelf(file).load('3반')!.rooms[0]!.t).toEqual(['geo']);
      s.drop('4반'); await s.done(); expect((JSON.parse(readFileSync(file, 'utf8')) as { classes: unknown[] }).classes).toHaveLength(1);
      writeFileSync(file, '{oops'); expect(fileShelf(file).names()).toEqual([]);
    } finally { rmSync(dir, { recursive: true, force: true }); }
    expect(readSaved({ name: 'x', rooms: [{ team: 1, name: 'a', s: ['d1', 'zz'], t: ['constructor'] }, { team: 0, name: 'b' }, { team: 1, name: 'dup' }] })).toEqual({ name: 'x', at: 0, rooms: [{ team: 1, name: 'a', s: ['d1'], t: [] }] });
    const b = new Board(null, 0); expect(b.add(1, 'a', 'p-1f-library', 1)).toBeNull(); expect(b.names()).toEqual([]);
  });
});

describe('the teacher opens and closes the class (T5-146)', () => {
  const noClass = (c: ReturnType<typeof student>) => !c.w && c.c.last('error')?.code === 'noClass';
  it('entering the desk or the front screen opens nothing; the button does, with the class name', () => {
    const t = enter(), scr = teacher({ screen: true });
    expect(t.c.last('klass')?.state).toBe('closed'); expect(scr.c.last('klass')?.state).toBe('closed');
    expect(noClass(student('가온'))).toBe(true);
    for (const cmd of ['start', 'hold', 'finish']) { send(t.s, { t: 'admin', cmd }); expect(hall().state).toBe('closed'); }
    send(t.s, { t: 'admin', cmd: 'open', arg: '   ' }); expect(t.c.last('error')?.code).toBe('badTeamName'); expect(hall().state).toBe('closed');
    send(t.s, { t: 'admin', cmd: 'open', arg: '2학년 3반' });
    expect(t.c.last('klass')).toMatchObject({ state: 'open', name: '2학년 3반' }); expect(student('가온').w).toMatchObject({ free: true });
  });
  it('an open class stays open with nobody in it, for days; closing it shuts the door, and the same class can be opened again', () => {
    const t = teacher(); hub.close(t.s, now);
    for (let i = 0; i < 60; i++) { now += 3_600_000; hub.tick(now); }
    const a = student('가온'); expect(a.w).toBeTruthy(); make(a, '달빛'); send(a.s, { t: 'go' }); night(); expect(game(1).phase).toBe('playing');
    const back = enter(); expect(back.c.last('klass')?.state).toBe('open');
    send(back.s, { t: 'admin', cmd: 'finish' }); expect(noClass(student('나래'))).toBe(true);
    send(back.s, { t: 'admin', cmd: 'open' }); expect(student('다솜').w).toBeTruthy();
  });
  it('a class nobody opened, or a closed one, is forgotten after a while as before', () => {
    const t = enter(); hub.close(t.s, now); now += SRV.ROOM_IDLE_MS + 1000; hub.tick(now); expect(hub.current).toBeNull();
    const u = teacher(); send(u.s, { t: 'admin', cmd: 'finish' }); hub.close(u.s, now); now += SRV.ROOM_IDLE_MS + 1000; hub.tick(now); expect(hub.current).toBeNull();
  });
  it('the server starts again: an open class is open again with its name, finds, level and held state; a closed one is not', () => {
    const again = () => { hub = new Hub({ teacherPin: '4321', newToken: () => `tok${++tok}`, shelf }); hub.reopen(now); };
    again(); expect(hub.current).toBeNull();
    const t = enter(); send(t.s, { t: 'admin', cmd: 'difficulty', arg: 'hard' }); again(); expect(hub.current).toBeNull();
    const u = enter(); send(u.s, { t: 'admin', cmd: 'open' }); send(u.s, { t: 'admin', cmd: 'difficulty', arg: 'hard' }); send(u.s, { t: 'admin', cmd: 'class', arg: '3반' });
    const a = student('가온'); make(a, '달빛'); (hall() as unknown as { found(t: number, f: string, at: number): void }).found(1, 'teacher:geo', now); wait(6000);
    again(); expect(hall().state).toBe('open'); expect(hall().board.name).toBe('3반'); expect(hall().difficulty).toBe('hard');
    const b = student('나래'); expect(rooms(b.c).find((r) => r.name === '달빛')?.found?.t).toEqual(['geo']);
    const v = enter(); send(v.s, { t: 'admin', cmd: 'hold' }); again(); expect(hall().state).toBe('held');
    const w = enter(); send(w.s, { t: 'admin', cmd: 'finish' }); again(); expect(hub.current).toBeNull();
  });
  it('the open class is kept in the file, and a damaged entry is ignored', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sehwa-shelf-')), file = join(dir, 'c.json');
    try {
      const s = fileShelf(file); s.setOpened!({ name: '3반', level: 'easy', held: true }); await s.done();
      expect(fileShelf(file).opened!()).toEqual({ name: '3반', level: 'easy', held: true });
      s.setOpened!(null); await s.done(); expect(fileShelf(file).opened!()).toBeNull();
      writeFileSync(file, JSON.stringify({ v: 1, classes: [], opened: { name: 3, level: 'x' } })); expect(fileShelf(file).opened!()).toBeNull();
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
