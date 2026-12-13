// 소켓 스레드(worker_threads): ws 수락·읽기·쓰기만 한다. 게임 판정은 하지 않는다(index.ts 의 Hub 가 메인 스레드에서).
// 왜: Windows 루프백에서 소켓 쓰기 한 번이 40~80µs 이고 시간이 갈수록 느려져(순수 TCP 에서도, T3-10 ⑤)
// 30명 snap 쓰기가 게임 틱을 2~3ms 붙잡았다. 쓰기를 이 스레드로 옮겨 게임 틱은 계산만 한다.
// 메인 ↔ 소켓 스레드 메시지는 서버 안쪽 약속이다(클라와는 상관없음, shared/protocol 아님). 타입은 이 파일이 원본.
// 이 파일은 tsx 없이도(Node 타입 지우기) 돌아야 하므로 지울 수 있는 TS 문법만 쓰고 node 내장·ws 만 가져온다.
import { performance } from 'node:perf_hooks';
import { parentPort, workerData } from 'node:worker_threads';
import { WebSocketServer, type WebSocket } from 'ws';

/** 메인 → 소켓 스레드. 한 묶음(배열)이 한 번의 postMessage */
export type IoOp =
  | [op: 0, data: string, ...ids: number[]]   // send: 같은 문자열을 여러 연결에
  | [op: 1, id: number, code?: number]          // close
  | [op: 2, id: number]                         // ping
  | [op: 3, id: number]                         // terminate
  | [op: 8]                                     // 쓰기 통계 요청(답: IoOut.io, 보낸 뒤 0부터)
  | [op: 9];                                    // 서버 닫기(답: IoOut.closed)

/** 소켓 스레드 → 메인 이벤트 */
export type IoEv =
  | [ev: 0, id: number, ip: string, cfIp: string | undefined]   // 새 연결(IP 판정은 메인의 clientIp)
  | [ev: 1, id: number, data: string]                           // 텍스트 메시지(바이너리는 버림)
  | [ev: 2, id: number]                                         // pong
  | [ev: 3, id: number];                                        // 닫힘

export interface IoOut {
  ev?: IoEv[];
  /** 보내지 못한 바이트가 바뀐 연결 [id, bufferedAmount] (0 이 되면 0 으로 한 번) */
  buf?: [number, number][];
  /** 쓰기 묶음 통계: n = 묶음 수, sum·max = 묶음 하나 처리 ms */
  io?: { n: number; sum: number; max: number };
  listening?: number;
  error?: string;
  closed?: true;
}

export interface IoInit { port: number; maxPayload: number }

const port = parentPort;
if (port) {
  const init = workerData as IoInit;
  const conns = new Map<number, WebSocket>();
  const ids = new WeakMap<WebSocket, number>();
  const reported = new Map<number, number>();   // 마지막으로 알린 bufferedAmount(0 이 아닌 것만)
  let nextId = 1;
  let pending: IoEv[] = [];
  let scheduled = false;
  let n = 0, sum = 0, max = 0;

  const post = (o: IoOut): void => port.postMessage(o);
  const push = (e: IoEv): void => {
    pending.push(e);
    if (!scheduled) { scheduled = true; setImmediate(flush); }   // 같은 차례에 읽힌 메시지는 한 번에 넘긴다
  };
  function flush(): void {
    scheduled = false;
    if (pending.length === 0) return;
    const ev = pending;
    pending = [];
    post({ ev });
  }

  const wss = new WebSocketServer({ port: init.port, maxPayload: init.maxPayload });
  wss.on('listening', () => {
    const a = wss.address();
    post({ listening: typeof a === 'object' && a ? a.port : init.port });
  });
  wss.on('error', (e) => post({ error: String(e) }));
  wss.on('connection', (ws, req) => {
    const id = nextId++;
    conns.set(id, ws);
    ids.set(ws, id);
    const cf = req.headers['cf-connecting-ip'];
    push([0, id, req.socket.remoteAddress ?? '', Array.isArray(cf) ? cf[0] : cf]);
    ws.on('message', (data, isBinary) => { if (!isBinary) push([1, id, data.toString()]); });
    ws.on('pong', () => push([2, id]));
    ws.on('close', () => { conns.delete(id); reported.delete(id); push([3, id]); });
    ws.on('error', () => ws.terminate());
  });

  port.on('message', (ops: IoOp[]) => {
    const t0 = performance.now();
    // 묶음 안의 쓰기는 소켓마다 한 번에(cork → uncork = writev 한 번)
    const corked = new Set<WebSocket>();
    const cork = (ws: WebSocket): void => {
      if (corked.has(ws)) return;
      corked.add(ws);
      (ws as unknown as { _socket?: { cork(): void } })._socket?.cork();
    };
    let wrote = false;
    for (const op of ops) {
      if (op[0] === 0) {
        const buf = Buffer.from(op[1]);   // 같은 문자열의 UTF-8 변환은 한 번(서버는 마스킹하지 않아 버퍼를 바꾸지 않는다)
        for (let i = 2; i < op.length; i++) {
          const ws = conns.get(op[i] as number);
          if (!ws || ws.readyState !== 1) continue;
          cork(ws);
          ws.send(buf, { binary: false });
          wrote = true;
        }
      } else if (op[0] === 1) conns.get(op[1])?.close(op[2]);
      else if (op[0] === 2) { const ws = conns.get(op[1]); if (ws?.readyState === 1) ws.ping(); }
      else if (op[0] === 3) conns.get(op[1])?.terminate();
      else if (op[0] === 8) { post({ io: { n, sum, max } }); n = 0; sum = 0; max = 0; }
      else if (op[0] === 9) {
        for (const ws of conns.values()) ws.terminate();
        wss.close(() => { post({ closed: true }); port.close(); });
      }
    }
    for (const ws of corked) (ws as unknown as { _socket?: { uncork(): void } })._socket?.uncork();
    if (!wrote) return;
    const dt = performance.now() - t0;
    n++; sum += dt; if (dt > max) max = dt;
    // 느린 연결 알림(메인의 SLOW_BUF·HARD_BUF 판정용). 바뀐 것만
    let buf: [number, number][] | undefined;
    for (const ws of corked) {
      const id = ids.get(ws);
      if (id === undefined) continue;
      const b = ws.bufferedAmount, was = reported.get(id) ?? 0;
      if (b === was) continue;
      if (b === 0) reported.delete(id); else reported.set(id, b);
      (buf ??= []).push([id, b]);
    }
    if (buf) post({ buf });
  });
}
