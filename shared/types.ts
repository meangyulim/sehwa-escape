// 건물·퍼즐 데이터 타입. data/*.json 과 buildLayout() 결과의 모양.
export type FloorId = 'B1' | '1F' | '2F' | '3F' | '4F' | '5F' | '6F';
export type RoomType = 'classroom' | 'lab' | 'office' | 'library' | 'music' | 'study' | 'edutech' | 'computer'
  | 'broadcast' | 'art' | 'health' | 'store' | 'av' | 'lounge' | 'wc' | 'storage' | 'locked' | 'exit' | 'room'
  | 'elevator'    // 못 타는 엘리베이터(Q-2). 복도 쪽 호출 버튼만 있다. BuildingDef.elevator 가 층마다 같은 x에 만든다(T3-0)
  | 'cafeteria' | 'hall';   // 반층 방(P-10): 급식실 · 강당

export interface Vec2 { x: number; z: number }
export interface Segment { a: Vec2; b: Vec2 }
export interface Rect { x0: number; x1: number; z0: number; z1: number }
/** 계단실 사각형. upEast = 올라가는 계단이 동쪽(복도에서 계단실을 볼 때 오른쪽) — 기본은 서쪽(왼쪽). 12/21 사진: 서쪽 계단 */
export interface StairRect extends Rect { upEast?: boolean }

/** 방-방 옆문 모양(T5-97): porthole = 흰 문 + 큰 둥근 창, staff = '관계자 외 출입 제한' 종이가 붙은 흰 문 */
export type SideDoorStyle = 'porthole' | 'staff';
/** partition (T3-42): 남쪽 줄에서 바로 동쪽 이웃 `to` 와의 사이 벽을 사무실 유리 칸막이로 하고, 그 벽에 방-방 문 하나를
 *  복도 쪽 벽에서 방 깊이의 v 비율(0..1) 자리에 낸다. 문은 양쪽 방이 같이 쓴다(별동 방-방 문과 같은 방식). */
export interface RoomDef { id: string; name: string; type: RoomType; w?: number; x?: number; verified?: boolean; zone?: 'annex' | 'end'; /** T5-52: zone='end' 방의 폭(m, 서쪽 끝에서 복도 시작까지). 없으면 w 단위 길이 */ endW?: number; /** T5-52: 남쪽 방 복도 쪽 문 위치(방 폭 비율) 직접 지정 */ doorFrac?: number[]; partition?: { to: string; v: number }; /** T5-97: 바로 동쪽 이웃 `to` 와의 사이 벽(보통 벽)에 옆문 하나. v 는 partition 과 같다. style = 문짝 모양 */ link?: { to: string; v: number; style?: SideDoorStyle }; /** T5-21b: 복도 쪽 문 door(1부터, 문 id `<방>-door<N>`)만 폭 widthM 으로 넓힌다 */ wideDoor?: { door: number; widthM: number }; /** T5-30: 출입구 홀의 복도 쪽을 방 폭 전체로 튼다(문·벽 없는 현관) */ openFront?: boolean; /** T5-30: 이 방(출입구 홀)을 stairs.xRatio[atStair] 계단 정면(남쪽 줄)에 폭 hallW m 로 고정한다. 이웃 방들은 남은 칸을 w 비율로 채운다 */ atStair?: number; hallW?: number }
/** 반층 방(P-10, T3-0). 그 층(아래층)과 바로 위층 사이 계단참(아래층 + LAYOUT.MEZZ_DY)에서 북쪽으로 들어가는 별도 건물 안의 방.
 *  stairIndex = stairs.xRatio 의 index(그 계단이 아래층·위층 모두에 있어야 한다). 방은 계단 중심 x + dxM 을 중심으로
 *  폭 widthM(동서)·깊이 depthM(남북), 남벽 = 계단실 뒷벽 줄. 문 doors 개(기본 2)는 남벽의 계단참 구간에 고르게. */
export interface MezzanineDef { id: string; name: string; type: RoomType; stairIndex: number; widthM: number; depthM: number; doors?: number; dxM?: number }
export interface FloorDef { id: FloorId; name: string; partial?: boolean; south: RoomDef[]; north: RoomDef[]; mezzanines?: MezzanineDef[];
  /** 12/21: 복도를 이 x 에서 가로막는 칸막이(가운데 z 0 에 문 폭 DOOR_W 트임, 문짝 없음). 6층 = 계단 앞 홀 | 카페 입구 통로 */
  hallGateX?: number }
