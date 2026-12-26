import { describe, expect, it } from 'vitest';
import { FEEL } from '../player/tuning';
import { Fingers } from './fingers';

const W = 874, L = { x: 170, y: 260 }, R = { x: 620, y: 160 };
/** 왼 엄지(1)를 위로 민다 */
const push = (f: Fingers, id = 1, t = 100) => { f.down(id, 'walk', L.x, L.y, t, W); f.move(id, L.x, L.y - 50, t + 16); };
const turn = (f: Fingers, id = 2, t = 100) => { f.down(id, 'look', R.x, R.y, t, W); return f.move(id, R.x - 30, R.y, t + 16); };

describe('두 손가락 (T5-111)', () => {
  it('왼손으로 걸으며 오른손으로 둘러본다', () => { const f = new Fingers(); push(f); expect(turn(f)).toMatchObject({ dx: -30, dy: 0 }); expect(f.stick).toMatchObject({ dx: 0, dy: -50 }); });
  it('떠난 신호를 놓친 손가락이 있어도 새 손가락이 바로 움직인다', () => {
    const f = new Fingers(); turn(f, 7); expect(turn(f, 8, 500)).toMatchObject({ dx: -30, dy: 0 });      // 7 은 떠났지만 아무도 말해 주지 않았다
    f.down(5, 'walk', 95, 200, 600, W); push(f, 6, 700); expect(f.stick).toMatchObject({ dx: 0, dy: -50 });      // 지도의 층 단추를 톡 누르고 뗀 손가락 5
  });
  it('민 채로 사라진 손가락(혼자 걷는다)은 다음에 손을 댈 때 버린다', () => {
    const f = new Fingers(); push(f, 5); f.down(6, 'walk', 200, 250, 900, W); f.sync([{ x: 200, y: 250 }]); expect(f.size).toBe(1);
    f.move(6, 200, 210, 950); expect(f.stick).toMatchObject({ cx: 200, dy: -40 });
  });
  it('놓친 손가락은 다른 데(종이 위) 닿은 손가락이 있어도 버리고, 빠르게 움직이는 손가락은 버리지 않는다', () => {
    const f = new Fingers(); push(f, 5); f.down(6, 'walk', 200, 250, 900, W); f.sync([{ x: 700, y: 60 }, { x: 200, y: 250 }]); expect(f.has(5)).toBe(false); expect(f.has(6)).toBe(true);      // (700, 60) 은 지도를 누르고 있는 손가락
    const g = new Fingers(); push(g, 1); turn(g, 2); g.sync([{ x: L.x + 60, y: L.y - 90 }, { x: R.x - 90, y: R.y }]); expect(g.size).toBe(2);
    const h = new Fingers(); h.down(7, 'look', 600, 150, 0, W); h.down(8, 'look', 600, 150, 500, W); h.sync([{ x: 600, y: 150 }]); expect(h.has(8)).toBe(true); expect(h.size).toBe(1);      // 같은 자리를 다시 눌렀다
  });
  it('화면에서 손을 다 떼면 모두 처음으로', () => { const f = new Fingers(); push(f); turn(f); f.sync([]); expect(f.size).toBe(0); expect(f.stick).toBeNull(); });
  it('손바닥이 먼저 닿아 있어도 엄지로 걷고 둘러본다', () => {
    const f = new Fingers(); f.down(9, 'walk', 6, 150, 0, W); push(f); expect(f.stick).toMatchObject({ cx: L.x, dy: -50 });
    f.down(10, 'look', W - 5, 120, 200, W); expect(turn(f, 2, 300)).toMatchObject({ dx: -30, dy: 0 });
  });
  it('걷는 동안 손바닥이 닿아도 조이스틱을 빼앗기지 않는다', () => { const f = new Fingers(); push(f); f.down(9, 'walk', 6, 150, 200, W); f.move(9, 8, 151, 220); expect(f.stick).toMatchObject({ cx: L.x, dy: -50 }); f.up(9); expect(f.stick).toMatchObject({ cx: L.x }); });
  it('손바닥이 조이스틱을 잡고 있었으면 미는 엄지가 넘겨받는다', () => {
    const f = new Fingers(); f.down(1, 'walk', L.x, L.y, 0, W); f.down(9, 'walk', 6, 150, 50, W); expect(f.stick).toMatchObject({ cx: 6 }); f.move(1, L.x, L.y - 40, 90); expect(f.stick).toMatchObject({ cx: L.x, dy: -40 });
  });
  it('엄지가 떠나면 멈추고, 남은 손바닥이 걷게 하지 않는다', () => { const f = new Fingers(); f.down(9, 'walk', 6, 150, 0, W); push(f); f.up(1); expect(f.stick).toBeNull(); });
  it('걷는 동안 손바닥이 밀려나 있었어도 엄지를 떼면 멈춘다', () => {
    const f = new Fingers(); f.down(9, 'walk', 6, 150, 0, W); push(f); for (let i = 1; i <= 4; i++) f.move(9, 6 + i * 4, 150 + i * 3, 200 + i * 100); f.up(1); expect(f.stick).toBeNull();
    f.move(9, 25, 163, 700); expect(f.stick).toBeNull(); f.move(9, 45, 163, 716); expect(f.stick).toMatchObject({ cx: 22, dx: 23 });      // 정말로 밀면 그 자리부터
  });
  it('가만히 밀고 있는 엄지에게서 조금씩 밀린 손바닥이 넘겨받지 않는다', () => {
    const f = new Fingers(); f.down(9, 'walk', 6, 150, 0, W); push(f); for (let i = 1; i <= 8; i++) f.move(9, 6 + i * 3, 150, i * 1000); expect(f.stick).toMatchObject({ cx: L.x, dy: -50 });
  });
  it('가운데에 닿은 손가락은 다른 손을 보고 정한다', () => {
    const a = new Fingers(); push(a); expect(a.down(2, 'walk', W * .46, 150, 200, W)).toBe('look');      // 왼손이 걷는 중
    const b = new Fingers(); turn(b); expect(b.down(1, 'look', W * .53, 260, 200, W)).toBe('walk');      // 오른손이 둘러보는 중
    const c = new Fingers(); c.down(9, 'walk', 6, 150, 0, W); expect(c.down(1, 'walk', L.x, L.y, 50, W)).toBe('walk');      // 손바닥은 왼손이다
  });
  it('단추나 종이 위에서 시작한 손가락은 조금 밀어야 시점이 돈다', () => {
    const f = new Fingers(); f.down(3, 'look', 780, 230, 0, W, 18); expect(f.move(3, 772, 230, 10)).toBeNull(); expect(f.move(3, 760, 230, 20)).toBeNull(); expect(f.move(3, 750, 230, 30)).toMatchObject({ dx: -10, dy: 0 });
  });
  it('조이스틱의 문턱은 조작 상수와 같다', () => { const f = new Fingers(); f.down(1, 'walk', L.x, L.y, 0, W); f.move(1, L.x + FEEL.DEADZONE * FEEL.JOY_R - 1, L.y, 10); f.down(2, 'walk', 100, 200, 20, W); expect(f.stick).toMatchObject({ cx: 100 }); });
});
