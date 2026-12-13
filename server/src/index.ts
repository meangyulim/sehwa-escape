// 게임 서버 진입점: ws 수락 → Hub(하트비트 ping/pong·IP 포함), 10Hz 틱, 틱 통계 로그.
// 환경변수: PORT(기본 NET.PORT), TEACHER_PIN(없으면 교사 접속 전부 거부). 주소·토큰은 코드에 두지 않는다.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Socket } from 'node:net';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import { NET, RULES } from '@sehwa/shared/constants';
import { Hub } from './hub';
import { SRV } from './tuning';
import { clientIp } from './validate';

function pinEquals(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export interface Server { port: number; hub: Hub; close(): Promise<void> }

/** 첫 틱의 일회성 비용(길찾기 색인·JIT, ~5ms)을 접속 전에 치른다: 버리는 방 하나로 낮·밤 몇 틱 (T2-5a ⑥) */
export function warmUp(): void {
  const hub = new Hub({ teacherPin: 'warm', newToken: (() => { let i = 0; return () => `warm${++i}`; })() });
  const conn = { send: () => {}, close: () => {} };
  let now = Date.now();
  const t = hub.open(conn, now), a = hub.open(conn, now);
  hub.message(t, JSON.stringify({ t: 'hello', room: '', name: '', role: 'teacher', pin: 'warm' }), now);
  const code = [...hub.rooms.keys()][0]!;
  hub.message(a, JSON.stringify({ t: 'hello', room: code, name: 'warm', role: 'student' }), now);
  for (let i = 0; i < 20; i++) hub.tick((now += 100));
  hub.message(t, JSON.stringify({ t: 'admin', cmd: 'start' }), now);
  hub.tick((now += RULES.INTRO_S * 1000));   // 낮 한 컷(T3-20)을 건너뛰고 밤 몇 틱
  for (let i = 0; i < 40; i++) hub.tick((now += 100));
}

export function startServer(opts: { port: number; teacherPin?: string; log?: (s: string) => void }): Promise<Server> {
  const log = opts.log ?? ((s: string) => console.log(s));
  warmUp();
  const hub = new Hub({ teacherPin: opts.teacherPin || undefined, newToken: () => randomBytes(16).toString('hex'), pinEquals });
  const wss = new WebSocketServer({ port: opts.port, maxPayload: SRV.MAX_PAYLOAD });

  // 틱 동안 보내는 것은 소켓마다 한 번에 쓴다(cork → 틱 끝에 uncork = writev 한 번). Windows 에서 소켓 쓰기 한 번이 ~40µs 라
  // 30명에게 snap·team·hint·board·noise 가 한 틱에 겹치면 쓰기 횟수가 틱 시간을 정한다(T2-5a ⑥).
  const sockets = new Set<Socket>();
  // 같은 방송 문자열을 여러 소켓에 보낼 때 UTF-8 변환은 한 번만(서버는 마스킹하지 않아 버퍼를 바꾸지 않는다)
  let lastStr = '', lastBuf = Buffer.alloc(0);
  const utf8 = (d: string): Buffer => (d === lastStr ? lastBuf : (lastBuf = Buffer.from((lastStr = d))));
  wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
    const sock = req.socket;
    sockets.add(sock);
    sock.once('close', () => sockets.delete(sock));
    const sess = hub.open({
      send: (d) => ws.send(utf8(d), { binary: false }), close: (code) => ws.close(code), buffered: () => ws.bufferedAmount,
      ping: () => ws.ping(), terminate: () => ws.terminate(),
      ip: clientIp(req.socket.remoteAddress, req.headers['cf-connecting-ip']),
    }, Date.now());
    ws.on('pong', () => hub.pong(sess));
    ws.on('message', (data, isBinary) => { if (!isBinary) hub.message(sess, data.toString(), Date.now()); });
    ws.on('close', () => hub.close(sess, Date.now()));
    ws.on('error', () => ws.terminate());
  });

  // 틱 + 통계
  let n = 0, sum = 0, max = 0, ioSum = 0;   // io = 틱 끝의 소켓 쓰기(uncork) 몫
  const tick = setInterval(() => {
    const t0 = performance.now();
    for (const s of sockets) s.cork();
    let t1: number;
    try { hub.tick(Date.now()); } finally { t1 = performance.now(); for (const s of sockets) s.uncork(); }
    const dt = performance.now() - t0;
    n++; sum += dt; ioSum += dt - (t1 - t0); if (dt > max) max = dt;
  }, 1000 / NET.TICK_HZ);
  const stats = setInterval(() => {
    const mem = process.memoryUsage();
    log(JSON.stringify({
      stats: new Date().toISOString(), ...hub.stats(),
      tickAvgMs: +(sum / Math.max(1, n)).toFixed(3), tickMaxMs: +max.toFixed(3), tickIoAvgMs: +(ioSum / Math.max(1, n)).toFixed(3),
      heapMB: +(mem.heapUsed / 1048576).toFixed(1), rssMB: +(mem.rss / 1048576).toFixed(1),
    }));
    n = 0; sum = 0; max = 0; ioSum = 0;
  }, SRV.STATS_S * 1000);

  return new Promise((resolve) => {
    wss.on('listening', () => {
      const addr = wss.address();
      const port = typeof addr === 'object' && addr ? addr.port : opts.port;
      resolve({
        port, hub,
        close: () => new Promise<void>((done) => {
          clearInterval(tick); clearInterval(stats);
          for (const c of wss.clients) c.terminate();
          wss.close(() => done());
        }),
      });
    });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const port = Number(process.env.PORT ?? NET.PORT);
  const pin = process.env.TEACHER_PIN;
  if (!pin) console.warn('TEACHER_PIN 이 없어 교사 접속을 모두 거부합니다');
  void startServer({ port, teacherPin: pin }).then((s) => console.log(`listening ${s.port}`));
}
