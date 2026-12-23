// 한 층을 만드는 동안 공유하는 문맥.
import * as THREE from 'three';
import type { ClueCard, FloorLayout, ObjState, RoomLayout, Segment } from '@sehwa/shared/types';
import type { Art } from '../art';
import type { Batch } from '../art/geo';
import type { StairInfo } from './stairs';
import type { PuzzleSpot } from './types';

/** x 구간 하나(남쪽 줄 방 하나 + 그 앞 복도 + 그 x에 있는 북쪽 방). 가시거리·그림자 범위·세부 단계의 단위 */
export interface Chunk {
  i: number;
  x0: number; x1: number;
  /** 건축·복도 소품(벽·창·문틀·팻말·형광등…, 재질별 병합). 멀어도 보인다 */
  batch: Batch;
  group: THREE.Group;
  /** 방 안쪽 내용물(사물함·칠판·교탁·소품·남쪽 창·화장실 부품, 재질별 병합). 가까울 때만(VIS.inner) */
  inner: Batch;
  innerGroup: THREE.Group;
  /** 책상·의자 상세(카메라가 이 청크 안) / 저폴리(그보다 멀 때) / 칠판 글씨. innerGroup 의 자식 */
  hi: THREE.Group;
  lo: THREE.Group;
  /** 실제 메시가 차지하는 x 구간(가시거리 계산용) */
  ext: [number, number];
  room: RoomLayout | null;
}

export interface Blob { x: number; z: number; sx: number; sz: number }

/** 사물 상태가 바뀔 때 화면을 바꾸는 함수 */
export type StateSetter = (s: ObjState) => void;

/** 실내등 점광 자리. always = 스위치와 무관하게 켜짐. k·range = 세기 배율·거리(없으면 STYLE 기본값). warm = 밤에만(교무실, warmK).
 *  kOut = 카메라가 그 방 밖(복도)에 있을 때의 세기 배율(문틈·창으로 새는 빛을 복도에 보이게, 없으면 k) */
export interface LampSpot { roomId: string; pos: THREE.Vector3; always: boolean; k?: number; kOut?: number; range?: number; warm?: boolean; /** 꺼 둠(첫 퍼즐을 푼 조의 사물함 단서 빛, T5-15) */ hidden?: boolean; /** 이 퍼즐 id 를 푼 조에게는 꺼진다(T5-46 단서 빛) */ puzzle?: string; /** 단서 빛 옆의 작은 발광구(점광을 못 얻는 자리에서도 물건이 읽히게) */ glow?: THREE.Object3D }

export interface MoonWindow { room: RoomLayout; wx0: number; wx1: number; wy0: number; wy1: number; wz: number }

