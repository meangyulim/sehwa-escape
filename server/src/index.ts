// 게임 서버 진입점: ws 수락 → Hub, 10Hz 틱, 틱 통계 로그.
// 환경변수: PORT(기본 NET.PORT), TEACHER_PIN(없으면 교사 접속 전부 거부). 주소·토큰은 코드에 두지 않는다.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import { NET } from '@sehwa/shared/constants';
import { Hub } from './hub';
import { SRV } from './tuning';

function pinEquals(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export interface Server { port: number; hub: Hub; close(): Promise<void> }

export function startServer(opts: { port: number; teacherPin?: string; log?: (s: string) => void }): Promise<Server> {
  const log = opts.log ?? ((s: string) => console.log(s));
  const hub = new Hub({ teacherPin: opts.teacherPin || undefined, newToken: () => randomBytes(16).toString('hex'), pinEquals });
  const wss = new WebSocketServer({ port: opts.port, maxPayload: SRV.MAX_PAYLOAD });

  wss.on('connection', (ws: WebSocket) => {
    const sess = hub.open({ send: (d) => ws.send(d), close: (code) => ws.close(code), buffered: () => ws.bufferedAmount }, Date.now());
    ws.on('message', (data, isBinary) => { if (!isBinary) hub.message(sess, data.toString(), Date.now()); });
    ws.on('close', () => hub.close(sess, Date.now()));
    ws.on('error', () => ws.terminate());
  });

  // 틱 + 통계
  let n = 0, sum = 0, max = 0;
  const tick = setInterval(() => {
    const t0 = performance.now();
    hub.tick(Date.now());
    const dt = performance.now() - t0;
    n++; sum += dt; if (dt > max) max = dt;
  }, 1000 / NET.TICK_HZ);
  const stats = setInterval(() => {
    const mem = process.memoryUsage();
    log(JSON.stringify({
      stats: new Date().toISOString(), ...hub.stats(),
      tickAvgMs: +(sum / Math.max(1, n)).toFixed(3), tickMaxMs: +max.toFixed(3),
      heapMB: +(mem.heapUsed / 1048576).toFixed(1), rssMB: +(mem.rss / 1048576).toFixed(1),
    }));
    n = 0; sum = 0; max = 0;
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
