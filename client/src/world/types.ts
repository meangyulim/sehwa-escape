// 월드 모듈의 바깥 계약(CONTRACTS 1절). 다른 모듈은 이 타입만 본다.
import type * as THREE from 'three';
import type { FloorId, InteractableDef, ObjState, RoomType, Segment } from '@sehwa/shared/types';

/** 월드에 놓인 사물 하나. def 는 shared 의 배치 정보, state 는 지금 화면에 보이는 상태 */
export interface Interactable {
  readonly def: InteractableDef;
  /** 사물의 월드 좌표(바닥 높이 포함, 눈높이 아님). 거리·표시용 */
  readonly position: THREE.Vector3;
  readonly state: ObjState;
}

export interface RoomInfo { id: string; name: string; type: RoomType | 'corridor' | 'stair' }

export interface World {
  /** 씬에 넣을 루트(건물 + 창밖 풍경). 층을 바꿔도 같은 그룹이다 */
  readonly root: THREE.Group;
  readonly floorId: FloorId;
  /** 현재 층 바닥 높이 */
  readonly floorY: number;
  /** 층을 바꾼다. 처음 가는 층은 이때 만든다(느리다 — 로딩 중에 부를 것) */
  setFloor(id: FloorId): void;
  /** 매 프레임: 카메라 위치로 청크 가시성·달빛 그림자 범위·방 조명 프리셋·점광을 갱신하고 문 애니메이션을 진행 */
  update(dt: number, time: number, camera: THREE.Vector3): void;
  getInteractables(): Interactable[];
  /** S2C obj / 로컬 사물 변화를 화면에 반영(문 열림·불·블라인드·전자칠판·물·의자·분필) */
  setObjectState(id: string, state: ObjState): void;
  /** 이동 충돌 벽(층 벽 + 화장실 칸막이 등 월드가 더한 벽) */
  walls(): Segment[];
  /** 이동 충돌 상자(책상+의자·교탁·사물함·세면대 등). y 는 월드 높이 */
  colliders(): THREE.Box3[];
  roomAt(x: number, z: number): RoomInfo;
  /** 그 위치의 바닥 높이(계단 위는 단 높이를 따른다) */
  groundAt(x: number, z: number): number;
  /** 화면 통계(디버그): 지금 보이는 청크 수 */
  debug(): { visibleChunks: number; chunks: number };
}
