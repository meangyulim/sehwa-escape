// 교무부장님(추격자) 두뇌 — 규칙 기반, LLM 호출 없음. GDD 5절, CONTRACTS 3·4절.
//
// stepChaser(state, input) → { state, events } 는 순수 함수다. 입력 state 를 바꾸지 않고 새 state 를 돌려준다.
// Node API를 쓰지 않는다: 1단계에서는 클라이언트가 같은 코드를 로컬로 돌린다.
//
// 호출자(서버 방 루프 / 1단계 클라) 약속:
//  - 틱마다 같은 Layout, 플레이어 목록, 그 틱에 난 소리(noises), 지금 사물 상태(objs: 배치 때와 다른 것만)를 넘긴다.
//  - 달리기 발소리는 players[].run 으로 두뇌가 직접 듣는다(noises 에 'run' 을 넣어도 결과는 같다).
//  - 플레이어가 낸 소리는 noises[].by 에 그 id 를 넣는다: 무적(immune)·포기(ignore) 대상의 소리는 듣지 않는다.
//  - 숨기는 거절하지 않는다(T3-69, GDD 4-3 ①). 숨은 플레이어는 players[].hide(은신처 id)·hideAt(들어간 시각, 클수록 늦음)을 싣고,
//    그 틱에 새로 숨은 id 를 input.hid 로 넘긴다 → 두뇌가 '숨는 걸 봤는지' 정해 그 은신처로 와서 연다.
//  - events 의 hideOpen 은 은신처 열기 시작(start, left 초 뒤 다 열림)·끝(end, found = 데려가는 학생 또는 NO_TARGET) → S hideOpen.
//    chaserSay(sawHide·checkHide·emptyHide)는 S chaserSay. 은신처에서 데려간 잡힘은 caught.line = 'foundHide'(그 잡힘의 대사 묶음).
//  - events 의 obj 는 교무부장님이 사물을 바꾼 것(문 열기·닫기, 불 끄기, 물 잠그기 …). 다음 틱 objs 에 반영하고 S2C obj 로 알린다.
//  - events 의 caught 는 잡힘. 대사는 say.key 로 data/lines.json 의 chaser[key] 에서 pickChaserLine 으로 고른다. caught.spare = 틴트 봐주기(T5-34): 서버가 교무실 대신 그 자리 닦기로, 두뇌는 STYLE.SPARE_PAUSE_S 만 서 있다가 순찰.
//
// 은신처 열기(T3-69, GDD 4-3): ① 숨는 순간 또는 직전 tune.HIDE_SEEN_S 안에 본 학생 → 그 학생을 쫓는 CHASE 그대로 은신처 앞(STAND_OFF)까지
//  추격 속도로 와서 HIDE_OPEN_S 열고 데려간다(다른 학생을 쫓는 중이면 들키지 않음). ② 수색을 시작할 때 놓친 지점에서 tune.SEARCH_OPEN_R 안,
//  벽·닫힌 문 너머가 아닌 가장 가까운 은신처 한 곳을 수색 걸음으로 가서 연다. 숨은 학생은 눈으로는 보이지 않는다(이 두 길로만 찾는다).
// 표적 바꾸기(T5-42, GDD 5절): 추격 중 다른 학생이 시야 안·tune.SWITCH_R 안·지금 표적 거리의 SWITCH_RATIO 배 이하로 SWITCH_HOLD_S 이어지면
//  그 학생을 새로 들킨 것처럼 쫓는다(본 은신처로 가던 중이면 그 은신처는 잊음, 여는 중에는 안 바꿈). 바꾼 뒤 SWITCH_GAP_S·한 추격에 SWITCH_MAX 번까지.
// 상태: PATROL(순찰·흔적 조사) → SUSPECT(소리 확인) → CHASE(시야 내 추격) → SEARCH(놓친 지점 수색) → PATROL.
// DAY(낮 대기실, P-14): 그 층만 순찰. 보지도 쫓지도 잡지도 않는다. 가까이서 달리는 학생에게 dayRun, greet 한 학생에게 합장 인사(dayBow).
// 층 고르기(밤, GDD 5절 P-24): 한 층에 FLOOR_STAY_S(추격·수색 중이면 끝날 때까지 최대 +EXTRA) 머문 뒤 학생이 있는 다른 층 중
//  가중 무작위(학생 수 + 안 간 시간 ÷ FLOOR_UNVISITED_DIV)로 계단을 따라 옮긴다. 순찰 중 지금 층에 학생이 없으면 기다리지 않는다.
//  input.avoid 층(밤 첫 OPENING_S 동안의 5층)은 후보에서 빼고, 학생이 거기에만 있으면 그 바로 아래층을 순찰한다.
//  엘리베이터 '딩'(Q-9): 같은 층(반층 방 = 아래층, 계단실 = 지금 속한 층) 반경 안에서만 듣고, 추격 중에는 추격을 끊지 못한다.
//  들으면 머무는 시간을 새로 세되 한 방문(층에 온 뒤 떠날 때까지)에 한 번만 — 두 번째부터는 확인하러 오기만 한다.
// 층간 추격(T3-2): 놓친 대상이 계단으로 바로 위·아래층에 갔으면 놓친 지점(계단 근처)에 도착한 뒤 계단을 따라 그 층 계단실로 가서 수색한다.
// 방송 유인(T3-2): input.broadcast 층으로 빠르게(CHASE 속도) 가서 LURE_STAY_S 동안 그 층을 순찰한다. 가는 동안 소리는 듣지 않지만 눈에 띈 학생은 쫓는다.
// 보조 순찰자(T3-2, role 'helper'): 보지만 쫓지도 잡지도 듣지도 않는다. 학생을 보면 event call → 서버가 다음 틱 교무부장님 input.calls 로 넘긴다.
// 풀려난 직후 무적(T5-56, players[].immune = RESCUE_GRACE_S): 쫓지도 잡지도 그 학생의 소리를 듣지도 않고, 곁을 떠난다 —
//  쫓는 중이 아니면 무적 학생에게서 CHASER.GRACE_AWAY_R 안에 서 있거나 가려던 곳이 그 안이면 그 반대쪽 바깥 순찰 지점으로 간다(leaveGrace).
//  그 반경 안의 소리(다른 학생 것도)는 듣지 않는다 — 곁에서 기다리다 무적이 끝나자마자 잡지 않게.
// 교무부장님은 점프하지 않는다 — 이동은 2D 길찾기 그래프(layout.nav)만 따른다.
// 가구(T3-52, layout.furniture): 그래프 경로 중 가구를 가로지르는 구간은 furniture.ts detour 가 돌아가는 길로 바꾸고,
//  윗면 1.2m 이상 가구는 시선·잡기를 가린다(낮은 가구 너머는 보인다).
import { CHASER, DIFFICULTY, PLAYER, STYLE, WORLD, type DifficultyTune } from '@sehwa/shared/constants';
import { NOISE_RADIUS, OBJ, isTrace, panelSegment, type NoiseKind } from '@sehwa/shared/interactables';
import { FLOOR_INDEX, annexEdge, findPath, floorExtent, getFloor, hasCorridorWindow, pointLevel, roomCenter, segmentsBlock, stairGeom, type HallTour, type PathPoint } from '@sehwa/shared/layout';
import { CHASER_STATE, NO_TARGET, type ChaserSayKey, type HideOpenWhy, type PState } from '@sehwa/shared/protocol';
import type { FloorId, FloorLayout, InteractableDef, Layout, NavNode, ObjState, Rect, RoomLayout, Segment, Vec2 } from '@sehwa/shared/types';
import { detour, furnitureBlocksSight } from '@sehwa/shared/furniture';
import { CATCH_DY, SEE_DY, inStairs, sameSpace, stairRelabel, type Body } from './stairs';
import { styleSight } from './style';

export type ChaserMode = keyof typeof CHASER_STATE;
/** main = 교무부장님, helper = 보조 순찰자(당직 선생님 실루엣, GDD 5절 (c)) */
export type ChaserRole = 'main' | 'helper';
export type ChaserLineKey = 'suspect' | 'chaseStart' | 'lost' | 'caught';
/** 은신처 대사(T3-69): 서버가 S chaserSay 로 보낸다 */
export type HideSayKey = Extract<ChaserSayKey, 'sawHide' | 'checkHide' | 'emptyHide'>;
/** 은신처 열기(T3-69): id = 본 학생(seen) / NO_TARGET(search), f = 은신처 층. left null = 은신처 앞으로 가는 중, 숫자 = 여는 중 남은 초 */
export interface ChaserOpen { id: number; spot: string; why: HideOpenWhy; f: FloorId; left: number | null }

export interface ChaserPlayer {
  id: number; floor: FloorId; pos: Vec2; state: PState;
  run?: boolean; crouch?: boolean;
  immune?: boolean;          // 풀려난 직후 무적(RESCUE_GRACE_S) — 쫓지도 잡지도 듣지도 않고 곁을 떠난다(GRACE_AWAY_R, T5-56)
  hide?: string;             // 숨은 은신처 id(state hidden 일 때, T3-69)
  hideAt?: number;           // 그 은신처에 들어간 시각(아무 시계, 클수록 늦게 들어옴) — 수색 열기에서 '가장 늦게 들어온 학생'
  style?: number;            // PlayerInfo.style(T4-7, GDD 4-2): 멋마다 이 학생에 대한 시야 거리 +STYLE.SIGHT(T5-34)
  dark?: boolean;            // 손전등을 껐다(T5-89): 이 학생에 대한 시야 거리 −CHASER.DARK_SIGHT
  spare?: boolean;           // 틴트 봐주기가 남았다(T5-34): 잡으면 caught.spare, 멈춤은 STYLE.SPARE_PAUSE_S(평소 CATCH_PAUSE_S)
  lvl?: number;              // 그 층 바닥에서 잰 발 높이(서버 Room 이 따라감, T5-31). 계단실 위·아래 층참을 가른다. 없으면 자리로 짐작
}
export interface ChaserNoise { floor: FloorId; pos: Vec2; kind: NoiseKind; by?: number }   // by = 소리 낸 플레이어 id(사물·엘리베이터 등은 생략)
export interface ChaserInput {
  layout: Layout;
  players: readonly ChaserPlayer[];
  noises?: readonly ChaserNoise[];
  objs?: ReadonlyMap<string, ObjState>;
  dt: number;
  speedMul?: number;         // 순찰·확인·수색 걸음 배율(시간이 지날수록 ↑, GDD 5절). 기본 1
  greet?: readonly number[]; // DAY: 이번 틱에 교무부장님에게 인사(C greet)한 플레이어 id. 같은 층·GREET_DIST 안인지는 두뇌가 본다
  broadcast?: FloorId;       // 이번 틱에 울린 전교 방송이 부른 층(방송실·열쇠·쿨다운은 서버가 검증한 뒤). main 만
  calls?: readonly PathPoint[];   // 이번 틱에 보조 순찰자가 학생을 보고 부른 지점(같은 세계). main 만
  avoid?: FloorId;           // 층 고르기에서 뺄 층. main: 밤 첫 OPENING_S 동안 밤 시작 층 / helper: 교무부장님이 있는 층
  hold?: { floor: FloorId; x0: number; x1: number } | null;   // 잡힌 학생이 앉아 있는 대기 방(교무실)의 층과 복도 방향 구간. 앉은 학생이 없으면 비운다(T5-93)
  rush?: readonly PathPoint[];   // 열쇠 셋을 막 모은 조의 free 학생 자리(T5-96). 받아들이면 가장 가까운 자리로 한 번 뛰어가고 state.rushAt = 지금. main 만
  tour?: HallTour;           // rush 가 강당을 보러 오는 것일 때(T5-106): 달려온 뒤 걸으며 무대와 막 앞을 들렀다 나간다
  hid?: readonly number[];   // 지난 틱 뒤로 새로 숨은 플레이어 id(T3-69). 숨는 걸 봤는지는 두뇌가 정한다
}
export type ChaserEvent =
  | { t: 'obj'; id: string; state: ObjState }
  | { t: 'caught'; id: number; line?: 'foundHide'; spare?: true }   // line: 은신처에서 데려감(T3-69) — 잡힘 대사를 lines.chaser.foundHide 에서. spare: 봐주기(T5-34, 서버가 교무실 대신 그 자리 닦기)
  | { t: 'say'; key: ChaserLineKey }
  | { t: 'chaserSay'; key: HideSayKey; to: number }       // 은신처 대사 → S chaserSay(to = sawHide 의 그 학생, 그 밖 NO_TARGET)
  | { t: 'hideOpen'; spot: string; why: HideOpenWhy; step: 'start'; left: number }   // 은신처 앞에 서서 열기 시작, left 초 뒤 다 열림
  | { t: 'hideOpen'; spot: string; why: HideOpenWhy; step: 'end'; found: number }    // 다 열림(또는 그만둠) — found = 데려가는 학생, 없으면 NO_TARGET
  | { t: 'daySay'; key: ChaserSayKey; to: number }    // 낮(DAY) 대사: to = 들은 학생 → 서버가 S chaserSay 로
  | { t: 'call'; at: PathPoint; id: number };          // helper: 학생 id 를 at 에서 봤다 → 서버가 다음 틱 main 의 calls 로

