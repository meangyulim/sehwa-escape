// 층 미리 짓기·버리기 규칙(T5-33). 순수 함수라 테스트한다(floorCache.test.ts). 실제 짓기·버리기는 index.ts.
import type { FloorId } from '@sehwa/shared/types';

/** 한 프레임에 미리 짓기에 쓰는 시간(ms, 조각 하나는 넘을 수 있다). 계단실 안 = 곧 층을 바꾼다: 프레임을 더 써서라도 끝낸다 */
export const PREFETCH_MS = { idle: 4, stair: 24 } as const;
export function prefetchBudget(inStair: boolean): number { return inStair ? PREFETCH_MS.stair : PREFETCH_MS.idle; }

/** 남겨 둘 층: 지금 층 + 바로 위·아래(최대 3층). 바로 전 층은 계단으로 왔다면 늘 이 안에 있다 */
export function floorsToKeep(cur: FloorId, order: readonly FloorId[], exists: (id: FloorId) => boolean): Set<FloorId> {
  const i = order.indexOf(cur);
  return new Set([cur, order[i + 1], order[i - 1]].filter((id): id is FloorId => !!id && exists(id)));
}

/** 다음에 미리 지을 층: 계단을 오르는 중이면(prefer 'up') 위 층 먼저, 내려가는 중이면 아래 층 먼저, 아니면 위 → 아래. 다 있으면 null */
export function nextToPrefetch(cur: FloorId, order: readonly FloorId[], exists: (id: FloorId) => boolean, built: (id: FloorId) => boolean,
  prefer: 'up' | 'down' | null = null): FloorId | null {
  const i = order.indexOf(cur);
  const ids = prefer === 'down' ? [order[i - 1], order[i + 1]] : [order[i + 1], order[i - 1]];
  for (const id of ids) if (id && exists(id) && !built(id)) return id;
  return null;
}
