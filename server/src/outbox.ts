// 메인 스레드 쪽 보낼 것 모음(T3-10 ⑤). Hub·Room 은 Conn 을 그대로 쓰고, 여기서 소켓 스레드(io.ts)로 넘길 op 묶음이 된다.
// 같은 문자열을 잇달아 여러 연결에 보내면(snap·방송) op 하나에 id 만 붙여 복사·UTF-8 변환을 한 번으로 줄인다.
import type { IoOp } from './io';
import type { Conn } from './room';

export class Outbox {
  private ops: IoOp[] = [];
  private last: IoOp | null = null;   // 마지막 op 가 send 이면 그것
  private readonly bufs = new Map<number, number>();

  /** ops 가 비어 있다가 처음 들어올 때 부른다(메인이 이 차례 끝에 넘기도록 예약) */
  constructor(private readonly onFirst: () => void = () => {}) {}

  conn(id: number, ip?: string): Conn {
    return {
      send: (d) => this.send(id, d),
      close: (code) => this.push(code === undefined ? [1, id] : [1, id, code]),
      buffered: () => this.bufs.get(id) ?? 0,
      ping: () => this.push([2, id]),
      terminate: () => this.push([3, id]),
      ip,
    };
  }

  send(id: number, data: string): void {
    const l = this.last;
    if (l && l[0] === 0 && l[1] === data) { l.push(id); return; }
    this.push([0, data, id]);
    this.last = this.ops[this.ops.length - 1]!;
  }

  push(op: IoOp): void {
    if (this.ops.length === 0) this.onFirst();
    this.ops.push(op);
    this.last = null;
  }

  /** 모은 op 를 꺼낸다(비었으면 null) */
  take(): IoOp[] | null {
    this.last = null;
    if (this.ops.length === 0) return null;
    const o = this.ops;
    this.ops = [];
    return o;
  }

  /** 소켓 스레드가 알린 보내지 못한 바이트 */
  setBuffered(id: number, b: number): void { if (b > 0) this.bufs.set(id, b); else this.bufs.delete(id); }
  forget(id: number): void { this.bufs.delete(id); }

  get size(): number { return this.ops.length; }
}