export interface BuildingDef {
  floors: FloorDef[];
  stairs: {
    xRatio: number[];
    alignToRoom?: (string | null)[];   // [i]=방 id 이면 i번째 계단은 그 방(1층 현관) 안, 동쪽 끝에 붙는다 (남쪽 줄 계단)
    south?: number[];                  // 남쪽 줄에 있는 계단 index (나머지는 북쪽 줄)
    floors?: (FloorId[] | null)[];     // [i]=층 목록이면 i번째 계단은 그 층에만 있다 (null=전 층)
    upEast?: boolean[];                // [i]=true 이면 i번째 계단은 올라가는 계단이 동쪽(복도에서 보면 오른쪽) — 좌우가 기본과 반대(12/21 서쪽 계단 사진)
  };
  annex?: { widthM: number };                                       // 서쪽 별동(회색 건물, 1층만 복도 없음) 폭. zone='annex' 방이 서쪽부터 이 폭을 채운다
  /** 엘리베이터(Q-2, T3-0, T3-35): 북쪽 줄, xRatio 의 nextToStair 번째 계단 바로 서쪽에 붙는 폭 widthM 칸. 부분 층이 아닌 모든 층의 같은 x 에 type 'elevator' 방(id `<층 소문자>-elev`)으로 놓는다 */
  elevator?: { nextToStair: number; widthM: number; /** T5-22: 계단 서쪽 벽에서 더 서쪽으로 띄우는 거리(m). 없으면 0 */ gapM?: number };
  /** 서쪽 끝 잠긴 연결문(세하고 쪽, T3-0). 그 층 서쪽 벽(x=0)에 'locked' 문 사물(id `<층 소문자>-westlink`)만 둔다. 지나갈 수 없다 */
  westLink?: { floors: FloorId[] };
  holdRoomId: string;                                               // 잡힌 사람이 가는 대기 방 id(GDD 4절). lines.teamCaught 의 {room} = 이 방의 name. 2단계 3f-rights, 3단계부터 2f-main-office(P-24)
  /** 대기석(SPACES office: 가림벽 바로 뒤 큰 원목 테이블 둘레 8자리, T5-131). u·v = holdRoomId 방 rect 안의 비율(u: x0→x1, v: z0→z1), face = 앉아서 보는 쪽(n = −z 복도, s = +z 창, e = +x, w = −x).
   *  월드 좌표는 holdSeats(layout, def). 잡힌 사람이 앉는 자리이고 순서대로 채운다(T3-4) */
  holdSeats?: { u: number; v: number; face?: 'n' | 's' | 'e' | 'w' }[];
  /** 잡힌 학생이 앉자마자 보는 곳(벽 달력의 자리, 방 rect 비율). 없으면 방 가운데 */
  holdLook?: { u: number; v: number };
  /** 은신처 정원(GDD 4절 Q-8): 방 종류(= 은신처 종류) → 한 은신처에 같이 숨는 최대 인원. 없는 종류는 HIDE_CAPACITY_DEFAULT(1) */
  hideCapacity?: Partial<Record<RoomType, number>>;
}

/** width: 이 문만 다른 폭(m, T5-21b). 없으면 WORLD.DOOR_W */
export interface Door { roomId: string; pos: Vec2; isExit: boolean; width?: number; /** T5-57: 문짝 없는 넓은 트임(서쪽 현관 옆벽). width 만큼 벽이 비고 문 사물이 없다 */ style?: SideDoorStyle; open?: boolean }
/** capacity = 이 은신처에 같이 숨을 수 있는 인원(BuildingDef.hideCapacity, 기본 1). 조가 달라도 같이 숨는다 */
/** reach: 손 닿는 거리(m). 없으면 PLAYER.REACH. 강당 막 틈은 옆 계단 발치에서부터 닿는다(T5-120) */
export interface HideSpot { id: string; roomId: string; pos: Vec2; capacity: number; reach?: number }

