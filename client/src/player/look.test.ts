import { afterEach, describe, expect, it } from 'vitest';
import { FEEL } from './tuning';
import { LOOK, fingerTurn, gain, lookLevel, mouseTurn } from './look';
import { Fingers } from '../ui/fingers';

const DEG = 180 / Math.PI;
/** 엄지로 px 만큼을 ms 동안 민다(60Hz) → 돈 각도 */
function swipe(px: number, ms: number, up = false): number {
  const f = new Fingers(), n = Math.round(ms / 16.7); let sum = 0;
  f.down(1, 'look', 700, 200, 0, 874);
  for (let i = 1; i <= n; i++) { const p = px * i / n, d = f.move(1, 700 - (up ? 0 : p), 200 - (up ? p : 0), i * 16.7)!; sum += fingerTurn(d)[up ? 1 : 0]; }
  return sum * DEG;
}
afterEach(() => { lookLevel.set(1); });

describe('둘러보는 빠르기 (T5-129)', () => {
  it('배율은 천천히 밀면 1, 빨라질수록 끊김 없이 커지고, 끝이 있다', () => {
    expect(gain(0)).toBe(1); expect(gain(.1)).toBe(1); expect(gain(.5)).toBeCloseTo(1.7); expect(gain(9)).toBe(2.7);
    for (let v = 0, last = 1; v < 3; v += .01) { const g = gain(v); expect(g).toBeGreaterThanOrEqual(last - 1e-9); expect(g - last).toBeLessThan(.03); last = g; }
  });
  it('보통으로 세 번 밀면 뒤를 돌아본다(전에는 다섯 번)', () => {
    const once = swipe(150, 260); expect(once * 3).toBeGreaterThan(180); expect(once).toBeLessThan(90);
    expect(150 * FEEL.LOOK_TOUCH * DEG * 4).toBeLessThan(180);
  });
  it('휙 밀면 두 번', () => { expect(swipe(150, 100) * 2).toBeGreaterThan(178); });
  it('천천히 밀면 전과 거의 같다: 사물을 맞추는 손', () => { expect(swipe(40, 700)).toBeCloseTo(40 * FEEL.LOOK_TOUCH * DEG, 0); });
  it('위아래는 좌우보다 덜 빨라진다', () => { expect(swipe(150, 260, true)).toBeLessThan(swipe(150, 260) * .8); expect(swipe(150, 260, true)).toBeGreaterThan(150 * FEEL.LOOK_TOUCH * DEG); });
  it('가만히 있던 손가락은 느린 것부터 다시 잰다', () => {
    const f = new Fingers(); f.down(1, 'look', 700, 200, 0, 874); for (let i = 1; i <= 6; i++) f.move(1, 700 - i * 20, 200, i * 16);
    expect(f.move(1, 578, 200, 2000)!.v).toBeLessThan(.1);
  });
  it('느리게 < 보통 < 빠르게, 없는 단계는 버린다. 마우스도 같이', () => {
    const at = (n: number) => { lookLevel.set(n); return [swipe(150, 260), -mouseTurn(100, 0)[0]] as const; }, [a, b, c] = [at(0), at(1), at(2)];
    for (const i of [0, 1] as const) { expect(a[i]).toBeLessThan(b[i]); expect(b[i]).toBeLessThan(c[i]); }
    lookLevel.set(7); expect(lookLevel.value).toBe(2); expect(LOOK.LEVELS[1]).toBe(1);
  });
});
