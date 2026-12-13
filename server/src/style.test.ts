// 멋 부리기와 단속(GDD 4-2, T4-7): 순수 판정 + 방 흐름(대기 토글·시야 보정·물티슈·구출 막힘·탈출 보너스·거울)
import { beforeEach, describe, expect, it } from 'vitest';
import { CHASER, RULES, SCORE, STYLE } from '@sehwa/shared/constants';
import { getRoom, roomCenter } from '@sehwa/shared/layout';
import { STYLE_BIT, STYLE_GYM, STYLE_MASK, STYLE_WIPED, readWipe, type S2C } from '@sehwa/shared/protocol';
import { chaserSees, createChaser } from './chaser';
import { LAYOUT, LINES, OBJECTS, SPECIALS } from './data';
import { Hub } from './hub';
import { HOLD, type Room, type Session } from './room';
import { SRV } from './tuning';
import { parseC2S } from './validate';
import { lobbyStyle, mirrorStyle, spotLineIndex, styleCount, styleScore, styleSight, wipeDone, wipeHeld, wipedStyle } from './style';

const { TINT, HOOD, EARRING } = STYLE_BIT;
const SPOT_NIGHT = (LINES.style as { spotNight: string[] }).spotNight;

describe('style rules (pure)', () => {
  it('count and sight: +SIGHT_PER_ITEM per item, max +6m; GYM/WIPED do not count', () => {
    expect([0, TINT, TINT | HOOD, STYLE_MASK, STYLE_GYM | STYLE_WIPED, STYLE_GYM | TINT].map(styleCount)).toEqual([0, 1, 2, 3, 0, 1]);
    expect(styleSight(14, 0)).toBe(14);
    expect(styleSight(14, TINT)).toBe(14 + STYLE.SIGHT_PER_ITEM);
    expect(styleSight(14, STYLE_MASK | STYLE_GYM | STYLE_WIPED)).toBe(20);
  });
  it('lobby takes only the 3 style bits', () => {
    expect(lobbyStyle(TINT | EARRING)).toBe(TINT | EARRING);
    expect(lobbyStyle(255)).toBe(STYLE_MASK);
  });
  it('mirror changes tint/earring only; hood can never come back', () => {
    expect(mirrorStyle(STYLE_GYM | STYLE_WIPED, TINT | HOOD | EARRING)).toBe(STYLE_GYM | STYLE_WIPED | TINT | EARRING);
    expect(mirrorStyle(HOOD | TINT, EARRING)).toBe(HOOD | EARRING);
    expect(mirrorStyle(0, 0)).toBe(0);
  });
  it('wiped: style bits off, hood → GYM, WIPED marked; nothing to wipe → same', () => {
    expect(wipedStyle(TINT | HOOD | EARRING)).toBe(STYLE_GYM | STYLE_WIPED);
    expect(wipedStyle(TINT)).toBe(STYLE_WIPED);
    expect(wipedStyle(STYLE_GYM | STYLE_WIPED | EARRING)).toBe(STYLE_GYM | STYLE_WIPED);
    expect(wipedStyle(0)).toBe(0);
    expect(wipedStyle(STYLE_GYM | STYLE_WIPED)).toBe(STYLE_GYM | STYLE_WIPED);
  });
  it('wipe judge adds up held time until WIPE_S', () => {
    const W = STYLE.WIPE_S * 1000;
    expect(wipeHeld(1000, null, 5000)).toBe(1000);
    expect(wipeHeld(1000, 4000, 5000)).toBe(2000);
    expect(wipeHeld(0, 6000, 5000)).toBe(0);
    expect(wipeDone(W - 1, null, 0)).toBe(false);
    expect(wipeDone(W - 500, 1000, 1500)).toBe(true);
  });
  it('escape bonus per kept item', () => {
    expect(styleScore(0)).toBe(0);
    expect(styleScore(STYLE_MASK | STYLE_GYM)).toBe(3 * SCORE.STYLE);
    expect(styleScore(STYLE_GYM | STYLE_WIPED | TINT)).toBe(SCORE.STYLE);
  });
  it('spot line index pairs lines.style.spotNight as tint·hood·earring', () => {
    expect(SPOT_NIGHT).toHaveLength(3);
    expect(spotLineIndex(0, 0.5)).toBe(-1);
    expect(spotLineIndex(TINT, 0.99)).toBe(0);
    expect(spotLineIndex(HOOD, 0)).toBe(1);
    expect(spotLineIndex(EARRING, 0.3)).toBe(2);
    expect(spotLineIndex(TINT | EARRING, 0.2)).toBe(0);
    expect(spotLineIndex(TINT | EARRING, 0.7)).toBe(2);
  });
  it('parse: style is an int 0~255 with optional at; wipe needs a boolean hold', () => {
    expect(parseC2S({ t: 'style', style: 5 })).toEqual({ t: 'style', style: 5 });
    expect(parseC2S({ t: 'style', style: 3, at: 'x' })).toEqual({ t: 'style', style: 3, at: 'x' });
    expect(parseC2S({ t: 'style', style: 1.5 })).toBeNull();
    expect(parseC2S({ t: 'style', style: -1 })).toBeNull();
    expect(parseC2S({ t: 'style', style: 256 })).toBeNull();
    expect(parseC2S({ t: 'style', style: 1, at: 7 })).toBeNull();
    expect(parseC2S({ t: 'wipe', hold: true })).toEqual({ t: 'wipe', hold: true });
    expect(parseC2S({ t: 'wipe', hold: 1 })).toBeNull();
  });
});

