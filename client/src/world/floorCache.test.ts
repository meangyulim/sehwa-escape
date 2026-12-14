// T5-33: 층 미리 짓기·버리기 규칙. 계단으로 한 층씩 옮겨 다녀도 남는 층은 3개 이하이고, 방금 떠난 층과 다음에 갈 층은 늘 남아 있다.
import { describe, expect, it } from 'vitest';
import type { FloorId } from '@sehwa/shared/types';
import { PREFETCH_MS, floorsToKeep, nextToPrefetch, prefetchBudget } from './floorCache';

const ORDER: FloorId[] = ['B1', '1F', '2F', '3F', '4F', '5F', '6F'];
const all = () => true;

describe('floorCache', () => {
  it('지금 층 ± 1 만 남긴다(맨 위·아래 층은 2개)', () => {
    expect([...floorsToKeep('3F', ORDER, all)].sort()).toEqual(['2F', '3F', '4F']);
    expect([...floorsToKeep('6F', ORDER, all)].sort()).toEqual(['5F', '6F']);
    expect([...floorsToKeep('B1', ORDER, all)].sort()).toEqual(['1F', 'B1']);
    expect([...floorsToKeep('3F', ORDER, (id) => id !== '4F')].sort()).toEqual(['2F', '3F']);
  });

  it('오르는 중이면 위 층, 내려가는 중이면 아래 층을 먼저 짓는다', () => {
    const none = () => false;
    expect(nextToPrefetch('3F', ORDER, all, none)).toBe('4F');
    expect(nextToPrefetch('3F', ORDER, all, none, 'up')).toBe('4F');
    expect(nextToPrefetch('3F', ORDER, all, none, 'down')).toBe('2F');
    expect(nextToPrefetch('3F', ORDER, all, (id) => id === '2F', 'down')).toBe('4F');
    expect(nextToPrefetch('3F', ORDER, all, (id) => id === '2F' || id === '4F')).toBeNull();
    expect(nextToPrefetch('6F', ORDER, all, none, 'up')).toBe('5F');
  });

  it('계단으로 오르내리는 동안 남는 층은 3개 이하, 방금 떠난 층은 남는다(메모리 누적 없음)', () => {
    const walk: FloorId[] = ['3F', '4F', '5F', '6F', '5F', '4F', '3F', '2F', '1F', 'B1', '1F', '2F', '3F'];
    let built = new Set<FloorId>([walk[0]!]);
    for (let i = 1; i < walk.length; i++) {
      const prev = walk[i - 1]!, cur = walk[i]!;
      // 다음 층으로 가기 전에 미리 다 지었다고 본다
      for (let id = nextToPrefetch(prev, ORDER, all, (q) => built.has(q)); id; id = nextToPrefetch(prev, ORDER, all, (q) => built.has(q))) built.add(id);
      expect(built.has(cur)).toBe(true);   // 갈 층은 이미 지어져 있다(그 순간 짓지 않는다)
      const keep = floorsToKeep(cur, ORDER, all);
      built = new Set([...built].filter((id) => keep.has(id)));
      expect(built.size).toBeLessThanOrEqual(3);
      expect(built.has(prev)).toBe(true);
    }
  });

  it('계단실 안에서는 프레임을 더 쓴다', () => {
    expect(prefetchBudget(true)).toBe(PREFETCH_MS.stair);
    expect(prefetchBudget(false)).toBe(PREFETCH_MS.idle);
    expect(PREFETCH_MS.stair).toBeGreaterThan(PREFETCH_MS.idle);
  });
});