export type ChaserTask =
  | { k: 'go'; to: PathPoint; fast: boolean; path: PathPoint[] | null; ifIn?: string; hop?: true }   // ifIn: 그 방 안에 있을 때만 간다(아니면 건너뜀) / hop: 층 옮기기
  | { k: 'look'; left: number }
  | { k: 'gaze'; at: Vec2; left: number }                      // 서서 그쪽을 바라본다(T5-106). look 과 달리 돌지 않는다
  | { k: 'peek'; spots: HallTour['spots']; left: number }      // 숨은 학생이 가장 많은 은신처 앞으로 걸어가 left 초 바라본다(T5-106). 열지 않는다. 숨은 학생이 없으면 건너뛴다
  | { k: 'revert'; id: string; left: number }
  | { k: 'tidy'; roomId: string }      // 그 방의 흔적을 되돌리는 작업들로 바뀐다
  | { k: 'quit'; roomId: string }      // 다 보고 나왔다(T5-121): 그 방 문을 밖에서 닫고 먼 층으로 떠나는 작업들로 바뀐다
  | { k: 'arm' }                       // 놓친 지점 도착 → (대상이 계단으로 다른 층에 갔으면 따라가고) 수색 타이머 시작
  | { k: 'arrive' }                    // 방송 유인 층 도착 → LURE_STAY_S 머물기 시작
  | { k: 'shut'; id: string };         // 직접 연 문 닫기 표지(앞의 go 가 실패하면 그 문은 포기)

export interface ChaserState {
  roam?: true;                                           // 한 조만 맡는다(separate, T5-104): 빈 층도 순찰한다
  t: number; rng: number; role: ChaserRole;
  mode: ChaserMode; floor: FloorId; pos: Vec2; yaw: number;
  tasks: ChaserTask[];
  door: { id: string; left: number } | null;            // 닫힌 문을 여는 중
  target: number | null; chaseS: number; lastSeen: PathPoint | null;
  lostAt: number;                                        // CHASE → SEARCH 로 놓친 시각(t). SEARCH 동안 target 은 놓친 대상
  lure: { floor: FloorId; until: number | null } | null; // 방송 유인: until null = 가는 중, 숫자 = 그 시각까지 그 층에 머문다
  floorSince: number;                                    // 지금 층에 온(머무는 시간을 새로 센) 시각
  lastOn: Partial<Record<FloorId, number>>;              // 층별 마지막으로 떠난 시각(없으면 0 = 판 시작)
  humAt: number;                                         // DAY: 다음 dayHum 시각
  leaving: FloorId | null;                               // 떠나는 층: 그 층을 떠날 때까지 먼 학생은 새로 쫓지 않는다. 가까이서 마주친 학생은 쫓는다(meets, T5-90)
  arrived: boolean;                                      // 지금 층에 계단으로 옮겨 왔다(판 시작 층은 false). ARRIVE_LOOK_S 동안 좌우를 둘러본다
  leaveN: number;                                        // 이 층을 떠나는 길에 마주쳐 쫓은 횟수(LEAVE_CHASES 까지). 층을 옮기면 0
  rushAt: number;                                        // 달려오기(T5-96): 마지막으로 뛰기 시작한 시각(t)
  away: { floor: FloorId; roomId: string; until: number } | null;   // 보러 온 방(T5-121): 이 시각까지 그 층을 순찰하러 고르지 않고 그 방의 흔적은 못 본 척한다
  suspectAt: PathPoint | null;
  searchLeft: number | null;                             // null = 아직 놓친 지점에 도착 전
  traces: Record<string, { roomId: string; floor: FloorId; until: number }>;
  ignore: Record<number, number>;                        // 포기한 플레이어 id → 이 시각까지 무시
  own: string[];                                         // 교무부장님이 직접 연 문(흔적으로 치지 않음, 지나간 뒤 닫는다)
  ownStuck: string[];                                    // own 중 닫으러 가는 길이 막혀 포기한 문(되풀이 방지)
  stuckS: number;
  pauseS: number;                                        // 잡은 뒤 멈춤(CATCH_PAUSE_S)·낮 인사(DAY_BOW_S) 남은 시간: 이 동안 보지도 듣지도 움직이지도 않는다
  sayAt: number;                                         // DAY: 마지막 dayRun 시각(t) / helper: 마지막 call 시각
  lvl: number;                                           // 발 높이(층 바닥 기준, NavNode.dy). 계단실에서 위·아래 층참처럼 평면이 겹치는 자리를 가른다(T3-10)
  tune: DifficultyTune;                                  // 판의 난이도 값(T3-28, constants DIFFICULTY): 추격 속도·시야·청각·포기·잡기 거리·판 끝 가속. 만들 때 정하고 바꾸지 않는다
  spot: { id: number; left: number } | null;             // 들킨 순간 멈칫(T3-29, tune.SPOT_PAUSE_S > 0): 학생 id 쪽을 보며 left 초 더 서 있다가 쫓는다. 그동안 mode SUSPECT
  seenAt: Record<number, number>;                        // 학생 id → 마지막으로 보인 시각(t, T3-69). SEEN_KEEP_S 지나면 지운다
  open: ChaserOpen | null;                               // 은신처 열기(T3-69): seen 은 CHASE·target = id 동안, search 는 SEARCH 동안만 유지
  dingStay: boolean;                                     // 이번 방문에 엘리베이터 '딩'으로 머무는 시간을 이미 새로 셌다(Q-9: 방문당 한 번). 층을 옮기면 false
  sw: { id: number; held: number } | null;               // 표적 바꾸기(T5-42) 후보: 학생 id 가 조건을 held 초 이어 왔다
  swAt: number;                                          // 마지막으로 표적을 바꾼 시각(t). SWITCH_GAP_S 동안 다시 바꾸지 않는다
  swN: number;                                           // 이번 추격에 바꾼 횟수(SWITCH_MAX 까지). CHASE·멈칫이 끝나면(수색·순찰·확인) 0
}
export interface ChaserStep { state: ChaserState; events: ChaserEvent[] }

const EPS = 1e-6;
const NUDGE = 0.05;                     // 벽 위의 점을 보는 쪽으로 살짝 당기는 기하 허용치
const EMPTY: ReadonlyMap<string, ObjState> = new Map();

/** mode 'DAY' = 낮 대기실의 교무부장님(잡지 않음). 밤은 기본 'PATROL' 로 새로 만든다. role 'helper' = 보조 순찰자(밤만). tune = 판의 난이도 값(기본 보통) */
export function createChaser(floor: FloorId, pos: Vec2, seed = 1, yaw = 0, mode: 'PATROL' | 'DAY' = 'PATROL', role: ChaserRole = 'main',
  tune: DifficultyTune = DIFFICULTY.normal): ChaserState {
  return {
    t: 0, rng: seed | 0, role, mode, floor, pos: { ...pos }, yaw, tasks: [], door: null,
    target: null, chaseS: 0, lastSeen: null, lostAt: -1e9, lure: null, away: null, suspectAt: null, searchLeft: null, traces: {}, ignore: {}, own: [], ownStuck: [], stuckS: 0, pauseS: 0,
    sayAt: -1e9, floorSince: 0, lastOn: {}, humAt: 0, leaving: null, leaveN: 0, arrived: false, rushAt: -1e9, lvl: 0, tune, spot: null, seenAt: {}, open: null, dingStay: false,
    sw: null, swAt: -1e9, swN: 0,
  };
}

/** snap 의 추격자 상태 코드 */
export function chaserCode(s: ChaserState): number { return CHASER_STATE[s.mode]; }

/** lines.json 의 chaser 묶음에서 key 대사 하나. r ∈ [0,1) */
export function pickChaserLine(lines: Partial<Record<string, string[]>>, key: ChaserLineKey | ChaserSayKey | 'foundHide', r: number): string {
  const pool = lines[key] ?? [];
  return pool[Math.min(pool.length - 1, Math.floor(r * pool.length))] ?? '';
}

// ───────────── 작은 도구 ─────────────

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function rand(s: ChaserState): number {          // mulberry32, 상태에 시드 보관 → 결정적
  let a = (s.rng = (s.rng + 0x6d2b79f5) | 0);
  a = Math.imul(a ^ (a >>> 15), a | 1);
  a ^= a + Math.imul(a ^ (a >>> 7), a | 61);
  return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
}

const stateOf = (objs: ReadonlyMap<string, ObjState>, o: InteractableDef) => objs.get(o.id) ?? o.state;

interface LayoutIndex {
  objs: Map<string, InteractableDef>; patrol: Map<FloorId, PathPoint[]>; lure: Map<FloorId, Vec2>;
  /** 층별 사물 중 문짝(span)·흔적만(층 사물 전체를 매 틱 훑지 않게) */
  spans: Map<FloorId, InteractableDef[]>; traces: Map<FloorId, InteractableDef[]>;
  /** 층별 창 엿보기용 벽(복도 쪽 창 구간을 뺀 층 벽). 블라인드가 없어(T5-54) 판 내내 같다 */
  peek: Map<FloorId, Segment[]>;
  /** 문 닫을 때 설 쪽: 1 = dir 쪽(방 안), -1 = 반대쪽. 방과 방 사이 문은 복도에 가까운 쪽에서 닫는다(T3-10 ②) */
  closeSide: Map<string, 1 | -1>;
  /** 방과 방 사이 문(T5-142): 양쪽 방과, 그 방에서 이 문을 지나지 않고 복도로 나갈 문이 따로 있는지 */
  inner: Map<string, { side: 1 | -1; room: string; free: boolean }[]>;
}
const indexCache = new WeakMap<Layout, LayoutIndex>();
const NO_PATROL = new Set(['locked', 'elevator']);
/** 문 바로 앞뒤(문 지나기 길찾기 점, 문에서 0.5·0.6m)는 순찰 지점에서 뺀다(T5-59): 문턱을 목적지로 고르면 열고 들어가 닫고 다시 고르는
 *  왕복이 생긴다(6F 자습실 — 순찰 지점이 적은 층에서 두드러짐). 그 방은 방 안 지점으로 순찰한다 */
const PATROL_DOOR_GAP = 0.8;

function indexOf(layout: Layout): LayoutIndex {
  let idx = indexCache.get(layout);
  if (!idx) {
    idx = { objs: new Map(), patrol: new Map(), lure: new Map(), spans: new Map(), traces: new Map(), peek: new Map(), closeSide: new Map(), inner: new Map() };
    for (const f of layout.floors) {
      for (const o of f.objects) idx.objs.set(o.id, o);
      idx.spans.set(f.id, f.objects.filter((o) => OBJ[o.kind].span && OBJ[o.kind].blocksSightWhen));
      idx.traces.set(f.id, f.objects.filter((o) => OBJ[o.kind].trace));
      idx.peek.set(f.id, windowPeekWalls(f));
      const pts: PathPoint[] = layout.nav.filter((n) => n.floor === f.id)
        .filter((n) => { const r = roomAt(f, n.pos); return !r || !NO_PATROL.has(r.type); })
        .filter((n) => !roomAt(f, n.pos) || !f.objects.some((o) => o.kind === 'door' && dist(o.pos, n.pos) < PATROL_DOOR_GAP))
        .map((n) => (n.dy ? { floor: f.id, pos: n.pos, dy: n.dy } : { floor: f.id, pos: n.pos }));
      idx.patrol.set(f.id, pts);
      // 방송 유인 지점: 본관 복도 가운데에서 가장 가까운 순찰 지점(계단·반층 방 아닌 곳)
      const mid = { x: (annexEdge(f) + floorExtent(f)) / 2, z: 0 };
      const lp = pts.filter((p) => !p.dy).sort((a, b) => dist(a.pos, mid) - dist(b.pos, mid))[0];
      if (lp) idx.lure.set(f.id, lp.pos);
      // 문 닫는 쪽: 바깥(-dir)이 복도면 바깥. 방과 방 사이(별동 사슬)면 복도 서쪽 끝까지 길이 짧은 쪽 — 막다른 방 쪽에서 닫으면
      //  나오려고 그 문을 다시 열고, 다음 문을 닫으러 가며 또 여는 왕복(1f-admin)이 생긴다
      const hall: PathPoint = { floor: f.id, pos: { x: annexEdge(f) + 2, z: 0 } };
      for (const o of f.objects) {
        if (o.kind !== 'door') continue;
        const side = (k: 1 | -1): PathPoint => ({ floor: f.id, pos: { x: o.pos.x + o.dir.x * k * CHASER.STAND_OFF, z: o.pos.z + o.dir.z * k * CHASER.STAND_OFF } });
        if (!roomAt(f, side(-1).pos) || !roomAt(f, side(1).pos)) continue;
        const len = (q: PathPoint) => { const pth = findPath(layout, q, hall); let l = 0; if (!pth) return Infinity; for (let i = 1; i < pth.length; i++) l += dist(pth[i - 1]!.pos, pth[i]!.pos); return l; };
        if (len(side(1)) < len(side(-1)) - EPS) idx.closeSide.set(o.id, 1);
        idx.inner.set(o.id, ([-1, 1] as const).map((k) => {
          const room = roomAt(f, side(k).pos)!;
          return { side: k, room: room.id, free: room.doors.some((d) => !d.isExit && dist(d.pos, o.pos) > EPS && f.objects.some((q) => q.kind === 'door' && dist(q.pos, d.pos) < EPS && (!roomAt(f, { x: q.pos.x + q.dir.x * CHASER.STAND_OFF, z: q.pos.z + q.dir.z * CHASER.STAND_OFF }) || !roomAt(f, { x: q.pos.x - q.dir.x * CHASER.STAND_OFF, z: q.pos.z - q.dir.z * CHASER.STAND_OFF })))) };
        }));
      }
    }
    indexCache.set(layout, idx);
  }
  return idx;
}

const inRect = (r: Rect, p: Vec2, m: number) => p.x > r.x0 - m && p.x < r.x1 + m && p.z > r.z0 - m && p.z < r.z1 + m;

function roomAt(fl: FloorLayout, p: Vec2): RoomLayout | undefined {
  return fl.rooms.find((r) => p.x > r.rect.x0 - EPS && p.x < r.rect.x1 + EPS && p.z > r.rect.z0 - EPS && p.z < r.rect.z1 + EPS);
}

