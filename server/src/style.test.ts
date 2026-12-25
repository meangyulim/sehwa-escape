// 멋 부리기와 단속(GDD 4-2, T4-7 · T5-34 '다음 판 규칙'): 순수 판정 + 방 흐름(대기 토글·시야 보정·틴트 봐주기·저절로 지우기·구출 막힘·탈출 보너스·거울)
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
import { canSpare, lobbyStyle, mirrorStyle, officeWipeMs, scoredCount, sparedStyle, spotLineIndex, styleCount, styleScore, styleSight, wipeDone, wipePosture, wipedStyle } from './style';

const { TINT, HOOD, EARRING } = STYLE_BIT;
const SPOT_NIGHT = (LINES.style as { spotNight: string[] }).spotNight;
const SPOT_DAY = (LINES.style as { spotDay: string[] }).spotDay;

describe('style rules (pure)', () => {
  it('count and sight (T5-34): tint +3, earring +2, hood 0; GYM/WIPED do not count; score counts tint·earring only', () => {
    expect([0, TINT, TINT | HOOD, STYLE_MASK, STYLE_GYM | STYLE_WIPED, STYLE_GYM | TINT].map(styleCount)).toEqual([0, 1, 2, 3, 0, 1]);
    expect([0, TINT, HOOD, EARRING, STYLE_MASK, STYLE_GYM | STYLE_WIPED].map(scoredCount)).toEqual([0, 1, 0, 1, 2, 0]);
    expect(styleSight(14, 0)).toBe(14);
    expect(styleSight(14, TINT)).toBe(14 + STYLE.SIGHT.TINT);
    expect(styleSight(14, HOOD)).toBe(14);
    expect(styleSight(14, EARRING)).toBe(14 + STYLE.SIGHT.EARRING);
    expect(styleSight(14, STYLE_MASK | STYLE_GYM | STYLE_WIPED)).toBe(19);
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
  it('wiped: style bits off, hood → GYM, WIPED only when tint/earring went; nothing to wipe → same', () => {
    expect(wipedStyle(TINT | HOOD | EARRING)).toBe(STYLE_GYM | STYLE_WIPED);
    expect(wipedStyle(TINT)).toBe(STYLE_WIPED);
    expect(wipedStyle(HOOD)).toBe(STYLE_GYM);                       // 후드만 = 장식 반납, 메모 별 줄 없음
    expect(wipedStyle(STYLE_GYM | STYLE_WIPED | EARRING)).toBe(STYLE_GYM | STYLE_WIPED);
    expect(wipedStyle(0)).toBe(0);
    expect(wipedStyle(STYLE_GYM | STYLE_WIPED)).toBe(STYLE_GYM | STYLE_WIPED);
  });
  it('office wipe runs by itself: tint WIPE_S then earring EARRING_OFF_S, hood only = 0', () => {
    expect(officeWipeMs(TINT)).toBe(STYLE.WIPE_S * 1000);
    expect(officeWipeMs(EARRING)).toBe(STYLE.EARRING_OFF_S * 1000);
    expect(officeWipeMs(STYLE_MASK)).toBe((STYLE.WIPE_S + STYLE.EARRING_OFF_S) * 1000);
    expect(officeWipeMs(HOOD | STYLE_GYM)).toBe(0);
    expect(wipeDone(null, 9e9, 0)).toBe(false);
    expect(wipeDone(1000, 3999, 3000)).toBe(false);
    expect(wipeDone(1000, 4000, 3000)).toBe(true);
    expect(wipePosture(0, 1000, 2000)).toBeNull();
    expect(wipePosture(3000, null, 2000)).toBeNull();
    expect(readWipe(wipePosture(3000, 1000, 2000)!)).toEqual({ k: 0.3, hold: true });
    expect(readWipe(wipePosture(3000, 1000, 9000)!)).toEqual({ k: 1, hold: true });
  });
  it('tint spare (T5-34): tint on and fewer than SPARE_MAX used; only tint goes, hood·earring stay, WIPED marked', () => {
    expect(canSpare(TINT, 0)).toBe(true);
    expect(canSpare(TINT | HOOD, STYLE.SPARE_MAX - 1)).toBe(true);
    expect(canSpare(TINT, STYLE.SPARE_MAX)).toBe(false);
    expect(canSpare(EARRING | HOOD, 0)).toBe(false);
    expect(sparedStyle(TINT | HOOD | EARRING)).toBe(HOOD | EARRING | STYLE_WIPED);
    expect(sparedStyle(TINT | STYLE_GYM)).toBe(STYLE_GYM | STYLE_WIPED);
  });
  it('escape bonus per kept tint·earring (hood is decoration)', () => {
    expect(styleScore(0)).toBe(0);
    expect(styleScore(STYLE_MASK | STYLE_GYM)).toBe(2 * SCORE.STYLE);
    expect(styleScore(HOOD)).toBe(0);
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
  it('a styled student is seen farther: 14m base, tint +3, earring +2, hood 0 (T5-34)', () => {
    const c = createChaser('3F', { x: 30, z: 0 }, 1, 0);   // 동쪽(+x)을 본다, 복도 가운데
    const at = (d: number, style?: number) => ({ id: 1, floor: '3F' as const, pos: { x: 30 + d, z: 0 }, state: 'free' as const, ...(style ? { style } : {}) });
    expect(chaserSees(LAYOUT, c, at(CHASER.SIGHT - 0.5))).toBe(true);
    expect(chaserSees(LAYOUT, c, at(CHASER.SIGHT + 1.5))).toBe(false);
    expect(chaserSees(LAYOUT, c, at(CHASER.SIGHT + 1.5, HOOD))).toBe(false);
    expect(chaserSees(LAYOUT, c, at(CHASER.SIGHT + 1.5, EARRING))).toBe(true);
    expect(chaserSees(LAYOUT, c, at(CHASER.SIGHT + 2.5, EARRING))).toBe(false);
    expect(chaserSees(LAYOUT, c, at(CHASER.SIGHT + 2.5, TINT))).toBe(true);
    expect(chaserSees(LAYOUT, c, at(CHASER.SIGHT + 3.5, TINT))).toBe(false);
    expect(chaserSees(LAYOUT, c, at(CHASER.SIGHT + 4.5, STYLE_MASK))).toBe(true);
    expect(chaserSees(LAYOUT, c, at(CHASER.SIGHT + 5.5, STYLE_MASK))).toBe(false);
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
    const told = () => { for (let i = 0; i < 20; i++) { now += 100; hub.tick(now); } };      // the roster gathers what everyone picks (SRV.LOOK_MS, T5-118)
    send(a.s, { t: 'style', style: TINT | HOOD | 64 }); told();
    expect(styleOf(t.c, a.id)).toBe(TINT | HOOD);
    send(a.s, { t: 'style', style: EARRING }); told();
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

  it('caught styled student with no spare left: spotNight line, −50, rescue waits until wiped, wipe runs by itself (WIPE_S) → GYM + WIPED, then rescue works', () => {
    const { t, ss: [a, b] } = night([TINT | HOOD, 0]);
    pl(t.room, a!.id).spares = STYLE.SPARE_MAX;
    chaserAt(t.room, a!.id); ticks(1);
    expect(pl(t.room, a!.id).state).toBe('caught');
    expect(t.room.statusOf(1).score).toBe(SCORE.CAUGHT);
    const line = t.c.last('caught')!.line;
    expect([SPOT_NIGHT[0], SPOT_NIGHT[1]]).toContain(line);
    chaserAway(t.room);
    const c0 = roomCenter(HOLD);
    t.room.place(pl(t.room, b!.id), { f: HOLD.floor, x: c0.x, z: c0.z, yaw: 0 }, 'spawn', now);
    send(b!.s, { t: 'rescue', target: a!.id, hold: true });
    ticks(5); expect(pl(t.room, a!.id).state).toBe('caught');   // 누르고 있어도 지우는 동안은 세지 않는다(T5-92: 거절 대신 기다린다)
    send(b!.s, { t: 'rescue', target: a!.id, hold: false });
    send(a!.s, { t: 'wipe', hold: false });   // 옛 클라의 손 떼기는 무시(저절로 계속)
    ticks(STYLE.WIPE_S * 10 - 7);
    expect(pl(t.room, a!.id).style).toBe(TINT | HOOD);
    ticks(2);
    expect(pl(t.room, a!.id).style).toBe(STYLE_GYM | STYLE_WIPED);
    ticks(1);
    expect(styleOf(b!.c, a!.id)).toBe(STYLE_GYM | STYLE_WIPED);
    send(b!.s, { t: 'rescue', target: a!.id, hold: true });
    ticks(RULES.RESCUE_HOLD_S * 10 + 1);
    expect(pl(t.room, a!.id).state).toBe('free');
  });

  it('office order: tint WIPE_S → earring EARRING_OFF_S, all by itself; others see the wipe in snap (hold, k over the whole), then plain posture', () => {
    const { t, ss: [a, b] } = night([TINT | EARRING, 0]);
    pl(t.room, a!.id).spares = STYLE.SPARE_MAX;
    chaserAt(t.room, a!.id); ticks(1);
    chaserAway(t.room);
    const c0 = roomCenter(HOLD);
    t.room.place(pl(t.room, b!.id), { f: HOLD.floor, x: c0.x, z: c0.z, yaw: 0 }, 'spawn', now);
    const seen = () => readWipe(b!.c.last('snap')!.p.find((q) => q[0] === a!.id)![5]);
    ticks(19);                                       // 잡힌 지 2초 / 합 4초
    expect(seen()).toEqual({ k: 0.5, hold: true });
    ticks(15);                                       // 3.5초: 틴트는 끝났고 귀걸이 빼는 중 — 끝에 한 번에 바뀐다
    expect(pl(t.room, a!.id).style).toBe(TINT | EARRING);
    ticks(6);
    expect(pl(t.room, a!.id).style).toBe(STYLE_WIPED);
    expect(seen()).toBeNull();
  });

  it('caught with no style: normal caught line, rescue at once, wipe ignored', () => {
    const { t, ss: [a] } = night([0]);
    chaserAt(t.room, a!.id); ticks(1);
    expect((LINES.chaser as Record<string, string[]>).caught).toContain(t.c.last('caught')!.line);
    send(a!.s, { t: 'wipe', hold: true }); ticks(40);
    expect(pl(t.room, a!.id).style).toBe(0);
  });

  it('hood only (decoration): office at once (no spare), hood handed back on the spot → GYM without WIPED', () => {
    const { t, ss: [a] } = night([HOOD]);
    chaserAt(t.room, a!.id); ticks(1);
    expect(pl(t.room, a!.id).state).toBe('caught');
    expect(pl(t.room, a!.id).style).toBe(STYLE_GYM);
  });

  it('pause shifts the auto-wipe clock; releaseAt still wipes for standUp', () => {
    const { t, ss: [a] } = night([EARRING]);
    chaserAt(t.room, a!.id); ticks(1);
    chaserAway(t.room);
    const rel = t.c.last('caught')!.releaseAt;
    ticks(5);
    send(t.s, { t: 'admin', cmd: 'pause' }); now += 60_000; send(t.s, { t: 'admin', cmd: 'resume' });
    ticks(3);
    expect(pl(t.room, a!.id).style).toBe(EARRING);   // 일시정지 60초는 빼는 시간에 들지 않는다
    ticks(3);
    expect(pl(t.room, a!.id).style).toBe(STYLE_WIPED);
    now = pl(t.room, a!.id).caught!.releaseAt;
    expect(now).toBe(rel + 60_000);
    send(a!.s, { t: 'standUp' });
    expect(pl(t.room, a!.id).state).toBe('free');
  });
});

describe('tint spare (T5-34, GDD 4-2 다음 판 규칙)', () => {
  it('tint caught → no office: spared to everyone (spotDay[0]), stays free in place, no −50, chaser pauses SPARE_PAUSE_S; bound + no other actions while wiping', () => {
    const { t, ss: [a, b] } = night([TINT | HOOD | EARRING, 0]);
    const p = pl(t.room, a!.id), at = { f: p.f, x: p.x, z: p.z };
    chaserAt(t.room, a!.id); ticks(1);
    expect(p.state).toBe('free');
    expect(a!.c.last('caught')).toBeUndefined();
    const m = b!.c.last('spared')!;
    expect(m).toEqual({ t: 'spared', id: a!.id, line: SPOT_DAY[0], until: now + STYLE.WIPE_S * 1000 });
    expect(t.c.last('spared')?.id).toBe(a!.id);
    expect(t.room.chasers.get(0)!.pauseS).toBeCloseTo(STYLE.SPARE_PAUSE_S, 5);
    expect(t.room.statusOf(1).score).toBe(0);
    expect({ f: p.f, x: p.x, z: p.z }).toEqual(at);
    send(a!.s, { t: 'pose', f: p.f, x: p.x + 2, z: p.z, yaw: 0, run: 0, crouch: 0 });
    expect(p.x).toBe(at.x);                          // 제자리
    send(a!.s, { t: 'hide', spot: [...OBJECTS.values()].find((e) => e.def.kind === 'hideSpot')!.def.id });
    expect(a!.c.last('error')?.code).toBe('notAllowed');
    // 다른 학생 눈: 같은 자리에서 state free + 물티슈 코드(교무부장님은 1초 뒤 옆의 b 를 잡을 테니 치운다)
    chaserAway(t.room);
    t.room.place(pl(t.room, b!.id), { f: p.f, x: p.x + 1, z: p.z, yaw: 0 }, 'spawn', now);
    ticks(10);
    const q = b!.c.last('snap')!.p.find((x) => x[0] === a!.id)!;
    expect(q[4]).toBe(0);
    expect(readWipe(q[5])).toEqual({ k: 0.3, hold: true });
  });

  it('after WIPE_S: tint off (hood·earring kept), WIPED; immune WIPE_S + RESCUE_GRACE_S; then without tint it is the office', () => {
    const { t, ss: [a] } = night([TINT | HOOD | EARRING]);
    const p = pl(t.room, a!.id);
    chaserAt(t.room, a!.id); ticks(1);
    ticks(STYLE.WIPE_S * 10 - 2);
    expect(p.style).toBe(TINT | HOOD | EARRING);
    ticks(2);
    expect(p.style).toBe(HOOD | EARRING | STYLE_WIPED);
    ticks(1);
    expect(a!.c.last('roster')!.players.find((x) => x.id === a!.id)!.style).toBe(HOOD | EARRING | STYLE_WIPED);
    chaserAt(t.room, a!.id); ticks(CHASER.RESCUE_GRACE_S * 10 - 5);
    expect(p.state).toBe('free');                    // 무적(교무부장님은 곁을 떠난다, T5-56)
    ticks(6); chaserAt(t.room, a!.id); ticks(30);
    expect(p.state).toBe('caught');                  // 틴트가 없으니 교무실
    expect(p.spares).toBe(1);
  });

  it('SPARE_MAX per game: re-tinting at the mirror gives one more, then the office', () => {
    const { t, ss: [a] } = night([TINT]);
    const p = pl(t.room, a!.id);
    for (let i = 0; i < STYLE.SPARE_MAX; i++) {
      p.style |= TINT;                               // 거울에서 다시 바름
      chaserAt(t.room, a!.id); ticks(1);
      expect(p.state).toBe('free');
      chaserAway(t.room); ticks((STYLE.WIPE_S + CHASER.RESCUE_GRACE_S) * 10 + 1);
      expect(p.style & TINT).toBe(0);
    }
    p.style |= TINT;
    chaserAt(t.room, a!.id); ticks(1);
    expect(p.state).toBe('caught');
    expect(t.room.statusOf(1).score).toBe(SCORE.CAUGHT);
  });

  it('reconnect and pause resend spared with the (shifted) until', () => {
    const { t, ss: [a] } = night([TINT]);
    chaserAt(t.room, a!.id); ticks(1);
    const until = a!.c.last('spared')!.until;
    send(t.s, { t: 'admin', cmd: 'pause' }); now += 10_000; send(t.s, { t: 'admin', cmd: 'resume' });
    expect(a!.c.last('spared')!.until).toBe(until + 10_000);
    const tok = a!.c.last('welcome')!.token;
    hub.close(a!.s, now);
    const re = connect();
    send(re.s, { t: 'hello', name: 's0', role: 'student', token: tok });
    expect(re.c.last('spared')!.until).toBe(until + 10_000);
  });

  it('escape bonus: SCORE.STYLE per kept tint·earring (hood 0); a teammate still caught loses it', () => {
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
    expect(pl(t.room, c!.id).style).toBe(STYLE_GYM);
    expect(a!.c.last('teamStatus')!.status.score).toBe(SCORE.ESCAPE[0] + SCORE.CAUGHT + 4 * SCORE.STYLE);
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