export interface FloorCtx {
  art: Art;
  M: Record<string, THREE.Material> & Art['materials'];
  floor: FloorLayout;
  FY: number;
  Y(h: number): number;
  chunks: Chunk[];
  chunkAt(x: number): Chunk;
  group: THREE.Group;
  extraWalls: Segment[];
  boxes: THREE.Box3[];
  blobs: Blob[];
  setters: Map<string, StateSetter>;
  /** 달빛 창(교실 남쪽 창) — 바닥 빛 데칼·빛줄기 */
  moonWindows: MoonWindow[];
  /** 복도 바닥에 새는 달빛 웅덩이 사각형 [x0,x1,z0,z1] */
  spill: [number, number, number, number][];
  /** 복도 북쪽 창 아래 바닥 반사(STYLE 1절 northWindow) [x0,x1] */
  northWin: [number, number][];
  exitGlows: THREE.Vector3[];
  /** 방별 전등 발광 메시(스위치 on 일 때 보임) */
  lightMeshes: Map<string, THREE.Object3D>;
  /** 방 id → 형광등 줄 수 [x, z] (furn.lights 가 적는다) */
  lampGrid: Map<string, [number, number]>;
  /** 실내등 점광 후보(방 중심) — 월드 update 가 가장 가까운 것 하나에 점광을 붙인다 */
  lampSpots: LampSpot[];
  /** 퍼즐 소품 앞 자리(T4-2-2): 키 `퍼즐id|방id`(단서 소품은 끝에 `|clue`). 그 점에서 r m 안에서만 조사로 퍼즐 종이가 열린다 */
  puzzleSpots: Map<string, PuzzleSpot>;
  /** 시작 교실 사물함 번호 자물쇠 + 단서 빛(T5-12): 방 id → 그 조가 첫 퍼즐을 풀면 둘 다 숨긴다(모양·빛 값은 그대로, 보이기만) */
  padlocks: Map<string, { mesh: THREE.Object3D; lamp: LampSpot }>;
  /** 단서 그림이 붙은 소품(T5-74): 퍼즐 id → 그림 바꾸기. 서버가 그 조의 단서를 알려 주면 그린다(그 전에는 단서 없는 기본 그림) */
  clueBoards: Map<string, { set(card: ClueCard | null): void }>;
  /** 강당 무대(T5-102). 강당이 없는 층에는 없다 */
  stage?: import('./hallStage').HallStage;
  /** 대기 방(교무실)에서 복도로 새는 따뜻한 빛(T3-5): 복도 쪽 창 x 구간·창짝 수, 문 x 들, 복도 벽 z·복도 쪽 부호 */
  warmSpill: { wins: { x0: number; x1: number; n: number }[]; doors: number[]; wallZ: number; side: 1 | -1 } | null;
  /** 팻말 글자 아틀라스의 줄 목록 + 놓을 위치 */
  signs: { label: string; x: number; y: number; z: number; ry: number }[];
  /** 계단실 하늘빛(가산 평면) 지오메트리 — 층 전체를 한 메시로 */
  stairGlow: THREE.BufferGeometry[];
  /** 방 id → 화장실 수전 물줄기 위치(바닥 기준 월드) */
  faucetSpots: Map<string, THREE.Vector3>;
  /** 문짝(미닫이). slide = 열렸을 때 문짝 길이 방향으로 밀리는 거리(부호 있음). ry = 문짝 Y 회전(0 = 길이가 x 방향,
   *  π/2 = z 방향, 슬라이드 +는 −z 쪽). style 'glass' = 유리 칸막이 문(partition.ts), 'office' = 2층 교무 구역 흰 문, 'entry' = 중앙교무실 유리문(floor2f.ts, T5-17), 'frost' = 짙은 회색 틀 젖빛 유리문(6층 카페, 12/21).
   *  같은 id 의 문짝이 여럿이면 한 문 사물이 함께 움직인다(중앙교무실 = 좌우로 갈라지는 두 짝, T5-21). variant = 같은 모양 안의 종이 차이(문짝 모양의 aVar 정점과 맞는 것만 그린다) */
  doorLeaves: { id: string; x: number; z: number; slide: number; y?: number; ry?: number; style?: 'glass' | 'wc' | 'office' | 'entry' | 'frost' | 'lounge' | 'porthole' | 'staff'; variant?: number }[];
  /** 복도 쪽 창 블라인드 자리(방 id → 창 x 구간, 벽 z, 방 쪽 부호) */
  blindWins: Map<string, { x0: number; x1: number; z: number; side: 1 | -1 }>;
  /** 벽 구멍(창·문 위 보 아래가 아닌 구멍). 줄 z(×100 반올림) → 구멍들 */
  holes: Map<number, { x0: number; x1: number; y0: number; y1: number; bleed?: boolean }[]>;
  /** bleed = 구멍이 벽 조각 끝(문 틈)에 닿으면 조각끼리 겹치려고 늘인 3cm 도 뚫는다(문 틈 옆에 남는 3cm 벽 기둥 없앰, T5-21 중앙교무실 입구) */
  addHole(z: number, x0: number, x1: number, y0: number, y1: number, bleed?: boolean): void;
  /** 계단실 정보(걷는 높이·층 전환 판정용, stairs.ts) */
  stairs: StairInfo[];
  /** 이 층 소속 반층 방들(RoomLayout.dy) */
  mezzRooms: RoomLayout[];
  /** 방 id → 그 방 바닥 높이(반층 방은 층 바닥 + dy, 그 밖은 층 바닥). 사물 높이용 */
  baseY(roomId: string): number;
}