/** 방의 복도 쪽 벽 z (남쪽 줄 z0=+1.5, 북쪽 줄 z1=-1.5). 없으면 null */
function corridorWallZ(r: RoomLayout): number | null {
  if (Math.abs(r.rect.z0 - WORLD.CORRIDOR_HALF) < EPS) return r.rect.z0;
  if (Math.abs(r.rect.z1 + WORLD.CORRIDOR_HALF) < EPS) return r.rect.z1;
  return null;
}

// ───────────── 시야 ─────────────

interface View { layout: Layout; fl: FloorLayout; idx: LayoutIndex; objs: ReadonlyMap<string, ObjState>; walls: Segment[]; panels: Segment[] }

const panelCache = new WeakMap<InteractableDef, Segment | null>();
function panelOf(o: InteractableDef): Segment | null {
  let seg = panelCache.get(o);
  if (seg === undefined) panelCache.set(o, (seg = panelSegment(o)));
  return seg;
}

/** 지금 닫히거나 잠긴 문짝(sightWalls 와 같은 규칙, 문짝 목록만 훑는다) */
function closedPanels(idx: LayoutIndex, floor: FloorId, objs: ReadonlyMap<string, ObjState>): Segment[] {
  const out: Segment[] = [];
  for (const o of idx.spans.get(floor) ?? []) {
    if (!OBJ[o.kind].blocksSightWhen!.includes(stateOf(objs, o))) continue;
    const seg = panelOf(o);
    if (seg) out.push(seg);
  }
  return out;
}

function makeView(layout: Layout, floor: FloorId, objs: ReadonlyMap<string, ObjState>): View {
  const fl = getFloor(layout, floor), idx = indexOf(layout);
  const panels = closedPanels(idx, floor, objs);
  return { layout, fl, idx, objs, walls: [...fl.walls, ...panels], panels };
}

/** 창 엿보기용 벽: 복도 쪽 창이 있는 방(hasCorridorWindow)의 복도 쪽 벽(창)을 뺀 시야 벽. 웅크린 사람은 창턱에 가려 안 보인다.
 *  창은 건물 벽에만 있다 — 닫힌 문짝은 창 구간 안에 있어도 그대로 가린다(sees 가 v.panels 로 따로 본다).
 *  블라인드를 뺀 뒤(T5-54) 창은 늘 트여 있어 층마다 한 번만 만든다(indexOf) */
function windowPeekWalls(fl: FloorLayout): Segment[] {
  const wins: { z: number; x0: number; x1: number }[] = [];
  for (const r of fl.rooms) {
    const z = hasCorridorWindow(r) ? corridorWallZ(r) : null;
    if (z !== null) wins.push({ z, x0: r.rect.x0, x1: r.rect.x1 });
  }
  const out: Segment[] = [];
  for (const w of fl.walls) {
    const z = w.a.z;
    if (!wins.length || Math.abs(z - w.b.z) > EPS) { out.push(w); continue; }
    let pieces: [number, number][] = [[Math.min(w.a.x, w.b.x), Math.max(w.a.x, w.b.x)]];
    for (const win of wins) {
      if (Math.abs(win.z - z) > EPS) continue;
      pieces = pieces.flatMap(([a, b]): [number, number][] => {
        const res: [number, number][] = [];
        if (win.x0 > a + EPS) res.push([a, Math.min(b, win.x0)]);
        if (win.x1 < b - EPS) res.push([Math.max(a, win.x1), b]);
        return res.filter(([p, q]) => q - p > EPS);
      });
    }
    for (const [a, b] of pieces) out.push({ a: { x: a, z }, b: { x: b, z } });
  }
  return out;
}

/** 막 도착해 둘러볼 때의 시야 반각 */
const ARRIVE_FOV = (110 * Math.PI) / 180;
function inFov(s: ChaserState, p: Vec2): boolean {
  const dx = p.x - s.pos.x, dz = p.z - s.pos.z;
  const d = Math.hypot(dx, dz);
  if (d < EPS) return true;
  const off = Math.abs(wrap(Math.atan2(dz, dx) - s.yaw));
  if (off <= (s.tune.FOV_DEG * Math.PI) / 360) return true;
  // 계단으로 막 온 층: 좌우를 둘러본다. 계단을 나와 한쪽으로 돌며 바로 옆 학생을 지나치지 않게(T5-90)
  return s.arrived && s.t - s.floorSince <= CHASER.ARRIVE_LOOK_S && d <= CHASER.ARRIVE_LOOK_R && off <= ARRIVE_FOV;
}

/** 시야·잡기용 교무부장님 몸(층·자리·발 높이 힌트) */
const me = (s: ChaserState): Body => ({ floor: s.floor, pos: s.pos, lvl: s.lvl });
/** 본 학생 자리를 길 목표로. 계단실 안이면 발 높이(dy)를 실어 위·아래 층참을 가른다(T5-31) */
function seenPoint(layout: Layout, p: ChaserPlayer): PathPoint {
  return p.lvl !== undefined && inStairs(layout, p.floor, p.pos) ? { floor: p.floor, pos: { ...p.pos }, dy: p.lvl } : { floor: p.floor, pos: { ...p.pos } };
}

/** 원뿔 시야(FOV_DEG, SIGHT + 멋·손전등 보정) + 벽·닫힌 문 가림 + 창 엿보기. 숨은 사람은 보이지 않는다 — 숨는 걸 봤으면 와서 열고(T3-69 ①), 수색 중 한 곳을 연다(②) */
function sees(s: ChaserState, p: ChaserPlayer, v: View): boolean {
  if (p.state !== 'free' || !sameSpace(v.layout, me(s), p, SEE_DY)) return false;   // 계단실은 층 라벨 경계 양쪽·발 높이로(T5-31)
  if (dist(s.pos, p.pos) > styleSight(s.tune.SIGHT, p.style ?? 0) - (p.dark ? CHASER.DARK_SIGHT : 0) || !inFov(s, p.pos)) return false;   // 멋 부린 학생은 더 멀리서(T4-7), 손전등을 끈 학생은 조금 더 가까이서(T5-89) 보인다
  if (furnitureBlocksSight(v.layout, v.fl.id, s.pos, p.pos)) return false;   // 키 큰 가구(T3-52) — 창 엿보기로도 못 본다
  if (!segmentsBlock(v.walls, s.pos, p.pos)) return true;
  // 창 엿보기: 웅크리면 창턱에 가려진다
  if (p.crouch) return false;
  return !segmentsBlock(v.idx.peek.get(v.fl.id) ?? v.fl.walls, s.pos, p.pos) && !segmentsBlock(v.panels, s.pos, p.pos);   // 닫힌·잠긴 문짝은 창 구간 안이어도 가린다
}

/** 층을 떠나는 길에 마주쳤나(T5-90): 가까이 보인 학생은 두고 가지 않는다. 먼 학생까지 쫓으면 붐비는 층에 눌러앉으므로 거리와 횟수를 둔다 */
const meets = (s: ChaserState, p: ChaserPlayer): boolean => { const d = dist(s.pos, p.pos); return d <= CHASER.LEAVE_TOUCH_R || (s.leaveN < CHASER.LEAVE_CHASES && d <= CHASER.LEAVE_SEE_R); };

/** 지금 교무부장님 눈에 이 플레이어가 보이는가(숨은 사람은 보이지 않는다, T3-69). 시뮬 봇·도구용 */
export function chaserSees(layout: Layout, s: ChaserState, p: ChaserPlayer, objs: ReadonlyMap<string, ObjState> = EMPTY): boolean {
  return sees(s, p, makeView(layout, s.floor, objs));
}

/**
 * 수색 중 열어 볼 은신처(T3-69 ②, GDD 4-3): from(놓친 지점)에서 r 안이고 벽·닫힌 문 너머가 아닌 그 층 은신처 중 가장 가까운 것.
 * r ≤ 0 이거나 없으면 null
 */
export function searchSpot(layout: Layout, floor: FloorId, from: Vec2, r: number, objs: ReadonlyMap<string, ObjState> = EMPTY): string | null {
  const fl = layout.floors.find((f) => f.id === floor);
  if (!fl || r <= EPS) return null;
  let walls: Segment[] | null = null, best: string | null = null, bestD = Infinity;
  for (const h of fl.hideSpots) {
    const d = dist(from, h.pos);
    if (d > r + EPS || d >= bestD) continue;
    walls ??= makeView(layout, floor, objs).walls;
    if (segmentsBlock(walls, from, h.pos)) continue;
    best = h.id; bestD = d;
  }
  return best;
}

const targetable = (s: ChaserState, p: ChaserPlayer) =>
  (p.state === 'free' || p.state === 'hidden') && !p.immune && s.ignore[p.id] === undefined;

// ───────────── 표적 바꾸기 (T5-42, GDD 5절) ─────────────

/**
 * 추격 중 코앞을 가로막은 학생: 보이고(vis = 숨지 않음·무적 아님·포기 대상 아님) tune.SWITCH_R 안이며 교무부장님까지 거리가
 * 지금 표적의 SWITCH_RATIO 배 이하인 상태가 SWITCH_HOLD_S 이어지면 그 학생(s.sw·swN·swAt 를 고친다). 아니면 null.
 * 지금 표적이 보이거나 본 은신처로 걸어가는 중(①)일 때만 본다 — 표적을 놓쳤으면 아래 1)이 보이는 학생을 새로 쫓는다(지금 규칙).
 * 여는 중·바꾼 뒤 SWITCH_GAP_S 안·이번 추격에 SWITCH_MAX 번 바꾼 뒤에는 보지 않는다. 이어지던 후보가 아직 맞으면 그 학생을 먼저.
 */
function switchPick(s: ChaserState, inp: ChaserInput, vis: readonly ChaserPlayer[], dt: number): ChaserPlayer | null {
  const o = s.open;
  const going = o?.why === 'seen' && o.left === null;
  const cur = s.mode !== 'CHASE' || s.target === null || (o && !going) ? undefined
    : going ? inp.players.find((p) => p.id === s.target) : vis.find((p) => p.id === s.target);
  if (!cur || s.swN >= CHASER.SWITCH_MAX || s.t - s.swAt < CHASER.SWITCH_GAP_S - EPS) { s.sw = null; return null; }
  const lim = Math.min(s.tune.SWITCH_R, CHASER.SWITCH_RATIO * dist(s.pos, cur.pos)) + EPS;
  const ok = (p: ChaserPlayer) => p.id !== cur.id && !(s.leaving === s.floor && p.floor === s.floor) && dist(s.pos, p.pos) <= lim;
  const prev = s.sw;
  let b = prev ? vis.find((p) => p.id === prev.id && ok(p)) : undefined;
  if (b && prev) prev.held += dt;
  else {
    let bd = Infinity;
    for (const p of vis) { const d = dist(s.pos, p.pos); if (d < bd && ok(p)) { b = p; bd = d; } }
    s.sw = b ? { id: b.id, held: 0 } : null;
  }
  if (!b || !s.sw || s.sw.held < CHASER.SWITCH_HOLD_S - EPS) return null;
  s.sw = null; s.swN += 1; s.swAt = s.t;
  return b;
}

// ───────────── 흔적 ─────────────

/** 흔적을 알아보는 지점: 문은 문 자리, 불은 복도 쪽 창의 빛, 그 외는 사물 자리 */
function noticePoint(s: ChaserState, fl: FloorLayout, o: InteractableDef): Vec2 {
  let p = o.pos;
  if (o.kind !== 'door' && OBJ[o.kind].lightWhen) {
    const r = fl.rooms.find((q) => q.id === o.roomId);
    const z = r ? corridorWallZ(r) : null;
    if (r && z !== null) {
      const m = Math.min(0.5, (r.rect.x1 - r.rect.x0) / 2);
      p = { x: Math.min(r.rect.x1 - m, Math.max(r.rect.x0 + m, s.pos.x)), z };
    }
  }
  const d = dist(p, s.pos);
  return d < EPS ? p : { x: p.x + ((s.pos.x - p.x) / d) * NUDGE, z: p.z + ((s.pos.z - p.z) / d) * NUDGE };
}

function noticeTraces(s: ChaserState, v: View): void {
  for (const o of v.idx.traces.get(v.fl.id) ?? []) {
    if (s.traces[o.id] || s.own.includes(o.id) || o.roomId === s.away?.roomId) continue;
    if (!isTrace(o, stateOf(v.objs, o))) continue;
    const p = noticePoint(s, v.fl, o);
    if (dist(s.pos, p) > CHASER.TRACE_NOTICE || !inFov(s, p) || segmentsBlock(v.walls, s.pos, p) || furnitureBlocksSight(v.layout, v.fl.id, s.pos, p)) continue;
    s.traces[o.id] = { roomId: o.roomId, floor: v.fl.id, until: s.t + CHASER.TRACE_MEMORY_S };
  }
}

// ───────────── 상태 전환 ─────────────

function enterPatrol(s: ChaserState): void {
  s.mode = 'PATROL'; s.target = null; s.chaseS = 0; s.searchLeft = null; s.suspectAt = null; s.tasks = []; s.spot = null;
}

const faceTo = (s: ChaserState, p: ChaserPlayer): void => {
  if (Math.abs(FLOOR_INDEX[p.floor] - FLOOR_INDEX[s.floor]) <= 1 && dist(s.pos, p.pos) > EPS) s.yaw = Math.atan2(p.pos.z - s.pos.z, p.pos.x - s.pos.x);
};

const go = (to: PathPoint, fast: boolean, ifIn?: string): Extract<ChaserTask, { k: 'go' }> =>
  ({ k: 'go', to: { floor: to.floor, pos: { ...to.pos }, ...(to.dy !== undefined ? { dy: to.dy } : {}) }, fast, path: null, ...(ifIn !== undefined ? { ifIn } : {}) });

// ───────────── 은신처 열기 (T3-69, GDD 4-3 ①②) ─────────────

