// 대기실의 모습(T5-118)과 내보내기(T5-117): 서버가 받는 것·알리는 것·새 판으로 이어지는 것
import { beforeEach, describe, expect, it } from 'vitest';
import { RULES } from '@sehwa/shared/constants';
import { packLook, type Look } from '@sehwa/shared/look';
import { CLOSE, type S2C } from '@sehwa/shared/protocol';
import { Hub } from './hub';
import type { Session } from './room';
import { SRV } from './tuning';

class FakeConn {
  msgs: S2C[] = []; closed = false; code: number | undefined;
  send(d: string) { this.msgs.push(JSON.parse(d) as S2C); }
  close(code?: number) { this.closed = true; this.code = code; }
  buffered() { return 0; }
  of<T extends S2C['t']>(t: T): Extract<S2C, { t: T }>[] { return this.msgs.filter((m) => m.t === t) as Extract<S2C, { t: T }>[]; }
  last<T extends S2C['t']>(t: T): Extract<S2C, { t: T }> | undefined { return this.of(t).at(-1); }
}
let now = 0, hub: Hub, tok = 0;
beforeEach(() => { now = 1_000_000; tok = 0; hub = new Hub({ teacherPin: '4321', newToken: () => `tok${++tok}` }); });
const connect = () => { const c = new FakeConn(); return { c, s: hub.open(c, now) }; };
const send = (s: Session, m: object) => hub.message(s, JSON.stringify(m), now);
const wait = (ms: number) => { for (const end = now + ms; now < end;) { now = Math.min(end, now + 100); hub.tick(now); } };
const teacher = () => { const t = connect(); send(t.s, { t: 'hello', name: '', role: 'teacher', pin: '4321', mode: 'separate' }); return { ...t, room: hub.current! }; };
const student = (name: string, device?: string) => { const st = connect(); send(st.s, { t: 'hello', name, role: 'student', ...(device ? { device } : {}) }); return { ...st, id: st.c.last('welcome')?.you ?? 0 }; };
const A: Look = { hair: 1, tone: 2, deco: 1, hoodie: 0 }, B: Look = { hair: 2, tone: 3, deco: 2, hoodie: 2 };
const seen = (c: FakeConn, id: number) => c.last('roster')?.players.find((p) => p.id === id)?.look;

describe('거울 앞에서 고른 모습 (T5-118)', () => {
  it('고르지 않은 학생은 명단에 모습이 없고, 고르면 모두에게 간다', () => {
    const t = teacher(), a = student('가온'), b = student('나래');
    expect(b.c.last('welcome')!.players.every((p) => p.look === undefined)).toBe(true);
    send(a.s, { t: 'look', look: packLook(A) }); wait(SRV.LOOK_MS + 200);
    for (const c of [t.c, a.c, b.c]) expect(seen(c, a.id)).toBe(packLook(A));
    expect(seen(b.c, b.id)).toBeUndefined();
  });
  it('여럿이 이것저것 눌러도 명단은 한 번만 나간다', () => {
    const t = teacher(), all = Array.from({ length: 10 }, (_, i) => student(`학생${i}`)); wait(300); const before = t.c.of('roster').length;
    for (let k = 0; k < 6; k++) { for (const s of all) send(s.s, { t: 'look', look: packLook(k % 2 ? A : B) }); wait(200); }
    wait(SRV.LOOK_MS);
    expect(t.c.of('roster').length - before).toBeLessThanOrEqual(2); expect(all.every((s) => seen(t.c, s.id) === packLook(A))).toBe(true);
  });
  it('틴트·후드·귀걸이도 여럿이 이것저것 눌러도 명단은 모아서 나간다', () => {
    const t = teacher(), all = Array.from({ length: 10 }, (_, i) => student(`학생${i}`)); wait(300); const before = t.c.of('roster').length;
    for (let k = 0; k < 6; k++) { for (const s of all) send(s.s, { t: 'style', style: k % 2 ? 5 : 2 }); wait(200); }
    wait(SRV.LOOK_MS); expect(t.c.of('roster').length - before).toBeLessThanOrEqual(2); expect(t.c.last('roster')!.players.every((p) => p.style === 5)).toBe(true);
  });
  it('없는 모습은 받지 않고, 밤에는 바꾸지 못한다', () => {
    const t = teacher(), a = student('가온'); send(a.s, { t: 'team', team: 1 });
    for (const bad of [-1, 3, 999, 1.5, '6', null]) send(a.s, { t: 'look', look: bad }); expect(t.room.players.get(a.id)!.look).toBeNull();
    send(a.s, { t: 'look', look: packLook(A) }); send(t.s, { t: 'admin', cmd: 'start' }); wait(RULES.INTRO_S * 1000 + 500); expect(t.room.phase).toBe('playing');
    send(a.s, { t: 'look', look: packLook(B) }); expect(t.room.players.get(a.id)!.look).toBe(packLook(A));
  });
  it('탭을 닫았다 같은 별명으로 와도, 새 판이 열려도 그 모습 그대로', () => {
    const t = teacher(), a = student('가온'); send(a.s, { t: 'look', look: packLook(A) }); hub.close(a.s, now);
    const again = student('가온'); expect(again.id).toBe(a.id); expect(again.c.last('welcome')!.players[0]!.look).toBe(packLook(A));
    send(t.s, { t: 'admin', cmd: 'start' }); wait(RULES.INTRO_S * 1000 + 500); send(t.s, { t: 'admin', cmd: 'end' }); send(t.s, { t: 'admin', cmd: 'new' });
    const w = again.c.last('welcome')!; expect(w.phase).toBe('lobby'); expect(w.players.find((p) => p.id === w.you)!.look).toBe(packLook(A));
  });
});

