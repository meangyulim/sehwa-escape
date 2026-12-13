// 실제 ws 로 서버를 띄워 두 '탭'이 같은 수업에 들어가 시작 흐름을 함께 받는지 본다 (T2-1 → T3-20).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { CLOSE, type C2S, type S2C } from '@sehwa/shared/protocol';
import { RULES } from '@sehwa/shared/constants';
import { startServer, type Server } from './index';

let srv: Server;
beforeAll(async () => { srv = await startServer({ port: 0, teacherPin: 'pin-test', log: () => {} }); });
afterAll(async () => { await srv.close(); });

class Tab {
  ws: WebSocket;
  msgs: S2C[] = [];
  private waiters: { pred: (m: S2C) => boolean; done: (m: S2C) => void }[] = [];
  constructor(port: number) {
    this.ws = new WebSocket(`ws://127.0.0.1:${port}`);
    this.ws.on('message', (d) => {
      const m = JSON.parse(d.toString()) as S2C;
      this.msgs.push(m);
      this.waiters = this.waiters.filter((w) => (w.pred(m) ? (w.done(m), false) : true));
    });
  }
  ready() { return new Promise<void>((r) => this.ws.once('open', () => r())); }
  send(m: C2S) { this.ws.send(JSON.stringify(m)); }
  wait<T extends S2C['t']>(t: T, pred: (m: Extract<S2C, { t: T }>) => boolean = () => true, ms = 3000): Promise<Extract<S2C, { t: T }>> {
    const hit = this.msgs.find((m) => m.t === t && pred(m as Extract<S2C, { t: T }>));
    if (hit) return Promise.resolve(hit as Extract<S2C, { t: T }>);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`timeout waiting ${t}`)), ms);
      this.waiters.push({ pred: (m) => m.t === t && pred(m as Extract<S2C, { t: T }>), done: (m) => { clearTimeout(timer); resolve(m as Extract<S2C, { t: T }>); } });
    });
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('ws server (T2-1)', () => {
  // 문 공유·pose 검증은 밤에만 되고 밤은 낮 한 컷(RULES.INTRO_S 20초) 뒤라 room.test 가 가짜 시계로 본다. 여기서는 실제 ws 로 시작 흐름만(T3-20)
  it('class open → two tabs pick team cards (no snaps while waiting) → start → both get intro with their clue → token reconnect in the cut gets intro again', async () => {
    const t = new Tab(srv.port); await t.ready();
    t.send({ t: 'hello', room: '', name: '', role: 'teacher', pin: 'pin-test' });
    const code = (await t.wait('welcome')).room;

    const a = new Tab(srv.port), b = new Tab(srv.port);
    await Promise.all([a.ready(), b.ready()]);
    a.send({ t: 'hello', name: '가', role: 'student' });
    b.send({ t: 'hello', name: '나', role: 'student' });
    const wa = await a.wait('welcome'); const wb = await b.wait('welcome');
    expect(wa).toMatchObject({ room: code, phase: 'lobby' });
    a.send({ t: 'team', team: 1 }); b.send({ t: 'team', team: 2 });
    await t.wait('roster', (r) => r.players.some((p) => p.id === wa.you && p.team === 1) && r.players.some((p) => p.id === wb.you && p.team === 2));
    await sleep(300);
    expect(a.msgs.some((m) => m.t === 'snap' || m.t === 'team' || m.t === 'chaserHint')).toBe(false);

    t.send({ t: 'admin', cmd: 'start' });
    const ia = await a.wait('intro'), ib = await b.wait('intro');
    expect(ia.nightAt - ia.at).toBe(RULES.INTRO_S * 1000);
    expect(ib.at).toBe(ia.at);
    expect(ia.clue).toBeTruthy();
    expect(await a.wait('correct')).toMatchObject({ why: 'spawn', f: '5F' });
    expect((await t.wait('phase', (m) => m.phase === 'intro')).endsAt).toBeNull();

    a.ws.close();
    await t.wait('roster', (r) => r.players.some((p) => p.id === wa.you && p.state === 'asleep'));
    const a2 = new Tab(srv.port); await a2.ready();
    a2.send({ t: 'hello', name: '가', role: 'student', token: wa.token });
    expect(await a2.wait('welcome')).toMatchObject({ you: wa.you, phase: 'intro' });
    const i2 = await a2.wait('intro');
    expect(i2).toMatchObject({ at: ia.at, nightAt: ia.nightAt, clue: ia.clue });
    expect(i2.ts).toBeGreaterThanOrEqual(ia.ts);

    for (const tab of [t, b, a2]) tab.ws.close();
  }, 10_000);

  it('one class per server (T3-17): ended → student hello without a room code waits (noClass) → teacher admin new → hello joins', async () => {
    const t = new Tab(srv.port); await t.ready();
    t.send({ t: 'hello', name: '', role: 'teacher', pin: 'pin-test' });   // 지금 수업에 붙는다(방 코드 없음)
    const first = await t.wait('welcome');
    t.send({ t: 'admin', cmd: 'end' });
    await t.wait('end');
    const s = new Tab(srv.port); await s.ready();
    s.send({ t: 'hello', name: '다', role: 'student' });
    expect((await s.wait('error')).code).toBe('noClass');
    t.send({ t: 'admin', cmd: 'new' });
    const next = await t.wait('welcome', (w) => w.room !== first.room);
    s.send({ t: 'hello', name: '다', role: 'student' });
    expect(await s.wait('welcome')).toMatchObject({ room: next.room, phase: 'lobby', role: 'student' });
    for (const tab of [t, s]) tab.ws.close();
  }, 10_000);

  it('socket thread (T3-10 ⑤): close code passes through, a closed socket leaves the hub', async () => {
    await sleep(150);   // 앞 테스트에서 닫은 탭의 close 가 다 들어오게
    const before = srv.hub.stats().conns;
    const x = new Tab(srv.port); await x.ready();
    await sleep(50);
    expect(srv.hub.stats().conns).toBe(before + 1);
    const code = new Promise<number>((r) => x.ws.once('close', (c) => r(c)));
    x.send({ t: 'hello', room: '', name: '', role: 'teacher', pin: 'wrong' });
    expect((await x.wait('error')).code).toBe('badPin');
    expect(await code).toBe(CLOSE.BAD_PIN);
    await sleep(50);
    expect(srv.hub.stats().conns).toBe(before);
  });
});