describe('chaser sight bonus (GDD 4-2)', () => {
  it('a styled student is seen farther: 14m base, +2m per item', () => {
    const c = createChaser('3F', { x: 30, z: 0 }, 1, 0);   // 동쪽(+x)을 본다, 복도 가운데
    const at = (d: number, style?: number) => ({ id: 1, floor: '3F' as const, pos: { x: 30 + d, z: 0 }, state: 'free' as const, ...(style ? { style } : {}) });
    expect(chaserSees(LAYOUT, c, at(CHASER.SIGHT - 0.5))).toBe(true);
    expect(chaserSees(LAYOUT, c, at(CHASER.SIGHT + 1.5))).toBe(false);
    expect(chaserSees(LAYOUT, c, at(CHASER.SIGHT + 1.5, TINT))).toBe(true);
    expect(chaserSees(LAYOUT, c, at(CHASER.SIGHT + 5.5, TINT))).toBe(false);
    expect(chaserSees(LAYOUT, c, at(CHASER.SIGHT + 5.5, STYLE_MASK))).toBe(true);
    expect(chaserSees(LAYOUT, c, at(CHASER.SIGHT + 6.5, STYLE_MASK))).toBe(false);
  });
});

// ---------------- 방 흐름 ----------------
class FakeConn {
  msgs: S2C[] = [];
  send(d: string) { this.msgs.push(JSON.parse(d) as S2C); }
  close() { /* 테스트 */ }
  last<T extends S2C['t']>(t: T): Extract<S2C, { t: T }> | undefined { return (this.msgs.filter((m) => m.t === t) as Extract<S2C, { t: T }>[]).at(-1); }
}
let now = 1_000_000, tok = 0;
let hub: Hub;
beforeEach(() => { now = 1_000_000; tok = 0; hub = new Hub({ teacherPin: '4321', newToken: () => `tok${++tok}` }); });
function connect() { const c = new FakeConn(); return { c, s: hub.open(c, now) }; }
function send(s: Session, m: object) { hub.message(s, JSON.stringify(m), now); }
function ticks(n: number) { for (let i = 0; i < n; i++) { now += 100; hub.tick(now); } }
function teacher() {
  const t = connect();
  send(t.s, { t: 'hello', name: '', role: 'teacher', pin: '4321' });
  const w = t.c.last('welcome')!;
  return { ...t, room: hub.rooms.get(w.room)! };
}
function student(name: string) {
  const st = connect();
  send(st.s, { t: 'hello', name, role: 'student' });
  return { ...st, id: st.c.last('welcome')!.you };
}
const pl = (room: Room, id: number) => room.players.get(id)!;
function chaserAt(room: Room, id: number) { const p = pl(room, id); room.chasers.set(0, createChaser(p.f, { x: p.x - 1, z: p.z }, 1, 0)); }
function chaserAway(room: Room) { room.chasers.set(0, createChaser('B1', { x: 60, z: 0 }, 1, 0)); }
function night(styles: number[]) {
  const t = teacher();
  const ss = styles.map((_, i) => student(`s${i}`));
  ss.forEach((s, i) => { send(s.s, { t: 'team', team: 1 }); send(s.s, { t: 'style', style: styles[i] }); });
  send(t.s, { t: 'admin', cmd: 'start' }); now += RULES.INTRO_S * 1000; hub.tick(now);
  for (const s of ss) t.room.place(pl(t.room, s.id), t.room.spawnSpot(SRV.NIGHT_FLOOR, s.id), 'spawn', now);
  chaserAway(t.room);
  return { t, ss };
}
const styleOf = (c: FakeConn, id: number) => c.last('roster')!.players.find((p) => p.id === id)!.style;

