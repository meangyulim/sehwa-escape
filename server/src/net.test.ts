// 실제 ws 로 서버를 띄워 두 '탭'이 같은 방에 들어가 문 상태를 공유하는지 본다 (T2-1 완료 기준).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { C2S, S2C } from '@sehwa/shared/protocol';
import { OBJECTS } from './data';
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
  it('room create → two tabs join → a door opened in one opens in the other → token reconnect', async () => {
    const t = new Tab(srv.port); await t.ready();
    t.send({ t: 'hello', room: '', name: '', role: 'teacher', pin: 'pin-test' });
    const code = (await t.wait('welcome')).room;

    const a = new Tab(srv.port), b = new Tab(srv.port);
    await Promise.all([a.ready(), b.ready()]);
    a.send({ t: 'hello', room: code, name: '가', role: 'student' });
    b.send({ t: 'hello', room: code, name: '나', role: 'student' });
    const wa = await a.wait('welcome'); await b.wait('welcome');
    await b.wait('snap', (s) => s.p.length === 2);

    const door = [...OBJECTS.values()]
      .filter((e) => e.floor === wa.pos!.f && e.def.kind === 'door' && e.def.state === 'closed' && e.def.pos.z > 0)
      .sort((p, q) => Math.abs(p.def.pos.x - wa.pos!.x) - Math.abs(q.def.pos.x - wa.pos!.x))[0]!;
    // 문 앞까지 걷기(초당 4m, 10Hz)
    let { x, z } = wa.pos!;
    const goal = { x: door.def.pos.x, z: 0.6 };
    while (Math.hypot(goal.x - x, goal.z - z) > 0.05) {
      const d = Math.hypot(goal.x - x, goal.z - z), s = Math.min(0.4, d);
      x += ((goal.x - x) / d) * s; z += ((goal.z - z) / d) * s;
      a.send({ t: 'pose', f: wa.pos!.f, x, z, yaw: 0, run: 0, crouch: 0 });
      await sleep(100);
    }
    a.send({ t: 'interact', id: door.def.id, action: 'open' });
    expect(await b.wait('obj', (m) => m.id === door.def.id)).toEqual({ t: 'obj', id: door.def.id, state: 'open' });
    expect(a.msgs.some((m) => m.t === 'correct')).toBe(false);

    // a 탭을 닫고 token 으로 다시 들어오면 같은 사람, 열린 문은 objs 로
    a.ws.close();
    await t.wait('roster', (r) => r.players.some((p) => p.id === wa.you && p.state === 'asleep'));
    const a2 = new Tab(srv.port); await a2.ready();
    a2.send({ t: 'hello', room: code, name: '가', role: 'student', token: wa.token });
    const w2 = await a2.wait('welcome');
    expect(w2.you).toBe(wa.you);
    expect(w2.pos!.x).toBeCloseTo(x, 1);
    expect((await a2.wait('objs')).s).toContainEqual([door.def.id, 'open']);

    for (const tab of [t, b, a2]) tab.ws.close();
  }, 20_000);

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
});
