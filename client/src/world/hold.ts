// 잡힌 학생 대기 방(BuildingDef.holdRoomId, P-24 ①) = 중앙교무실. 건물에서 가장 밝고 따뜻한 방(ART_SIGNATURE 1절, T3-5).
// 대기석 8자리 좌표는 data/building.json 의 holdSeats(u·v 비율) — shared/layout holdSeats() 와 같은 계산을 방 rect 하나로 한다.
import type { BuildingDef, RoomLayout, Vec2 } from '@sehwa/shared/types';
import buildingJson from '../../../data/building.json';

const def = buildingJson as unknown as BuildingDef;
export const HOLD_ROOM_ID = def.holdRoomId;
/** 대기 방 안에서 쓰는 조명 프리셋 키(lightPresets.json) */
export const HOLD_PRESET = 'holdOffice';
/** 대기 방과 유리 칸막이로 이어진 방(교감실, T3-43)의 프리셋: 유리 너머 호박빛이 드는 어두운 방 */
export const HOLD_NEXT_PRESET = 'holdNext';

export const isHoldRoom = (id: string): boolean => id === HOLD_ROOM_ID;

/** 대기석 월드 좌표(잡힌 순서). r = 대기 방 */
export interface HoldSeat extends Vec2 { /** 앉아서 보는 축 방향(테이블 쪽). 데이터에 없으면 가운데를 향한다 */ f?: Vec2 }
const WAY = { n: { x: 0, z: -1 }, s: { x: 0, z: 1 }, e: { x: 1, z: 0 }, w: { x: -1, z: 0 } } as const;
export function holdSeatsIn(r: RoomLayout): HoldSeat[] {
  const { x0, x1, z0, z1 } = r.rect;
  return (def.holdSeats ?? []).map(({ u, v, face }) => ({ x: x0 + u * (x1 - x0), z: z0 + v * (z1 - z0), ...(face ? { f: WAY[face] } : {}) }));
}

/** 대기석 가운데(낮은 탁자 자리) */
export function holdCenter(seats: Vec2[]): Vec2 {
  const n = Math.max(1, seats.length);
  return { x: seats.reduce((a, s) => a + s.x, 0) / n, z: seats.reduce((a, s) => a + s.z, 0) / n };
}

/** 자리에서 탁자 쪽을 보는 축 방향(+x·-x·+z·-z 중 하나) */
export function seatFacing(s: HoldSeat, c: Vec2): Vec2 {
  if (s.f) return s.f;
  const dx = c.x - s.x, dz = c.z - s.z;
  return Math.abs(dx) >= Math.abs(dz) ? { x: Math.sign(dx) || 1, z: 0 } : { x: 0, z: Math.sign(dz) || 1 };
}
