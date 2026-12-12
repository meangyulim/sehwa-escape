import { describe, expect, it } from 'vitest';
import { LAYOUT } from '@sehwa/shared/constants';
import { getFloor, stairGeom } from '@sehwa/shared/layout';
import { layout } from '../ui/session';
import { stairY } from './view';

// T3-10 ①: 계단의 예고로 위·아래층 계단실에 보이는 교무부장님은 관측자 층 높이가 아니라 그 층 기준 높이에 선다
describe('stairY', () => {
  const f3 = getFloor(layout, '3F'), f4 = getFloor(layout, '4F'), g = stairGeom(f3.stairs[1]!);
  it('계단실 밖이면 null', () => {
    expect(stairY('3F', 60, 0, f3.y)).toBeNull();
  });
  it('4층에서 보는 3층 올라가는 계단의 교무부장님: 처음 놓을 때 3층 기준 높이(4층 바닥보다 낮다)', () => {
    const y = stairY('4F', g.xUp, g.zFlightNode, f3.y, f3.y)!;
    expect(y).toBeCloseTo(f3.y + LAYOUT.MEZZ_DY / 2, 1);
    expect(y).toBeLessThan(f4.y - 1);
  });
  it('이어서 움직일 때는 직전 높이에 가까운 면: 올라가는 계단을 따라 층참까지 이어진다', () => {
    let y = stairY('4F', g.xUp, g.zEntry + (g.zLand - g.zEntry) * 0.2, f3.y, f3.y)!;
    for (let k = 0.25; k <= 1.001; k += 0.05) {
      const z = g.zEntry + (g.zLand - g.zEntry) * Math.min(1, k);
      const ny = stairY('4F', g.xUp, z, y)!;
      expect(Math.abs(ny - y)).toBeLessThan(0.3);
      y = ny;
    }
    expect(y).toBeCloseTo(f3.y + LAYOUT.MEZZ_DY, 1);   // 3~4층 사이 층참
  });
});