describe('내보내기 (T5-117)', () => {
  it('내보내면 본인에게 알리고 끊는다. 별명을 적으면 다시 들어온다', () => {
    const t = teacher(), a = student('가온', 'dev-a'); send(t.s, { t: 'admin', cmd: 'kick', arg: a.id });
    expect(a.c.last('kicked')).toEqual({ t: 'kicked' }); expect(a.c.code).toBe(CLOSE.KICKED); expect(t.room.players.size).toBe(0); expect(t.c.of('barred')).toHaveLength(0);
    expect(student('가온', 'dev-a').id).toBeGreaterThan(0);
  });
  it('못 들어오게 하면 그 기기만 막고, 교사는 누구인지 보고 풀 수 있다', () => {
    const t = teacher(), a = student('가온', 'dev-a'); send(t.s, { t: 'admin', cmd: 'bar', arg: a.id });
    expect(a.c.last('kicked')).toEqual({ t: 'kicked', barred: true }); expect(t.c.last('barred')!.names).toEqual(['가온']);
    const back = student('다른이름', 'dev-a'); expect(back.c.last('welcome')).toBeUndefined(); expect(back.c.last('error')!.code).toBe('barred');
    expect(student('나래', 'dev-b').id).toBeGreaterThan(0);
    send(back.s, { t: 'hello', name: '가온', role: 'student', device: 'dev-a', token: 'tok2' }); expect(back.c.last('welcome')).toBeUndefined();      // 옛 자리 표로도 안 된다
    const t2 = teacher(); expect(t2.c.last('barred')!.names).toEqual(['가온']);      // 다른 기기로 연 교사 화면에도
    send(t.s, { t: 'admin', cmd: 'unbar' }); expect(t.c.last('barred')!.names).toEqual([]); expect(student('가온', 'dev-a').id).toBeGreaterThan(0);
  });
  it('이어지는 새 판에도 막혀 있고, 시간이 지나면 저절로 풀린다(같은 태블릿을 쓰는 다음 시간 학생)', () => {
    const t = teacher(), a = student('가온', 'dev-a'); send(t.s, { t: 'admin', cmd: 'bar', arg: a.id });
    send(t.s, { t: 'admin', cmd: 'end' }); send(t.s, { t: 'admin', cmd: 'new' }); expect(hub.current).not.toBe(t.room);
    expect(student('가온', 'dev-a').c.last('error')!.code).toBe('barred');
    now += SRV.BAR_MS; expect(student('라온', 'dev-a').id).toBeGreaterThan(0); expect(t.c.last('barred')!.names).toEqual([]);
  });
  it('학생은 남을 내보낼 수 없고, 기기 표시가 없는 옛 화면은 내보내기만 된다', () => {
    const t = teacher(), a = student('가온', 'dev-a'), b = student('나래'); send(a.s, { t: 'admin', cmd: 'bar', arg: b.id }); expect(t.room.players.size).toBe(2);
    send(t.s, { t: 'admin', cmd: 'bar', arg: b.id }); expect(b.c.last('kicked')).toEqual({ t: 'kicked' }); expect(t.room.barred.size).toBe(0);
    send(t.s, { t: 'admin', cmd: 'kick', arg: 999 }); expect(t.c.last('error')!.code).toBe('notAllowed');
  });
  it('화면이 꺼진 사이에 내보내도, 다시 켜면 내보냈다고 듣는다. 새 학생으로 슬쩍 들어오지 않는다', () => {
    const t = teacher(), a = student('가온', 'dev-a'), b = student('나래', 'dev-b'), token = (c: FakeConn) => c.last('welcome')!.token, wake = (name: string, device: string, tk: string) => { const st = connect(); send(st.s, { t: 'hello', name, role: 'student', token: tk, device }); return st; };
    hub.close(a.s, now); hub.close(b.s, now); send(t.s, { t: 'admin', cmd: 'kick', arg: a.id }); send(t.s, { t: 'admin', cmd: 'bar', arg: b.id });
    const a2 = wake('가온', 'dev-a', token(a.c)), b2 = wake('나래', 'dev-b', token(b.c));
    expect(a2.c.last('kicked')).toEqual({ t: 'kicked' }); expect(b2.c.last('kicked')).toEqual({ t: 'kicked', barred: true }); for (const x of [a2, b2]) { expect(x.c.code).toBe(CLOSE.KICKED); expect(x.c.last('welcome')).toBeUndefined(); }
    expect(t.room.players.size).toBe(0); expect(student('가온', 'dev-a').id).toBeGreaterThan(0); expect(student('나래', 'dev-b').id).toBe(0);
    send(t.s, { t: 'admin', cmd: 'unbar' }); expect(wake('나래', 'dev-b', token(b.c)).c.last('kicked')).toEqual({ t: 'kicked' }); expect(student('나래', 'dev-b').id).toBeGreaterThan(0);
  });
  it('기기 표시는 자리표로 돌아올 때도 배운다(처음에는 표시 없이 들어온 화면)', () => {
    const t = teacher(), a = student('가온'); hub.close(a.s, now); const again = connect(); send(again.s, { t: 'hello', name: '가온', role: 'student', token: a.c.last('welcome')!.token, device: 'dev-a' });
    expect(again.c.last('welcome')!.you).toBe(a.id); send(t.s, { t: 'admin', cmd: 'bar', arg: a.id }); expect(again.c.last('kicked')).toEqual({ t: 'kicked', barred: true });
  });
  it('모두 나가고 안에 남은 마지막 학생을 내보내면 판이 끝난다. 아무도 남지 않으면 끝내지 않는다', () => {
    const t = teacher(), a = student('가온'), b = student('나래'); send(a.s, { t: 'makeTeam', name: '별', level: 'easy', team: 1 }); send(b.s, { t: 'makeTeam', name: '달', level: 'easy', team: 2 });
    send(t.s, { t: 'admin', cmd: 'start' }); wait(RULES.INTRO_S * 1000 + 500);
    (t.room as unknown as { escape(team: number, at: number): void }).escape(1, now); wait(300); expect(t.room.phase).toBe('playing');
    send(t.s, { t: 'admin', cmd: 'kick', arg: b.id }); expect(t.room.phase).toBe('ended');
  });
  it('혼자 있던 학생을 밤에 내보내면 빈 판이 이어진다', () => {
    const t = teacher(), a = student('가온'); send(t.s, { t: 'admin', cmd: 'start' }); wait(RULES.INTRO_S * 1000 + 500); send(t.s, { t: 'admin', cmd: 'kick', arg: a.id }); wait(500); expect(t.room.phase).toBe('playing');
  });
  it('밤에 내보내도 판은 이어지고, 방장이면 남은 조원이 방장이 된다', () => {
    const t = teacher(), a = student('가온'), b = student('나래'); send(a.s, { t: 'makeTeam', name: '별', level: 'easy', team: 1 }); send(b.s, { t: 'team', team: 1 });
    send(t.s, { t: 'admin', cmd: 'start' }); wait(RULES.INTRO_S * 1000 + 500); send(t.s, { t: 'admin', cmd: 'kick', arg: a.id }); wait(500);
    expect(t.room.phase).toBe('playing'); expect(t.room.players.has(a.id)).toBe(false); expect(t.c.last('setup')!.rooms![0]!.head).toBe(b.id);
  });
});
