// 월드 모듈의 바깥 계약(CONTRACTS 1절). 다른 모듈은 이 타입만 본다.
import type * as THREE from 'three';
import type { ClueCard, FloorId, InteractableDef, ObjState, RoomType, Segment } from '@sehwa/shared/types';

/** 월드에 놓인 사물 하나. def 는 shared 의 배치 정보, state 는 지금 화면에 보이는 상태 */
export interface Interactable {
  readonly def: InteractableDef;
  /** 사물의 월드 좌표(바닥 높이 포함, 눈높이 아님). 거리·표시용 */
  readonly position: THREE.Vector3;
  readonly state: ObjState;
}

/** 퍼즐·단서 소품 하나. (x, z)에서 r m 안에 서면 손 버튼이 뜬다. at = 물건 자체의 자리(h = 그 방 바닥에서 높이 m) — 꼬리표가 붙고, 이쪽을 봐야 고른다(T5-75: 서는 자리와 나눔) */
export interface PuzzleSpot { x: number; z: number; r: number; at: { x: number; h: number; z: number } }

export interface RoomInfo { id: string; name: string; type: RoomType | 'corridor' | 'stair' }

export interface World {
  /** 씬에 넣을 루트(건물 + 창밖 풍경). 층을 바꿔도 같은 그룹이다 */
  readonly root: THREE.Group;
  readonly floorId: FloorId;
  /** 현재 층 바닥 높이 */
  readonly floorY: number;
  /** 층을 바꾼다. 지금 층 ±1 은 update 가 프레임마다 조금씩 미리 지어 두므로 즉시 바뀐다(T5-33). 그 밖의 층(잡혀서 옮겨질 때 등)은
   *  이때 한 번에 짓는다(느리다 — 검은 화면·컷 중에 부를 것). 지금 층 ±1 밖의 층은 버린다(최대 3층) */
  setFloor(id: FloorId): void;
  /** 퍼즐 소품 앞 자리(T4-2-2). key = `퍼즐id|방id`, 단서 소품은 `…|clue`. 현재 층에 없으면 null(방 안 어디서나 열림으로 본다) */
  puzzleSpot(key: string): PuzzleSpot | null;
  /** 단서 소품(달력·메모·노트·칠판)에 그 조의 단서 그림을 그린다(T5-74). 층이 아직 안 지어졌어도 지어질 때 적용된다. null = 단서 없는 기본 그림 */
  setClueCard(id: string, card: ClueCard | null): void;
  /** 강당 조명 조작대에서 켜 둔 색들(누른 순서, T5-102). 풀린 뒤의 무대는 setPuzzlesSolved 가 정한다 */
  setStage(lights: readonly string[]): void;
  /** 강당 통로의 의자에 떨어지는 빛(기본 켜짐). 조명을 켠 뒤 교무부장님이 다녀갈 때까지 꺼 둔다(T5-106) */
  setHallSeat(on: boolean): void;
  /** 첫 퍼즐을 푼 조의 시작 교실: 사물함 번호 자물쇠와 단서 빛을 숨긴다(T5-15). 층이 아직 안 지어졌어도 지어질 때 적용된다 */
  setLockerSolved(roomId: string, solved: boolean): void;
  /** 푼 퍼즐 id 목록 전체(매번 통째로). 그 퍼즐의 물건·단서 소품 단서 빛을 끈다(T5-46). 층이 늦게 지어져도 지어질 때 적용된다 */
  setPuzzlesSolved(ids: readonly string[]): void;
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
  /** 그 위치의 바닥 높이(월드 절대 y). 계단 위는 경사를 따르고, 반층 방(급식실·강당) 안은 아래층 + 1.8m.
   *  nearY = 지금 발 높이(월드 절대): 층참처럼 위아래 두 면이 겹치는 곳에서 가까운 면을 고른다. 안 주면 위 면 */
  groundAt(x: number, z: number, nearY?: number): number;
  /** 계단실 안에서 지금 월드(현재 층)를 떠나 옮겨야 하나. 'up' = setFloor(위 층), 'down' = setFloor(아래 층). 절대 높이·x·z 는 그대로 이어진다.
   *  y = 발 높이(월드 절대, groundAt 이 돌려준 값). 매 프레임 이동 뒤에 부르면 된다 */
  stairLink(x: number, z: number, y: number): FloorId | null;
  /** 그 방의 바깥(남쪽) 창 구멍(월드 좌표, 현재 층). 아침 햇살 창틀 무늬(art/sunPatch, T5-2a)에 쓴다. 없으면 [] */
  roomWindows(roomId: string): { x0: number; x1: number; y0: number; y1: number; z: number }[];
  /** 밤 달빛 방향으로 미리 투영해 둔 창틀 바닥 빛·빛줄기를 켜고 끈다(아침 컷은 해 방향 판을 따로 깐다). 기본 켜짐 */
  setMoonPatches(on: boolean): void;
  /** 대기 화면에서(T5-85): 지금 층의 위·아래 층을 budgetMs 만큼 미리 짓는다. 더 지을 것이 없으면 true */
  prebuild(budgetMs: number): boolean;
  /** T5-22: 엘리베이터 호출 버튼이 눌렸다 — 문 위 LED 가 1 → floorId 층까지 한 층에 0.8초씩 바뀌고 2초 깜빡인 뒤 그대로(문은 열리지 않는다) */
  elevatorCalled(floorId: string): void;
  /** 화면 통계(디버그): 지금 보이는 청크 수 */
  debug(): { visibleChunks: number; chunks: number };
}