/** seenAt 을 들고 있는 시간: 가장 긴 HIDE_SEEN_S 보다 넉넉히 */
const SEEN_KEEP_S = 2;
/** 은신처 앞 도착으로 치는 거리(가구 우회로 STAND_OFF 자리에 못 서도 손이 닿으면 연다) */
const OPEN_REACH = PLAYER.REACH + 0.4;

const standPoint = (def: InteractableDef, floor: FloorId): PathPoint =>
  ({ floor, pos: { x: def.pos.x + def.dir.x * CHASER.STAND_OFF, z: def.pos.z + def.dir.z * CHASER.STAND_OFF } });

/** 열기를 그만둔다. 이미 열기 시작했으면(start 를 보냈으면) end found NO_TARGET 을 꼭 보낸다(CONTRACTS 3절 4) */
function dropOpen(s: ChaserState, ev: ChaserEvent[]): void {
  const o = s.open;
  if (!o) return;
  s.open = null;
  if (o.left !== null) ev.push({ t: 'hideOpen', spot: o.spot, why: o.why, step: 'end', found: NO_TARGET });
}

/** 상태와 맞지 않는 열기(seen 인데 그 학생을 쫓지 않음, search 인데 수색이 아님)를 정리 */
function checkOpen(s: ChaserState, ev: ChaserEvent[]): void {
  const o = s.open;
  if (o && (o.why === 'seen' ? s.mode !== 'CHASE' || s.target !== o.id : s.mode !== 'SEARCH')) dropOpen(s, ev);
}

/** ① 숨는 걸 봤다: sawHide, 그 학생을 쫓는 CHASE 로 은신처 앞까지(쉬움 멈칫은 그대로 — 멈칫 중에 숨었으면 멈칫이 끝나고 간다) */
function sawHide(s: ChaserState, p: ChaserPlayer, def: InteractableDef, ev: ChaserEvent[]): void {
  dropOpen(s, ev);   // 수색 중 열던 곳은 그만둔다
  ev.push({ t: 'chaserSay', key: 'sawHide', to: p.id });
  const pause = s.mode !== 'CHASE' && s.tune.SPOT_PAUSE_S > EPS && !(s.mode === 'SEARCH' && s.target === p.id);
  if (s.target !== p.id) s.chaseS = 0;
  s.target = p.id; s.lure = null; s.searchLeft = null; s.suspectAt = null;
  s.lastSeen = standPoint(def, s.floor);
  s.tasks = [go(s.lastSeen, true)];
  s.open = { id: p.id, spot: def.id, why: 'seen', f: s.floor, left: null };
  if (s.spot?.id === p.id) return;
  if (pause) { s.mode = 'SUSPECT'; s.spot = { id: p.id, left: s.tune.SPOT_PAUSE_S }; faceTo(s, p); return; }
  s.mode = 'CHASE'; s.spot = null;
}

/** 이번 틱에 숨은 학생 중 숨는 순간 또는 직전 HIDE_SEEN_S 안에 보인 학생 → 그 은신처로(①). 다른 학생을 쫓는 중이면 들키지 않는다 */
function noticeHides(s: ChaserState, inp: ChaserInput, idx: LayoutIndex, dt: number, ev: ChaserEvent[]): void {
  if (!inp.hid?.length || s.leaving === s.floor) return;
  for (const id of inp.hid) {
    const p = inp.players.find((q) => q.id === id);
    if (!p || p.state !== 'hidden' || !p.hide || p.floor !== s.floor || !targetable(s, p)) continue;
    const at = s.seenAt[id];
    if (at === undefined || s.t - at > s.tune.HIDE_SEEN_S + dt + EPS) continue;
    const busy = s.spot ? s.spot.id : s.mode === 'CHASE' ? s.target : null;
    if (busy !== null && busy !== id) continue;
    const def = idx.objs.get(p.hide);
    if (def?.kind === 'hideSpot') sawHide(s, p, def, ev);
  }
}

/** 열기 진행(시야·청각보다 먼저). true = 이번 틱은 본 은신처 일이 시야·청각을 대신한다(①). search(②)는 false — 눈앞 학생은 쫓는다 */
function stepOpen(s: ChaserState, inp: ChaserInput, idx: LayoutIndex, dt: number, ev: ChaserEvent[]): boolean {
  checkOpen(s, ev);
  const o = s.open;
  if (!o) return false;
  const def = idx.objs.get(o.spot);
  if (!def || o.f !== s.floor) { dropOpen(s, ev); return false; }
  if (o.why === 'seen') {
    const p = inp.players.find((q) => q.id === o.id);
    if (!p || p.state !== 'hidden' || p.hide !== o.spot || !targetable(s, p)) { dropOpen(s, ev); return false; }   // 나왔다 → 평소 추격
    s.chaseS += dt;   // 연속 추격 한도는 걸어오는 시간부터
    if (s.chaseS >= s.tune.MAX_CHASE_SAME_S - EPS) {
      s.ignore[o.id] = s.t + CHASER.GIVE_UP_IGNORE_S;
      dropOpen(s, ev); enterPatrol(s);
      return false;
    }
  }
  if (o.left === null) {   // 가는 중. 걷기가 끝났는데(끼임으로 버려짐 등) 아직 안 열었으면 지금 연다(손이 안 닿으면 그만둠)
    if (s.tasks[0]?.k !== 'go' && !s.door) startOpen(s, idx, ev);
    return o.why === 'seen' && s.open !== null;
  }
  s.tasks = []; s.yaw = Math.atan2(def.pos.z - s.pos.z, def.pos.x - s.pos.x);
  o.left -= dt;
  if (o.left <= EPS) finishOpen(s, inp, ev);
  return o.why === 'seen';
}

/** 은신처 앞 도착(걷기가 끝남) → 열기 시작. 손이 닿지 않는 데서 멈췄으면(길 막힘) 그만둔다 */
function startOpen(s: ChaserState, idx: LayoutIndex, ev: ChaserEvent[]): void {
  const o = s.open!;
  const def = idx.objs.get(o.spot);
  if (!def || o.f !== s.floor || dist(s.pos, def.pos) > OPEN_REACH) { dropOpen(s, ev); return; }
  o.left = CHASER.HIDE_OPEN_S;
  s.yaw = Math.atan2(def.pos.z - s.pos.z, def.pos.x - s.pos.x);
  if (o.why === 'search') ev.push({ t: 'chaserSay', key: 'checkHide', to: NO_TARGET });
  ev.push({ t: 'hideOpen', spot: o.spot, why: o.why, step: 'start', left: CHASER.HIDE_OPEN_S });
}

/** 다 열림: 한 명을 데려간다 — 본 은신처는 본 그 학생, 수색은 쫓던 학생 → 없으면 가장 늦게 들어온 학생(무적·포기 대상은 없는 것으로) */
function finishOpen(s: ChaserState, inp: ChaserInput, ev: ChaserEvent[]): void {
  const o = s.open!;
  s.open = null;
  const inside = inp.players.filter((p) => p.state === 'hidden' && p.hide === o.spot && p.floor === s.floor && targetable(s, p));
  const found = o.why === 'seen' ? inside.find((p) => p.id === o.id)
    : inside.find((p) => p.id === s.target) ?? inside.reduce<ChaserPlayer | undefined>((a, p) => (!a || (p.hideAt ?? 0) > (a.hideAt ?? 0) ? p : a), undefined);
  ev.push({ t: 'hideOpen', spot: o.spot, why: o.why, step: 'end', found: found?.id ?? NO_TARGET });
  if (!found) { if (o.why === 'search') ev.push({ t: 'chaserSay', key: 'emptyHide', to: NO_TARGET }); return; }
  ev.push(found.spare ? { t: 'caught', id: found.id, line: 'foundHide', spare: true } : { t: 'caught', id: found.id, line: 'foundHide' });
  enterPatrol(s);
  s.door = null; s.stuckS = 0; s.pauseS = catchPause(found);
}

/** 잡은 뒤 서 있는 시간: 봐주기(물티슈 건네고 순찰로, T5-34)면 STYLE.SPARE_PAUSE_S, 아니면 CATCH_PAUSE_S */
const catchPause = (p: ChaserPlayer) => (p.spare ? STYLE.SPARE_PAUSE_S : CHASER.CATCH_PAUSE_S);

/** 이 플레이어의 소리를 무시하는가: 무적(구출 직후)·포기 대상 */
function deaf(s: ChaserState, inp: ChaserInput, id: number | undefined): boolean {
  if (id === undefined) return false;
  if (s.ignore[id] !== undefined) return true;
  return !!inp.players.find((p) => p.id === id)?.immune;
}

/** 이번 틱 엘리베이터 '딩'이 들렸나: 같은 층(s.floor — 반층 방은 아래층, 계단실은 지금 속한 층) NOISE_RADIUS.elevator 안. 다른 층의 딩은 무시(Q-9) */
function heardDing(s: ChaserState, inp: ChaserInput): boolean {
  return (inp.noises ?? []).some((q) => q.kind === 'elevator' && q.floor === s.floor && !deaf(s, inp, q.by) && dist(s.pos, q.pos) <= NOISE_RADIUS.elevator);
}

/** 무적 학생(풀려난 직후) 곁 GRACE_AWAY_R 안의 지점인가(T5-56): 그곳의 소리·부름은 듣지 않는다 */
function nearGrace(inp: ChaserInput, floor: FloorId, pos: Vec2): boolean {
  return inp.players.some((p) => p.immune && p.floor === floor && (p.state === 'free' || p.state === 'hidden') && dist(p.pos, pos) < CHASER.GRACE_AWAY_R - EPS);
}

function heard(s: ChaserState, inp: ChaserInput): PathPoint | null {
  let best: PathPoint | null = null, bestD = Infinity;
  const consider = (floor: FloorId, pos: Vec2, radius: number) => {
    if (floor !== s.floor || nearGrace(inp, floor, pos)) return;
    const d = dist(s.pos, pos);
    if (d <= radius && d < bestD) { best = { floor, pos }; bestD = d; }
  };
  for (const n of inp.noises ?? []) if (!deaf(s, inp, n.by)) consider(n.floor, n.pos, n.kind === 'run' ? s.tune.HEAR_RUN : NOISE_RADIUS[n.kind]);
  for (const p of inp.players) if (p.run && p.state === 'free' && !p.immune && s.ignore[p.id] === undefined) consider(p.floor, p.pos, s.tune.HEAR_RUN);
  return best;
}

/** 지금 층에 쫓을 수 있는 학생이 없고 다른 층에 있으면, 그런 학생이 가장 많은 층(같으면 가까운 층). 아니면 null.
 *  avoid 층(helper: 교무부장님이 있는 층)은 학생이 없는 층으로 본다 */
function busierFloor(s: ChaserState, players: readonly ChaserPlayer[], avoid?: FloorId): FloorId | null {
  const n = new Map<FloorId, number>();
  for (const p of players) if (targetable(s, p)) n.set(p.floor, (n.get(p.floor) ?? 0) + 1);
  if (avoid !== undefined) n.delete(avoid);
  if ((n.get(s.floor) ?? 0) > 0) return null;
  let best: FloorId | null = null, bestN = 0, bestD = Infinity;
  for (const [f, k] of n) {
    const d = Math.abs(FLOOR_INDEX[f] - FLOOR_INDEX[s.floor]);
    if (k > bestN || (k === bestN && d < bestD)) { best = f; bestN = k; bestD = d; }
  }
  return best;
}

/** 층간 추격: 놓친 대상(SEARCH 의 target)이 FOLLOW_S 안이고 바로 위·아래층에 있으며 지금 계단 근처(FOLLOW_STAIR_R)이면
 *  같은 계단의 그 층 쪽 계단 노드(계단실 안, 대상에 가장 가까운 것). 아니면 null */
function followStairs(s: ChaserState, inp: ChaserInput): PathPoint | null {
  if (s.mode !== 'SEARCH' || s.target === null || s.t - s.lostAt > CHASER.FOLLOW_S + EPS) return null;
  const p = inp.players.find((q) => q.id === s.target);
  if (!p || !targetable(s, p) || Math.abs(FLOOR_INDEX[p.floor] - FLOOR_INDEX[s.floor]) !== 1) return null;
  const here = getFloor(inp.layout, s.floor), there = inp.layout.floors.find((f) => f.id === p.floor);
  const st = here.stairs.find((r) => inRect(r, s.pos, CHASER.FOLLOW_STAIR_R));
  if (!st || !there) return null;
  const g = stairGeom(st);
  const to = there.stairs.find((r) => { const h = stairGeom(r); return Math.abs(h.cx - g.cx) < EPS && h.sg === g.sg; });
  if (!to) return null;
  let best: NavNode | null = null, bestD = Infinity;
  for (const n of inp.layout.nav) {
    if (n.floor !== p.floor || !inRect(to, n.pos, NUDGE)) continue;
    const d = dist(n.pos, p.pos);
    if (d < bestD) { best = n; bestD = d; }
  }
  return best ? { floor: p.floor, pos: { ...best.pos }, dy: best.dy ?? 0 } : null;
}

/** 전교 방송: 그 층 복도 가운데로 빠르게 간다(SUSPECT). 도착하면 LURE_STAY_S 동안 그 층에 머문다 */
function startLure(s: ChaserState, layout: Layout, floor: FloorId, ev: ChaserEvent[]): void {
  const p = indexOf(layout).lure.get(floor);
  if (!p) return;
  dropOpen(s, ev);   // 방송이 오면 그 은신처는 잊는다(T3-69)
  if (s.mode !== 'SUSPECT') ev.push({ t: 'say', key: 'suspect' });
  const at: PathPoint = { floor, pos: { ...p } };
  s.mode = 'SUSPECT'; s.target = null; s.chaseS = 0; s.searchLeft = null; s.lastSeen = null; s.suspectAt = at;
  s.tasks = [go(at, true), { k: 'arrive' }, { k: 'look', left: CHASER.SUSPECT_LOOK_S }];
  s.lure = { floor, until: null }; s.away = null;
  s.leaving = null;   // 떠나던 층으로 불려도 그 층 학생을 다시 본다(T3-10 ③)
}

