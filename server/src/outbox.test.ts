// 메인 → 소켓 스레드 op 묶음(T3-10 ⑤): 같은 문자열 합치기, 순서 유지, 예약은 묶음마다 한 번, 보내지 못한 바이트
import { describe, expect, it } from 'vitest';
import { Outbox } from './outbox';

describe('Outbox (T3-10 ⑤)', () => {
  it('same string to several connections in a row becomes one send op with all ids', () => {
    const box = new Outbox();
    const a = box.conn(1), b = box.conn(2), c = box.conn(3);
    const snap = '{"t":"snap"}';
    a.send(snap); b.send(snap); c.send(snap);
    expect(box.take()).toEqual([[0, snap, 1, 2, 3]]);
  });

  it('keeps order: a different string, close, ping or terminate in between starts a new op', () => {
    const box = new Outbox();
    const a = box.conn(1), b = box.conn(2);
    a.send('x'); b.send('y'); a.send('y');
    b.close(4001); a.send('y'); b.ping!(); b.terminate!(); a.close();
    expect(box.take()).toEqual([[0, 'x', 1], [0, 'y', 2, 1], [1, 2, 4001], [0, 'y', 1], [2, 2], [3, 2], [1, 1]]);
  });

  it('asks for a flush once per batch and starts fresh after take', () => {
    let asked = 0;
    const box = new Outbox(() => asked++);
    const a = box.conn(1);
    a.send('m'); a.send('n'); a.ping!();
    expect(asked).toBe(1);
    expect(box.size).toBe(3);
    expect(box.take()).toHaveLength(3);
    expect(box.take()).toBeNull();
    a.send('m');   // take 뒤에는 앞 묶음의 같은 문자열과 합치지 않는다
    expect(asked).toBe(2);
    expect(box.take()).toEqual([[0, 'm', 1]]);
  });

  it('buffered() follows what the socket thread reports and forgets closed ids', () => {
    const box = new Outbox();
    const a = box.conn(7, '1.2.3.4');
    expect(a.ip).toBe('1.2.3.4');
    expect(a.buffered!()).toBe(0);
    box.setBuffered(7, 300_000);
    expect(a.buffered!()).toBe(300_000);
    box.setBuffered(7, 0);
    expect(a.buffered!()).toBe(0);
    box.setBuffered(7, 5);
    box.forget(7);
    expect(a.buffered!()).toBe(0);
  });
});