// ---- 사물 상호작용 (GDD 4-1, P-13). 종류별 효과는 shared/interactables.ts 의 OBJ 표 ----
// T5-54: 의자(넘어뜨리기)·블라인드·전자칠판은 사물이 아니다 — 교실 의자·창 블라인드·칠판은 월드 장식으로만 남는다
export type InteractableKind = 'door' | 'lightSwitch' | 'hideSpot' | 'faucet' | 'chalk' | 'snack' | 'elevatorCall';
export type ObjState = 'closed' | 'open' | 'locked' | 'off' | 'on' | 'present' | 'taken' | 'idle';
export type ObjAction = 'open' | 'close' | 'on' | 'off' | 'pickup' | 'eat' | 'press';
/** 배치된 사물 하나. id 는 건물 전체에서 유일. roomId 는 방 id, 복도에 붙은 사물(서쪽 연결문)은 'corridor'. state 는 게임 시작 때 상태(서버가 이후 상태를 가진다).
 *  dir: 사물이 보는 방향의 단위 벡터 — 벽 사물(문·스위치·블라인드·전자칠판·분필)은 벽에서 방 안쪽,
 *  엘리베이터 호출 버튼은 벽에서 복도 쪽, 의자는 앉은 학생이 보는 쪽(칠판). 문의 문짝은 dir 에 수직, 폭 WORLD.DOOR_W. */
export interface InteractableDef { id: string; kind: InteractableKind; roomId: string; pos: Vec2; dir: Vec2; state: ObjState; /** 문짝 폭(m). 없으면 OBJ[kind].span */ span?: number; /** 손 닿는 거리(m). 없으면 PLAYER.REACH */ reach?: number }
/** 교실 한 좌석. row 0 = 칠판 쪽 첫 행, col 0 = z 가 작은 쪽(북쪽; 남쪽 줄 교실이면 복도 쪽) 첫 열. */
export interface Seat { row: number; col: number; desk: Vec2; chair: Vec2 }
/** dy: 그 층 바닥에서 잰 높이(T3-10). 계단참 ±LAYOUT.MEZZ_DY(아래층 소속 층참 +, 위층 소속 −), 계단 U +MEZZ_DY/2·D −MEZZ_DY/2,
 *  반층 방 노드 +MEZZ_DY. 없으면 0. 같은 층·같은 평면 위치에 높이가 다른 노드가 겹칠 수 있다(2층 첫 계단의 위·아래 층참) */
export interface NavNode { id: number; floor: FloorId; pos: Vec2; links: number[]; dy?: number }
export interface RoomLayout { id: string; name: string; type: RoomType; floor: FloorId; rect: Rect; doors: Door[]; annex?: boolean; deadEnd?: boolean; dy?: number; partition?: { x: number; to: string; doorZ: number } }   // partition: 동쪽 벽(x)이 이웃 `to` 와의 유리 칸막이, 문 중심 z(RoomDef.partition 결과, 이 방이 주인) / annex: 복도 없는 별동 방 / deadEnd: 복도 서쪽 끝 막다른 방(복도 폭까지 차지) / dy: 바닥 높이 = FloorLayout.y + dy (반층 방만, LAYOUT.MEZZ_DY)
export interface FloorLayout { id: FloorId; y: number; rooms: RoomLayout[]; walls: Segment[]; stairs: StairRect[]; hideSpots: HideSpot[]; objects: InteractableDef[] }
/** 가구 발자국(T3-52): 월드 충돌 상자 중 몸 높이(그 방 바닥 + 0.2~1.5m)에 걸치는 것의 바닥 사각형(월드 x·z).
 *  h = 그 방 바닥(반층 방은 층 바닥 + dy)에서 잰 윗면 높이. 원본은 월드가 만들고 data/footprints.json 으로 뽑는다(tools/footprints.ts) */
export interface Footprint { x0: number; z0: number; x1: number; z1: number; h: number }
/** furniture: 층별 가구 발자국(T3-52). 없으면 가구 없음(교무부장님은 벽·문만 본다). 서버 data.ts 가 붙인다 */
export interface Layout { floors: FloorLayout[]; nav: NavNode[]; furniture?: Partial<Record<FloorId, Footprint[]>> }