/** 열쇠 셋이 모인 조에게 달려간다(T5-96): 지금 가장 가까운 학생 자리로 한 번. 쫓는 중·멈칫·은신처나 문을 여는 중에는 하던 일부터(서버가 RUSH_S 동안 다시 준다).
 *  가는 길은 방송 유인과 같다: 눈에 띈 학생은 쫓고, 다 가면 둘러본 뒤 그 층을 순찰한다 */
function stepRush(s: ChaserState, inp: ChaserInput, ev: ChaserEvent[]): void {
  if (!inp.rush?.length || s.mode === 'CHASE' || s.spot || s.open || s.door || (s.lure && s.lure.until === null)) return;   // 방송에 불려 가는 중이면 방송이 이긴다
  let best: PathPoint | null = null, bestD = Infinity;
  for (const c of inp.rush) {
    const d = dist(s.pos, c.pos) + Math.abs(FLOOR_INDEX[c.floor] - FLOOR_INDEX[s.floor]) * WORLD.L;
    if (d < bestD) { best = c; bestD = d; }
  }
  if (!best) return;
  if (s.mode !== 'SUSPECT') ev.push({ t: 'say', key: 'suspect' });
  s.rushAt = s.t;
  s.mode = 'SUSPECT'; s.target = null; s.chaseS = 0; s.searchLeft = null; s.lastSeen = null; s.suspectAt = best;
  const q = inp.tour;
  s.tasks = q ? [go(q.enter, true), { k: 'arrive' }, { k: 'gaze', at: q.moon, left: CHASER.VISIT_ENTER_S }, go(q.stage, false), { k: 'gaze', at: q.moon, left: CHASER.VISIT_STAGE_S },
    { k: 'peek', spots: q.spots, left: CHASER.VISIT_PEEK_S }, go(q.out, false), { k: 'quit', roomId: q.roomId }] : [go(best, true), { k: 'arrive' }, { k: 'look', left: CHASER.SUSPECT_LOOK_S }];
  s.lure = { floor: best.floor, until: null }; s.leaving = null;
  s.away = q ? { floor: q.enter.floor, roomId: q.roomId, until: s.t + CHASER.VISIT_S + CHASER.VISIT_AWAY_S } : null;      // 도중에 학생을 보고 쫓았어도 끝나면 멀리 간다
}

/** 문까지 VISIT_NEAR_S 동안 뛰어올 자리(T5-119): 4층 복도에서 계단을 올라 강당으로 가는 길을 끝에서부터 잰다 */
function nearPoint(layout: Layout, to: PathPoint, m: number): PathPoint | null {
  const lp = indexOf(layout).lure.get(to.floor), path = lp ? findPath(layout, { floor: to.floor, pos: lp }, to) : null;
  if (!path) return null;
  for (let i = path.length - 1, left = m; i > 0; i--) { left -= dist(path[i]!.pos, path[i - 1]!.pos); if (left <= 0) return path[i - 1]!; }
  return path[0]!;
}
/** 그 자리에 있는 사람이 눈에 띄나: 같은 층에서 바로 곁이거나 벽·닫힌 문에 가리지 않고 보이거나(복도 창 너머 포함), 바로 위·아래층 계단실에서 가까이 */
function inView(layout: Layout, at: PathPoint, by: { floor: FloorId; pos: Vec2 }, objs: ReadonlyMap<string, ObjState>): boolean {
  const idx = indexOf(layout), d = dist(at.pos, by.pos), n = Math.abs(FLOOR_INDEX[at.floor] - FLOOR_INDEX[by.floor]);
  if (n > 0) return n === 1 && d < CHASER.VISIT_UNSEEN_R * 2 && inStairs(layout, by.floor, by.pos);
  return d < CHASER.VISIT_UNSEEN_R || !segmentsBlock([...(idx.peek.get(at.floor) ?? []), ...closedPanels(idx, at.floor, objs)], at.pos, by.pos);
}
/**
 * 강당에 있는 학생이 모두 숨었다(T5-119, 12/25 선생님: "숨으면 바로 교무부장님이 왔으면"): 강당 앞 복도에서 바로 뛰어온다.
 * 돌려주는 값: 새 상태 / 'wait' = 하던 일(추격·은신처 열기·잡은 뒤 멈춤·방송)부터 / 'run' = 보는 학생이 있거나 이미 가까워서 있던 자리에서 뛰어온다
 * watchers = 그 방 밖의 학생들
 */
export function hurryVisit(p: ChaserState, layout: Layout, tour: HallTour, watchers: readonly { floor: FloorId; pos: Vec2 }[], objs: ReadonlyMap<string, ObjState> = EMPTY): ChaserState | 'wait' | 'run' {
  const coming = p.tasks[0]?.k === 'go' && p.away?.roomId === tour.roomId;      // 이미 뛰어오는 중
  if (p.mode === 'DAY' || p.mode === 'CHASE' || p.spot || p.open || p.pauseS > EPS || (p.lure && p.lure.until === null && !coming)) return 'wait';
  const at = nearPoint(layout, tour.enter, p.tune.CHASE * CHASER.VISIT_NEAR_S), here: PathPoint = { floor: p.floor, pos: p.pos, dy: p.lvl };
  const way = at && findPath(layout, here, tour.enter); let m = 0;
  for (let i = 1; way && i < way.length; i++) m += dist(way[i - 1]!.pos, way[i]!.pos);
  if (!at || (way && m <= p.tune.CHASE * CHASER.VISIT_NEAR_S * 1.5) || watchers.some((q) => inView(layout, here, q, objs) || inView(layout, at, q, objs))) return 'run';
  const s = cloneState(p);
  s.floor = at.floor; s.pos = { ...at.pos }; s.lvl = at.dy ?? 0; s.door = null; s.leaving = null; s.leaveN = 0; s.stuckS = 0; s.traces = {}; s.floorSince = s.t; s.arrived = false;
  s.tasks = coming ? s.tasks.map((q) => (q.k === 'go' ? { ...q, path: null } : q)) : [];
  return s;
}

/** 보조 순찰자가 부른 지점 중 가장 가까운 곳(같은 층 우선, 다른 층은 층 차이로 멀게). 무적 학생 곁은 뺀다(T5-56) */
function nearestCall(s: ChaserState, inp: ChaserInput): PathPoint | null {
  let best: PathPoint | null = null, bestD = Infinity;
  for (const c of inp.calls ?? []) {
    if (nearGrace(inp, c.floor, c.pos)) continue;
    const d = dist(s.pos, c.pos) + Math.abs(FLOOR_INDEX[c.floor] - FLOOR_INDEX[s.floor]) * WORLD.L;
    if (d < bestD) { best = c; bestD = d; }
  }
  return best;
}

/** 층 고르기 후보 수: free·hidden 학생(코코아·졸음·탈출·구출 직후 무적 제외), 반층 방은 이미 아래층 */
function floorCounts(players: readonly ChaserPlayer[]): Map<FloorId, number> {
  const n = new Map<FloorId, number>();
  for (const p of players) if ((p.state === 'free' || p.state === 'hidden') && !p.immune) n.set(p.floor, (n.get(p.floor) ?? 0) + 1);
  return n;
}

/** 다음 층(GDD 5절 P-24): 학생이 있는 층 중 지금 층·avoid 를 빼고 가중 무작위. 후보가 없는데 avoid 층에만 학생이 있으면
 *  avoid 바로 아래층(없으면 위층). 그것도 지금 층이면 null(머문다) */
function pickFloor(s: ChaserState, layout: Layout, n: ReadonlyMap<FloorId, number>, avoid?: FloorId): FloorId | null {
  const cands: [FloorId, number][] = [];
  let sum = 0;
  if (s.roam) for (const q of layout.floors) {      // 조가 있는 층은 조금 더 자주, 빈 층도 오래 안 갔으면
    if (q.id === s.floor || q.id === avoid || q.id === s.away?.floor || Math.abs(FLOOR_INDEX[q.id] - FLOOR_INDEX[s.floor]) > 3) continue;
    const w = ((n.get(q.id) ?? 0) > 0 ? CHASER.ROAM_TEAM_W : 1) + Math.max(0, s.t - (s.lastOn[q.id] ?? 0)) / 120;
    cands.push([q.id, w]); sum += w;
  } else for (const [f, k] of n) {
    if (k <= 0 || f === s.floor || f === avoid || f === s.away?.floor || !layout.floors.some((q) => q.id === f)) continue;
    const w = k + Math.max(0, s.t - (s.lastOn[f] ?? 0)) / CHASER.FLOOR_UNVISITED_DIV;
    cands.push([f, w]); sum += w;
  }
  if (cands.length) {
    let r = rand(s) * sum;
    for (const [f, w] of cands) { r -= w; if (r <= 0) return f; }
    return cands[cands.length - 1]![0];
  }
  if (avoid === undefined || !(n.get(avoid) ?? 0)) return null;
  const i = FLOOR_INDEX[avoid];
  const near = layout.floors.find((q) => FLOOR_INDEX[q.id] === i - 1) ?? layout.floors.find((q) => FLOOR_INDEX[q.id] === i + 1);
  return near && near.id !== s.floor && near.id !== s.away?.floor ? near.id : null;
}

/** 잡힌 학생이 있는 교무실 둘레인가(T5-93): 문 앞을 지키고 있으면 풀려나자마자 또 잡히고 구하러 올 수도 없다 */
const nearHold = (inp: Pick<ChaserInput, 'hold'>, q: { floor: FloorId; pos: Vec2 }): boolean =>
  !!inp.hold && q.floor === inp.hold.floor && q.pos.x > inp.hold.x0 - CHASER.HOLD_AWAY && q.pos.x < inp.hold.x1 + CHASER.HOLD_AWAY;
/** 쫓을 학생이 아무 층에도 없는데 교무실 층에 있다 → 안 간 지 오래된 다른 층으로 순찰하러 간다(그대로 두면 문 앞에서 기다리는 꼴) */
function patrolElsewhere(s: ChaserState, layout: Layout, avoid?: FloorId): FloorId | null {
  let sum = 0; const c = layout.floors.filter((q) => q.id !== s.floor && q.id !== avoid && q.id !== s.away?.floor && Math.abs(FLOOR_INDEX[q.id] - FLOOR_INDEX[s.floor]) <= 2).map((q) => { const w = 1 + (s.t - (s.lastOn[q.id] ?? 0)) / CHASER.FLOOR_UNVISITED_DIV; sum += w; return [q.id, w] as const; });
  let r = rand(s) * sum;
  for (const [f, w] of c) { r -= w; if (r <= 0) return f; }
  return c[0]?.[0] ?? null;
}

/** 강당을 보고 난 뒤 갈 층(T5-121): 그 층에서 VISIT_FAR 층 넘게 떨어진 곳 가운데 하나(오래 안 간 층일수록 자주) */
function farFloor(s: ChaserState, layout: Layout, from: FloorId, avoid?: FloorId): FloorId | null {
  let sum = 0; const c = layout.floors.filter((q) => q.id !== avoid && Math.abs(FLOOR_INDEX[q.id] - FLOOR_INDEX[from]) >= CHASER.VISIT_FAR).map((q) => { const w = 1 + (s.t - (s.lastOn[q.id] ?? 0)) / CHASER.FLOOR_UNVISITED_DIV; sum += w; return [q.id, w] as const; });
  let r = rand(s) * sum;
  for (const [f, w] of c) { r -= w; if (r <= 0) return f; }
  return c[0]?.[0] ?? null;
}
/** 다 보고 나왔다(T5-121, 12/25 선생님: "한번 오셨으면 주변에 계시지말고 한번 멀리 가셔야"): 열린 그 방 문을 밖에서 닫고 먼 층 복도로 걸어간다 */
function quitVisit(s: ChaserState, inp: ChaserInput, objs: ReadonlyMap<string, ObjState>, roomId: string): void {
  const idx = indexOf(inp.layout), fl = getFloor(inp.layout, s.floor);
  enterPatrol(s); s.lure = null;
  s.away = { floor: s.floor, roomId, until: s.t + CHASER.VISIT_AWAY_S };
  const doors = fl.objects.filter((o) => o.kind === 'door' && o.roomId === roomId && isTrace(o, stateOf(objs, o))).sort((a, b) => dist(a.pos, s.pos) - dist(b.pos, s.pos));
  s.tasks = [...doors.flatMap((o): ChaserTask[] => [...closeTasks(idx, fl.id, o), { k: 'shut', id: o.id }]), ...leaveTo(s, inp, farFloor(s, inp.layout, s.floor, inp.avoid))];
}
/** 그 층 복도의 순찰 지점 하나로 떠난다(가는 길에는 가까이서 마주친 학생만 쫓는다). 먼저 곁의 계단으로 내려가고 나서 복도를 걷는다: 건너편 끝을 고르면 지금 층 복도를 다 지나 저쪽 계단으로 갔다 */
function leaveTo(s: ChaserState, inp: ChaserInput, f: FloorId | null): ChaserTask[] {
  const pts = f ? indexOf(inp.layout).patrol.get(f) ?? [] : [], fl = f ? getFloor(inp.layout, f) : null, hall = pts.filter((q) => !q.dy && !roomAt(fl!, q.pos) && !nearHold(inp, q)), from = hall.length ? hall : pts, to = from[Math.floor(rand(s) * from.length)];
  if (!to) return [];
  const by = from.reduce((a, q) => (Math.abs(q.pos.x - s.pos.x) < Math.abs(a.pos.x - s.pos.x) ? q : a));
  s.leaving = s.floor;
  return [{ ...go(by, false), hop: true }, go(to, false)];
}

