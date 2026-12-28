// 게임 서버 진입점: 소켓 스레드(io.ts, ws 수락·읽기·쓰기) ↔ Hub(하트비트 ping/pong·IP 포함), 10Hz 틱, 틱 통계 로그.
// 환경변수: PORT(기본 NET.PORT), TEACHER_PIN(없으면 교사 접속 전부 거부). 주소·토큰은 코드에 두지 않는다.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { constants, setPriority } from 'node:os';
import { performance, PerformanceObserver } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';
import { NET, RULES } from '@sehwa/shared/constants';
import { LAYOUT } from './data';
import { warmFurniture } from '@sehwa/shared/furniture';
import { Hall } from './hall';
import { Hub } from './hub';
import type { IoInit, IoOp, IoOut } from './io';
import { Outbox } from './outbox';
import type { Session } from './room';
import { fileShelf } from './shelf';
import { createTrust, loadSecret } from './trust';
import { SRV } from './tuning';
import { clientIp } from './validate';

function pinEquals(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export interface Server { port: number; hub: Hub; close(): Promise<void> }

/** 첫 틱의 일회성 비용(길찾기 색인·JIT, ~5ms)을 접속 전에 치른다: 버리는 방 하나로 낮·밤 몇 틱 (T2-5a ⑥) */
export function warmUp(): void {
  warmFurniture(LAYOUT);   // 층마다 가구 격자(처음 가는 층에서 ~9ms 튐, T3-10 ⑤)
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

export function startServer(opts: { port: number; teacherPin?: string; log?: (s: string) => void; /** 선생님 기기를 기억하는 열쇠 파일(T5-105). 없으면 기억하지 않는다 */ keyFile?: string; /** 반마다 찾은 것을 두는 파일(T5-143). 없으면 수업 동안만 기억한다 */ classFile?: string }): Promise<Server> {
  const log = opts.log ?? ((s: string) => console.log(s));
  warmUp();
  const shelf = opts.classFile ? fileShelf(opts.classFile, log) : null;
  const secret = opts.keyFile && opts.teacherPin ? loadSecret(opts.keyFile) : null;
  const hub = new Hub({ teacherPin: opts.teacherPin || undefined, newToken: () => randomBytes(16).toString('hex'), pinEquals, ...(secret ? { trust: createTrust(secret, opts.teacherPin!) } : {}), ...(shelf ? { shelf } : {}) });
  hub.reopen(Date.now());
  // 소켓은 소켓 스레드(io.ts)가 맡는다. 메인은 보낼 것을 모아 차례(틱·메시지 묶음)마다 postMessage 한 번(T3-10 ⑤)
  const io = new Worker(new URL('./io.ts', import.meta.url), { workerData: { port: opts.port, maxPayload: SRV.MAX_PAYLOAD } satisfies IoInit });
  const sessions = new Map<number, Session>();
  let scheduled = false;
  const box = new Outbox(() => { if (!scheduled) { scheduled = true; queueMicrotask(flush); } });
  function flush(): void {
    scheduled = false;
    const ops = box.take();
    if (ops) io.postMessage(ops);
  }

  // 틱 + 통계. 틱 = 게임 계산 + 보낼 것 넘기기(postMessage). 소켓 쓰기 시간은 소켓 스레드가 따로 잰다(sock*)
  let n = 0, sum = 0, max = 0, ioSum = 0, calcMax = 0, ioMax = 0, over5 = 0;   // io = 틱 끝에 보낼 것을 소켓 스레드로 넘기는 몫
  let gcN = 0, gcMax = 0;   // 메인 스레드 GC(틱이 튀면 계산·넘기기·GC 중 어디인지 보려고)
  const gcObs = new PerformanceObserver((list) => { for (const e of list.getEntries()) { gcN++; if (e.duration > gcMax) gcMax = e.duration; } });
  gcObs.observe({ entryTypes: ['gc'] });
  let tick: ReturnType<typeof setInterval> | undefined, stats: ReturnType<typeof setInterval> | undefined;
  const startLoops = (): void => {
    tick = setInterval(() => {
      const t0 = performance.now();
      let t1: number;
      try { hub.tick(Date.now()); } finally { t1 = performance.now(); flush(); }
      const dt = performance.now() - t0;
      const calc = t1 - t0, fl = dt - calc;
      n++; sum += dt; ioSum += fl; if (dt > max) max = dt; if (calc > calcMax) calcMax = calc; if (fl > ioMax) ioMax = fl; if (dt > 5) over5++;
    }, 1000 / NET.TICK_HZ);
    stats = setInterval(() => {
      const mem = process.memoryUsage();
      pendingStats = {
        stats: new Date().toISOString(), ...hub.stats(),
        tickAvgMs: +(sum / Math.max(1, n)).toFixed(3), tickMaxMs: +max.toFixed(3), tickIoAvgMs: +(ioSum / Math.max(1, n)).toFixed(3),
        tickCalcMaxMs: +calcMax.toFixed(3), tickIoMaxMs: +ioMax.toFixed(3), ticksOver5: over5, gcN, gcMaxMs: +gcMax.toFixed(3),
        heapMB: +(mem.heapUsed / 1048576).toFixed(1), rssMB: +(mem.rss / 1048576).toFixed(1),
      };
      n = 0; sum = 0; max = 0; ioSum = 0; calcMax = 0; ioMax = 0; over5 = 0; gcN = 0; gcMax = 0;
      box.push([8]);   // 소켓 스레드 쓰기 통계를 받아 한 줄로 적는다
    }, SRV.STATS_S * 1000);
  };
  let pendingStats: Record<string, unknown> | null = null;
  let closed: (() => void) | null = null;

  return new Promise((resolve, reject) => {
    io.on('error', (e) => { log(`io worker error: ${String(e)}`); reject(e); if (!closed) process.exitCode = 1; });
    io.on('exit', () => { closed?.(); });
    io.on('message', (m: IoOut) => {
      if (m.ev) {
        const now = Date.now();
        for (const e of m.ev) {
          if (e[0] === 1) { const s = sessions.get(e[1]); if (s) hub.message(s, e[2], now); }
          else if (e[0] === 0) sessions.set(e[1], hub.open(box.conn(e[1], clientIp(e[2], e[3])), now));
          else if (e[0] === 2) { const s = sessions.get(e[1]); if (s) hub.pong(s); }
          else { const s = sessions.get(e[1]); sessions.delete(e[1]); box.forget(e[1]); if (s) hub.close(s, now); }
        }
      }
      if (m.buf) for (const [id, b] of m.buf) box.setBuffered(id, b);
      if (m.io && pendingStats) {
        log(JSON.stringify({ ...pendingStats, sockAvgMs: +(m.io.sum / Math.max(1, m.io.n)).toFixed(3), sockMaxMs: +m.io.max.toFixed(3) }));
        pendingStats = null;
      }
      if (m.error) { log(`io error: ${m.error}`); reject(new Error(m.error)); }
      if (m.listening !== undefined) {
        startLoops();
        resolve({
          port: m.listening, hub,
          close: () => new Promise<void>((done) => {
            clearInterval(tick); clearInterval(stats); gcObs.disconnect();
            for (const r of hub.rooms.values()) if (r instanceof Hall) r.board.flush();
            closed = () => { void (shelf?.done() ?? Promise.resolve()).then(done); };
            flush();
            io.postMessage([[9]] satisfies IoOp[]);
          }),
        });
      }
    });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const port = Number(process.env.PORT ?? NET.PORT);
  const pin = process.env.TEACHER_PIN;
  // 같은 PC 의 다른 프로그램(터널·브라우저)에 틱이 밀리지 않게 한 단계 높인다(T3-10 ⑤). 권한이 없으면 그대로
  try { setPriority(constants.priority.PRIORITY_ABOVE_NORMAL); } catch { /* 그대로 */ }
  if (!pin) console.warn('TEACHER_PIN 이 없어 교사 접속을 모두 거부합니다');
  const keyFile = process.env.TEACHER_KEY_FILE ?? fileURLToPath(new URL('../.data/teacher-key', import.meta.url));
  const classFile = process.env.CLASS_FILE ?? fileURLToPath(new URL('../.data/classes.json', import.meta.url));
  void startServer({ port, teacherPin: pin, keyFile, classFile }).then((s) => console.log(`listening ${s.port}`));
}