describe('style in the room (T4-7)', () => {
  it('lobby toggles go to everyone in roster; style is refused once the cut starts (late joiners stay in uniform)', () => {
    const t = teacher();
    const a = student('a');
    send(a.s, { t: 'style', style: TINT | HOOD | 64 });
    expect(styleOf(t.c, a.id)).toBe(TINT | HOOD);
    send(a.s, { t: 'style', style: EARRING });
    expect(styleOf(a.c, a.id)).toBe(EARRING);
    send(a.s, { t: 'team', team: 1 });
    send(t.s, { t: 'admin', cmd: 'start' });
    send(a.s, { t: 'style', style: TINT });
    expect(a.c.last('error')?.code).toBe('notAllowed');
    expect(pl(t.room, a.id).style).toBe(EARRING);
    now += RULES.INTRO_S * 1000; hub.tick(now);
    const late = student('late');
    expect(pl(t.room, late.id).style).toBe(0);
  });

  it('caught styled student: spotNight line, rescue refused until wiped, WIPE_S of rubbing (adds up) → GYM + WIPED, then rescue works', () => {
    const { t, ss: [a, b] } = night([TINT | HOOD, 0]);
    chaserAt(t.room, a!.id); ticks(1);
    expect(pl(t.room, a!.id).state).toBe('caught');
    const line = t.c.last('caught')!.line;
    expect([SPOT_NIGHT[0], SPOT_NIGHT[1]]).toContain(line);
    chaserAway(t.room);
    const c0 = roomCenter(HOLD);
    t.room.place(pl(t.room, b!.id), { f: HOLD.floor, x: c0.x, z: c0.z, yaw: 0 }, 'spawn', now);
    send(b!.s, { t: 'rescue', target: a!.id, hold: true });
    expect(b!.c.last('error')).toMatchObject({ code: 'notAllowed', msg: expect.stringContaining('지우는') });
    // 문지르기: 2초 + 손 뗌 + 1초 = 3초 누적
    send(a!.s, { t: 'wipe', hold: true }); ticks(20);
    send(a!.s, { t: 'wipe', hold: false }); ticks(10);
    expect(pl(t.room, a!.id).style).toBe(TINT | HOOD);
    send(a!.s, { t: 'wipe', hold: true }); ticks(9);
    expect(pl(t.room, a!.id).style).toBe(TINT | HOOD);
    ticks(2);
    expect(pl(t.room, a!.id).style).toBe(STYLE_GYM | STYLE_WIPED);
    ticks(1);
    expect(styleOf(b!.c, a!.id)).toBe(STYLE_GYM | STYLE_WIPED);
    send(b!.s, { t: 'rescue', target: a!.id, hold: true });
    ticks(RULES.RESCUE_HOLD_S * 10 + 1);
    expect(pl(t.room, a!.id).state).toBe('free');
  });

  it('others see the rub in snap (T5-5a): WIPE_CODE posture = held + amount; let go → hand down, amount kept; wiped → plain posture', () => {
    const { t, ss: [a, b] } = night([TINT, 0]);
    chaserAt(t.room, a!.id); ticks(1);
    chaserAway(t.room);
    const c0 = roomCenter(HOLD);
    t.room.place(pl(t.room, b!.id), { f: HOLD.floor, x: c0.x, z: c0.z, yaw: 0 }, 'spawn', now);
    const seen = () => readWipe(b!.c.last('snap')!.p.find((q) => q[0] === a!.id)![5]);
    ticks(2);
    expect(seen()).toBeNull();                       // 잡혔지만 아직 안 문지름 = 평소 자세
    send(a!.s, { t: 'wipe', hold: true }); ticks(10);
    expect(seen()).toEqual({ k: 0.3, hold: true });  // 1초 / WIPE_S 3초 ≈ 0.33 → 단계 3
    send(a!.s, { t: 'wipe', hold: false }); ticks(5);
    expect(seen()).toEqual({ k: 0.3, hold: false }); // 뗐다: 손은 내리고 닦은 만큼은 남는다
    send(a!.s, { t: 'wipe', hold: true }); ticks(25);
    expect(pl(t.room, a!.id).style).toBe(STYLE_WIPED);
    expect(seen()).toBeNull();                       // 다 지움 = 지울 멋 없음
  });

  it('caught with no style: normal caught line, rescue at once, wipe ignored', () => {
    const { t, ss: [a] } = night([0]);
    chaserAt(t.room, a!.id); ticks(1);
    expect((LINES.chaser as Record<string, string[]>).caught).toContain(t.c.last('caught')!.line);
    send(a!.s, { t: 'wipe', hold: true }); ticks(40);
    expect(pl(t.room, a!.id).style).toBe(0);
  });

  it('never rubbed (or disconnected): wiped by itself at releaseAt, so standUp still works; pause shifts the rub clock', () => {
    const { t, ss: [a] } = night([EARRING]);
    chaserAt(t.room, a!.id); ticks(1);
    chaserAway(t.room);
    const rel = t.c.last('caught')!.releaseAt;
    send(a!.s, { t: 'wipe', hold: true }); ticks(10);
    send(t.s, { t: 'admin', cmd: 'pause' }); now += 60_000; send(t.s, { t: 'admin', cmd: 'resume' });
    ticks(5);
    expect(pl(t.room, a!.id).style).toBe(EARRING);   // 일시정지 60초는 문지른 시간에 들지 않는다
    send(a!.s, { t: 'wipe', hold: false });
    now = pl(t.room, a!.id).caught!.releaseAt;
    expect(now).toBe(rel + 60_000);
    send(a!.s, { t: 'standUp' });
    expect(pl(t.room, a!.id).state).toBe('free');
    expect(pl(t.room, a!.id).style).toBe(STYLE_WIPED);
  });

  it('escape bonus: SCORE.STYLE per kept item; a teammate still caught loses it', () => {
    const { t, ss: [a, b, c] } = night([TINT | EARRING, STYLE_MASK, HOOD]);
    chaserAt(t.room, c!.id); ticks(1);
    expect(pl(t.room, c!.id).state).toBe('caught');
    chaserAway(t.room);
    const exit = getRoom(LAYOUT, SPECIALS.find((q) => q.kind === 'exit')!.roomId)!;
    const ec = roomCenter(exit);
    for (const [s, dx] of [[a!, 0], [b!, 0.4]] as const) t.room.place(pl(t.room, s.id), { f: exit.floor, x: ec.x + dx, z: ec.z, yaw: 0 }, 'spawn', now);
    t.room.prog(1).keys.push('A', 'B', 'C');
    send(a!.s, { t: 'useExit' });
    expect(pl(t.room, a!.id).state).toBe('escaped');
    expect(pl(t.room, c!.id).style).toBe(STYLE_GYM | STYLE_WIPED);
    expect(a!.c.last('teamStatus')!.status.score).toBe(SCORE.ESCAPE[0] + SCORE.CAUGHT + 5 * SCORE.STYLE);
  });

  it('mirror: wc faucet within reach, 2s bound in place, then tint/earring back; hood stays confiscated; refused elsewhere', () => {
    const { t, ss: [a] } = night([HOOD | TINT]);
    const sink = [...OBJECTS.values()].find((e) => e.def.kind === 'faucet' && getRoom(LAYOUT, e.def.roomId)?.type === 'wc' && e.floor === SRV.NIGHT_FLOOR)!;
    const lab = [...OBJECTS.values()].find((e) => e.def.kind === 'faucet' && getRoom(LAYOUT, e.def.roomId)?.type !== 'wc');
    pl(t.room, a!.id).style = STYLE_GYM | STYLE_WIPED;   // 잡혀서 지운 뒤
    send(a!.s, { t: 'style', style: TINT | HOOD | EARRING, at: sink.def.id });   // 멀다
    expect(a!.c.last('error')?.code).toBe('notAllowed');
    const stand = (e: typeof sink) => t.room.place(pl(t.room, a!.id), { f: e.floor, x: e.def.pos.x + e.def.dir.x * 0.6, z: e.def.pos.z + e.def.dir.z * 0.6, yaw: 0 }, 'spawn', now);
    if (lab) {
      stand(lab);
      send(a!.s, { t: 'style', style: TINT, at: lab.def.id });                  // 실험실 수도꼭지는 거울이 아니다
      expect(a!.c.last('error')?.code).toBe('notAllowed');
    }
    stand(sink);
    const n0 = a!.c.msgs.filter((m) => m.t === 'error').length;
    send(a!.s, { t: 'style', style: TINT | HOOD | EARRING, at: sink.def.id });
    expect(a!.c.msgs.filter((m) => m.t === 'error').length).toBe(n0);
    send(a!.s, { t: 'hide', spot: [...OBJECTS.values()].find((e) => e.def.kind === 'hideSpot')!.def.id });
    expect(a!.c.last('error')?.code).toBe('notAllowed');                          // 무방비: 다른 조작 못 함
    ticks(STYLE.MIRROR_S * 10 - 2);
    expect(pl(t.room, a!.id).style).toBe(STYLE_GYM | STYLE_WIPED);
    ticks(3);
    expect(pl(t.room, a!.id).style).toBe(STYLE_GYM | STYLE_WIPED | TINT | EARRING);
  });

  it('mirror is cancelled if caught during the 2s', () => {
    const { t, ss: [a] } = night([0]);
    const sink = [...OBJECTS.values()].find((e) => e.def.kind === 'faucet' && getRoom(LAYOUT, e.def.roomId)?.type === 'wc' && e.floor === SRV.NIGHT_FLOOR)!;
    t.room.place(pl(t.room, a!.id), { f: sink.floor, x: sink.def.pos.x + sink.def.dir.x * 0.6, z: sink.def.pos.z + sink.def.dir.z * 0.6, yaw: 0 }, 'spawn', now);
    send(a!.s, { t: 'style', style: TINT, at: sink.def.id });
    chaserAt(t.room, a!.id); ticks(1);
    expect(pl(t.room, a!.id).state).toBe('caught');
    ticks(STYLE.MIRROR_S * 10 + 2);
    expect(pl(t.room, a!.id).style).toBe(0);
  });
});