/** main 의 층 옮기기: 머무는 시간이 찼거나(추격·수색은 +EXTRA 까지 기다림) 순찰 중 지금 층이 비었으면 다음 층으로 간다 */
function floorTurn(s: ChaserState, inp: ChaserInput): void {
  if (s.lure || s.open || s.tasks.some((q) => q.k === 'go' && q.hop)) return;   // 은신처를 여는 일은 층을 옮기기 전에 끝낸다
  s.leaving = null;
  const busy = s.mode === 'CHASE' || s.mode === 'SEARCH';
  const on = s.t - s.floorSince;
  const n = floorCounts(inp.players);
  const empty = !busy && s.mode === 'PATROL' && !(n.get(s.floor) ?? 0);
  const gone = !busy && s.mode === 'PATROL' && s.away?.floor === s.floor;      // 보고 난 강당 층에 아직 있다(학생을 쫓다 놓쳤다): 바로 떠난다
  if (!gone && empty && s.roam && on < CHASER.ROAM_STAY_S - EPS) return;
  if (!gone && !empty && on < (busy ? CHASER.FLOOR_STAY_S + CHASER.FLOOR_STAY_EXTRA_S : CHASER.FLOOR_STAY_S) - EPS) return;
  const f = (gone ? farFloor(s, inp.layout, s.floor, inp.avoid) : null) ?? pickFloor(s, inp.layout, n, inp.avoid) ?? (empty && inp.hold?.floor === s.floor ? patrolElsewhere(s, inp.layout, inp.avoid) : null);
  if (!f) { if (!empty) s.floorSince = s.t; return; }   // 후보 없음 → 이 층에서 다시 센다
  const pts = indexOf(inp.layout).patrol.get(f) ?? [];
  const q = pts[Math.floor(rand(s) * pts.length)];
  if (!q) return;
  // 떠나기로 했으면 이 층을 떠날 때까지 새로 쫓지 않는다(T3-10 ③: 순찰·확인 중 만료여도 — 아니면 가는 길에 마주친 학생마다 hop 이 취소돼 혼잡 층에 눌러앉는다)
  s.leaving = s.floor;
  if (s.mode === 'CHASE' && s.target !== null) s.ignore[s.target] = s.t + CHASER.GIVE_UP_IGNORE_S;   // 시간이 다 돼 끊은 추격은 20초 포기와 같다: 떠나는 길에 그 학생을 다시 쫓지 않는다(T5-90)
  if (busy || s.mode === 'SUSPECT') enterPatrol(s);
  s.door = null;
  // 떠나기 전에 이 층에서 직접 열어 둔 문(가까운 순)을 닫는다 — 영구 개방 방지
  const fl = getFloor(inp.layout, s.floor);
  const idx = indexOf(inp.layout);
  const doors = ownDoors(s, idx, fl), here = roomAt(fl, s.pos)?.id;
  s.tasks = [...doors.flatMap((o): ChaserTask[] => [...closeTasks(idx, fl.id, o, here), { k: 'shut', id: o.id }]), { ...go(q, false), hop: true }];
}

/**
 * 풀려난 직후 무적 학생 곁을 떠난다(T5-56, GDD 4절 '풀려남'): 포기(ignore)처럼 그 학생을 두고 다른 곳으로.
 * main 이 쫓는 중(CHASE·멈칫)·은신처 열기·방송 층으로 가는 중·층 옮기는 중이 아니고, 같은 층 무적 학생에게서
 * GRACE_AWAY_R 안으로 가려 하거나(걷기 목적지), 그 안에 있으면서 걷지 않거나(둘러보기·되돌리기) 그 학생 너머로 가려 하면(곁을 스침) →
 * PATROL 로 그 학생들보다 교무부장님 쪽에 가까운, 반경 바깥 복도 순찰 지점으로 걸어간다(없으면 방 안, 그다음 반경 바깥 아무 곳, 그것도 없으면 가장 먼 곳).
 */
function leaveGrace(s: ChaserState, inp: ChaserInput, idx: LayoutIndex): void {
  if (s.role !== 'main' || s.mode === 'CHASE' || s.spot || s.open || (s.lure && s.lure.until === null) || s.tasks.some((q) => q.k === 'go' && q.hop)) return;
  const near = inp.players.filter((p) => p.immune && p.floor === s.floor && (p.state === 'free' || p.state === 'hidden'));
  if (!near.length) return;
  const R = CHASER.GRACE_AWAY_R;
  const gap = (q: Vec2) => Math.min(...near.map((p) => dist(q, p.pos)));
  const goes = s.tasks.filter((q): q is Extract<ChaserTask, { k: 'go' }> => q.k === 'go' && q.to.floor === s.floor);
  // 곁(R 안)에 있으면서 걷지 않거나 그 학생 쪽 너머로 가려 함(곁을 스쳐 지나감) / 가려던 곳이 곁
  const past = (q: Vec2) => near.some((p) => dist(s.pos, p.pos) < R - EPS && dist(q, p.pos) < dist(q, s.pos));
  const onlyPast = !goes.some((q) => gap(q.to.pos) < R - EPS) && !(goes.length === 0 && gap(s.pos) < R - EPS);
  if (onlyPast && !goes.some((q) => past(q.to.pos))) return;
  const pts = idx.patrol.get(s.floor) ?? [];
  const fl = getFloor(inp.layout, s.floor);
  const out = pts.filter((q) => gap(q.pos) >= R);
  const mine = out.filter((q) => near.every((p) => dist(q.pos, s.pos) < dist(q.pos, p.pos)));
  const hall = mine.filter((q) => !q.dy && !roomAt(fl, q.pos));   // 복도 우선: 방(문 사슬)으로 들어가 문을 여닫으며 맴돌지 않게
  const pick = hall.length ? hall : mine.length ? mine : out;
  let to = pick[Math.floor(rand(s) * pick.length)];
  if (!to) for (const q of pts) if (!to || gap(q.pos) > gap(to.pos)) to = q;
  if (!to || (onlyPast && past(to.pos))) return;   // 스쳐 가는 것뿐인데 다른 길도 스치면 그대로(매 틱 다시 고르지 않게)
  enterPatrol(s);
  s.tasks = [go(to, false)];
}

/** 이 층에서 직접 열어 둔 문 가운데 지금 닫으러 갈 것(가까운 순). 방과 방 사이 문은 그 두 방 중 하나에 있을 때만, 먼저 닫는다(T5-142):
 *  복도에서 안쪽 문을 닫으러 가면 방금 닫은 바깥문을 다시 열게 되어 닫을 문이 끝없이 생겼다(생물실 ↔ 준비실 ↔ 화학실) */
function ownDoors(s: ChaserState, idx: LayoutIndex, fl: FloorLayout): InteractableDef[] {
  const here = roomAt(fl, s.pos)?.id, rank = (o: InteractableDef): number => (idx.inner.has(o.id) ? 0 : 1);
  return s.own.filter((id) => !s.ownStuck.includes(id)).map((id) => idx.objs.get(id))
    .filter((o): o is InteractableDef => !!o && fl.objects.includes(o) && (idx.inner.get(o.id)?.some((q) => q.room === here) ?? true))
    .sort((a, b) => rank(a) - rank(b) || dist(a.pos, s.pos) - dist(b.pos, s.pos));
}

/** 할 일이 비었을 때 다음 계획 */
function plan(s: ChaserState, layout: Layout, players: readonly ChaserPlayer[] = [], avoid?: FloorId, hold?: ChaserInput['hold']): void {
  const fl = getFloor(layout, s.floor);
  if (s.lure && s.lure.until === null) s.lure = null;   // 유인 층으로 가다 끊겼다(길 막힘·끼임)
  if (s.mode === 'SUSPECT') { enterPatrol(s); }
  if (s.mode === 'SEARCH') {
    if (s.searchLeft === null) s.searchLeft = CHASER.SEARCH_S;   // 놓친 지점에 못 갔다(길 막힘·끼임) → 이 자리에서 수색 시작
    if (s.searchLeft <= EPS) { enterPatrol(s); }
    else {
      const c = s.lastSeen?.pos ?? s.pos;
      const pts = (indexOf(layout).patrol.get(s.floor) ?? []).filter((p) => dist(p.pos, c) <= CHASER.SEARCH_RADIUS);
      const p = pts[Math.floor(rand(s) * pts.length)];
      s.tasks = p ? [go(p, false), { k: 'look', left: CHASER.SEARCH_LOOK_S }] : [{ k: 'look', left: CHASER.SEARCH_LOOK_S }];
      return;
    }
  }
  // PATROL: 직접 열어 두고 지나온 문(같은 층, 가까운 순)부터 바깥에서 닫는다 — 영구 개방 방지(GDD 4-1절)
  const idx = indexOf(layout);
  const door = ownDoors(s, idx, fl)[0];
  if (door) { s.tasks = [...closeTasks(idx, fl.id, door, roomAt(fl, s.pos)?.id), { k: 'shut', id: door.id }]; return; }
  // 기억하는 흔적이 있는 방(같은 층, 가까운 순)을 먼저 살핀다
  let room: RoomLayout | undefined, roomD = Infinity;
  for (const tr of Object.values(s.traces)) {
    if (tr.floor !== s.floor) continue;
    const r = fl.rooms.find((q) => q.id === tr.roomId);
    if (r && dist(roomCenter(r), s.pos) < roomD) { room = r; roomD = dist(roomCenter(r), s.pos); }
  }
  if (room) {
    for (const [id, tr] of Object.entries(s.traces)) if (tr.roomId === room.id) delete s.traces[id];
    s.tasks = [go({ floor: s.floor, pos: roomCenter(room) }, false), { k: 'look', left: CHASER.TRACE_INSPECT_S }, { k: 'tidy', roomId: room.id }];
    return;
  }
  // 보조 순찰자: 지금 층이 비었으면(또는 avoid 층이면) 학생이 가장 많은 층으로. main 의 층 옮기기는 floorTurn
  const hop = s.role === 'helper' && !s.lure ? busierFloor(s, players, avoid) : null;
  if (hop) {
    const far = idx.patrol.get(hop) ?? [];
    const q = far[Math.floor(rand(s) * far.length)];
    if (q) { s.tasks = [go(q, false)]; return; }
  }
  const every = idx.patrol.get(s.floor) ?? [], away = hold ? every.filter((q) => !nearHold({ hold }, q)) : every, pts = away.length ? away : every;   // 교무실 둘레는 비켜서(T5-93)
  let p = pts[Math.floor(rand(s) * pts.length)];
  for (let i = 0; i < 3 && p && dist(p.pos, s.pos) < CHASER.SAME_SPOT; i++) p = pts[Math.floor(rand(s) * pts.length)];
  s.tasks = p ? [go(p, false)] : [{ k: 'look', left: CHASER.SEARCH_LOOK_S }];
}

/** 방의 흔적을 되돌리는 작업: 안쪽 사물(불·물·전자칠판) 먼저, 문은 마지막에 바깥에서 닫는다 */
function tidyTasks(s: ChaserState, layout: Layout, objs: ReadonlyMap<string, ObjState>, roomId: string): ChaserTask[] {
  for (const [id, tr] of Object.entries(s.traces)) if (tr.roomId === roomId) delete s.traces[id];
  const fl = layout.floors.find((f) => f.objects.some((o) => o.roomId === roomId));
  if (!fl) return [];
  const list = fl.objects.filter((o) => o.roomId === roomId && OBJ[o.kind].chaserReverts && isTrace(o, stateOf(objs, o)));
  const byDist = (a: InteractableDef, b: InteractableDef) => dist(a.pos, s.pos) - dist(b.pos, s.pos);
  const inner = list.filter((o) => o.kind !== 'door').sort(byDist);
  const idx = indexOf(layout), here = roomAt(fl, s.pos)?.id, rank = (o: InteractableDef): number => (idx.inner.has(o.id) ? 0 : 1);   // 방과 방 사이 문 먼저, 복도 문은 나가면서(T5-142)
  const doors = list.filter((o) => o.kind === 'door').sort((a, b) => rank(a) - rank(b) || byDist(a, b));
  const out: ChaserTask[] = [];
  for (const o of [...inner, ...doors]) out.push(...closeTasks(idx, fl.id, o, here));
  return out;
}

/** 사물 앞(문은 닫는 쪽, 보통 방 바깥쪽)에 서서 처음 상태로 되돌리는 작업.
 *  문: 닫는 쪽 반대편(그 방 안)에 있으면 먼저 그 문 앞으로 가서 그 문으로 나간다 — 길찾기가 닫힌 다른 문으로 돌아 나가며 새로 여는 것을 막는다.
 *  방과 방 사이 문은 복도에 가까운 쪽에서 닫는다(LayoutIndex.closeSide, T3-10 ②). 다만 지금 있는 방(here)에 복도로 나갈 문이 따로 있으면 그 자리에서 닫는다(T5-142) */
function closeTasks(idx: LayoutIndex, floor: FloorId, o: InteractableDef, here?: string): ChaserTask[] {
  const at = (k: number): PathPoint => ({ floor, pos: { x: o.pos.x + o.dir.x * k, z: o.pos.z + o.dir.z * k } });
  if (o.kind !== 'door') return [go(at(CHASER.STAND_OFF), false), { k: 'revert', id: o.id, left: CHASER.REVERT_S }];
  const stay = here === undefined ? undefined : idx.inner.get(o.id)?.find((q) => q.room === here && q.free);
  if (stay) return [go(at(stay.side * CHASER.STAND_OFF), false), { k: 'revert', id: o.id, left: CHASER.REVERT_S }];
  if (idx.closeSide.get(o.id) === 1) return [go(at(CHASER.STAND_OFF), false), { k: 'revert', id: o.id, left: CHASER.REVERT_S }];
  return [go(at(CHASER.STAND_OFF), false, o.roomId), go(at(-CHASER.STAND_OFF), false), { k: 'revert', id: o.id, left: CHASER.REVERT_S }];
}