// ---- 퍼즐 ----
export type PuzzleKind = 'code' | 'sequence' | 'quiz' | 'sync';
export type KeyId = 'A' | 'B' | 'C' | 'BONUS';
export interface PuzzleVariant { answer: string | string[]; clue: string; card?: ClueCard; hint?: string }   // hint = 이 변형만의 넣는 법(퍼즐 hint 대신) / code: "4817" / sequence: ["도","미","솔"]
/** 단서 그림(T5-74): 화면과 3D 소품에 같은 그림으로 그린다. 글로 풀어 쓴 clue 는 화면에 내지 않는다(그림이 없는 단서·읽어 주기용) */
export type ClueCard =
  | { kind: 'calendar'; days: number[] }                       // 교무실 달력: 열쇠 그림과 함께 동그라미 친 날
  | { kind: 'staff'; title: string; notes: string[] }          // 학생회 메모: 오선 위 음표
  | { kind: 'books'; order: string[] }                         // 사서 메모: 책등 셋(분류 이름, 번호는 비움)
  | { kind: 'beakers'; steps: { ind: string; ph: string }[] }  // 실험 노트: 색을 비운 비커 셋
  | { kind: 'circuit'; lines: string[] }                       // 물리실 칠판: 회로 그림 + 분필 글 두 줄
  | { kind: 'program'; order: string[] }                       // 공연 순서표(T5-102): 강당 조명 켜는 순서 = 색 이름 넷
  | { kind: 'tray'; slots: string[] };                         // 식당 식판(T5-102): 칸마다 담긴 음식(왼쪽 위 → 오른쪽 아래 다섯 칸)
/** 할 일 메모(GDD 8절, Q-12)에서 퍼즐이 속하는 줄: first = 맨 윗줄 / A·B·C = 열쇠 조각 줄(조마다 칠판 routes 순서로 돌림) /
 *  spare = 여벌 줄 / extra = 풀고 나서야 ✓로 적히는 줄(퍼즐마다 한 줄). 같은 줄(extra 빼고)의 퍼즐은 파일 순서대로 그 줄의 단계 */
export type MemoLineId = 'first' | 'A' | 'B' | 'C' | 'spare' | 'extra';
export interface PuzzleDef {
  id: string; kind: PuzzleKind; roomId: string; title: string; prompt: string;
  lead?: string;                  // 풀었을 때 보상 종이 맨 아래 '다음 갈 곳' 한 줄(GDD 7절, P-25). 모든 조 같은 글자
  tip?: string;                   // 이 퍼즐이 '다음'일 때 앞 쪽지 끝에 붙는 힌트 한 줄(T5-95). 어디서 무엇을 볼지까지만 — 답·단서 내용 없음
  goal?: string;                  // 할 일 메모의 그 단계 글자(GDD 8절). 모든 조 같은 글자, 답·단서 내용 없음
  memoLine?: MemoLineId;          // 할 일 메모의 줄(GDD 8절)
  clueRoomId?: string;            // 단서가 놓이는 방 (없으면 같은 방)
  clueHeld?: string;              // 단서가 종이로 손에 들어온다(T5-102): 이 퍼즐을 풀면 그 뒤로 어디서나 볼 수 있다(공연 순서표·실험 노트). 방에는 단서 소품이 없다
  loud?: true;                    // 틀릴 때마다 소리가 난다(식판이 떨어진다). 없으면 RULES.QUIZ_FAILS_TO_NOISE 번째마다
  visit?: true;                   // 풀면 교무부장님이 그 방을 한 번 보러 온다(강당 불빛, T5-102)
  hint?: string;                  // 넣는 법 한 줄(T5-74): 그 조가 RULES.HINT_AFTER_FAILS 번 틀린 뒤에만 보낸다. 답은 적지 않는다
  variants?: PuzzleVariant[];     // code, sequence
  options?: string[];             // sequence: 누를 수 있는 물체 이름 전체
  quizTags?: string[]; quizCount?: number;   // quiz
  syncRoomIds?: [string, string]; // sync
  reward: { key?: KeyId; item?: string; noteId?: string; score?: number };   // item 은 조 공동 소지(TeamStatus.items, GDD 8절)
  requires?: string[];            // 먼저 풀어야 하는 퍼즐 id
}
export interface QuizItem { id: string; tags: string[]; q: string; choices: string[]; answer: number }
