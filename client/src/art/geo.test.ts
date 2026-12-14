// T5-33: 같은 치수 상자를 캐시에서 복사해 줄 때, 받은 쪽이 옮기거나 칠해도 다음에 받는 상자는 그대로여야 한다.
import { describe, expect, it } from 'vitest';
import { box, cyl, rbox } from './geo';

describe('geo shape cache', () => {
  it('rbox·box·cyl 은 매번 따로인 형상을 준다', () => {
    for (const make of [() => rbox(0.6, 0.4, 0.5, 0.02), () => box(1, 2, 3), () => cyl(0.1, 0.1, 1, 8)]) {
      const a = make();
      const before = Array.from(a.getAttribute('position').array);
      a.translate(5, 5, 5);
      const b = make();
      expect(b).not.toBe(a);
      expect(b.getAttribute('position').array).not.toBe(a.getAttribute('position').array);
      expect(Array.from(b.getAttribute('position').array)).toEqual(before);
      expect(b.index?.array).not.toBe(a.index?.array ?? null);
    }
  });
  it('clone() 해도 평범한 BufferGeometry 라 기본 상자를 다시 만들지 않는다', () => {
    expect(rbox(0.6, 0.4, 0.5).clone().type).toBe('BufferGeometry');
    expect(box(1, 1, 1).type).toBe('BufferGeometry');
  });
});