// ───────────── 이동 ─────────────

/** a→b 가 가로지르는 닫힌·잠긴 문 */
function crossedDoor(v: View, a: Vec2, b: Vec2): InteractableDef | null {
  for (const o of v.idx.spans.get(v.fl.id) ?? []) {
    if (!OBJ[o.kind].blocksSightWhen!.includes(stateOf(v.objs, o))) continue;
    const seg = panelOf(o);
    if (seg && segmentsBlock([seg], a, b)) return o;
  }
  return null;
}

type GoResult = 'done' | 'busy' | 'fail';

function doGo(s: ChaserState, task: Extract<ChaserTask, { k: 'go' }>, layout: Layout, objs: ReadonlyMap<string, ObjState>, budget: number): GoResult {
  if (!task.path) {
    const p = findPath(layout, { floor: s.floor, pos: s.pos, dy: s.lvl }, task.to);
    if (!p) return 'fail';
    task.path = detour(layout, p).slice(1).map((q) => ({ floor: q.floor, pos: { ...q.pos }, ...(q.dy !== undefined ? { dy: q.dy } : {}) }));
  }
  let v: View | null = null;
  while (budget > EPS && task.path.length) {
    const wp = task.path[0]!;
    const d = dist(s.pos, wp.pos);
    const step = Math.min(budget, d);
    const nxt = d < EPS ? { ...wp.pos } : { x: s.pos.x + ((wp.pos.x - s.pos.x) / d) * step, z: s.pos.z + ((wp.pos.z - s.pos.z) / d) * step };
    if (wp.floor === s.floor && step > EPS) {
      if (!v || v.fl.id !== s.floor) v = makeView(layout, s.floor, objs);
      if (segmentsBlock(v.fl.walls, s.pos, nxt)) return 'fail';          // 벽을 뚫는 경로는 버린다(끼임 방지)
      const door = crossedDoor(v, s.pos, nxt);
      if (door) {
        if (stateOf(objs, door) === 'locked') return 'fail';
        s.door = { id: door.id, left: CHASER.DOOR_OPEN_S };
        s.yaw = Math.atan2(door.pos.z - s.pos.z, door.pos.x - s.pos.x);
        return 'busy';
      }
    }
    if (step > EPS) s.yaw = Math.atan2(nxt.z - s.pos.z, nxt.x - s.pos.x);
    s.pos = nxt; budget -= step;
    if (step < d - EPS) {
      // 계단 구역 경계를 넘었다 → 클라와 같은 자리에서 층 라벨을 바꾸고(높이는 새 층 기준으로), 계단실 안 발 높이를 따라간다(T5-31)
      if (wp.floor !== s.floor && stairRelabel(layout, s.floor, s.pos, wp)) {
        s.lvl += getFloor(layout, s.floor).y - getFloor(layout, wp.floor).y;
        s.floor = wp.floor;
      }
      const l = pointLevel(layout, s.floor, s.pos, s.lvl);
      if (!Number.isNaN(l)) s.lvl = l;
    }
    if (step >= d - EPS) {
      s.pos = { ...wp.pos }; s.floor = wp.floor; task.path.shift();
      const l = wp.dy ?? pointLevel(layout, wp.floor, wp.pos, s.lvl);   // 높이를 모르는 점(겹친 층참)은 직전 높이를 그대로
      if (!Number.isNaN(l)) s.lvl = l;
    }
  }
  return task.path.length ? 'busy' : 'done';
}

function runTasks(s: ChaserState, inp: ChaserInput, objs: ReadonlyMap<string, ObjState>, ev: ChaserEvent[]): void {
  const dt = inp.dt;
  if (s.door) {
    s.door.left -= dt;
    if (s.door.left <= EPS) {
      const def = indexOf(inp.layout).objs.get(s.door.id);
      if (def && stateOf(objs, def) === 'closed') { ev.push({ t: 'obj', id: def.id, state: 'open' }); s.own.push(def.id); }
      s.door = null;
    }
    return;
  }
  for (let guard = 0; guard < 8 && s.tasks.length; guard++) {
    const task = s.tasks[0]!;
    switch (task.k) {
      case 'arm': {
        const up = followStairs(s, inp);
        if (up) { s.lastSeen = up; s.tasks.splice(0, 1, go(up, true), { k: 'arm' }); continue; }
        s.searchLeft = CHASER.SEARCH_S; s.tasks.shift();
        // 수색 중 한 곳 열어 보기(T3-69 ②): 놓친 지점에서 SEARCH_OPEN_R 안 가장 가까운 은신처 한 곳, 수색 걸음으로
        const from = s.lastSeen && s.lastSeen.floor === s.floor ? s.lastSeen.pos : s.pos;
        const id = searchSpot(inp.layout, s.floor, from, s.tune.SEARCH_OPEN_R, objs);
        const def = id ? indexOf(inp.layout).objs.get(id) : undefined;
        if (def) { s.open = { id: NO_TARGET, spot: def.id, why: 'search', f: s.floor, left: null }; s.tasks = [go(standPoint(def, s.floor), false)]; }
        continue;
      }
      case 'arrive': if (s.lure) { if (s.away?.floor === s.floor) s.lure = null; else s.lure.until = s.t + CHASER.FLOOR_STAY_S; } s.floorSince = s.t; s.tasks.shift(); continue;
      case 'shut': s.tasks.shift(); continue;
      case 'tidy': s.tasks.splice(0, 1, ...tidyTasks(s, inp.layout, objs, task.roomId)); continue;
      case 'quit': quitVisit(s, inp, objs, task.roomId); continue;
      case 'look':
        s.yaw = wrap(s.yaw + CHASER.LOOK_SPIN * dt);
        task.left -= dt;
        if (task.left <= EPS) s.tasks.shift();
        return;
      case 'gaze': {
        const d = wrap(Math.atan2(task.at.z - s.pos.z, task.at.x - s.pos.x) - s.yaw), turn = CHASER.LOOK_SPIN * 2 * dt;
        s.yaw = wrap(s.yaw + Math.max(-turn, Math.min(turn, d)));
        task.left -= dt;
        if (task.left <= EPS) s.tasks.shift();
        return;
      }
      case 'peek': {
        const n = (id: string) => inp.players.filter((p) => p.state === 'hidden' && p.hide === id).length;
        const to = [...task.spots].sort((a, b) => n(b.id) - n(a.id))[0];
        s.tasks.splice(0, 1, ...(to && n(to.id) ? [go(to.at, false), { k: 'gaze', at: to.face, left: task.left } as const] : []));
        continue;
      }
      case 'revert': {
        task.left -= dt;
        if (task.left > EPS) return;
        s.tasks.shift();
        const def = indexOf(inp.layout).objs.get(task.id);
        if (def && stateOf(objs, def) !== def.state) ev.push({ t: 'obj', id: def.id, state: def.state });
        s.own = s.own.filter((id) => id !== task.id);
        delete s.traces[task.id];      // 닫으러 나오는 길에 그 문이 다시 눈에 띄어, 닫자마자 같은 방을 한 번 더 살피러 들어갔다(T5-121)
        return;
      }
      case 'go': {
        if (task.ifIn !== undefined && roomAt(getFloor(inp.layout, s.floor), s.pos)?.id !== task.ifIn) { s.tasks.shift(); continue; }
        const speed = task.fast ? s.tune.CHASE : CHASER.WALK * (inp.speedMul ?? 1);
        const r = doGo(s, task, inp.layout, objs, speed * dt);
        if (r === 'fail') {
          const shut = s.tasks.find((q): q is Extract<ChaserTask, { k: 'shut' }> => q.k === 'shut');
          if (shut) s.ownStuck.push(shut.id);
          s.tasks = [];
        }
        else if (r === 'done') s.tasks.shift();
        return;
      }
    }
  }
}

// ───────────── 한 틱 ─────────────

/** 이번 틱 obj 이벤트를 덮어쓴 사물 상태 */
function withEvents(objs: ReadonlyMap<string, ObjState>, ev: readonly ChaserEvent[]): ReadonlyMap<string, ObjState> {
  if (!ev.some((e) => e.t === 'obj')) return objs;
  const m = new Map(objs);
  for (const e of ev) if (e.t === 'obj') m.set(e.id, e.state);
  return m;
}

/** 이만큼 머물렀거나 떠나기로 한 층만 '다녀간 층'(lastOn)으로 친다. 여러 층을 건너는 동안 계단실만 지난 층은 안 간 시간이 그대로 남는다(T3-10 ③) */
const VISIT_S = 10;

export function stepChaser(prev: ChaserState, inp: ChaserInput): ChaserStep {
  const r = stepInner(prev, inp);
  const s = r.state;
  if (s.floor !== prev.floor) {   // 층을 옮겼다 → 머무는 시간을 새로 센다
    if (prev.leaving === prev.floor || s.t - prev.floorSince >= VISIT_S - EPS) s.lastOn[prev.floor] = s.t;
    s.floorSince = s.t; s.leaving = null; s.leaveN = 0; s.arrived = true; s.dingStay = false;
  }
  if (s.mode !== 'CHASE' && !s.spot) { s.swN = 0; s.sw = null; }   // 추격이 끝났다(수색·순찰·확인) → 표적 바꾸기 횟수를 새로(T5-42). 들킨 순간 멈칫 중은 같은 추격
  return r;
}

/** structuredClone 대신(틱마다 세계 수만큼, T3-10 ⑤): 상태는 평범한 객체·배열·숫자뿐이다 */
function cloneState(p: ChaserState): ChaserState {
  const pp = (q: PathPoint): PathPoint => (q.dy !== undefined ? { floor: q.floor, pos: { ...q.pos }, dy: q.dy } : { floor: q.floor, pos: { ...q.pos } });
  const traces: ChaserState['traces'] = {};
  for (const [k, v] of Object.entries(p.traces)) traces[k] = { ...v };
  return {
    ...p, pos: { ...p.pos },
    tasks: p.tasks.map((t): ChaserTask => (t.k === 'go' ? { ...t, to: pp(t.to), path: t.path ? t.path.map(pp) : null } : { ...t })),
    door: p.door ? { ...p.door } : null, lastSeen: p.lastSeen ? pp(p.lastSeen) : null, lure: p.lure ? { ...p.lure } : null, away: p.away ? { ...p.away } : null,
    lastOn: { ...p.lastOn }, suspectAt: p.suspectAt ? pp(p.suspectAt) : null, traces, ignore: { ...p.ignore }, own: [...p.own], ownStuck: [...p.ownStuck],
    spot: p.spot ? { ...p.spot } : null, seenAt: { ...p.seenAt }, open: p.open ? { ...p.open } : null, sw: p.sw ? { ...p.sw } : null,
  };
}

function stepInner(prev: ChaserState, inp: ChaserInput): ChaserStep {
  const s = cloneState(prev);
  const ev: ChaserEvent[] = [];
  const dt = Math.max(0, inp.dt);
  const objs = inp.objs ?? EMPTY;
  const idx = indexOf(inp.layout);
  s.t += dt;
  for (const [k, until] of Object.entries(s.ignore)) if (until <= s.t) delete s.ignore[Number(k)];
  for (const [k, tr] of Object.entries(s.traces)) if (tr.until <= s.t) delete s.traces[k];
  if (s.lure && s.lure.until !== null && s.lure.until <= s.t) s.lure = null;
  if (s.away && s.away.until <= s.t) s.away = null;
  const stillOpen = (id: string) => { const d = idx.objs.get(id); return !!d && stateOf(objs, d) !== d.state; };
  s.own = s.own.filter(stillOpen);
  s.ownStuck = s.ownStuck.filter((id) => s.own.includes(id));

  // 방송은 잡은 뒤 멈춤 중에도 받아 두고(멈춤이 끝나면 간다), 낮·보조 순찰자는 듣지 않는다
  if (inp.broadcast !== undefined && s.mode !== 'DAY' && s.role === 'main') startLure(s, inp.layout, inp.broadcast, ev);

  if (s.mode !== 'DAY' && s.role === 'main' && s.pauseS <= EPS) stepRush(s, inp, ev);

  // 0) 잡은 뒤 멈춤: CATCH_PAUSE_S 동안 그 자리에 서 있는다(옆 학생 시야·소리로 덮어쓰지 않음)
  if (s.pauseS > EPS) {
    s.pauseS -= dt;
    if (s.pauseS > EPS) { s.stuckS = 0; return { state: s, events: ev }; }
    s.pauseS = 0;
  }

  if (s.mode === 'DAY') { stepDay(s, inp, objs, ev); return { state: s, events: ev }; }
  if (s.role === 'helper') { stepHelper(s, inp, objs, ev); return { state: s, events: ev }; }

  if (s.mode === 'SEARCH' && s.searchLeft !== null) {
    s.searchLeft -= dt;
    if (s.searchLeft <= EPS && !s.open) enterPatrol(s);   // 열던 은신처는 수색 시간이 끝나도 끝까지(T3-69 ②)
  }

  const v = makeView(inp.layout, s.floor, objs);
  const startPos = { ...s.pos };

  // 0.3) 보이는 학생(free)과 마지막으로 보인 시각(T3-69). 이번 틱에 숨은 학생(hid)은 숨기 직전 모습(free)으로 본다
  const hid = new Set(inp.hid ?? []);
  const vis: ChaserPlayer[] = [];
  for (const p of inp.players) {
    if (!targetable(s, p)) continue;
    const justHid = p.state === 'hidden' && hid.has(p.id);
    if (!sees(s, justHid ? { ...p, state: 'free' } : p, v)) continue;
    s.seenAt[p.id] = s.t;
    if (!justHid) vis.push(p);
  }
  for (const [k, at] of Object.entries(s.seenAt)) if (s.t - at > SEEN_KEEP_S) delete s.seenAt[Number(k)];
  // 0.4) 숨는 걸 봤으면 그 은신처로(①)
  noticeHides(s, inp, idx, dt, ev);

  // 0.5) 들킨 순간 멈칫(T3-29): 본 학생 쪽을 보며 서 있다(듣기·층 옮기기·계획·문 열기 멈춤, 방송은 받아 둔다).
  //      끝나면 그 학생을 쫓는 CHASE 로 넘겨 아래 1)이 판정한다 — 그새 사라졌으면 마지막 본 곳으로 수색(lost)
  if (s.spot) {
    const p = inp.players.find((q) => q.id === s.spot!.id);
    if (p && vis.includes(p)) { s.lastSeen = seenPoint(inp.layout, p); faceTo(s, p); }
    s.spot.left -= dt;
    if (s.spot.left > EPS) { s.stuckS = 0; return { state: s, events: ev }; }
    s.mode = 'CHASE'; s.target = s.spot.id; s.spot = null; s.lure = null; s.searchLeft = null; s.suspectAt = null;
  }

  // 0.6) 은신처 열기 진행(T3-69). 본 은신처(①)로 가거나 여는 동안은 그 학생만 본다
  let opening = stepOpen(s, inp, idx, dt, ev);
  if (s.pauseS > EPS) { s.stuckS = 0; return { state: s, events: ev }; }   // 은신처에서 데려갔다 → 평소 잡힘처럼 이번 틱은 그대로 선다

  // 0.7) 표적 바꾸기(T5-42, GDD 5절): 코앞을 가로막은 학생을 '새로 들킨 것'처럼 쫓는다 — chaseStart, 연속 추격 한도 새로, 쉬움 멈칫.
  //      본 은신처로 가던 중이면 그 은신처는 잊는다(방송과 같다)
  const sw = switchPick(s, inp, vis, dt);
  if (sw) {
    dropOpen(s, ev); opening = false;
    ev.push({ t: 'say', key: 'chaseStart' });
    s.target = sw.id; s.chaseS = 0; s.lastSeen = seenPoint(inp.layout, sw);
    if (s.tune.SPOT_PAUSE_S > EPS) {
      s.mode = 'SUSPECT'; s.tasks = []; s.spot = { id: sw.id, left: s.tune.SPOT_PAUSE_S };
      faceTo(s, sw); s.stuckS = 0;
      return { state: s, events: ev };
    }
  }

  // 1) 시야: 쫓던 대상이 보이면 계속, 아니면 보이는 가장 가까운 대상
  let seen: ChaserPlayer | null = null;
  if (!opening && s.mode === 'CHASE' && s.target !== null) seen = vis.find((p) => p.id === s.target) ?? null;
  if (!opening && !seen) {
    let bestD = Infinity;
    for (const p of vis) {
      if (s.leaving === s.floor && p.floor === s.floor && !meets(s, p)) continue;   // 떠나는 층의 먼 학생은 두고 간다. 눈앞에서 마주친 학생(T5-90)과 계단실에서 가는 층 쪽(층 라벨이 다른) 학생(T5-31)은 본다
      const d = dist(s.pos, p.pos);
      if (d < bestD) { seen = p; bestD = d; }
    }
  }

  if (opening) { /* 본 은신처로 가는 중·여는 중 */ }
  else if (seen) {
    if (s.leaving === s.floor && seen.floor === s.floor) {   // 떠나는 길에 마주쳤다: 이 추격에 +EXTRA 만큼 시간을 주고, 끝나면 floorTurn 이 바로 다시 떠난다
      s.leaving = null; s.leaveN++; s.floorSince = Math.max(s.floorSince, s.t - CHASER.FLOOR_STAY_S);
    }
    dropOpen(s, ev);   // 수색 중 열던 곳은 그만두고 눈앞 학생을 쫓는다
    if (s.mode !== 'CHASE') ev.push({ t: 'say', key: 'chaseStart' });
    if (seen.id !== s.target) s.chaseS = 0;
    // 처음 보고 추격으로 넘어갈 때만 멈칫. 놓친 대상을 수색 중 다시 본 것(SEARCH·같은 대상)은 이미 들킨 것이라 바로 쫓는다 —
    // 모퉁이에서 시야가 끊겼다 이어질 때마다 멈추면 들락날락으로 끝없이 묶어 둘 수 있다
    if (s.mode !== 'CHASE' && s.tune.SPOT_PAUSE_S > EPS && !(s.mode === 'SEARCH' && s.target === seen.id)) {
      s.mode = 'SUSPECT'; s.target = seen.id; s.searchLeft = null; s.suspectAt = null; s.lure = null; s.tasks = [];
      s.lastSeen = seenPoint(inp.layout, seen);
      s.spot = { id: seen.id, left: s.tune.SPOT_PAUSE_S };
      faceTo(s, seen); s.stuckS = 0;
      return { state: s, events: ev };
    }
    s.mode = 'CHASE'; s.target = seen.id; s.searchLeft = null; s.suspectAt = null; s.lure = null;
    s.lastSeen = seenPoint(inp.layout, seen);
    s.chaseS += dt;
    if (s.chaseS >= s.tune.MAX_CHASE_SAME_S - EPS) {            // 공정성: 같은 대상 20초 → 포기
      s.ignore[seen.id] = s.t + CHASER.GIVE_UP_IGNORE_S;
      enterPatrol(s);
    } else {
      s.tasks = [go(s.lastSeen, true)];
    }
  } else if (s.mode === 'CHASE') {                                // 놓쳤다 → 놓친 지점으로 달려가 수색
    ev.push({ t: 'say', key: 'lost' });
    s.mode = 'SEARCH'; s.searchLeft = null; s.lostAt = s.t;
    s.tasks = s.lastSeen ? [go(s.lastSeen, true), { k: 'arm' }] : [{ k: 'arm' }];
  }

  // 2) 청각: 추격 중이 아니면 들린 곳(가장 가까운 소리)을 확인하러 간다. 없으면 보조 순찰자가 부른 곳.
  //    방송으로 불려 가는 중에는 듣지 않는다
  //    다른 층으로 옮겨 가는 중(hop)에도 듣지 않는다 — 떠나는 층의 소리에 붙잡혀 제자리걸음하지 않게
  //    은신처를 열러 가거나 여는 중(T3-69)에도 듣지 않는다
  if (s.mode !== 'CHASE' && !s.open && !(s.lure && s.lure.until === null) && !s.tasks.some((q) => q.k === 'go' && q.hop)) {
    const n = heard(s, inp) ?? nearestCall(s, inp);
    const same = n && s.mode === 'SUSPECT' && s.suspectAt && dist(s.suspectAt.pos, n.pos) <= CHASER.SAME_SPOT;
    if (n && !same) {
      if (s.mode !== 'SUSPECT') ev.push({ t: 'say', key: 'suspect' });
      s.mode = 'SUSPECT'; s.suspectAt = n; s.searchLeft = null;
      const r = n.floor === s.floor ? roomAt(v.fl, n.pos) : undefined;
      s.tasks = [go(n, false), { k: 'look', left: CHASER.SUSPECT_LOOK_S }, ...(r ? [{ k: 'tidy', roomId: r.id } as const] : [])];
    }
    noticeTraces(s, v);
    // 들린 엘리베이터 '딩'(그 층 반경 안)은 이 층에 머무는 시간을 새로 센다 — 한 방문에 한 번만(GDD 5절, Q-9). 추격 중(CHASE)에는 이 블록을 지나지 않는다
    if (!s.dingStay && heardDing(s, inp)) { s.floorSince = s.t; s.dingStay = true; }
  }

  // 3) 층 옮기기 → 계획·실행. 은신처 앞에 다다르면(걷기 끝) 열기 시작
  checkOpen(s, ev);
  floorTurn(s, inp);
  if (!s.door && s.tasks.length === 0 && !s.open) plan(s, inp.layout, inp.players, undefined, inp.hold);
  leaveGrace(s, inp, idx);   // 풀려난 직후 무적 학생 곁에서 기다리지 않는다(T5-56)
  runTasks(s, inp, objs, ev);
  if (s.open && s.open.left === null && !s.door && s.tasks.length === 0) startOpen(s, idx, ev);

  // 4) 잡기: 1.2m 안 + 벽·창·닫힌 문·키 큰 가구에 가리지 않음(이번 틱 이동·문 열기 반영, 창 엿보기 없음)
  if (s.mode === 'CHASE' && s.target !== null) {
    const p = inp.players.find((q) => q.id === s.target);
    if (p && p.state === 'free' && targetable(s, p) && dist(s.pos, p.pos) <= s.tune.CATCH_DIST && sameSpace(inp.layout, me(s), p, CATCH_DY)
      && !segmentsBlock(makeView(inp.layout, s.floor, withEvents(objs, ev)).walls, s.pos, p.pos)
      && !furnitureBlocksSight(inp.layout, s.floor, s.pos, p.pos)) {
      ev.push(p.spare ? { t: 'caught', id: p.id, spare: true } : { t: 'caught', id: p.id }, { t: 'say', key: 'caught' });
      enterPatrol(s);
      s.door = null; s.stuckS = 0;
      s.yaw = Math.atan2(p.pos.z - s.pos.z, p.pos.x - s.pos.x);
      s.pauseS = catchPause(p);
    }
  }

  // 5) 끼임 방지
  checkOpen(s, ev);
  unstick(s, startPos, dt);
  return { state: s, events: ev };
}

/** 보조 순찰자: 보이는 학생이 있으면 HELPER_CALL_GAP_S 에 한 번 그쪽을 보고 HELPER_CALL_S 멈춰 교무부장님을 부른다(call).
 *  쫓지도 잡지도 듣지도 흔적을 보지도 않는다. 순찰은 avoid(교무부장님 층)를 비워 둔 채 학생이 있는 층으로 */
function stepHelper(s: ChaserState, inp: ChaserInput, objs: ReadonlyMap<string, ObjState>, ev: ChaserEvent[]): void {
  if (s.t - s.sayAt >= CHASER.HELPER_CALL_GAP_S - EPS) {
    const v = makeView(inp.layout, s.floor, objs);
    let seen: ChaserPlayer | null = null, bestD = Infinity;
    for (const p of inp.players) {
      if (!targetable(s, p) || !sees(s, p, v)) continue;
      const d = dist(s.pos, p.pos);
      if (d < bestD) { seen = p; bestD = d; }
    }
    if (seen) {
      ev.push({ t: 'call', at: { floor: seen.floor, pos: { ...seen.pos } }, id: seen.id });
      s.sayAt = s.t; s.pauseS = CHASER.HELPER_CALL_S; s.stuckS = 0;
      s.yaw = Math.atan2(seen.pos.z - s.pos.z, seen.pos.x - s.pos.x);
      return;
    }
  }
  const startPos = { ...s.pos };
  if (!s.door && s.tasks.length === 0) plan(s, inp.layout, inp.players, inp.avoid);
  runTasks(s, inp, objs, ev);
  unstick(s, startPos, inp.dt);
}

/** 걷기 작업 중인데 STUCK_S 동안 제자리면 계획을 버린다 */
function unstick(s: ChaserState, startPos: Vec2, dt: number): void {
  const walking = !s.door && s.tasks[0]?.k === 'go';
  s.stuckS = walking && dist(startPos, s.pos) < EPS ? s.stuckS + dt : 0;
  if (s.stuckS > CHASER.STUCK_S) { s.tasks = []; s.stuckS = 0; }
}

/** 낮(DAY): 인사 받기 → 달리는 학생 꾸중(LINE_GAP_S 에 한 번) → 그 층 순찰. 시야·청각·흔적·잡기 없음 */
function stepDay(s: ChaserState, inp: ChaserInput, objs: ReadonlyMap<string, ObjState>, ev: ChaserEvent[]): void {
  for (const id of inp.greet ?? []) {
    const p = inp.players.find((q) => q.id === id);
    if (!p || p.floor !== s.floor || p.state !== 'free' || dist(p.pos, s.pos) > CHASER.GREET_DIST) continue;
    s.yaw = Math.atan2(p.pos.z - s.pos.z, p.pos.x - s.pos.x);
    s.pauseS = CHASER.DAY_BOW_S; s.stuckS = 0;
    ev.push({ t: 'daySay', key: 'dayBow', to: p.id });
    return;
  }
  if (s.t - s.sayAt >= CHASER.LINE_GAP_S - EPS) {
    let walls: Segment[] | null = null, best: ChaserPlayer | null = null, bestD = Infinity;
    for (const p of inp.players) {
      if (!p.run || p.state !== 'free' || p.floor !== s.floor) continue;
      const d = dist(p.pos, s.pos);
      if (d > CHASER.DAY_SCOLD_DIST || d >= bestD) continue;
      walls ??= makeView(inp.layout, s.floor, objs).walls;
      if (!segmentsBlock(walls, s.pos, p.pos)) { best = p; bestD = d; }
    }
    if (best) { ev.push({ t: 'daySay', key: 'dayRun', to: best.id }); s.sayAt = s.t; }
  }
  // 순찰 혼잣말(dayHum): 같은 층 SIGHT 안에 학생이 있을 때 HUM_GAP_S + 0~HUM_JITTER_S 에 한 번(밤 patrolHum 과 같은 간격)
  if (s.t >= s.humAt - EPS && inp.players.some((p) => p.floor === s.floor && p.state === 'free' && dist(p.pos, s.pos) <= s.tune.SIGHT)) {
    ev.push({ t: 'daySay', key: 'dayHum', to: NO_TARGET });
    s.humAt = s.t + CHASER.HUM_GAP_S + rand(s) * CHASER.HUM_JITTER_S;
  }
  const startPos = { ...s.pos };
  if (!s.door && s.tasks.length === 0) plan(s, inp.layout, inp.players);
  runTasks(s, inp, objs, ev);
  unstick(s, startPos, inp.dt);
}
