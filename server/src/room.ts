// 방 하나 = 건물 하나(GDD 3절). 방 상태·게임 루프(10Hz). ARCHITECTURE 5절, CONTRACTS 3절.
// 틱 순서: (입력은 메시지가 올 때 바로 반영) → 사물 시간 경과 → 구출 진행 → 추격자·잡힘(T2-3) → 타이머 → snap/team/hint/board 방송.
// 판 단계(T3-20, P-26): lobby(2D 대기 화면 — 조 카드만, 위치·snap·교무부장님 없음) → intro(낮 한 컷 RULES.INTRO_S: 입력 무시, 교무부장님 교무실에 정지,
//  타이머 정지, 일시정지 거부) → playing(밤) ⇄ paused → ended. 추격자는 세계(0 = 공용, separate 모드는 조 번호)마다 하나, 시작 때 대기 방(교무실)에 놓인다.
// 시계(now, ms)는 바깥에서 넣는다 — 테스트가 가짜 시계로 돌린다.
import { CHASER, DIFFICULTIES, DIFFICULTY, DIFFICULTY_DEFAULT, NET, PLAYER, RULES, SCORE, STARS, STORY, STYLE, WORLD, seatNo, type Difficulty } from '@sehwa/shared/constants';
import type { NoiseKind } from '@sehwa/shared/interactables';
import { sightWalls } from '@sehwa/shared/interactables';
import { FLOOR_INDEX, annexEdge, classroomSeats, floorExtent, getRoom, hallTour, hideCapacity, holdSeats, roomCenter, stairZone, type HallTour, type PathPoint } from '@sehwa/shared/layout';
import {
  CLOSE, NO_TARGET, POSTURE_CODE, STATE_CODE, STYLE_MASK, TEACHER_ID,
  type C2S, type ChaserSayKey, type ChaserTuple, type OverviewChaser, type PState, type Phase, type PlayerInfo, type PoseTuple, type RoomMode, type S2C, type Spot, type TeamRoom, type TeamStatus, type WatchTarget,
} from '@sehwa/shared/protocol';
import type { FloorId, ObjState, PuzzleDef, RoomLayout, Segment, Vec2 } from '@sehwa/shared/types';
import { memoSkeleton } from '@sehwa/shared/memo';
import { chaserCode, createChaser, hurryVisit, pickChaserLine, stepChaser, type ChaserPlayer, type ChaserState } from './chaser';
import { BUILDING, FLOORS, LAYOUT, LINES, OBJECTS, PUZZLES, QUIZ, SPECIALS, START_ROOMS } from './data';
import { LIST, canAnswer, oneMore } from '@sehwa/shared/story';
import { applySolve, holdsClue, clueRoomId, escapeScore, exitVerdict, failNoise, freshProg, judge, keyCount, openVerdict, pickQuiz, pickVariant, puzzleRooms, puzzleScore, syncStep, expiredSyncWaits, type SyncState, type SyncWait, type TeamProg } from './puzzles';
import { Tells, type TellHost, type VisitNow } from './tell';
import { SRV } from './tuning';
import { autoAssign, canReach, canThrow, checkMove, checkTeacherMove, checkTeam, cleanTeamName, freshMove, inRoom, type MoveState } from './validate';
import { startClue } from './variant';
import { trackLevel } from './stairs';
import { canSpare, lobbyStyle, mirrorStyle, officeWipeMs, sparedStyle, spotLineIndex, styleCount, styleScore, wipeDone, wipedStyle, wipePosture } from './style';
import { createWorld, diffs, interact, resetWorld, setState, stepWorld, type ObjWorld } from './world';

export type { Phase };

/** 연결 하나. ws 를 감싼 것(테스트는 가짜). close 의 code 는 protocol CLOSE(일부러 끊음 → 클라가 재접속하지 않음) */
export interface Conn {
  send(data: string): void; close(code?: number): void; buffered?(): number;
  /** ws ping(하트비트). 없으면 하트비트를 하지 않는다(테스트 가짜 연결) */
  ping?(): void;
  /** 닫기 핸드셰이크 없이 바로 끊기(반쪽 끊김·막힌 연결) */
  terminate?(): void;
  /** 연결한 쪽 IP(교사 PIN 시도 제한, validate clientIp) */
  readonly ip?: string;
}
/** 연결의 서버 쪽 기록. pid: null = hello 전, 0 = 교사, 1~ = 플레이어. dead = 끊기로 한 연결(다음 Hub 틱이 정리) */
export interface Session { conn: Conn; room: Room | null; pid: number | null; dead?: boolean }

export interface Player {
  id: number; name: string; team: number; state: PState; style: number; token: string;
  sess: Session | null;
  f: FloorId; x: number; z: number; yaw: number; run: boolean; crouch: boolean;
  lvl: number;                                           // 그 층 바닥에서 잰 발 높이(계단실 위·아래 층참을 가른다, T5-31). pose 마다 trackLevel
  move: MoveState; correctedAt: number;
  chalk: string | null;                                  // 들고 있는 분필 사물 id(재접속 때 loot 로 다시 알린다)
  desk: number | null;                                   // 시작 교실 좌석 번호(조 안 순번, classroomSeats index, T3-20). 밤 중 첫 입장·밤에 조를 옮긴 사람은 null(문 앞)
  eatingUntil: number; eatAt: { f: FloorId; x: number; z: number };   // 간식 먹는 동안(PLAYER.EAT_S) 그 자리에 묶인다
  /** 서버가 정한 위치(place). 이 근처 pose 가 올 때까지 옛 pose 는 버린다(T2-5a ④) */
  anchor: Spot | null;
  asleepSince: number; wasState: PState; movedAsleep: boolean;
  caught: { line: string; releaseAt: number } | null;   // 잡혀 있는 동안. 재접속 때 caught 를 다시 보낸다
  graceUntil: number;                                    // 풀려난 뒤 무적 끝 시각(RESCUE_GRACE_S)
  hideSpot: string | null;                               // 숨은 은신처 사물 id
  hideTravel: number;                                    // 숨은 뒤 움직인 거리 합(SRV.HIDE_TRAVEL)
  hideAt: number;                                        // 지금 은신처에 들어간 서버 시각(ms) — 수색 열기의 '가장 늦게 들어온 학생'(T3-69)
  rescue: { target: number; since: number } | null;      // 구출 중(C rescue hold=true)
  tryAt: number;                                         // 마지막 puzzleTry 서버 시각(SRV.PUZZLE_TRY_MS). 퍼즐 보상 아이템은 조 공동(Room.prog, T4-0 ⑧)
  seat: number | null;                                   // 잡혀 앉은 대기석 번호(HOLD_SEATS index). 자리가 모자라면 null(holdSpot)
  hint: string; hintAt: number;                          // 마지막으로 보낸 chaserHint(층|near, '' = 아직)와 그 시각
  soloAt: number;                                        // 혼자인 층의 snap 을 마지막으로 보낸 틱(아니면 -Infinity)
  wipeSince: number | null;                              // 잡혀서 저절로 지우기 시작한 서버 시각(T5-34, officeWipeMs 동안). 지울 게 없으면 null
  spare: { since: number; until: number } | null;        // 틴트 봐주기로 그 자리에서 닦는 중(T5-34): until 에 틴트를 끈다. 그동안 이동·조작 불가, 무적
  spares: number;                                        // 이번 판에 쓴 봐주기 수(STYLE.SPARE_MAX 까지)
  flash: boolean;                                        // 손전등을 켜 두었는가(C flash, T5-89). 조가 손전등을 얻기 전에는 뜻이 없다
  load: number | null;                                   // 화면 준비 정도 0~100(C load, T5-85). null = 알린 적 없음(옛 클라·봇·다시 붙은 연결) — 시작 때 기다리지 않는다
  look: number | null;                                   // 대기실의 거울 앞에서 고른 모습(C look, T5-118). null = 고르지 않음
  device: string;                                        // 학생 기기의 무작위 표시(hello.device, T5-117). '' = 옛 화면
  mirror: { style: number; at: number } | null;          // 거울에서 다시 하는 중: at(서버 시각)에 style 로 바뀐다(T4-7, STYLE.MIRROR_S)
  round: string;                                         // 자유롭게 하는 수업의 판 번호(T5-143, welcome.room). 대기실에서 시작해 끝날 때까지 같고 대기실로 돌아오면 바뀐다. 그 밖의 수업은 '' = 방 코드
}

/** 자유롭게 하는 수업에서 방 하나의 판(T5-143)이 대기실(hall.ts)에 알리는 것. 옛 방식의 판에는 없다 */
export interface GameHost {
  /** 풀었다(퍼즐 id) · 'answer' = 현관에서 대답했다 */
  solved(room: Room, id: string, now: number): void;
  ended(room: Room, now: number): void;
  /** 명단·진행이 바뀌었다(교사 화면과 앞 화면) */
  changed(): void;
  /** 판 안의 학생이 보낸 go·back·found */
  asked(p: Player, m: Extract<C2S, { t: 'go' | 'back' | 'found' }>, now: number): void;
  found(team: number): TeamRoom['found'];
}

/** 관전(T3-16 교사, T4-10 탈출한 학생): 따라가는 대상과 지금 그 대상의 세계·층(틱마다 갱신). by = 보는 쪽(교사 TEACHER_ID, 학생은 플레이어 id) */
export interface Watch { target: WatchTarget; wk: number; f: FloorId; by: number }

/** 이 틱에 난 소리. T2-3 추격자 청각 입력(ChaserNoise)으로 넘긴다. */
export interface RoomNoise { world: number; floor: FloorId; pos: Vec2; kind: NoiseKind; by?: number }

/** 두 별명이 같은 사람인가(T5-9). cleanName 을 거친 값끼리 — 공백은 이미 빠졌고, 정규형(NFC)·대소문자만 맞춘다 */
export const sameName = (a: string, b: string) => a.normalize('NFC').toLowerCase() === b.normalize('NFC').toLowerCase();

const r2 = (v: number) => Math.round(v * 100) / 100;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const TEAM_EVERY = Math.max(1, Math.round(NET.TICK_HZ / NET.TEAM_HZ));
const CHASER_LINES = (LINES.chaser ?? {}) as Partial<Record<string, string[]>>;
const BROADCAST_LINES = (Array.isArray(LINES.broadcast) ? LINES.broadcast : []) as string[];
/** 방송실(puzzles.json specials kind 'broadcast'). 없으면 방송은 언제나 거부 */
const BROADCAST = SPECIALS.find((q) => q.kind === 'broadcast');
const BROADCAST_ROOM = BROADCAST ? getRoom(LAYOUT, BROADCAST.roomId) : undefined;
const floorName = (f: FloorId) => BUILDING.floors.find((q) => q.id === f)?.name ?? f;
/** 현관(puzzles.json specials kind 'exit'). 없으면 탈출은 언제나 거부 */
const EXIT = SPECIALS.find((q) => q.kind === 'exit');
const EXIT_ROOM = EXIT ? getRoom(LAYOUT, EXIT.roomId) : undefined;
/** 할 일 메모 뼈대(T4-0 ⑥): 학생 welcome.memo 로 늘 보낸다. 판 내내 같은 값, 정답·단서 없음 */
const MEMO = memoSkeleton(PUZZLES);
/** 대기 방의 code 퍼즐(교무실 열쇠함) — 그 조 변형의 clue 가 잡힌 본인 caught.clue(대기석 달력, T4-0 ③) */
const HOLD_PUZZLE: PuzzleDef | undefined = PUZZLES.find((q) => q.kind === 'code' && q.roomId === BUILDING.holdRoomId);
/** announce escape 글자(최소형, T4-1a). 연출 글자는 T4-3 이 lines.json 에 두면 그쪽으로 옮긴다 */
const ESCAPE_TEXT = '{team}가 중앙현관을 열었다!';
/** 방 하나 = 조 하나(T5-105). name '' = 'N조', head = 방장 id(0 = 없음), keep = 교사가 열어 비어도 남는 방, low = 밤 동안 가장 낮았던 난이도 */
export interface TeamInfo { name: string; level: Difficulty; head: number; keep: boolean; low: Difficulty | null }
const lower = (a: Difficulty, b: Difficulty): Difficulty => (DIFFICULTIES.indexOf(a) <= DIFFICULTIES.indexOf(b) ? a : b);
/** 강당을 보러 오시는 길(PuzzleDef.visit, T5-102) */
const HALL_TOUR = PUZZLES.flatMap((q) => (q.visit ? [hallTour(LAYOUT, q.roomId)] : []))[0] ?? null;
/** 열쇠 셋이 모였을 때 그 조에게만(T5-96) */
const RUSH_TEXT = typeof LINES.rush === 'string' ? LINES.rush : '';
const STYLE_LINES = (LINES.style ?? {}) as Partial<Record<string, unknown>>;
/** 멋 부린 학생을 잡을 때 대사(T4-7): lines.style.spotNight[0 틴트·1 후드·2 귀걸이] — 켠 항목 중 하나. 없으면 '' */
function spotLine(style: number, r: number): string {
  const pool = STYLE_LINES.spotNight, i = spotLineIndex(style, r);
  return Array.isArray(pool) && i >= 0 && typeof pool[i] === 'string' ? pool[i] as string : '';
}
/** 틴트 봐주기 대사(T5-34): lines.style.spotDay[0] "틴트 발랐니~? 자, 물티슈." — 새 대사 없음 */
const SPARE_LINE = Array.isArray(STYLE_LINES.spotDay) && typeof STYLE_LINES.spotDay[0] === 'string' ? STYLE_LINES.spotDay[0] as string : '';
const HIDE_FULL = typeof (LINES.ui as { hideFull?: unknown } | undefined)?.hideFull === 'string' ? (LINES.ui as { hideFull: string }).hideFull : '이미 누가 숨어 있어요';

/** 잡힌 사람이 가는 대기 방(BuildingDef.holdRoomId, GDD 4절). 없으면 서버가 뜨지 않는다 */
function holdRoom(): RoomLayout {
  const r = getRoom(LAYOUT, BUILDING.holdRoomId);
  if (!r) throw new Error(`holdRoomId ${BUILDING.holdRoomId} 방이 없습니다`);
  return r;
}
export const HOLD = holdRoom();
/** 대기석(T3-4, BuildingDef.holdSeats): 잡힌 사람은 이 순서대로 빈자리에 앉는다 */
export const HOLD_SEATS = holdSeats(LAYOUT, BUILDING);

/** 앉자마자 보는 쪽: 유리 칸막이 문 옆 기둥에 걸린 큰 달력(열쇠함 단서, P-25). 칸막이가 없으면 방의 복도 쪽 벽 */
export function seatYaw(x: number, z: number): number {
  const { x0, x1, z0, z1 } = HOLD.rect, { u, v } = BUILDING.holdLook ?? { u: 0.5, v: 0 }, ax = x0 + u * (x1 - x0), az = z0 + v * (z1 - z0);
  return Math.atan2(-(ax - x), -(az - z));
}

/** 대기 방 안 자리. 같은 i 는 같은 자리 */
export function holdSpot(i: number): Spot {
  const r = HOLD.rect, c = roomCenter(HOLD), m = SRV.HOLD_MARGIN, k = SRV.HOLD_SPREAD;
  const x = clamp(c.x + ((i % 3) - 1) * k, r.x0 + m, r.x1 - m);
  const z = clamp(c.z + ((Math.floor(i / 3) % 3) - 1) * k, r.z0 + m, r.z1 - m);
  return { f: HOLD.floor, x: r2(x), z: r2(z), yaw: 0 };
}

/** 풀려난 자리: 대기 방의 복도 쪽 문 바로 밖(복도). 복도 쪽 문이 없으면 방 가운데 */
export function releaseSpot(i: number): Spot {
  const d = HOLD.doors.find((q) => Math.abs(Math.abs(q.pos.z) - WORLD.CORRIDOR_HALF) < 0.01);
  if (!d) { const c = roomCenter(HOLD); return { f: HOLD.floor, x: r2(c.x), z: r2(c.z), yaw: 0 }; }
  const x = d.pos.x + ((i % 3) - 1) * SRV.RELEASE_SPREAD;
  return { f: HOLD.floor, x: r2(x), z: r2(d.pos.z - Math.sign(d.pos.z) * SRV.RELEASE_OUT), yaw: 0 };
}

/** n조 시작 교실(5층 3-n반, SRV.NIGHT_ROOMS). 데이터에 없으면 undefined */
function startRoom(team: number): RoomLayout | undefined {
  const r = getRoom(LAYOUT, SRV.NIGHT_ROOMS[seatNo(team) - 1] ?? '');
  return r && r.floor === SRV.NIGHT_FLOOR ? r : undefined;
}
const SEATS = new Map<number, ReturnType<typeof classroomSeats>>();
function seatsOf(team: number): ReturnType<typeof classroomSeats> {
  let s = SEATS.get(team);
  if (!s) { const r = startRoom(team); SEATS.set(team, (s = r ? classroomSeats(r.rect) : [])); }
  return s;
}

/** 플레이어 yaw 규약(T3-21b, CONTRACTS 1절): 클라 카메라와 같이 앞 = (−sin yaw, −cos yaw). 0 = −z(북), π/2 = −x(서, 칠판).
 *  (교무부장님 yaw 는 다르다: chaser.ts 는 atan2(dz, dx), 0 = +x) */
export const SEAT_YAW = Math.PI / 2;

/** 시작 자리(T3-20, GDD 3-2·6절): n조의 k번째(조 안 순번, 0부터) = 5층 3-n반 classroomSeats[k]의 의자 자리, 칠판(서쪽 −x)을 본다(SEAT_YAW).
 *  판마다 같다. 좌석보다 사람이 많으면 처음부터 다시(교사 옮기기는 정원을 넘을 수 있다). 교실이 없으면 null */
export function seatSpot(team: number, k: number): Spot | null {
  const seats = seatsOf(team);
  if (!seats.length) return null;
  const c = seats[((k % seats.length) + seats.length) % seats.length]!.chair;
  return { f: SRV.NIGHT_FLOOR, x: r2(c.x), z: r2(c.z), yaw: r2(SEAT_YAW) };
}

/** 밤 중 첫 입장 자리(T3-20, GDD 3-2): n조 시작 교실 앞문(칠판 쪽, 복도로 난 문) 바로 밖 복도. 같은 i 는 같은 자리. 교실이 없으면 null */
export function doorSpot(team: number, i: number): Spot | null {
  const r = startRoom(team);
  const d = r?.doors.filter((q) => Math.abs(Math.abs(q.pos.z) - WORLD.CORRIDOR_HALF) < 0.01).sort((a, b) => a.pos.x - b.pos.x)[0];
  if (!r || !d) return null;
  const x = d.pos.x + ((i % 3) - 1) * SRV.LATE_SPREAD;
  return { f: r.floor, x: r2(x), z: r2(d.pos.z - Math.sign(d.pos.z) * SRV.LATE_OUT), yaw: 0 };
}

/** 계단의 예고(GDD 5절 P-24): 교무부장님이 계단실 안이면 그 계단이 이어진 바로 위·아래층에서도 보인다(snap.c).
 *  그 층에서 보이는 면만(T3-10 ①): 위층에서는 이 층의 올라가는 계단·위 층참, 아래층에서는 내려가는 계단·아래 층참. 입구 구역은 바닥에 가려진다 */
export function onStairsFrom(c: ChaserState, f: FloorId): boolean {
  const d = FLOOR_INDEX[f] - FLOOR_INDEX[c.floor];
  if (Math.abs(d) !== 1) return false;
  const here = FLOORS.get(c.floor), there = FLOORS.get(f);
  if (!here || !there) return false;
  const st = here.stairs.find((r) => c.pos.x > r.x0 && c.pos.x < r.x1 && c.pos.z > r.z0 && c.pos.z < r.z1);
  if (!st || !there.stairs.some((r) => Math.abs(r.x0 - st.x0) < 0.01 && Math.abs(r.z0 - st.z0) < 0.01)) return false;
  const z = stairZone(st, c.pos);
  return d > 0 ? z === 'up' || (z === 'landing' && c.lvl > 0) : z === 'down' || (z === 'landing' && c.lvl < 0);
}

export function chaserTuple(c: ChaserState): ChaserTuple {
  return [r2(c.pos.x), r2(c.pos.z), r2(c.yaw), chaserCode(c), c.mode === 'CHASE' && c.target !== null ? c.target : NO_TARGET];
}

/** 지난 판의 흔적을 지운다(T5-143: 같은 학생이 다음 판을 이어서 한다). 멋·모습·별명·조는 그대로 */
export function refresh(p: Player, now: number): void {
  p.state = p.sess ? 'free' : 'asleep'; p.wasState = 'free'; p.asleepSince = p.sess ? 0 : now; p.movedAsleep = false;
  p.caught = null; p.seat = null; p.hideSpot = null; p.hideTravel = 0; p.hideAt = 0; p.rescue = null; p.spare = null; p.spares = 0; p.mirror = null; p.wipeSince = null;
  p.chalk = null; p.desk = null; p.tryAt = -Infinity; p.eatingUntil = 0; p.graceUntil = 0; p.flash = true; p.anchor = null; p.hint = ''; p.hintAt = -Infinity; p.soloAt = -Infinity; p.lvl = 0; p.run = false; p.crouch = false;
}

export class Room {
  phase: Phase = 'lobby';
  endsAt: number | null = null;
  /** 낮 컷(intro) 시작 시각·밤 시계 0초(= introAt + INTRO_S). 시작 전 null */
  introAt: number | null = null;
  nightAt: number | null = null;
  /** '시작'을 눌렀는데 준비 중인 기기가 있어 기다리는 중(T5-85): 기다림이 끝나는 서버 시각과 마지막으로 알린 남은 기기 수. 아니면 null */
  private starting: { until: number; left: number } | null = null;
  /** 준비 중인 기기를 기다리는 최대 시간(ms). 혼자 하기(solo/host.ts)는 자기 기기 하나라 길게 바꾼다 */
  readyWaitMs = RULES.READY_WAIT_S * 1000;
  /** 시작 때 1명 이상 있던 조(GDD 3-1: 0명인 조는 그 판에 없는 조). 컷 도중·밤 중 첫 입장 자동 배정은 이 조들만 */
  private liveTeams: number[] = [];
  private remainMs = 0;
  readonly players = new Map<number, Player>();
  readonly teachers = new Set<Session>();
  /** 0 = 방 전체가 함께 쓰는 사물 상태. separate 모드의 밤에는 조 번호별 */
  readonly worlds = new Map<number, ObjWorld>([[0, createWorld()]]);
  /** 세계별 교무부장님. 대기 중에는 없다(T3-20). 시작 뒤 shared 0 / separate 시작 때 있던 조 번호 */
  readonly chasers = new Map<number, ChaserState>();
  /** 관전 중인 교사 연결(T3-16). 연결 단위 — 교사가 다시 접속하면 watch 를 다시 보내야 한다 */
  readonly watches = new Map<Session, Watch>();
  /** 열려 있는 방(조). 대기 중에는 학생이 만들거나 교사가 열어 둔 것, 시작하면 사람이 있는 조 전부 */
  readonly teamRooms = new Map<number, TeamInfo>();
  noises: RoomNoise[] = [];
  /** 세계별 마지막 방송 시각(ms, RULES.BROADCAST_COOLDOWN_S) / 이번 틱 방송이 부른 층 / 보조 순찰자가 부른 지점(다음 틱 교무부장님에게) */
  private readonly broadcastAt = new Map<number, number>();
  /** 조 번호 → 이 판에 한 전교 방송 횟수(RULES.BROADCASTS_PER_TEAM 까지, Q-9) */
  private readonly broadcastUsed = new Map<number, number>();
  /** 조 번호 → 진행(푼 퍼즐·열쇠·아이템·쪽지·탈출 순위, T4-1a). 판 시작 때 비운다 */
  readonly progress = new Map<number, TeamProg>();
  /** '조|퍼즐 id' → 틀린 횟수(RULES.QUIZ_FAILS_TO_NOISE 번째마다 실패음) */
  private readonly fails = new Map<string, number>();
  /** '조|퍼즐 id' → sync 퍼즐 누름 상태(SRV.SYNC_WINDOW_MS 안의 누름, T4-1) */
  private readonly syncs = new Map<string, SyncState>();
  /** '조|퍼즐 id' → 보낸 동시 스위치 기다림(S syncWait, T4-1b). 마감이 지나면 틱에서 취소 한 번, 풀리면 취소 없이 지움 */
  private readonly syncWaits = new Map<string, SyncWait>();
  private lures = new Map<number, FloorId>();
  /** 강당을 보러 오기로 한 교무부장님(T5-119): 문 안에 들어서거나 left 초가 지나면 지운다. 그 전에 강당의 학생이 모두 숨으면 바로 온다 */
  private visits = new Map<number, { tour: HallTour; left: number }>();
  private rushes = new Map<number, { team: number; wait: number; left: number; tour?: HallTour }>();   // 세계 → 열쇠 셋을 막 모은 조(T5-96). 교무부장님 틱으로 센다(일시정지면 멈춘다)
  /** 스토리 시간(T5-125): 조마다 보여 줄 그림의 차례 */
  private tells = new Tells();
  private asked = new Set<number>();   // 현관에서 한 번 물은 조(T5-102): 무적은 처음 물을 때 한 번만
  private calls = new Map<number, PathPoint[]>();
  private hides = new Map<number, number[]>();           // 세계 → 지난 틱 뒤로 숨은 플레이어 id(다음 틱 교무부장님 input.hid, T3-69)
  /** 잡힘·풀려남 뒤의 roster·board 는 다음 틱들로 미뤄 한 틱에 방 전체 방송이 몰리지 않게 한다(틱 ≤5ms) */
  protected rosterDue = false;
  /** 모습이 바뀐 명단을 보낼 시각(T5-118). 0 = 보낼 것 없음 */
  protected lookAt = 0;
  /** 다시 못 들어오게 막아 둔 기기(T5-117): 표시 → 별명과 풀리는 시각. 새 판으로 이어질 때 Hub 가 옮긴다 */
  barred = new Map<string, { name: string; until: number }>();
  protected boardDue = false;
  private scores: number[];
  private nextId = 1;
  protected ticks = 0;
  private lastBoard = 0;
  protected lastTick: number | null = null;
  private pausedAt = 0;
  /** 5분 전 방송(STORY B4)을 이 판에 했는가 */
  private warned = false;
  emptySince: number;
  /** 판이 끝난 시각. Hub 가 SRV.ENDED_KEEP_MS 뒤 방을 정리한다 */
  endedAt: number | null = null;

  /** 난이도(T3-28): 대기 중에만 교사가 바꾼다(admin difficulty). 밤 교무부장님을 만들 때(시작) 그 값을 ChaserState.tune 으로 넘긴다 */
  difficulty: Difficulty = DIFFICULTY_DEFAULT;

  /** mode·teams 는 대기 중에만 교사가 바꾼다(admin mode·teams, T3-20). 시작 뒤로는 고정 */
  constructor(readonly code: string, public mode: RoomMode, public teams: number, now: number,
    private readonly forget: (token: string) => void = () => {},
    /** 자유롭게 하는 수업의 판(T5-143): 이 방(조) 하나만 산다 */
    readonly own: { team: number; host: GameHost } | null = null) {
    this.emptySince = now;
    this.scores = Array.from({ length: teams }, () => 0);
  }

  // ---------------- 접속 ----------------
  connections(): number {
    let n = this.teachers.size;
    for (const p of this.players.values()) if (p.sess) n++;
    return n;
  }

  /** 자유롭게 하는 수업인가(T5-143): 판 하나(own) 또는 대기실(hall.ts) */
  protected get free(): boolean { return this.own !== null; }

  addTeacher(sess: Session, token: string, now: number, pass?: string): void {
    sess.room = this; sess.pid = TEACHER_ID;
    this.teachers.add(sess);
    this.send(sess, { t: 'welcome', you: TEACHER_ID, role: 'teacher', token, room: this.code, ...(this.free ? { free: true as const } : {}), phase: this.phase, ts: now, players: this.roster(), endsAt: this.endsAt, pos: null, teams: this.teams, mode: this.mode, difficulty: this.difficulty, rooms: this.roomList(), memo: MEMO, ...(pass ? { pass } : {}) });
    if (this.phase === 'intro') this.sendIntro(sess, 0, now);
    if (this.phase !== 'lobby' && this.phase !== 'intro') this.send(sess, { t: 'board', teams: this.teamStatus() });
    if (this.barred.size) this.send(sess, this.barredMsg());
  }

  /** 처음 들어온 사람(T3-20, GDD 3-2). 대기 중 = 조 미정(대기 화면에서 고른다). 컷 도중 = 시작 때 있던 조 중 인원이 가장 적은 조(같으면 번호 작은 조)
   *  → 그 조 다음 좌석, 밤부터. 밤 중 = 같은 자동 배정 → 그 조 시작 교실 문 앞, CHASER.RESCUE_GRACE_S 무적, welcome.late */
  addPlayer(name: string, token: string, sess: Session, now: number, known: { device?: string; look?: number | null } = {}): Player {
    const id = this.nextId++;
    const lobby = this.phase === 'lobby', intro = this.phase === 'intro';
    const team = lobby ? 0 : this.autoTeam();
    const desk = intro ? this.freeDesk(team) : null;
    const spot = lobby ? this.spawnSpot(SRV.LOBBY_FLOOR, id) : this.restSpot(team, desk, id);
    const p: Player = {
      id, name, team, state: 'free', style: 0, token, sess: null,
      f: spot.f, x: spot.x, z: spot.z, yaw: spot.yaw, run: false, crouch: false, lvl: 0,
      move: freshMove(spot.f, spot.x, spot.z, now), correctedAt: -Infinity,
      chalk: null, desk, eatingUntil: 0, eatAt: { f: spot.f, x: spot.x, z: spot.z }, anchor: null,
      asleepSince: 0, wasState: 'free', movedAsleep: false, caught: null,
      graceUntil: lobby || intro ? 0 : now + CHASER.RESCUE_GRACE_S * 1000, hideSpot: null, hideTravel: 0, hideAt: 0, rescue: null, tryAt: -Infinity, seat: null, hint: '', hintAt: -Infinity, soloAt: -Infinity,
      wipeSince: null, spare: null, spares: 0, mirror: null, load: null, flash: true, look: known.look ?? null, device: known.device ?? '', round: this.newRound(),
    };
    this.players.set(id, p);
    this.attach(p, sess, now, !lobby && !intro);
    return p;
  }

  /** 처음 들어오거나 대기실로 돌아온 학생의 판 번호. 옛 방식은 방 코드 그대로 */
  protected newRound(): string { return ''; }

  /** 대기실의 학생을 이 판에 넣는다(T5-143). 시작 전(준비 기다림) = 함께 시작, 낮 컷 = 다음 좌석, 밤 = 시작 교실 문 앞(무적·late). 끊겨 있는 학생은 자리만 옮긴다 */
  admit(p: Player, now: number): void {
    this.players.set(p.id, p);
    const sess = p.sess;
    if (this.phase === 'lobby') {
      if (sess) sess.room = this;
      this.rosterDue = true;
      if (sess && this.starting) this.send(sess, { t: 'starting', left: Math.max(1, this.loadingCount()), until: this.starting.until });
      return;
    }
    const intro = this.phase === 'intro';
    refresh(p, now);
    p.desk = intro ? this.freeDesk(p.team, p) : null;
    const s = this.restSpot(p.team, p.desk, p.id);
    p.f = s.f; p.x = s.x; p.z = s.z; p.yaw = s.yaw;
    if (!intro) p.graceUntil = now + CHASER.RESCUE_GRACE_S * 1000;
    if (sess) this.attach(p, sess, now, !intro); else this.rosterDue = true;
  }
  /** 이 판에서 나간다(대기실로 돌아가기·교사가 옮기거나 내보냄). 연결은 그대로 둔다 */
  leave(p: Player, now: number): void {
    this.players.delete(p.id);
    if (p.sess) this.watches.delete(p.sess);
    for (const q of this.players.values()) if (q.rescue?.target === p.id) q.rescue = null;
    if (this.connections() === 0) this.emptySince = now;
    this.tidyRooms();
    this.rosterDue = true;
    if ((this.phase === 'playing' || this.phase === 'paused') && this.allOut()) this.end(now);
  }
  /** 방장이 시작을 눌렀다: 준비 중인 기기를 기다린다. 기다리는 중에 한 번 더 누르면 바로 */
  press(now: number): void { if (this.phase === 'lobby') this.askStart(now); }
  /** 앞 화면·대기실이 보는 이 판(T5-143) */
  live(): NonNullable<TeamRoom['live']> {
    return { phase: this.phase, at: this.nightAt, endsAt: this.endsAt, ...(this.phase === 'paused' ? { leftMs: this.remainMs } : {}) };
  }

  /** 같은 별명의 자리(T5-9, GDD 3-2 P-28 '한 별명은 명단의 한 줄'). 비교는 sameName(대소문자·유니코드 정규형 무시) */
  byName(name: string): Player | undefined {
    for (const p of this.players.values()) if (sameName(p.name, name)) return p;
    return undefined;
  }

  /** 새 연결을 플레이어에 붙인다(처음 입장·token 재접속·같은 별명 재입장). 같은 token 의 옛 연결은 끊는다. */
  attach(p: Player, sess: Session, now: number, late = false): void {
    const old = p.sess;
    if (old && old !== sess) { this.watches.delete(old); old.room = null; old.pid = null; old.conn.close(CLOSE.REPLACED); }
    p.sess = sess; sess.room = this; sess.pid = p.id; p.load = null;
    if (p.state === 'asleep') p.state = p.wasState;
    p.move = freshMove(p.f, p.x, p.z, now); p.correctedAt = -Infinity; p.anchor = null;   // 클라는 welcome.pos 에서 다시 시작한다
    p.hint = ''; p.soloAt = -Infinity;   // 새 연결에는 chaserHint·snap 을 다음 틱에 바로
    const w: S2C = { t: 'welcome', you: p.id, role: 'student', token: p.token, room: p.round || this.code, ...(this.free ? { free: true as const } : {}), phase: this.phase, ts: now, players: this.roster(), endsAt: this.endsAt, pos: { f: p.f, x: p.x, z: p.z, yaw: p.yaw }, teams: this.teams, mode: this.mode, difficulty: this.difficulty };
    // 밤(playing·paused)의 welcome 에는 자기 조 주번 clue(T3-21b) — 컷을 못 본 늦은 입장·새로고침 재접속·밤에 옮겨진 학생도 사물함 단서를 갖게
    const night = this.phase === 'playing' || this.phase === 'paused';
    const clue = night && p.team >= 1 ? startClue(PUZZLES, this.code, p.team) : '';
    this.send(sess, { ...w, ...(late ? { late: true as const } : {}), ...(clue ? { clue } : {}), ...(p.flash ? {} : { flash: false as const }), rooms: this.roomList(), memo: MEMO });
    // 밤 welcome 바로 다음 본인에게 자기 조 진행(T4-0 ⑦ ③) — 메모·손전등이 처음부터 맞게
    if (night && p.team >= 1) this.send(sess, { t: 'teamStatus', status: this.statusOf(p.team) });
    if (night) this.sendTell(p, now);
    this.send(sess, { t: 'objs', s: diffs(this.worldOf(p)) });
    if (this.phase === 'intro') this.sendIntro(sess, p.team, now);
    // 재접속 복구(T2-5a ③): 들고 있던 분필, 순위표, 잡혀 있으면 코코아
    if (p.chalk) this.send(sess, { t: 'loot', id: p.chalk, item: 'chalk' });
    if (this.phase !== 'lobby' && this.phase !== 'intro') this.send(sess, { t: 'board', teams: this.teamStatus() });
    // 끊긴 사이에 판이 끝났다: 같은 판의 화면은 welcome 만으로 끝을 알지 못한다 → 결과를 다시 알린다(이미 본 화면은 무시한다)
    if (this.phase === 'ended') { this.send(sess, { t: 'phase', phase: 'ended', endsAt: null }); this.send(sess, { t: 'end', teams: this.teamStatus() }); }
    if (p.state === 'caught' && p.caught) this.send(sess, this.caughtMsg(p, true));
    if (p.spare) this.send(sess, this.sparedMsg(p));
    this.rosterDue = true;   // 다른 사람들에게는 다음 틱에(30명이 한꺼번에 다시 붙어도 roster 는 틱당 한 번)
  }

  /** 연결이 끊겼다. 플레이어는 그 자리에서 '졸음'(잡히지 않음), 판이 끝날 때까지 상태를 보존한다. */
  detach(sess: Session, now: number): void {
    this.watches.delete(sess);   // 관전은 연결 단위(교사·탈출한 학생 모두)
    if (sess.pid === TEACHER_ID) this.teachers.delete(sess);
    else if (sess.pid !== null) {
      const p = this.players.get(sess.pid);
      if (p && p.sess === sess) {
        p.sess = null; p.rescue = null; p.asleepSince = now;      // 잡혔거나 이미 나간 학생도: 결과를 보다 폰이 잠긴 것과 오래 떠난 것을 가른다(T5-143)
        if (p.state === 'free' || p.state === 'hidden') {
          p.wasState = 'free'; p.state = 'asleep'; p.movedAsleep = false; p.hideSpot = null;
        }
        this.rosterDue = true;
      }
    }
    sess.room = null; sess.pid = null;
    if (this.connections() === 0) this.emptySince = now;
  }

  // ---------------- 메시지 ----------------
  handle(sess: Session, m: C2S, now: number): void {
    if (sess.pid === TEACHER_ID) {
      if (m.t === 'admin') this.admin(sess, m.cmd, m.arg, now);
      else if (m.t === 'setTeam') this.setTeam(sess, m.id, m.team, now);
      else if (m.t === 'watch') this.onWatch(sess, m.target);
      else if (m.t === 'editTeam') this.editRoom(sess, m.team, m.name, m.level, true);
      return;
    }
    const p = sess.pid !== null ? this.players.get(sess.pid) : undefined;
    if (!p) return;
    if (m.t === 'go' || m.t === 'back' || m.t === 'found') return this.own?.host.asked(p, m, now);
    if (this.own && this.phase === 'lobby' && (m.t === 'team' || m.t === 'makeTeam' || m.t === 'editTeam')) return this.error(sess, 'notAllowed', '곧 시작해요');
    if (m.t === 'watch') return this.onStudentWatch(p, sess, m.target);
    if (m.t === 'admin' || m.t === 'setTeam') return this.error(sess, 'notAllowed', '교사만 할 수 있어요');
    if (m.t === 'team') return this.onTeam(p, m.team);
    if (m.t === 'makeTeam') return this.makeRoom(p, m.name, m.level, m.team);
    if (m.t === 'editTeam') return this.phase === 'lobby' && p.team === m.team && this.headOf(m.team) === p.id ? this.editRoom(sess, m.team, m.name, m.level, false) : this.error(sess, 'notAllowed', '방을 만든 사람만 고칠 수 있어요');
    if (m.t === 'load') return this.onLoad(p, m.pct, now);
    if (m.t === 'style') return this.onStyle(p, m.style, m.at, now);
    if (m.t === 'flash') { p.flash = m.on; return; }
    if (m.t === 'look') { if (this.phase === 'lobby' && p.look !== m.look) { p.look = m.look; this.lookAt ||= now + SRV.LOOK_MS; } return; }
    if (this.phase !== 'playing') return;   // 대기·낮 컷·일시정지·끝: 위치·조작은 버린다(T3-20)
    // 잡힌 학생은 '일어나기'만(T4-0 ④). pose 는 조용히 버리고 나머지는 notAllowed
    if (m.t === 'puzzleOpen' && m.peek) return this.onPuzzlePeek(p, m.id);   // 조용한 물음: 어떤 상태에서도 오류를 보내지 않는다(T5-74)
    if (p.state === 'caught' && m.t !== 'standUp' && m.t !== 'wipe') return m.t === 'pose' ? undefined : this.error(sess, 'notAllowed', '지금은 할 수 없어요');
    // 봐주기로 그 자리에서 닦는 중(T5-34): 제자리 pose 만(eatingUntil 이 묶는다). 나머지는 notAllowed, wipe 는 조용히
    if (p.spare && m.t !== 'pose') return m.t === 'wipe' ? undefined : this.error(sess, 'notAllowed', '지금은 할 수 없어요');
    switch (m.t) {
      case 'pose': return this.onPose(p, m, now);
      case 'interact': return this.onInteract(p, m.id, m.action, now);
      case 'throw': return this.onThrow(p, m.x, m.z, now);
      case 'land': return;   // 옛 클라의 점프 착지(T5-54에서 점프를 뺐다): 받기만 하고 무시
      case 'hide': return this.onHide(p, m.spot, now);
      case 'rescue': return this.onRescue(p, m.target, m.hold, now);
      case 'standUp': return this.onStandUp(p, now);
      case 'wipe': return;   // T5-34: 지우기는 저절로(옛 클라 호환으로 받기만)
      case 'broadcast': return this.onBroadcast(p, m.floor, now);
      case 'puzzleOpen': return this.onPuzzleOpen(p, m.id, now, m.clue === true);
      case 'puzzleTry': return this.onPuzzleTry(p, m.id, m.answer, now);
      case 'syncPress': return this.onSyncPress(p, m.id, m.roomId, m.down, now);
      case 'useExit': return this.onUseExit(p, now, m.answer);
      default: return;   // greet(T3-20부터 무시)
    }
  }

  private onPose(p: Player, m: Extract<C2S, { t: 'pose' }>, now: number): void {
    if (p.state === 'escaped' || p.state === 'caught') return;   // 잡힌 사람은 대기 방 자리에 앉아 있다
    if (p.anchor) {   // 서버가 옮긴 직후: 새 자리 근처 pose 가 올 때까지 날아오던 옛 pose 는 버린다
      const a = p.anchor;
      if (m.f !== a.f || Math.hypot(m.x - a.x, m.z - a.z) > SRV.ANCHOR_R) {
        if (now - p.correctedAt >= SRV.ANCHOR_RESEND_MS) {
          p.correctedAt = now;
          this.send(p.sess, { t: 'correct', f: a.f, x: a.x, z: a.z, yaw: null, why: 'speed' });
        }
        return;
      }
      p.anchor = null;
    }
    const v = checkMove(FLOORS, p.move, m.f, m.x, m.z, now, { run: m.run === 1, crouch: m.crouch === 1 });
    const e = p.eatAt;
    const stuck = now < p.eatingUntil && (m.f !== e.f || Math.hypot(m.x - e.x, m.z - e.z) > SRV.EAT_DRIFT);   // 간식 먹는 동안은 제자리
    if (v.ok && !stuck) {
      const moved = Math.hypot(m.x - p.x, m.z - p.z);
      p.lvl = trackLevel(LAYOUT, p.f, p.lvl, m.f, { x: m.x, z: m.z });
      p.move = v.next; p.f = m.f; p.x = m.x; p.z = m.z; p.yaw = m.yaw;
      p.run = v.posture === 'run'; p.crouch = v.posture === 'crouch';   // 조용한 자세라면서 빠르면 서버는 달리기로 본다
      if (p.state === 'hidden') {   // 은신처에서 손 닿는 거리 밖·벽 너머로 나가거나 많이 움직이면 나온 것으로 본다
        p.hideTravel += moved;
        const h = p.hideSpot ? OBJECTS.get(p.hideSpot) : undefined;
        if (!h || p.hideTravel > SRV.HIDE_TRAVEL || !canReach(p, h.floor, h.def, this.blockers(this.worldKey(p), h.floor, h.def.id))) {
          p.state = 'free'; p.hideSpot = null; this.rosterDue = true;
        }
      }
      return;
    }
    p.move = { ...p.move, t: now, budget: v.ok ? v.next.budget + Math.hypot(m.x - p.move.x, m.z - p.move.z) : v.budget };
    if (now - p.correctedAt < SRV.CORRECT_GRACE_MS) return;   // 되돌림 직후 날아오던 옛 pose
    p.correctedAt = now;
    this.send(p.sess, { t: 'correct', f: p.f, x: p.x, z: p.z, yaw: null, why: 'speed' });
  }

  /** 대기 화면 조 카드(GDD 3-1, T3-20): 대기 중에만, 정원만 본다. 다른 카드를 누르면 옮긴다(미정으로 돌아가는 길은 없다) */
  protected onTeam(p: Player, team: number): void {
    if (!p.sess) return;
    if (this.phase !== 'lobby') return this.error(p.sess, 'notAllowed', '시작한 뒤에는 조를 바꿀 수 없어요');
    if (team === p.team) return;
    const v = checkTeam(team, this.teams, this.members(team, p));
    if (!v.ok) return this.error(p.sess, v.code, v.code === 'full' ? '이 조는 자리가 다 찼어요' : '그런 조가 없어요');
    if (!this.teamRooms.has(team)) this.openRoom(team, { head: p.id });      // 아직 없는 방 번호면 기본 이름으로 연다(봇·옛 클라)
    p.team = team;
    this.tidyRooms();
    this.broadcastRoster();
  }

  // ---------------- 방 = 조 (T5-105) ----------------
  protected openRoom(team: number, o: Partial<TeamInfo> = {}): TeamInfo {
    const r: TeamInfo = { name: '', level: this.difficulty, head: 0, keep: false, low: null, ...o };
    this.teamRooms.set(team, r);
    return r;
  }
  /** 지금 방장 노릇을 하는 학생 id(0 = 없음) */
  protected headOf(team: number): number { return this.teamRooms.get(team)?.head ?? 0; }
  /** 새 방이 받을 수 있는 번호, 먼저 쓸 것부터 */
  protected freeTeams(name: string): number[] { void name; return Array.from({ length: this.teams }, (_, i) => i + 1).filter((t) => !this.teamRooms.has(t)); }
  /** 방 이름·난이도·찾은 것이 바뀌었다 */
  tellSetup(): void { this.toAll(this.setupMsg()); }
  protected roomList(): TeamRoom[] {
    return [...this.teamRooms].sort((a, b) => a[0] - b[0]).map(([team, r]) => { const found = this.own?.host.found(team); return { team, name: r.name, level: this.mode === 'separate' ? r.level : this.difficulty, head: r.head, ...(found ? { found } : {}) }; });
  }
  /** 화면·알림에 쓰는 조 이름: 지은 이름이면 '이름 조'(이미 '조'로 끝나면 그대로), 아니면 'N조' */
  protected teamCall(team: number): string { const n = this.teamRooms.get(team)?.name; return n ? (n.endsWith('조') ? n : `${n} 조`) : `${team}조`; }
  /** 그 세계 교무부장님·체력의 난이도: separate = 그 조의 것, 공용 = 방 전체의 것 */
  private levelOf(team: number): Difficulty { return (this.mode === 'separate' ? this.teamRooms.get(team)?.level : undefined) ?? this.difficulty; }
  /** 이름을 쓸 수 있나: 정리된 이름, 또는 오류 코드. 다른 방의 이름·기본 이름('N조')과 겹치지 않게 */
  protected teamNameFor(team: number, raw: string, leaving = 0): { name: string } | { code: 'nameTaken' | 'badTeamName' } {
    const name = cleanTeamName(raw);
    if (name === null) return { code: 'badTeamName' };
    if (name === '' || sameName(name, `${team}조`)) return { name: '' };
    if (/^\d+\s*조$/.test(name)) return { code: 'nameTaken' };
    for (const [t, r] of this.teamRooms) if (t !== team && t !== leaving && r.name && sameName(r.name, name)) return { code: 'nameTaken' };
    return { name };
  }
  protected nameError(sess: Session, code: 'nameTaken' | 'badTeamName'): void { this.error(sess, code, code === 'nameTaken' ? '이미 있는 조 이름이에요' : '쓸 수 없는 조 이름이에요'); }

  /** 방 만들기: 누른 자리(want)가 비어 있으면 그 번호, 아니면 가장 앞의 빈 번호. 만든 학생이 방장이 되어 들어간다 */
  protected makeRoom(p: Player, raw: string, level: Difficulty, want?: number): void {
    if (!p.sess) return;
    if (this.phase !== 'lobby') return this.error(p.sess, 'notAllowed', '시작한 뒤에는 방을 만들 수 없어요');
    const free = this.freeTeams(raw);
    const mine = this.teamRooms.get(p.team);
    const alone = !!mine && mine.head === p.id && !mine.keep && this.members(p.team, p) === 0;
    if (alone) free.push(p.team);      // 혼자 있던 내 방은 새 방을 만들면 비워진다
    const team = want !== undefined && free.includes(want) ? want : free[0];
    if (team === undefined) return this.error(p.sess, 'full', '방을 더 만들 수 없어요');
    const n = this.teamNameFor(team, raw, alone ? p.team : 0);
    if ('code' in n) return this.nameError(p.sess, n.code);
    this.openRoom(team, { name: n.name, level, head: p.id });
    p.team = team;
    this.tidyRooms();
    this.broadcastRoster();
  }

  /** 방 고치기: 방장(대기 중) 또는 교사(이름은 판이 끝나기 전까지, 난이도는 separate 에서 밤에도 — 그 조 교무부장님이 바로 달라진다) */
  editRoom(sess: Session, team: number, raw: string | undefined, level: Difficulty | undefined, teacher: boolean): void {
    const r = this.teamRooms.get(team);
    if (!r || this.phase === 'ended' || (level !== undefined && teacher && this.mode !== 'separate')) return this.error(sess, 'notAllowed', '지금은 고칠 수 없어요');
    if (raw !== undefined) {
      const n = this.teamNameFor(team, raw);
      if ('code' in n) return this.nameError(sess, n.code);
      r.name = n.name;
    }
    if (level !== undefined && level !== r.level) {
      r.level = level;
      if (r.low !== null) r.low = lower(r.low, level);
      const c = this.chasers.get(team);
      if (c && this.mode === 'separate') this.chasers.set(team, { ...c, tune: DIFFICULTY[level] });
    }
    this.toAll(this.setupMsg());
  }

  /** 방장의 기기가 HEAD_AWAY_MS 넘게 끊겨 있으면 접속해 있는 조원에게 넘긴다(잠깐 끊긴 것으로는 안 바뀐다) */
  protected passHeads(now: number): void {
    for (const [t, r] of this.teamRooms) {
      const h = this.players.get(r.head);
      if (!h || h.sess || now - h.asleepSince < SRV.HEAD_AWAY_MS) continue;
      const next = [...this.players.values()].filter((q) => q.team === t && q.sess).sort((a, b) => a.id - b.id)[0];
      if (next) { r.head = next.id; this.toAll(this.setupMsg()); }
    }
  }

  /** 대기 중 방 정리: 아무도 없는 방은 닫고(교사가 연 방은 남김), 방장이 나갔으면 남은 학생 가운데 먼저 온 사람이 잇는다. 바뀐 것을 모두에게 */
  protected tidyRooms(): void {
    if (this.own) return this.toAll(this.setupMsg());
    for (const [t, r] of [...this.teamRooms]) {
      const in_ = [...this.players.values()].filter((q) => q.team === t).sort((a, b) => a.id - b.id);
      if (!in_.length) { if (this.phase === 'lobby' && !r.keep) this.teamRooms.delete(t); else r.head = 0; } else if (!in_.some((q) => q.id === r.head)) r.head = in_[0]!.id;
    }
    this.toAll(this.setupMsg());
  }

  /** 멋 부리기(GDD 4-2, T4-7). 대기: 토글 그대로. 밤: 화장실(wc) 수도꼭지 손 닿는 곳에서 틴트·귀걸이만, STYLE.MIRROR_S 묶인 뒤 바뀜(stepStyles) */
  private onStyle(p: Player, style: number, at: string | undefined, now: number): void {
    if (!p.sess) return;
    if (this.phase === 'lobby') {
      const s = lobbyStyle(style);
      if (s !== p.style) { p.style = s; this.lookAt ||= now + SRV.LOOK_MS; }      // 모습(look)처럼 모아서 알린다
      return;
    }
    const e = at !== undefined ? OBJECTS.get(at) : undefined;
    const next = mirrorStyle(p.style, style);
    if (this.phase !== 'playing' || p.state !== 'free' || now < p.eatingUntil || !e || e.def.kind !== 'faucet' || getRoom(LAYOUT, e.def.roomId)?.type !== 'wc'
      || !canReach(p, e.floor, e.def, this.blockers(this.worldKey(p), e.floor, e.def.id))) {
      return this.error(p.sess, 'notAllowed', '여기서는 할 수 없어요');
    }
    if (next === p.style) return;
    p.mirror = { style: next, at: now + STYLE.MIRROR_S * 1000 };
    p.eatingUntil = p.mirror.at; p.eatAt = { f: p.f, x: p.x, z: p.z };   // 간식처럼 그 자리에 묶인다(무방비)
  }

  /** 멋을 지운다(교무실): 멋 비트 끄고 후드는 체육복(GYM), 틴트·귀걸이였으면 WIPED → roster */
  private wipe(p: Player): void {
    p.wipeSince = null;
    const s = wipedStyle(p.style);
    if (s !== p.style) { p.style = s; this.rosterDue = true; }
  }

  /** 봐주기 닦기 끝(T5-34): 틴트만 끄고 WIPED → roster. 후드·귀걸이는 그대로 */
  private endSpare(p: Player): void {
    if (!p.spare) return;
    p.spare = null;
    p.style = sparedStyle(p.style); this.rosterDue = true;
  }

  /** 틱마다(밤): 거울 다시 하기 끝, 봐주기 닦기 끝, 교무실 저절로 지우기(officeWipeMs) 끝 — 코코아 시간(releaseAt)이 되면 어쨌든 지움 */
  private stepStyles(now: number): void {
    for (const p of this.players.values()) {
      if (p.mirror && now >= p.mirror.at) {
        if (p.state === 'free' || p.state === 'asleep') { p.style = p.mirror.style; this.rosterDue = true; }
        p.mirror = null;
      }
      if (p.spare && now >= p.spare.until) this.endSpare(p);
      if (p.state === 'caught' && styleCount(p.style) > 0
        && (wipeDone(p.wipeSince, now, officeWipeMs(p.style)) || (p.caught !== null && now >= p.caught.releaseAt))) this.wipe(p);
    }
  }

  private onInteract(p: Player, id: string, action: Parameters<typeof interact>[2], now: number): void {
    if (!p.sess) return;
    const e = OBJECTS.get(id);
    const wk = this.worldKey(p);
    if (p.state !== 'free' || now < p.eatingUntil || !e || !canReach(p, e.floor, e.def, this.blockers(wk, e.floor, e.def.id))) {
      return this.error(p.sess, 'notAllowed', '여기서는 할 수 없어요');
    }
    if (e.def.kind === 'chalk' && p.chalk) return this.error(p.sess, 'notAllowed', '분필은 하나만 들 수 있어요');
    const r = interact(this.world(wk), e, action, now, { run: p.run, crouch: p.crouch });
    if (!r.ok) return this.error(p.sess, r.code, r.code === 'cooldown' ? '잠시 뒤에 다시 해 보세요' : '여기서는 할 수 없어요');
    if (r.changed) this.toWorld(wk, { t: 'obj', id, state: r.state });
    if (r.noise) this.noise(wk, e.floor, e.def.pos, r.noise, p.id);
    if (r.loot) {
      if (r.loot === 'chalk') p.chalk = id;
      else { p.eatingUntil = now + PLAYER.EAT_S * 1000; p.eatAt = { f: p.f, x: p.x, z: p.z }; }
      this.send(p.sess, { t: 'loot', id, item: r.loot });
    }
  }

  private onThrow(p: Player, x: number, z: number, now: number): void {
    if (!p.sess) return;
    if (p.state !== 'free' || !p.chalk || now < p.eatingUntil || !canThrow(p, { x, z }, this.blockers(this.worldKey(p), p.f))) {
      return this.error(p.sess, 'notAllowed', '던질 수 없어요');
    }
    p.chalk = null;
    this.noise(this.worldKey(p), p.f, { x, z }, 'chalk', p.id);
  }

  /** 숨기·나오기(CONTRACTS 3절 4). 보는 앞이어도 숨기는 된다 — 봤는지는 다음 틱 교무부장님 두뇌가 정한다(T3-69, GDD 4-3 ①) */
  private onHide(p: Player, spot: string | null, now: number): void {
    if (!p.sess) return;
    if (spot === null) {
      if (p.state === 'hidden') { p.state = 'free'; p.hideSpot = null; this.rosterDue = true; }
      return;
    }
    const e = OBJECTS.get(spot);
    const wk = this.worldKey(p);
    if (p.state !== 'free' || now < p.eatingUntil || !e || e.def.kind !== 'hideSpot'
      || !canReach(p, e.floor, e.def, this.blockers(wk, e.floor, e.def.id))) {
      return this.error(p.sess, 'notAllowed', '여기서는 숨을 수 없어요');
    }
    let inside = 0;   // 은신처 정원(T3-4 데이터, 기본 1)
    for (const q of this.players.values()) if (q !== p && q.state === 'hidden' && q.hideSpot === spot && this.worldKey(q) === wk) inside++;
    const fl = FLOORS.get(e.floor);
    if (!fl || inside >= hideCapacity(fl, spot)) return this.error(p.sess, 'notAllowed', HIDE_FULL);
    p.state = 'hidden'; p.hideSpot = spot; p.hideTravel = 0; p.hideAt = now;
    const l = this.hides.get(wk) ?? [];
    l.push(p.id); this.hides.set(wk, l);
    this.rosterDue = true;
  }

  /** 전교 방송(GDD 5절 (a), CONTRACTS 3절 7): 밤, free, 방송실 안, 방송실 열쇠(requiresItem) 보유, 있는 층, 세계별 쿨다운.
   *  그 세계의 교무부장님이 다음 틱에 그 층으로 간다. announce 는 그 세계 플레이어 + 교사 */
  private onBroadcast(p: Player, floor: FloorId, now: number): void {
    if (!p.sess) return;
    if (this.phase !== 'playing' || p.state !== 'free' || now < p.eatingUntil || !BROADCAST || !BROADCAST_ROOM || !FLOORS.has(floor)
      || !inRoom(p, BROADCAST_ROOM)) {   // 방 안(여유 없음): 복도 벽 바로 밖에서 벽 너머로 방송하지 못하게(T3-10 ④)
      return this.error(p.sess, 'notAllowed', '여기서는 방송할 수 없어요');
    }
    if (BROADCAST.requiresItem && !this.prog(p.team).items.includes(BROADCAST.requiresItem)) return this.error(p.sess, 'notAllowed', '방송실 열쇠가 필요해요');
    const used = this.broadcastUsed.get(p.team) ?? 0;
    if (used >= RULES.BROADCASTS_PER_TEAM) return this.error(p.sess, 'notAllowed', '우리 조는 방송을 다 썼어요');   // 조마다 2번(Q-9)
    const wk = this.worldKey(p);
    const last = this.broadcastAt.get(wk);
    if (last !== undefined && now - last < RULES.BROADCAST_COOLDOWN_S * 1000) return this.error(p.sess, 'cooldown', '방송 장비가 아직 뜨거워요');
    this.broadcastAt.set(wk, now);
    this.broadcastUsed.set(p.team, used + 1);
    this.boardDue = true;   // 남은 횟수(TeamStatus.broadcastsLeft)는 다음 틱 board 로
    this.lures.set(wk, floor);
    this.rushes.delete(wk); this.visits.delete(wk);   // 달려오던 교무부장님도 방송으로 돌린다(T5-96)
    const line = BROADCAST_LINES[Math.floor(Math.random() * BROADCAST_LINES.length)] ?? '';
    const msg = JSON.stringify({ t: 'announce', kind: 'broadcast', text: line.replaceAll('{floor}', floorName(floor)), floor } satisfies S2C);
    const to: Session[] = [...this.teachers];
    for (const q of this.players.values()) if (q.sess && this.worldKey(q) === wk) to.push(q.sess);
    this.sendRaw(to, msg);
  }

  /** 구출(GDD 4절): 같은 조원이 대기 방 안에서 RESCUE_HOLD_S 동안 hold. 완료 판정은 tick 의 stepRescues */
  private onRescue(p: Player, target: number, hold: boolean, now: number): void {
    if (!p.sess) return;
    if (!hold) { if (p.rescue?.target === target) p.rescue = null; return; }
    const q = this.players.get(target);
    if (this.phase !== 'playing' || p.state !== 'free' || !q || q === p || q.team !== p.team || q.state !== 'caught'
      || !inRoom(p, HOLD)) {
      // 문턱에서 눌렀다(위치가 한 박자 늦다): 조용히 넘긴다. 누르고 있는 동안 클라가 다시 보낸다(T5-92)
      if (this.phase === 'playing' && p.state === 'free' && q && q !== p && q.team === p.team && q.state === 'caught' && inRoom(p, HOLD, 1.5)) return;
      // 대기 방 안(여유 없음): 문을 열지 않고 벽 너머에서 구출하지 못하게(T3-10 ④, P-24 ①)
      return this.error(p.sess, 'notAllowed', '지금은 구출할 수 없어요');
    }
    if (p.rescue?.target !== target) p.rescue = { target, since: now };
  }

  /** 코코아를 다 마시고 스스로 일어나기(P-23): releaseAt 이후만 */
  private onStandUp(p: Player, now: number): void {
    if (!p.sess) return;
    if (this.phase !== 'playing' || p.state !== 'caught' || !p.caught || now < p.caught.releaseAt) {
      return this.error(p.sess, 'notAllowed', '아직 코코아가 남았어요');
    }
    this.wipe(p);   // releaseAt 이 지났으면 지우기도 끝난 것(stepStyles 보다 먼저 온 standUp)
    this.release(p, null, now);
  }

  // ---------------- 퍼즐·탈출 (T4-1a, T4-1) ----------------
  /** 퍼즐 열기(CONTRACTS 3절 5번·4절): S puzzle. 퍼즐 방(sync 는 두 방 중 하나) 또는 단서 방 안에서.
   *  clue 는 단서 방(clueRoomId, 없으면 퍼즐 방) 안일 때만, options·quiz(문제·보기, 정답 없음)는 퍼즐 방 안일 때만 */
  private onPuzzleOpen(p: Player, id: string, now: number, clue = false): void {
    if (!p.sess) return;
    const q = this.puzzleAt(p, id, now, 'open');
    if (!q) return;
    const v = pickVariant(q, this.code, p.team);
    const atPuzzle = this.inPuzzleRoom(p, q);
    const quiz = atPuzzle && q.kind === 'quiz' ? pickQuiz(q, QUIZ, this.code, p.team).map((x) => ({ q: x.q, choices: [...x.choices] })) : undefined;
    this.send(p.sess, {
      t: 'puzzle', id, prompt: q.prompt,
      ...(v && this.seesClue(p, q) ? (v.card ? { card: v.card } : { clue: v.clue }) : {}),
      ...this.hintOf(p.team, q, this.fails.get(`${p.team}|${id}`) ?? 0),
      ...(atPuzzle && q.kind === 'code' && v ? { len: v.answer.length } : {}),
      ...(atPuzzle && q.options ? { options: q.options } : {}),
      ...(quiz ? { quiz } : {}),
    });
    if (clue && v?.card && this.seesClue(p, q)) this.shareClue(p.team, id);
  }

  /** 한 명이 본 단서는 조원 모두의 손에(T5-106, 12/24 선생님: "문제풀면 다같이 쪽지와 정보들이 뜨게"): 그 뒤로 조원은 어디서나 그 그림을 묻는다(peek). 푼 뒤에는 치운다 */
  private shareClue(team: number, id: string): void {
    const g = this.prog(team);
    if (g.clues.includes(id) || g.solved.includes(id)) return;
    g.clues.push(id);
    this.toTeam(team, { t: 'teamStatus', status: this.statusOf(team) });
  }

  /** 조용한 물음(T5-74): 단서 방 안이면 그 조의 단서 그림만(그림 없는 시작 교실 주번은 글 — 밤에 조를 옮긴·다른 층에서 새로고침한 학생의 칠판).
   *  순서·풀었는지와 무관(달력의 동그라미는 늘 있다). 대기석에 앉은 학생도, 숨어 있는 학생도(조원이 찾은 단서가 숨은 동안 노트에 안 들어왔다, T5-106). 그 방이 아니면 답하지 않는다 */
  private onPuzzlePeek(p: Player, id: string): void {
    const q = PUZZLES.find((x) => x.id === id);
    const v = q && p.team >= 1 && (p.state === 'free' || p.state === 'caught' || p.state === 'hidden') ? pickVariant(q, this.code, p.team) : undefined;
    if (p.sess && q && v && this.seesClue(p, q)) this.send(p.sess, { t: 'puzzle', id, prompt: '', ...(v.card ? { card: v.card } : q.roomId === '@start' ? { clue: v.clue } : {}), peek: true });
  }

  /** 단서를 볼 수 있는 자리: 단서 방 안. 종이로 손에 든 단서(clueHeld, T5-102)는 그 종이를 얻은 뒤, 조원이 이미 본 단서(T5-106)도 어디서나 */
  private seesClue(p: Player, q: PuzzleDef): boolean {
    if (this.prog(p.team).clues.includes(q.id)) return true;
    if (q.clueHeld) return holdsClue(q, this.prog(p.team));
    const cr = getRoom(LAYOUT, clueRoomId(q, p.team, START_ROOMS) ?? '');
    return !!cr && inRoom(p, cr);
  }

  /** 넣는 법 한 줄은 그 조가 RULES.HINT_AFTER_FAILS 번 틀린 뒤에만(T5-74) */
  private hintOf(team: number, q: PuzzleDef, fails: number): { hint?: string } {
    if (team < 1 || fails < RULES.HINT_AFTER_FAILS) return {};
    const hint = pickVariant(q, this.code, team)?.hint ?? q.hint;
    return hint ? { hint } : {};
  }

  private inPuzzleRoom(p: Player, q: PuzzleDef): boolean {
    return puzzleRooms(q, p.team, START_ROOMS).some((r) => { const room = getRoom(LAYOUT, r); return !!room && inRoom(p, room); });
  }

  /** 퍼즐 조작 공통 검사: 밤·free·먹는 중 아님·조 있음·방 안(여유 없음 — 벽 너머 금지), 조가 아직 안 풀었고 requires 를 다 풀었음.
   *  방: open = 퍼즐 방(들) 또는 단서 방 / try = 퍼즐 방(sync 는 puzzleTry 거부) / sync = syncRoomIds 중 roomId 그 방.
   *  통과하면 퍼즐, 아니면 error notAllowed 를 보내고 undefined */
  private puzzleAt(p: Player, id: string, now: number, how: 'open' | 'try' | 'sync', syncRoom?: string): PuzzleDef | undefined {
    const sess = p.sess!;
    const q = PUZZLES.find((x) => x.id === id);
    let here = false;
    if (q && p.team >= 1 && p.state === 'free' && now >= p.eatingUntil) {
      if (how === 'sync') {
        const room = q.kind === 'sync' && syncRoom && puzzleRooms(q, p.team, START_ROOMS).includes(syncRoom) ? getRoom(LAYOUT, syncRoom) : undefined;
        here = !!room && inRoom(p, room);
      } else if (how === 'try') {
        here = q.kind !== 'sync' && this.inPuzzleRoom(p, q);
      } else {
        const cr = getRoom(LAYOUT, clueRoomId(q, p.team, START_ROOMS) ?? '');
        here = this.inPuzzleRoom(p, q) || (!!cr && inRoom(p, cr));
      }
    }
    if (!q || !here) { this.error(sess, 'notAllowed', '여기서는 할 수 없어요'); return undefined; }
    const v = openVerdict(q, this.prog(p.team));
    if (v !== 'ok') { this.error(sess, 'notAllowed', v === 'solved' ? '이미 풀었어요' : v === 'locked' ? '아직 잠겨 있어요' : '아직 열 수 없어요'); return undefined; }
    return q;
  }

  /** 답 내기(code·sequence·quiz): SRV.PUZZLE_TRY_MS 에 한 번(번호 찍기 막기, 더 잦으면 error cooldown). 틀리면 본인에게 ok:false, 조의 그 퍼즐 틀린 횟수가
   *  RULES.QUIZ_FAILS_TO_NOISE 번째마다 그 자리에서 noise puzzleFail. 맞으면 solve */
  private onPuzzleTry(p: Player, id: string, answer: unknown, now: number): void {
    if (!p.sess) return;
    if (now - p.tryAt < SRV.PUZZLE_TRY_MS) return this.error(p.sess, 'cooldown', '잠시 뒤에 다시 해 보세요');
    const q = this.puzzleAt(p, id, now, 'try');
    if (!q) return;
    p.tryAt = now;
    const quiz = q.kind === 'quiz' ? pickQuiz(q, QUIZ, this.code, p.team) : [];
    if (judge(q, pickVariant(q, this.code, p.team), answer, quiz)) return this.solve(p, q);
    const k = `${p.team}|${id}`, n = (this.fails.get(k) ?? 0) + 1;
    this.fails.set(k, n);
    this.send(p.sess, { t: 'puzzleResult', id, ok: false, ...this.hintOf(p.team, q, n) });
    if (q.loud || failNoise(n)) this.noise(this.worldKey(p), p.f, { x: p.x, z: p.z }, 'puzzleFail', p.id);
  }

  /** sync 퍼즐 스위치(ARCHITECTURE 7절): syncRoomIds 중 그 방 안에서 누름. 같은 조의 다른 학생이 다른 방 스위치를 SRV.SYNC_WINDOW_MS 안에 누르면 풀림.
   *  down:false(손 뗌)는 무시 — 누름은 누른 순간부터 유효. 안 풀린 누름은 같은 조에 S syncWait(T4-1b, 마감 지나면 틱에서 취소), 풀리면 마지막에 누른 학생이 solve, 함께 누른 학생에게도 같은 puzzleResult */
  private onSyncPress(p: Player, id: string, roomId: string, down: boolean, now: number): void {
    if (!p.sess) return;
    const q = this.puzzleAt(p, id, now, 'sync', roomId);
    if (!q || !down) return;
    const k = `${p.team}|${id}`;
    let live = 0;   // 끊기지 않은(연결된) 조원 수 — 1명뿐이면 혼자 눌러도 풀림(Q-16 ②)
    for (const q2 of this.players.values()) if (q2.team === p.team && q2.sess) live++;
    const r = syncStep(this.syncs.get(k) ?? {}, puzzleRooms(q, p.team, START_ROOMS), roomId, p.id, now, SRV.SYNC_WINDOW_MS, live === 1);
    this.syncs.set(k, r.state);
    if (!r.done) {
      const until = now + SRV.SYNC_WINDOW_MS;
      this.syncWaits.set(k, { team: p.team, puzzle: id, until });
      return this.toTeam(p.team, { t: 'syncWait', puzzle: id, room: roomId, until });
    }
    const partners = r.done.slice(1).map((pid) => this.players.get(pid)).filter((x): x is Player => !!x && x.team === p.team);
    this.solve(p, q, partners);
  }

  /** 조가 풀었다(조 공동 보상, T4-0 ⑦⑧): 진행·점수 → 푼 본인(sync 는 함께 누른 학생도) puzzleResult(보상 종이 + lead) → 조원 모두 teamStatus → 열쇠면 바로 board(아니면 다음 틱) */
  private solve(p: Player, q: PuzzleDef, partners: readonly Player[] = []): void {
    const team = p.team, r = q.reward;
    const had = keyCount(this.prog(team).keys);
    this.progress.set(team, applySolve(this.prog(team), q));
    this.own?.host.solved(this, q.id, this.lastTick ?? 0);
    // 셋째 열쇠는 이야기를 다 본 뒤에 달려오신다(T5-125). 강당 조명이 셋째 열쇠였으면 바로: 달려와 보고 가시는 것이 먼저고 이야기는 그 뒤다
    const third = had < RULES.KEYS_TO_WIN && keyCount(this.prog(team).keys) >= RULES.KEYS_TO_WIN, now = this.lastTick ?? 0;
    this.tells.add(team, q.id, now, q.visit ? (third ? this.startRush(team, q) : this.startVisit(p, q)) : false);
    if (third) { this.tells.add(team, LIST, now); if (!q.visit) this.tells.rushAfter(team); }
    this.addScore(team, puzzleScore(q));
    this.syncs.delete(`${team}|${q.id}`); this.syncWaits.delete(`${team}|${q.id}`);
    const reward = { ...(r.key ? { key: r.key } : {}), ...(r.item ? { item: r.item } : {}), ...(r.noteId ? { note: r.noteId } : {}), ...(q.lead ? { lead: q.lead } : {}) };
    for (const x of [p, ...partners]) this.send(x.sess, { t: 'puzzleResult', id: q.id, ok: true, reward });
    this.toTeam(team, { t: 'teamStatus', status: this.statusOf(team) });
    if (r.key) this.toAll({ t: 'board', teams: this.teamStatus() }); else this.boardDue = true;
  }

  /** 열쇠 셋이 모였다(T5-96): 조마다 한 번, 그 세계의 교무부장님이 RUSH_WAIT_S 뒤 그 조에게 달려온다. 알림은 그 조에게만(지금 있는 층까지).
   *  강당 조명이 셋째 열쇠였으면(칠판 순서가 강당으로 끝나는 조, T5-106) 불 켜진 강당으로 달려와 보러 오는 길(hallTour)을 돈다: 숨은 조가 그 장면을 놓치지 않게 */
  private startRush(team: number, q?: PuzzleDef): boolean {
    const wk = this.worldOfTeam(team), c = this.chasers.get(wk), tour = q?.visit ? hallTour(LAYOUT, q.roomId) : null;
    if (!c || c.mode === 'DAY') return false;
    // 이야기 뒤라면 아직 서 계신 STORY.CALM_S 는 틱으로 세지 않으니 그만큼 뺀다
    this.rushes.set(wk, { team, wait: Math.max(0, CHASER.RUSH_WAIT_S - (this.tells.still(team, this.lastTick ?? 0) && this.alone(team) ? STORY.CALM_S : 0)), left: tour ? CHASER.VISIT_S : CHASER.RUSH_S, ...(tour ? { tour } : {}) });
    if (tour) this.visits.set(wk, { tour, left: CHASER.VISIT_S });
    this.toTeam(team, { t: 'announce', kind: 'rush', text: RUSH_TEXT.replaceAll('{floor}', floorName(c.floor)), floor: c.floor });
    return true;
  }
  /** 강당에 불이 켜졌다(PuzzleDef.visit, T5-102): VISIT_WAIT_S 뒤 그 방을 한 번 보러 온다. 학생을 겨누지 않으니 숨을 틈이 있다. 달려오기·방송이 먼저다.
   *  들어와서는 무대 앞에서 달을 보고, 숨은 학생이 있으면 그 막 앞까지 왔다가 나간다(T5-106, hallTour) */
  private startVisit(p: Player, q: PuzzleDef): boolean {
    const wk = this.worldKey(p), c = this.chasers.get(wk), tour = hallTour(LAYOUT, q.roomId);
    if (!c || c.mode === 'DAY' || !tour || this.rushes.has(wk)) return false;
    this.rushes.set(wk, { team: p.team, wait: CHASER.VISIT_WAIT_S, left: CHASER.VISIT_S, tour });
    this.visits.set(wk, { tour, left: CHASER.VISIT_S });
    return true;
  }
  // ---------------- 스토리 시간(T5-125, tell.ts) ----------------
  private readonly host: TellHost = {
    ready: (team) => {
      const now = this.lastTick ?? 0, wk = this.worldOfTeam(team);
      if (this.chasers.get(wk)?.open) return false;
      for (const p of this.players.values()) if (p.team === team && p.caught && now - (p.caught.releaseAt - RULES.SELF_RELEASE_S * 1000) < STORY.CUT_S * 1000) return false;
      return true;
    },
    visit: (team) => this.visitNow(team),
    lists: (team) => { const g = this.prog(team); return g.escapedRank === null && oneMore(g.solved, keyCount(g.keys), this.endsAt === null ? 0 : (this.endsAt - (this.lastTick ?? 0)) / 1000) !== null; },
    show: (team, id, t) => {
      const now = this.lastTick ?? 0, calm = t.until + STORY.CALM_S * 1000, more = calm - Math.max(now, t.calm);
      this.toTeam(team, { t: 'story', id, ts: now, at: t.at, until: t.until });
      for (const p of this.players.values()) {
        if (p.team !== team) continue;
        // 멈추지 않는 교무부장님(한 건물에서 함께 · 강당에서 나가시는 길)은 읽는 조를 못 본 척하신다. 멈춘 동안에는 구출 직후의 무적도 흐르지 않는다
        if (t.walk || !this.alone(team)) p.graceUntil = Math.max(p.graceUntil, calm); else if (p.graceUntil > now) p.graceUntil += more;
      }
    },
    rush: (team) => { this.startRush(team); },
  };
  /** 강당에 불을 켠 조가 기다리는 교무부장님은 지금 */
  private visitNow(team: number): VisitNow {
    const wk = this.worldOfTeam(team), c = this.chasers.get(wk), tour = HALL_TOUR, room = tour ? getRoom(LAYOUT, tour.roomId) : undefined;
    if (!c || !room) return 'no';
    if (c.floor === room.floor && c.pos.x >= room.rect.x0 && c.pos.x <= room.rect.x1 && c.pos.z >= room.rect.z0 && c.pos.z <= room.rect.z1) return 'in';
    let here = false;
    for (const p of this.players.values()) if (p.team === team && (p.state === 'free' || p.state === 'hidden') && inRoom(p, room)) here = true;
    return !here ? 'empty' : this.rushes.has(wk) || c.mode === 'SUSPECT' ? 'coming' : 'no';
  }
  /** 떠 있는 그림을 다시 붙은(또는 조를 옮긴) 학생에게 남은 만큼 */
  private sendTell(p: Player, now: number): void {
    const t = p.team >= 1 ? this.tells.now(p.team, now) : null;
    if (t?.id && p.sess) this.send(p.sess, { t: 'story', id: t.id, ts: now, at: t.at, until: t.until });
  }
  /** 그 조의 교무부장님을 다른 조와 나누지 않는가: 조마다 학교가 따로이거나, 한 건물이라도 남은 조가 이 조뿐(혼자 하기) */
  private alone(team: number): boolean {
    if (this.mode === 'separate') return true;
    for (const p of this.players.values()) if (p.team >= 1 && p.team !== team && p.state !== 'asleep' && p.state !== 'escaped') return false;
    return true;
  }
  /** 이 세계의 교무부장님이 서 계셔야 하는가(스토리 시간): 쓰는 조가 하나뿐이고 그 조가 읽는 중이다 */
  private standsStill(wk: number, now: number): boolean {
    if (wk) return this.tells.still(wk, now);
    for (const p of this.players.values()) if (p.team >= 1) return this.alone(p.team) ? this.tells.still(p.team, now) : false;
    return false;
  }
  /** 그 조가 사는 세계(worldKey 와 같다, 밤 동안) */
  private worldOfTeam(team: number): number { return this.mode === 'separate' ? team : 0; }
  /** 강당에 남은 학생이 모두 숨었으면 기다리지 않고 바로 오게 한다(T5-119). 아직 뛰는 학생이 있으면 그대로(그 학생이 잡힌다) */
  private hurry(wk: number, c: ChaserState, players: readonly ChaserPlayer[], dt: number, objs: ReadonlyMap<string, ObjState>): ChaserState {
    const v = this.visits.get(wk);
    if (!v) return c;
    const room = getRoom(LAYOUT, v.tour.roomId), inside = (q: { floor: FloorId; pos: { x: number; z: number } }) => !!room && q.floor === room.floor && q.pos.x >= room.rect.x0 && q.pos.x <= room.rect.x1 && q.pos.z >= room.rect.z0 && q.pos.z <= room.rect.z1;
    if ((v.left -= dt) <= 0 || !room || inside(c)) { this.visits.delete(wk); return c; }
    const here = players.filter((q) => (q.state === 'free' || q.state === 'hidden') && inside(q));
    if (!here.length || here.some((q) => q.state === 'free')) return c;
    const s = hurryVisit(c, LAYOUT, v.tour, players.filter((q) => (q.state === 'free' || q.state === 'hidden') && !inside(q)), objs);
    if (s === 'wait') return c;
    this.visits.delete(wk);
    const rush = this.rushes.get(wk);
    if (rush) rush.wait = 0;
    return s === 'run' ? c : s;
  }
  /** 이번 틱에 교무부장님이 달려갈 자리(보러 가는 방이 있으면 그 방 문 안): 그 조의 free 학생(구출 직후 무적은 뺀다). 숨은 학생 자리는 알려 주지 않는다 */
  private rushAims(wk: number, players: readonly ChaserPlayer[], dt: number): PathPoint[] | undefined {
    const r = this.rushes.get(wk);
    if (!r) return undefined;
    if (r.wait > 0) { r.wait -= dt; return undefined; }
    r.left -= dt;
    if (r.left <= 0) { this.rushes.delete(wk); return undefined; }
    if (r.tour) return [r.tour.enter];
    return players.filter((q) => q.state === 'free' && !q.immune && this.players.get(q.id)?.team === r.team).map((q) => ({ floor: q.floor, pos: q.pos }));
  }

  /** 현관(GDD 4절 '승리', 최소형): 밤·free·현관 방 안, 조 열쇠 조각 RULES.KEYS_TO_WIN 개 이상, 조원 과반이 현관 방 안(모수 = 끊기지 않은 조원 — 잡힌 조원 포함,
   *  셈 = 현관 방 안의 free·숨은 조원). 통과하면 escape.
   *  초승달의 흔적을 하나라도 찾은 조(T5-102·T5-103)는 먼저 S exitAsk 를 받고, answer 를 실어 다시 보내면 나간다. 묻는 동안 현관 안 조원은 잡히지 않는다 */
  private onUseExit(p: Player, now: number, answer?: boolean): void {
    if (!p.sess) return;
    if (p.state !== 'free' || p.team < 1 || now < p.eatingUntil || !EXIT_ROOM || !inRoom(p, EXIT_ROOM)) return this.error(p.sess, 'notAllowed', '여기서는 할 수 없어요');
    let members = 0, inZone = 0;
    for (const q of this.players.values()) {
      if (q.team !== p.team || q.state === 'asleep') continue;
      members++;
      if ((q.state === 'free' || q.state === 'hidden') && inRoom(q, EXIT_ROOM)) inZone++;
    }
    const v = exitVerdict(this.prog(p.team), members, inZone);
    if (v !== 'ok') return this.error(p.sess, 'notAllowed', v === 'keys' ? '열쇠 조각이 모자라요' : v === 'majority' ? '조원이 절반 넘게 모여야 해요' : '이미 나갔어요');
    if (canAnswer(this.prog(p.team).solved)) {
      if (answer === undefined) {
        const until = now + SRV.EXIT_ASK_MS;
        if (!this.asked.has(p.team)) for (const q of this.players.values()) if (q.team === p.team && q.state !== 'asleep' && inRoom(q, EXIT_ROOM)) q.graceUntil = Math.max(q.graceUntil, until);
        this.asked.add(p.team);
        return this.toTeam(p.team, { t: 'exitAsk', until });
      }
      if (answer) { this.progress.set(p.team, { ...this.prog(p.team), answered: true }); this.own?.host.solved(this, 'answer', now); }
    }
    this.escape(p.team, now);
  }

  /** 조 탈출: 순위(먼저 나간 조 수 + 1)·SCORE.ESCAPE, 조원 모두(현관 밖·잡힘·졸음 포함) escaped → announce escape + 조 teamStatus + board.
   *  사람이 있는 조가 모두 나갔으면 판을 끝낸다 */
  private escape(team: number, now: number): void {
    let rank = 1;
    for (const g of this.progress.values()) if (g.escapedRank !== null) rank++;
    const low = this.mode === 'separate' ? this.teamRooms.get(team)?.low : undefined, stars = low ? STARS[low] : undefined;
    this.tells.drop(team);
    const outS = this.endsAt === null ? 0 : Math.max(0, Math.round(RULES.GAME_MIN * 60 - (this.endsAt - now) / 1000));      // 멈춘 시간은 endsAt 이 뒤로 밀려 빠진다
    this.progress.set(team, { ...this.prog(team), escapedRank: rank, outS, ...(stars ? { stars } : {}) });
    this.addScore(team, escapeScore(rank));
    const ids = new Set<number>();
    for (const q of this.players.values()) {
      if (q.team !== team) continue;
      ids.add(q.id);
      if (q.state === 'caught') this.wipe(q);   // 잡혀 있던 조원은 멋을 지킨 게 아니다(GDD 4-2)
      this.endSpare(q);                         // 봐주기로 닦던 조원도 틴트는 지운 것(T5-34)
      q.state = 'escaped'; q.caught = null; q.seat = null; q.hideSpot = null; q.rescue = null; q.mirror = null;
      this.addScore(team, styleScore(q.style));   // 멋을 유지한 채 탈출: 항목당 SCORE.STYLE(T4-7)
    }
    for (const q of this.players.values()) if (q.rescue && ids.has(q.rescue.target)) q.rescue = null;
    this.toAll({ t: 'announce', kind: 'escape', text: ESCAPE_TEXT.replaceAll('{team}', () => this.teamCall(team)) });
    this.toTeam(team, { t: 'teamStatus', status: this.statusOf(team) });
    this.toAll({ t: 'board', teams: this.teamStatus() });
    this.rosterDue = true;
    if (this.allOut()) this.end(now);
  }
  /** 남아 있는 학생들의 조가 모두 나갔다. 학생이 하나도 없으면 아니다(누가 다시 올 수 있다) */
  private allOut(): boolean {
    const live = new Set<number>();
    for (const q of this.players.values()) if (q.team >= 1) live.add(q.team);
    return live.size > 0 && [...live].every((t) => this.prog(t).escapedRank !== null);
  }

  // ---------------- 교사 ----------------
  admin(sess: Session, cmd: Extract<C2S, { t: 'admin' }>['cmd'], arg: string | number | undefined, now: number): void {
    const bad = () => this.error(sess, 'notAllowed', '지금은 할 수 없어요');
    switch (cmd) {
      case 'start': return this.phase === 'lobby' ? this.askStart(now) : bad();
      case 'teams': {   // 대기 중 방 개수 바꾸기(T3-20). 학생이 있는 방은 없애지 않는다: 앞의 빈자리로 옮기고(이름·난이도 그대로), 자리가 모자라면 줄이지 않는다(T5-105 검수)
        if (this.phase !== 'lobby' || typeof arg !== 'number' || !Number.isInteger(arg)) return bad();
        const n = clamp(arg, SRV.TEAMS_MIN, RULES.MAX_TEAMS);
        if (n === this.teams) return;
        const used = [...this.teamRooms.keys()].filter((t) => this.members(t) > 0).sort((a, b) => a - b);
        if (used.length > n) return this.error(sess, 'roomsInUse', '학생이 있는 방이 더 많아요');
        this.teams = n; this.scores = Array.from({ length: n }, () => 0);
        const free = Array.from({ length: n }, (_, i) => i + 1).filter((t) => !used.includes(t));
        for (const t of used) if (t > n) {
          const to = free.shift()!;
          this.teamRooms.set(to, this.teamRooms.get(t)!);
          for (const p of this.players.values()) if (p.team === t) p.team = to;
        }
        for (const t of [...this.teamRooms.keys()]) if (t > n) this.teamRooms.delete(t);
        this.toAll(this.setupMsg());
        return this.broadcastRoster();
      }
      case 'mode':
        if (this.phase !== 'lobby' || (arg !== 'shared' && arg !== 'separate')) return bad();
        if (arg === this.mode) return;
        this.mode = arg;
        return this.toAll(this.setupMsg());
      case 'difficulty':   // 난이도(T3-28): 대기 중에만. 일시정지 중에도 안 된다(판 도중 값이 바뀌면 공정하지 않다)
        if (this.phase !== 'lobby' || typeof arg !== 'string' || !(DIFFICULTIES as readonly string[]).includes(arg)) return bad();
        this.difficulty = arg as Difficulty;
        for (const r of this.teamRooms.values()) r.level = this.difficulty;      // 열린 방 모두(T5-105). 그 뒤 방마다 다시 고칠 수 있다
        return this.toAll(this.setupMsg());
      case 'rooms': {   // 방 미리 열기(T5-105): 조가 이미 정해진 반. 비어도 남고, 학생이 이름을 짓지 않은 방은 'N조'
        if (this.phase !== 'lobby') return bad();
        const want = typeof arg === 'number' ? [arg] : Array.from({ length: this.teams }, (_, i) => i + 1);
        for (const t of want) if (Number.isInteger(t) && t >= 1 && t <= this.teams) { const r = this.teamRooms.get(t); if (r) r.keep = true; else this.openRoom(t, { keep: true }); }
        return this.tidyRooms();
      }
      case 'pause':
        if (this.phase !== 'playing' || this.endsAt === null) return bad();
        this.remainMs = Math.max(0, this.endsAt - now); this.endsAt = null; this.pausedAt = now;
        for (const p of this.players.values()) p.rescue = null;   // 일시정지 화면이 손 떼기(hold=false)를 가로챌 수 있다 → 재개 후 다시 눌러야
        return this.setPhase('paused');
      case 'resume':
        if (this.phase !== 'paused') return bad();
        this.endsAt = now + this.remainMs;
        for (const team of this.tells.shift(now - this.pausedAt, this.pausedAt)) for (const p of this.players.values()) if (p.team === team) this.sendTell(p, now);      // phase 보다 먼저: 화면이 다시 움직이기 전에 늦춘 시각을 알게(T5-125)
        this.setPhase('playing');
        this.resendOpens(now);
        return this.shiftTimers(now - this.pausedAt);
      case 'end': return this.phase === 'ended' ? bad() : this.end(now);
      case 'new': return bad();   // 새 판은 Hub 가 받는다(T3-17). 여기 오면 지금 수업이 아닌 방
      case 'kick': case 'bar': {
        const p = this.players.get(Number(arg));
        return p ? this.kick(p, now, cmd === 'bar') : bad();
      }
      case 'unbar': this.barred.clear(); return this.tellBarred();
      default: return bad();   // hold·open·finish·class·clear 는 자유롭게 하는 수업만(hall.ts)
    }
  }

  /** 교사가 학생 조를 옮긴다(판이 끝나기 전까지, T2-5a ③). 정원은 보지 않는다(T3-20).
   *  낮 컷 도중이면 새 조의 다음 좌석으로 옮기고 새 조 clue 로 intro 를 다시 보낸다. 밤에 옮기면 좌석 없음(졸음 이동은 새 조 문 앞),
   *  그 사람의 구출은 취소되고, separate 모드면 새 조의 세계로 간다(사물 상태를 obj 로 맞춰 준다, 그 세계 교무부장님이 없으면 교무실에 새로). */
  protected setTeam(sess: Session, id: number, team: number, now: number): void {
    const p = this.players.get(id);
    if (this.phase === 'ended' || !p) return this.error(sess, 'notAllowed', '지금은 조를 옮길 수 없어요');
    if (team === p.team) return;
    if (!checkTeacherMove(team, this.teams).ok) return this.error(sess, 'notAllowed', '그런 조가 없어요');
    if (this.phase !== 'lobby' && this.prog(team).escapedRank !== null) return this.error(sess, 'notAllowed', '이미 나간 조예요');
    const from = this.worldKey(p);
    if (!this.teamRooms.has(team)) this.openRoom(team, { keep: true, low: this.phase === 'lobby' ? null : this.difficulty });
    p.team = team; p.rescue = null;
    if (this.phase !== 'lobby' && !this.liveTeams.includes(team)) { this.liveTeams.push(team); this.liveTeams.sort((a, b) => a - b); }
    if (this.phase === 'intro') {
      p.desk = this.freeDesk(team, p);
      this.place(p, this.restSpot(team, p.desk, p.id), 'spawn', now);
      if (p.sess) this.sendIntro(p.sess, team, now);
    } else if (this.phase !== 'lobby') p.desk = null;
    for (const q of this.players.values()) if (q.rescue?.target === p.id) q.rescue = null;
    const to = this.worldKey(p);
    if (to !== 0 && !this.chasers.has(to)) this.chasers.set(to, this.newChaser(to));
    if (from !== to) {
      if (p.state === 'hidden') { p.state = 'free'; p.hideSpot = null; }
      const a = this.world(from), b = this.world(to), out: Session[] = p.sess ? [p.sess] : [];
      for (const oid of new Set([...a.states.keys(), ...b.states.keys()])) {
        const o = OBJECTS.get(oid);
        if (!o) continue;
        const ns = b.states.get(oid) ?? o.def.state;
        if (ns !== (a.states.get(oid) ?? o.def.state)) this.sendRaw(out, JSON.stringify({ t: 'obj', id: oid, state: ns } satisfies S2C));
      }
      // 잡혀 있던 학생은 새 세계의 빈 대기석으로(T3-10 ④: 옛 자리 번호 그대로면 새 조 학생과 한 자리에 겹친다)
      if (p.state === 'caught') this.place(p, this.seatFor(p), 'caught', now);
    }
    // 밤에 옮긴 학생 본인에게 새 조 진행(T4-0 ⑦ ④) — 메모·아이템이 새 조 것으로
    if ((this.phase === 'playing' || this.phase === 'paused') && p.sess) { this.send(p.sess, { t: 'teamStatus', status: this.statusOf(team) }); this.sendTell(p, now); }
    this.tidyRooms();
    this.broadcastRoster();
  }

  /** 교사 관전 시작·바꾸기·그만두기(T3-16). 없는 대상·끝난 판은 error notAllowed. 시작·바꿀 때 watching + 그 세계 objs */
  /** 이 판을 따라가던 교사에게 그만 보인다고 알린다(판이 끝났거나 없어졌다, T5-143) */
  dropWatchers(): void {
    for (const [sess, w] of [...this.watches]) if (w.by === TEACHER_ID) { this.watches.delete(sess); this.send(sess, { t: 'watching', target: null, world: null, gone: true }); }
  }
  onWatch(sess: Session, target: WatchTarget | null): void {
    if (target === null) {
      this.watches.delete(sess);
      return this.send(sess, { t: 'watching', target: null, world: null });
    }
    const at = this.phase === 'ended' || this.phase === 'lobby' ? null : this.locate(target);   // 대기 중에는 위치가 없다(T3-20)
    if (!at) return this.error(sess, 'notAllowed', '지금은 따라갈 수 없어요');
    this.watches.set(sess, { target, wk: at.wk, f: at.f, by: TEACHER_ID });
    this.send(sess, { t: 'watching', target, world: at.wk });
    this.send(sess, { t: 'objs', s: diffs(this.world(at.wk)) });
  }

  /** 탈출한 학생의 관전(T4-10, GDD 4절 '탈출한 뒤'): 밤·일시정지에 escaped 학생만. 대상은 교무부장님 또는 아직 안 나간·안 끊긴 학생,
   *  그 밖의 대상은 볼 만한 교무부장님으로 바꿔 답한다(재접속 때 net 이 옛 대상을 다시 보내도 화면이 비지 않게).
   *  조마다 학교가 따로면(separate, T5-104) 내 학교는 비었으니 아직 누가 남은 조의 학교를 본다 — 남의 세계이므로 objs 도 보낸다 */
  private onStudentWatch(p: Player, sess: Session, target: WatchTarget | null): void {
    if (p.state !== 'escaped' || (this.phase !== 'playing' && this.phase !== 'paused')) return this.error(sess, 'notAllowed', '교사만 할 수 있어요');
    if (target === null) {
      this.watches.delete(sess);
      return this.send(sess, { t: 'watching', target: null, world: null });
    }
    const wk = this.worldKey(p);
    const want = this.studentTargetOk(target, wk) ? target : this.studentDefault(wk, this.watches.get(sess)?.wk);
    const at = this.locate(want);
    if (!at) return this.error(sess, 'notAllowed', '지금은 따라갈 수 없어요');
    this.watches.set(sess, { target: want, wk: at.wk, f: at.f, by: p.id });
    this.send(sess, { t: 'watching', target: want, world: at.wk });
    if (this.mode === 'separate') this.send(sess, { t: 'objs', s: diffs(this.world(at.wk)) });
  }

  /** separate: 아직 학교에 있는(탈출하지도 끊기지도 않은) 학생이 있는 조인가 */
  private someoneIn(team: number): boolean {
    for (const q of this.players.values()) if (q.team === team && q.state !== 'escaped' && q.state !== 'asleep') return true;
    return false;
  }
  /** 대상이 없거나 사라졌을 때 볼 교무부장님: 공용은 그 한 분, separate 는 보던 조(near)에 아직 누가 있으면 그대로, 아니면 아직 누가 남은 첫 조의.
   *  남은 사람이 모두 끊겨 있으면 보던 곳에 머문다 */
  private studentDefault(wk: number, near?: number): { c: number } {
    if (this.mode !== 'separate') return { c: wk };
    const some = [...this.chasers.keys()].filter((t) => this.someoneIn(t)).sort((a, b) => a - b);
    return { c: near !== undefined && some.includes(near) ? near : some[0] ?? near ?? wk };
  }

  /** 탈출한 학생이 따라갈 수 있는 대상: 자기 세계의 교무부장님, 또는 탈출하지도 끊기지도(asleep) 않은 학생(roster 로 보이는 그대로) */
  private studentTargetOk(target: WatchTarget, wk: number): boolean {
    if ('c' in target) return this.mode === 'separate' ? this.chasers.has(target.c) && this.someoneIn(target.c) : target.c === wk;
    const q = this.players.get(target.p);
    return !!q && q.team >= 1 && q.state !== 'escaped' && q.state !== 'asleep';
  }

  /** 관전 대상이 지금 있는 세계·층. 없으면 null(강퇴된 학생, 사라진 세계의 교무부장님). 끊긴(졸음) 학생은 몸이 남아 있어 계속 따라간다 */
  private locate(target: WatchTarget): { wk: number; f: FloorId } | null {
    if ('p' in target) {
      const p = this.players.get(target.p);
      return p ? { wk: this.worldKey(p), f: p.f } : null;
    }
    const c = this.chasers.get(target.c);
    return c ? { wk: target.c, f: c.floor } : null;
  }

  /** 틱마다 관전 대상의 세계·층을 다시 본다: 세계가 바뀌면 watching + objs, 대상이 사라지면 watching null(gone) */
  private updateWatches(): void {
    for (const [sess, w] of this.watches) {
      if (w.by !== TEACHER_ID && !this.studentTargetOk(w.target, w.wk)) {   // 탈출한 학생: 따라가던 학생이 나가거나 끊기면 교무부장님으로(T4-10). 그 조가 다 나갔으면 다른 조 학교로
        const next = this.studentDefault(w.wk, w.wk), same = 'c' in w.target && w.target.c === next.c;
        w.target = next;
        if (!same && next.c === w.wk) this.send(sess, { t: 'watching', target: next, world: w.wk });      // 세계가 바뀌면 아래에서 objs 와 함께
      }
      const at = this.locate(w.target);
      if (!at) {
        this.watches.delete(sess);
        this.send(sess, { t: 'watching', target: null, world: null, gone: true });
        continue;
      }
      w.f = at.f;
      if (at.wk !== w.wk) {
        w.wk = at.wk;
        this.send(sess, { t: 'watching', target: w.target, world: at.wk });
        this.send(sess, { t: 'objs', s: diffs(this.world(at.wk)) });
      }
    }
  }

  /** 일시정지 동안 개인 시계(코코아·무적·구출·간식)는 흐르지 않는다. 잡힌 사람의 늦춘 releaseAt 은 caught 로 다시 알린다 */
  private shiftTimers(ms: number): void {
    for (const [wk, t] of this.broadcastAt) this.broadcastAt.set(wk, t + ms);
    for (const p of this.players.values()) {
      if (p.graceUntil > this.pausedAt) p.graceUntil += ms;
      if (p.eatingUntil > this.pausedAt) p.eatingUntil += ms;
      if (p.rescue) p.rescue.since += ms;
      if (p.mirror) p.mirror.at += ms;
      if (p.wipeSince !== null) p.wipeSince += ms;
      if (p.spare) { p.spare.since += ms; p.spare.until += ms; this.announceSpared(p); }
      if (p.state === 'asleep' && !p.movedAsleep) p.asleepSince = p.asleepSince < this.pausedAt ? p.asleepSince + ms : this.pausedAt + ms;
      if (p.state === 'caught' && p.caught) {
        p.caught.releaseAt += ms;
        this.announceCaught(p);
      }
    }
  }

  /** counts[i] = i+1조 인원 */
  private teamCounts(): number[] {
    const counts = Array.from({ length: this.teams }, () => 0);
    for (const p of this.players.values()) if (p.team >= 1 && p.team <= this.teams) counts[p.team - 1]!++;
    return counts;
  }

  protected members(team: number, except?: Player): number {
    let n = 0;
    for (const q of this.players.values()) if (q.team === team && q !== except) n++;
    return n;
  }

  /** 시작 때 1명 이상 있던 조 중 인원이 가장 적은 조(같으면 번호 작은 조). 컷 도중·밤 중 첫 입장(GDD 3-2) */
  private autoTeam(): number {
    const every = this.liveTeams.length ? this.liveTeams : Array.from({ length: this.teams }, (_, i) => i + 1);
    const inside = every.filter((t) => this.prog(t).escapedRank === null), live = inside.length ? inside : every;      // 이미 나간 조에 들어가면 혼자 남아 나갈 수도 없다(T5-104)
    const all = this.teamCounts();
    return live[autoAssign(live.map((t) => all[t - 1] ?? 0), 1)[0]! - 1]!;
  }

  /** 그 조에서 아직 아무도 쓰지 않는 가장 작은 좌석 번호(except = 옮겨 오는 본인) */
  private freeDesk(team: number, except?: Player): number {
    const used = new Set<number>();
    for (const q of this.players.values()) if (q !== except && q.team === team && q.desk !== null) used.add(q.desk);
    let k = 0;
    while (used.has(k)) k++;
    return k;
  }

  /** 좌석이 있으면 좌석, 없으면 시작 교실 문 앞(교실이 없으면 밤 시작 층 복도) */
  private restSpot(team: number, desk: number | null, i: number): Spot {
    return (desk !== null ? seatSpot(team, desk) : doorSpot(team, i)) ?? this.spawnSpot(SRV.NIGHT_FLOOR, i);
  }

  /** 그 세계의 밤 교무부장님: 대기 방(교무실) 가운데에서 PATROL. 판마다 같은 자리(GDD 3-2) */
  private newChaser(wk: number): ChaserState {
    const c = createChaser(HOLD.floor, roomCenter(HOLD), this.seed(wk), 0, 'PATROL', 'main', DIFFICULTY[this.levelOf(wk)]);
    return wk > 0 ? { ...c, roam: true } : c;      // 조마다 한 명(T5-104)
  }

  protected setupMsg(): S2C { return { t: 'setup', teams: this.teams, mode: this.mode, difficulty: this.difficulty, rooms: this.roomList() }; }

  /** S intro(낮 한 컷 시작 신호). team 0 = 교사(clue 없음) */
  private sendIntro(sess: Session, team: number, now: number): void {
    if (this.introAt === null || this.nightAt === null) return;
    const m: S2C = { t: 'intro', ts: now, at: this.introAt, nightAt: this.nightAt };
    this.send(sess, team >= 1 ? { ...m, clue: startClue(PUZZLES, this.code, team) } : m);
  }

  /** 아직 3D 를 준비하는 기기 수(접속 중이고 C load 로 알린 기기만, T5-85) */
  private loadingCount(): number {
    let n = 0;
    for (const p of this.players.values()) if (p.sess && p.load !== null && p.load < 100) n++;
    return n;
  }
  protected onLoad(p: Player, pct: number, now: number): void {
    if (this.phase !== 'lobby') return;
    const was = p.load;
    p.load = pct;
    if ((was === null || was < 100) !== (pct < 100) || was === null) this.rosterDue = true;   // 교사 화면의 '준비 중' 표시는 시작·끝에만 바뀐다(중간 정도는 roster 로 뿌리지 않는다)
    if (this.starting) this.checkStart(now);
  }
  /** 교사 '시작'(T5-85): 준비 중인 기기가 있으면 다 될 때까지(최대 readyWaitMs) 기다렸다 시작한다 — 느린 태블릿도 낮 컷을 처음부터 같이 본다. 다시 누르면 바로 */
  private askStart(now: number): void {
    if (this.starting || this.loadingCount() === 0) return this.start(now);
    this.starting = { until: now + this.readyWaitMs, left: -1 };
    this.checkStart(now);
  }
  private checkStart(now: number): void {
    const s = this.starting;
    if (!s) return;
    const left = this.loadingCount();
    if (left === 0 || now >= s.until) return this.start(now);
    if (left !== s.left) { s.left = left; this.toAll({ t: 'starting', left, until: s.until }); }
  }

  /** 방을 안 고른 학생(none)을 열린 방(open)의 빈자리부터 넣고, 한 방에 SEATS_FULL 명이 넘게 되면 닫힌 번호(closed)로 방을 더 연다 */
  protected seat(none: Player[], open: number[], closed: number[]): void {
    if (!none.length) return;
    const base = open.length, total = open.reduce((n, t) => n + this.members(t), none.length);
    const slots = (k: number) => [...open, ...closed.slice(0, k)].sort((a, b) => a - b), count = (t: number) => this.members(t);
    let more = Math.min(closed.length, Math.max(base ? 0 : 1, Math.ceil(total / SRV.SEATS_FULL) - base));
    // 새로 연 방에 한두 명만 앉게 되고 이미 있는 방의 여섯째 자리로 다 들어가면 그 방은 열지 않는다(혼자 밤을 보내지 않게)
    const fill = (k: number) => { const c = slots(k).map(count); for (const i of autoAssign(c, none.length)) c[i - 1]!++; return c; };
    while (more > 0 && Math.min(...fill(more)) < 3 && base + more > 1 && Math.max(...fill(more - 1)) <= RULES.MAX_PER_TEAM) more--;
    for (const t of closed.slice(0, more)) this.openRoom(t);
    const to = slots(more);
    autoAssign(to.map(count), none.length).forEach((i, k) => { none[k]!.team = to[i - 1]!; });
  }

  /** 교사 '시작'(GDD 3-1·3-2, T3-20): 조 확정(미정 자동 배정) → 좌석 배정(조 안 순번) → 낮 한 컷 INTRO_S. 밤 시계는 beginNight 부터 */
  private start(now: number): void {
    this.starting = null; this.warned = false;
    // 1) 조 미정 → 인원 적은 조부터 (GDD 3-1). 0명인 조는 그 판에 없는 조
    //    열린 방의 빈자리부터 넣되, 한 방에 SEATS_FULL 명이 넘게 되면 방을 더 연다('N조', T5-105)
    this.seat([...this.players.values()].filter((p) => p.team < 1 || p.team > this.teams), [...this.teamRooms.keys()], this.freeTeams(''));
    const counts = this.teamCounts();
    this.liveTeams = counts.flatMap((n, i) => (n > 0 ? [i + 1] : []));
    for (const t of [...this.teamRooms.keys()]) if (!this.liveTeams.includes(t)) this.teamRooms.delete(t);
    for (const t of this.liveTeams) { const r = this.teamRooms.get(t) ?? this.openRoom(t); r.low = r.level; }
    this.toAll(this.setupMsg());
    // 2) 사물은 처음 상태로(대기 중에는 조작이 없지만 새 판 안전)
    for (const [id, state] of resetWorld(this.world(0), OBJECTS)) this.toWorld(0, { t: 'obj', id, state });
    if (this.mode === 'separate') for (const t of this.liveTeams) this.worlds.set(t, createWorld());
    // 3) 교무부장님: 세계마다 대기 방(교무실) 가운데. 컷 동안은 움직이지 않는다
    this.chasers.clear(); this.broadcastAt.clear(); this.broadcastUsed.clear(); this.lures.clear(); this.rushes.clear(); this.visits.clear(); this.tells.clear(); this.asked.clear(); this.calls.clear(); this.hides.clear();
    if (this.mode === 'separate') for (const t of this.liveTeams) this.chasers.set(t, this.newChaser(t));
    else this.chasers.set(0, this.newChaser(0));
    this.scores = Array.from({ length: this.teams }, () => 0);
    this.progress.clear(); this.fails.clear(); this.syncs.clear(); this.syncWaits.clear();
    // 4) 낮 한 컷 시작: 타이머는 아직
    this.phase = 'intro'; this.endsAt = null;
    this.introAt = now; this.nightAt = now + RULES.INTRO_S * 1000;
    this.toAll({ t: 'phase', phase: this.phase, endsAt: null });
    this.broadcastRoster();
    // 5) 좌석: 조마다 id 순(들어온 순서)으로 0, 1, 2… → 그 조 5층 3-N반 classroomSeats[k]
    const next = new Map<number, number>();
    for (const p of [...this.players.values()].sort((a, b) => a.id - b.id)) {
      const k = next.get(p.team) ?? 0;
      next.set(p.team, k + 1);
      p.desk = k;
      p.chalk = null; p.tryAt = -Infinity; p.eatingUntil = 0; p.graceUntil = 0; p.rescue = null; p.hideSpot = null; p.spare = null; p.spares = 0; p.flash = true;
      if (p.state === 'hidden') p.state = 'free';
      this.place(p, this.restSpot(p.team, k, p.id), 'spawn', now);
    }
    // 6) 시작 신호: 학생은 자기 조 사물함 clue 와 함께
    for (const p of this.players.values()) if (p.sess) this.sendIntro(p.sess, p.team, now);
    for (const t of this.teachers) this.sendIntro(t, 0, now);
  }

  /** 낮 컷이 끝났다: 밤 시계 0초(B0). 27분 타이머·첫 OPENING_S 는 여기서부터 */
  private beginNight(): void {
    const at = this.nightAt ?? 0;
    this.phase = 'playing';
    for (const r of this.teamRooms.values()) r.low = r.level;      // 별은 밤 동안의 난이도로 센다(낮 컷에서 바꾼 것은 그대로 받아들임)
    this.endsAt = at + RULES.GAME_MIN * 60_000;
    this.lastBoard = at;
    this.toAll({ t: 'phase', phase: this.phase, endsAt: this.endsAt });
    this.toAll({ t: 'announce', kind: 'story', text: (LINES.prologue ?? []).join('\n') });
    this.toAll({ t: 'board', teams: this.teamStatus() });
    // 학생마다 자기 조 진행(T4-0 ⑦ ②, 빈 진행이어도 — 메모가 그려지는 첫 값)
    for (const p of this.players.values()) if (p.sess && p.team >= 1) this.send(p.sess, { t: 'teamStatus', status: this.statusOf(p.team) });
    this.own?.host.changed();      // 교사 화면의 '몇 분째'와 단추(T5-143)
  }

  end(now: number): void {
    this.starting = null;
    this.phase = 'ended'; this.endsAt = null; this.endedAt = now;
    this.toAll({ t: 'phase', phase: this.phase, endsAt: null });
    this.toAll({ t: 'end', teams: this.teamStatus() });
    this.own?.host.ended(this, now);
  }

  /** 방을 정리할 때: 남은 연결을 모두 code 로 닫는다(클라는 재접속하지 않는다) */
  closeAll(code: number): void {
    const all: Session[] = [...this.teachers];
    for (const p of this.players.values()) if (p.sess) { all.push(p.sess); p.sess = null; }
    this.teachers.clear(); this.watches.clear();
    for (const s of all) { s.room = null; s.pid = null; try { s.conn.close(code); } catch { /* 끊김 */ } }
  }

  /** 이 기기는 아직 막혀 있나(T5-117) */
  isBarred(device: string | undefined, now: number): boolean {
    const b = device ? this.barred.get(device) : undefined;
    if (!b) return false;
    if (now < b.until) return true;
    this.barred.delete(device!); this.tellBarred();
    return false;
  }
  protected barredMsg(): S2C { return { t: 'barred', names: [...this.barred.values()].map((b) => b.name) }; }
  private tellBarred(): void { const m = this.barredMsg(); for (const s of this.teachers) this.send(s, m); }

  protected kick(p: Player, now: number, bar = false): void {
    const s = p.sess;
    this.players.delete(p.id);
    this.forget(p.token);
    if (bar && p.device) { this.barred.set(p.device, { name: p.name, until: now + SRV.BAR_MS }); this.tellBarred(); }
    if (s) { this.send(s, { t: 'kicked', ...(bar && p.device ? { barred: true as const } : {}) }); this.watches.delete(s); s.room = null; s.pid = null; s.conn.close(CLOSE.KICKED); }
    if (this.connections() === 0) this.emptySince = now;
    this.tidyRooms();
    this.broadcastRoster();
    if ((this.phase === 'playing' || this.phase === 'paused') && this.allOut()) this.end(now);      // 안에 남은 마지막 학생을 내보냈다
  }

  private setPhase(phase: Phase): void {
    this.phase = phase;
    this.toAll({ t: 'phase', phase, endsAt: this.endsAt });
  }

  // ---------------- 루프 ----------------
  tick(now: number): void {
    this.ticks++;
    const dt = this.lastTick === null ? 1 / NET.TICK_HZ : clamp((now - this.lastTick) / 1000, 0, SRV.MAX_DT_S);
    this.lastTick = now;
    if (this.lookAt && now >= this.lookAt) this.rosterDue = true;
    if (this.rosterDue) { this.rosterDue = false; this.broadcastRoster(); }
    else if (this.boardDue) { this.boardDue = false; this.lastBoard = now; this.toAll({ t: 'board', teams: this.teamStatus() }); }
    if (this.starting) this.checkStart(now);
    if (this.phase === 'lobby' && !this.own && this.ticks % NET.TICK_HZ === 0) this.passHeads(now);      // 자유롭게 하는 수업의 방장은 대기실이 정한다
    if (this.phase === 'intro' && this.nightAt !== null && now >= this.nightAt) this.beginNight();
    for (const k of expiredSyncWaits(this.syncWaits, now)) {          // 동시 스위치 마감 지남 → 같은 조에 취소 한 번(T4-1b)
      const w = this.syncWaits.get(k)!;
      this.syncWaits.delete(k); this.syncs.delete(k);
      this.toTeam(w.team, { t: 'syncWait', puzzle: w.puzzle, room: '', until: 0 });
    }
    // 사물 시간 경과 (밤만 — 대기·컷에는 조작이 없다)
    if (this.phase === 'playing') {
      for (const [wk, w] of this.worlds) {
        const s = stepWorld(w, OBJECTS, now);
        for (const [id, state] of s.changes) this.toWorld(wk, { t: 'obj', id, state });
        for (const n of s.noises) this.noise(wk, n.e.floor, n.e.def.pos, n.kind);
      }
    }
    if (this.phase === 'playing') {
      // 끊긴 사람은 ASLEEP_MOVE_S 뒤 자기 좌석(없으면 시작 교실 문 앞)으로 (ARCHITECTURE 4절)
      for (const p of this.players.values()) {
        if (p.state === 'asleep' && !p.movedAsleep && now - p.asleepSince >= SRV.ASLEEP_MOVE_S * 1000) {
          p.movedAsleep = true;
          this.place(p, this.restSpot(p.team, p.desk, p.id), 'spawn', now);
        }
      }
      this.stepStyles(now);
      this.stepRescues(now);
      this.tells.step(now, dt, this.host);
      this.stepChasers(now, dt);   // 컷(intro) 동안은 교무실에 서 있다
    }
    if (this.phase === 'playing' && this.endsAt !== null && !this.warned && now >= this.endsAt - RULES.TIME_WARN_MIN * 60_000) {   // B4 5분 전: 방송 차임 + 혼잣말 한 번
      this.warned = true;
      this.toAll({ t: 'announce', kind: 'timeWarn', text: CHASER_LINES.fiveMin?.[0] ?? '' });
    }
    if (this.phase === 'playing' && this.endsAt !== null && now >= this.endsAt) this.end(now);
    if (this.phase === 'ended' || this.phase === 'lobby') { this.noises = []; return; }   // 대기 중에는 위치를 주고받지 않는다(T3-20)
    if (this.watches.size) this.updateWatches();
    this.broadcastSnaps(now);
    if (this.ticks % TEAM_EVERY === 0) { this.broadcastTeams(); this.broadcastOverview(now); }
    if (this.phase !== 'paused') this.broadcastHints(now);
    if (this.phase === 'playing' && now - this.lastBoard >= SRV.BOARD_S * 1000) {
      this.lastBoard = now;
      this.toAll({ t: 'board', teams: this.teamStatus() });
    }
    this.noises = [];
  }

  /** 구출 진행: 조건이 깨지면 취소, RESCUE_HOLD_S 채우면 풀어 준다(구출자 조 +SCORE.RESCUE) */
  private stepRescues(now: number): void {
    for (const p of this.players.values()) {
      const r = p.rescue;
      if (!r) continue;
      const q = this.players.get(r.target);
      if (!p.sess || p.state !== 'free' || !q || q.state !== 'caught' || q.team !== p.team || !inRoom(p, HOLD)) { p.rescue = null; continue; }
      if (styleCount(q.style) > 0) { r.since = now; continue; }   // 화장을 지운 뒤에야 구출(GDD 4-2). 누르고 있으면 다 지운 때부터 센다(전에는 거절해 다시 눌러야 했다, T5-92)
      if (now - r.since < RULES.RESCUE_HOLD_S * 1000) continue;
      p.rescue = null;
      this.addScore(p.team, SCORE.RESCUE);
      this.release(q, p.id, now);
      this.boardDue = true;
    }
  }

  /** 세계마다 교무부장님 한 틱: 그 세계 플레이어·소리·사물 상태·방송·부름 → 사물 되돌림·잡힘·낮 대사 */
  private stepChasers(now: number, dt: number): void {
    const speedMul = (wk: number) => 1 + DIFFICULTY[this.levelOf(wk)].SPEEDUP_MAX * this.elapsed(now);
    const lures = this.lures, calls = this.calls, hides = this.hides;
    this.lures = new Map(); this.calls = new Map(); this.hides = new Map();
    for (const [wk, c] of this.chasers) {
      if (this.standsStill(wk, now)) {      // 그 조가 이야기를 보는 동안과 그 뒤 잠깐(T5-125): 쫓던 중이어도 그 자리에 서 계신다. 못 들은 것은 움직이실 때 듣는다
        const l = lures.get(wk), k = calls.get(wk), h = hides.get(wk);
        if (l) this.lures.set(wk, l); if (k) this.calls.set(wk, k); if (h) this.hides.set(wk, h);
        continue;
      }
      const players: ChaserPlayer[] = [];
      for (const p of this.players.values()) if (this.worldKey(p) === wk) players.push(this.chaserPlayer(p, now));
      const w = this.world(wk);
      const r = stepChaser(this.hurry(wk, c, players, dt, w.states), {
        layout: LAYOUT, players, dt, speedMul: speedMul(wk), objs: w.states,
        noises: this.noises.filter((n) => n.world === wk),
        broadcast: lures.get(wk), calls: calls.get(wk), hid: hides.get(wk),
        rush: this.rushAims(wk, players, dt), tour: this.rushes.get(wk)?.tour,
        hold: players.some((q) => q.state === 'caught') ? { floor: HOLD.floor, x0: HOLD.rect.x0, x1: HOLD.rect.x1 } : null,
        avoid: this.elapsed(now) * RULES.GAME_MIN * 60 < CHASER.OPENING_S ? SRV.NIGHT_FLOOR : undefined,
      });
      this.chasers.set(wk, r.state);
      if (r.state.rushAt === r.state.t) this.rushes.delete(wk);   // 뛰기 시작했다(한 번)
      for (const e of r.events) {
        if (e.t === 'obj') {
          const o = OBJECTS.get(e.id);
          if (o && setState(w, o, e.state, now)) this.toWorld(wk, { t: 'obj', id: e.id, state: e.state });
        } else if (e.t === 'caught') {
          const p = this.players.get(e.id);
          if (p && (p.state === 'free' || p.state === 'hidden')) {
            if (canSpare(p.style, p.spares)) this.sparePlayer(p, now);   // 틴트 봐주기(T5-34): 교무실 대신 그 자리에서 닦기
            else this.catchPlayer(p, now, e.line ?? 'caught');
          }
        } else if (e.t === 'hideOpen') {   // 은신처 열기(T3-69): 그 세계·층 플레이어 + 관전 교사. start 의 doneAt = 지금 + left
          this.toWorldFloor(wk, r.state.floor, e.step === 'start'
            ? { t: 'hideOpen', f: r.state.floor, spot: e.spot, why: e.why, step: 'start', doneAt: now + Math.round(e.left * 1000) }
            : { t: 'hideOpen', f: r.state.floor, spot: e.spot, why: e.why, step: 'end', found: e.found });
        } else if (e.t === 'chaserSay') {   // 은신처 대사 sawHide·checkHide·emptyHide
          this.chaserSay(wk, r.state.floor, e.key, e.to);
        } else if (e.t === 'daySay') {   // DAY 모드 두뇌만 낸다 — T3-20부터 서버에 DAY 교무부장님이 없어 오지 않는다
          this.chaserSay(wk, r.state.floor, e.key, e.to);
        } else if (e.t === 'call') {   // 보조 순찰자(Q-9, 아직 방에 두지 않음) → 다음 틱 교무부장님에게
          const l = this.calls.get(wk) ?? [];
          l.push(e.at); this.calls.set(wk, l);
        }
      }
    }
  }

  /** 잡힘(GDD 4절): 대기 방으로, 조 −50, 방 전체에 caught(코코아 releaseAt). 은신처에서 데려가면 대사는 foundHide(T3-69) */
  private catchPlayer(p: Player, now: number, key: 'caught' | 'foundHide' = 'caught'): void {
    // 멋 부린 학생은 그 멋을 알아보는 대사(lines.style.spotNight, T4-7). 은신처에서 데려갈 때는 foundHide 그대로
    const line = (key === 'caught' ? spotLine(p.style, Math.random()) : '') || pickChaserLine(CHASER_LINES, key, Math.random());
    p.state = 'caught'; p.hideSpot = null; p.rescue = null; p.eatingUntil = 0; p.mirror = null; p.spare = null;
    // 지우기는 저절로(T5-34): 틴트 닦기 → 귀걸이 빼기(officeWipeMs). 후드만이면 바로 반납
    p.wipeSince = styleCount(p.style) > 0 ? now : null;
    if (p.wipeSince !== null && officeWipeMs(p.style) <= 0) this.wipe(p);
    p.caught = { line, releaseAt: now + RULES.SELF_RELEASE_S * 1000 };
    this.addScore(p.team, SCORE.CAUGHT);
    this.place(p, this.seatFor(p), 'caught', now);
    this.announceCaught(p);
    this.rosterDue = true; this.boardDue = true;
  }

  /** 틴트 봐주기(T5-34, GDD 4-2 '다음 판 규칙'): 교무실 대신 그 자리에서 STYLE.WIPE_S 닦고 풀려남. 숨어 있었으면 나온다.
   *  잡힘 −50·코코아·자리 옮김 없음. 닦는 동안 + RESCUE_GRACE_S 무적, 닦는 동안 제자리(eatingUntil). 다 닦으면 stepStyles → endSpare */
  private sparePlayer(p: Player, now: number): void {
    p.spares++;
    if (p.state === 'hidden') { p.state = 'free'; p.hideSpot = null; }
    p.rescue = null; p.mirror = null;
    const until = now + STYLE.WIPE_S * 1000;
    p.spare = { since: now, until };
    p.eatingUntil = until; p.eatAt = { f: p.f, x: p.x, z: p.z };
    p.graceUntil = until + CHASER.RESCUE_GRACE_S * 1000;
    this.announceSpared(p);
    this.rosterDue = true;
  }
  private sparedMsg(p: Player): S2C {
    return { t: 'spared', id: p.id, line: SPARE_LINE, until: p.spare?.until ?? 0 };
  }
  /** S spared: 방 전체(교사 포함) */
  private announceSpared(p: Player): void {
    const to: Session[] = [...this.teachers];
    for (const q of this.players.values()) if (q.sess) to.push(q.sess);
    if (to.length) this.sendRaw(to, JSON.stringify(this.sparedMsg(p)));
  }

  /** S caught(잡힘·재개 때 늦춘 releaseAt): 방 전체에는 clue 없이, 잡힌 본인에게만 대기석 달력 clue 를 실어(T4-0 ③) */
  private announceCaught(p: Player): void {
    const to: Session[] = [...this.teachers];
    for (const q of this.players.values()) if (q.sess && q !== p) to.push(q.sess);
    if (to.length) this.sendRaw(to, JSON.stringify(this.caughtMsg(p, false)));
    this.send(p.sess, this.caughtMsg(p, true));
  }
  private caughtMsg(p: Player, self: boolean): S2C {
    const m: S2C = { t: 'caught', id: p.id, line: p.caught?.line ?? '', releaseAt: p.caught?.releaseAt ?? 0 };
    const clue = self && HOLD_PUZZLE && p.team >= 1 ? pickVariant(HOLD_PUZZLE, this.code, p.team)?.clue : undefined;
    return clue ? { ...m, clue } : m;
  }

  /** 그 세계에서 비어 있는 첫 대기석(p.seat 에 적는다). 자리가 모자라면 holdSpot */
  private seatFor(p: Player): Spot {
    const wk = this.worldKey(p), used = new Set<number>();
    for (const q of this.players.values()) if (q !== p && q.state === 'caught' && q.seat !== null && this.worldKey(q) === wk) used.add(q.seat);
    const i = HOLD_SEATS.findIndex((_, k) => !used.has(k));
    p.seat = i >= 0 ? i : null;
    const seat = i >= 0 ? HOLD_SEATS[i]! : null;
    return seat ? { f: HOLD.floor, x: r2(seat.x), z: r2(seat.z), yaw: r2(seatYaw(seat.x, seat.z)) } : holdSpot(p.id);
  }

  /** 풀려남(구출 by=구출자 / 스스로 by=null): 대기 방 문 앞 + RESCUE_GRACE_S 무적 */
  private release(p: Player, by: number | null, now: number): void {
    p.state = 'free'; p.caught = null; p.seat = null; p.graceUntil = now + CHASER.RESCUE_GRACE_S * 1000;
    this.place(p, releaseSpot(p.id), 'release', now);
    if (!p.sess) { p.wasState = 'free'; p.state = 'asleep'; p.asleepSince = now; p.movedAsleep = false; }
    for (const q of this.players.values()) if (q.rescue?.target === p.id) q.rescue = null;
    this.toAll({ t: 'rescued', id: p.id, by });
    this.rosterDue = true;
  }

  /** 그 세계·층 플레이어(숨은 사람 포함) + 그 세계·층을 관전 중인 교사에게 */
  private toWorldFloor(wk: number, f: FloorId, msg: S2C): void {
    const out: Session[] = [];
    for (const p of this.players.values()) if (p.sess && this.viewFloor(p) === f && this.viewWorld(p) === wk) out.push(p.sess);
    for (const [sess, w] of this.watches) if (w.by === TEACHER_ID && w.wk === wk && w.f === f) out.push(sess);
    if (out.length) this.sendRaw(out, JSON.stringify(msg));
  }

  /** 층에 딸린 메시지(snap·noise·chaserSay·hideOpen)를 받을 층: 보통 몸이 있는 층, 관전 중인 탈출한 학생은 따라가는 층(T4-10) */
  /** 층·사물 메시지를 받을 세계: 보통 자기 세계, 관전 중인 탈출한 학생은 따라가는 세계(separate 에서 남의 조 학교, T5-104) */
  private viewWorld(p: Player): number {
    if (this.watches.size && p.sess) { const w = this.watches.get(p.sess); if (w) return w.wk; }
    return this.worldKey(p);
  }
  private viewFloor(p: Player): FloorId {
    if (this.watches.size && p.sess) { const w = this.watches.get(p.sess); if (w) return w.f; }
    return p.f;
  }

  /** 재개 때 여는 중이던 은신처는 늦춘 doneAt 으로 start 를 다시 보낸다(일시정지 동안 열기도 멈춘다, CONTRACTS 3절 4) */
  private resendOpens(now: number): void {
    for (const [wk, c] of this.chasers) {
      const o = c.open;
      if (o && o.left !== null) this.toWorldFloor(wk, c.floor, { t: 'hideOpen', f: c.floor, spot: o.spot, why: o.why, step: 'start', doneAt: now + Math.round(o.left * 1000) });
    }
  }

  private chaserSay(wk: number, f: FloorId, key: ChaserSayKey, to: number): void {
    const line = pickChaserLine(CHASER_LINES, key, Math.random());
    const out: Session[] = [];
    for (const p of this.players.values()) if (p.sess && this.viewFloor(p) === f && this.viewWorld(p) === wk) out.push(p.sess);
    if (out.length) this.sendRaw(out, JSON.stringify({ t: 'chaserSay', f, key, line, to } satisfies S2C));
  }

  /** chaserHint: 내 세계의 교무부장님이 있는 층과 가까움(같은 층 SIGHT 안). 바뀔 때만 보낸다(T3-10 ⑤) —
   *  층은 바로(계단의 예고 높이를 클라가 그 층으로 잡게), near 만 바뀌면 SRV.HINT_GAP_MS 에 한 번까지. 새 연결은 첫 틱에 */
  private broadcastHints(now: number): void {
    let cache: Map<string, string> | null = null;
    for (const p of this.players.values()) {
      if (!p.sess) continue;
      const c = this.chasers.get(this.worldKey(p));
      if (!c) continue;
      const near = c.floor === p.f && Math.hypot(c.pos.x - p.x, c.pos.z - p.z) <= CHASER.SIGHT;
      const key = `${c.floor}|${near}`;
      if (key === p.hint) continue;
      if (p.hint.startsWith(`${c.floor}|`) && now - p.hintAt < SRV.HINT_GAP_MS) continue;
      cache ??= new Map();
      let data = cache.get(key);
      if (!data) cache.set(key, (data = JSON.stringify({ t: 'chaserHint', floor: c.floor, near } satisfies S2C)));
      p.hint = key; p.hintAt = now;
      this.sendRaw([p.sess], data);
    }
  }

  /** snap 10Hz(같은 세계·층). 그 층에 나 혼자이고 교무부장님도 안 보이면 SRV.SOLO_SNAP_EVERY 틱에 한 번(시계 맞춤용, T3-10 ⑤).
   *  관전 중인 교사(T3-16)는 대상의 세계·층 snap 을 같은 문자열로 함께 받는다 — 혼자 줄이기는 학생 본인에게만(교사에게는 그 한 명이 볼거리) */
  private broadcastSnaps(now: number): void {
    const groups = new Map<string, { f: FloorId; p: PoseTuple[]; to: Session[]; who: Player[]; watch: Session[] }>();
    for (const p of this.players.values()) {
      const key = `${this.worldKey(p)}|${p.f}`;
      let g = groups.get(key);
      if (!g) { g = { f: p.f, p: [], to: [], who: [], watch: [] }; groups.set(key, g); }
      const posture = (p.state === 'caught' ? wipePosture(officeWipeMs(p.style), p.wipeSince, now)   // 잡힌 학생·봐주기 중인 학생은 물티슈(T5-5a, T5-34)
        : p.spare ? wipePosture(STYLE.WIPE_S * 1000, p.spare.since, now) : null)
        ?? (p.crouch ? POSTURE_CODE.CROUCH : p.run ? POSTURE_CODE.RUN : POSTURE_CODE.STAND);
      g.p.push([p.id, r2(p.x), r2(p.z), r2(p.yaw), STATE_CODE[p.state], posture]);
      if (p.sess && !(this.watches.size && this.watches.has(p.sess))) { g.to.push(p.sess); g.who.push(p); }   // 관전 중인 탈출한 학생은 아래(따라가는 층)
    }
    for (const [sess, w] of this.watches) {   // 학생이 없는 층의 교무부장님을 따라가면 p 가 빈 snap
      const key = `${w.wk}|${w.f}`;
      let g = groups.get(key);
      if (!g) { g = { f: w.f, p: [], to: [], who: [], watch: [] }; groups.set(key, g); }
      g.watch.push(sess);
    }
    for (const [key, g] of groups) {
      if (g.to.length === 0 && g.watch.length === 0) continue;
      const ch = this.chasers.get(Number(key.slice(0, key.indexOf('|'))));
      const c = ch && (ch.floor === g.f || onStairsFrom(ch, g.f)) ? chaserTuple(ch) : null;
      let to = g.to;
      if (g.p.length === 1 && !c && g.who.length === 1) {
        const me = g.who[0]!;
        if (this.ticks - me.soloAt < SRV.SOLO_SNAP_EVERY) to = [];
        else me.soloAt = this.ticks;
      } else for (const q of g.who) q.soloAt = -Infinity;
      if (g.watch.length) to = to.length ? [...to, ...g.watch] : g.watch;
      if (to.length === 0) continue;
      const msg: S2C = c && ch!.floor !== g.f ? { t: 'snap', f: g.f, ts: now, p: g.p, c, cf: FLOOR_INDEX[ch!.floor] - FLOOR_INDEX[g.f] } : { t: 'snap', f: g.f, ts: now, p: g.p, c };
      this.sendRaw(to, JSON.stringify(msg), true);
    }
  }

  private broadcastTeams(): void {
    const by = new Map<number, Player[]>();
    for (const p of this.players.values()) {
      if (p.team < 1) continue;
      let l = by.get(p.team);
      if (!l) by.set(p.team, (l = []));
      l.push(p);
    }
    for (const list of by.values()) {
      const to = list.filter((p) => p.sess).map((p) => p.sess!);
      if (to.length === 0) continue;
      const msg: S2C = { t: 'team', mates: list.map((p) => [p.id, p.f, r2(p.x), r2(p.z), STATE_CODE[p.state]]) };
      this.sendRaw(to, JSON.stringify(msg), true);
    }
  }

  /** 평면도 한 장에 이 판의 플레이어와 교무부장님을 더한다(대기실은 모든 판을 모아 한 번에, T5-143) */
  overview(p: [number, FloorId, number, number, number][], c: OverviewChaser[]): void {
    for (const q of this.players.values()) p.push([q.id, q.f, r2(q.x), r2(q.z), STATE_CODE[q.state]]);
    for (const [wk, ch] of this.chasers) { const [x, z, yaw, code, target] = chaserTuple(ch); c.push([ch.floor, wk, x, z, yaw, code, target]); }
  }
  /** 교사 평면도: 모든 층의 플레이어 전원 + 추격자 전부. 교사가 없으면 만들지 않는다. */
  private broadcastOverview(now: number): void {
    if (this.teachers.size === 0) return;
    const p: [number, FloorId, number, number, number][] = [], c: OverviewChaser[] = [];
    this.overview(p, c);
    this.sendRaw([...this.teachers], JSON.stringify({ t: 'overview', ts: now, p, c } satisfies S2C), true);
  }

  // ---------------- 도움 ----------------
  private seed(wk: number): number { return (Number(this.code) || 1) * 31 + wk; }

  /** 판 진행 비율 0~1 (일시정지 제외) */
  private elapsed(now: number): number {
    if (this.endsAt === null) return 0;
    const total = RULES.GAME_MIN * 60_000;
    return clamp(1 - (this.endsAt - now) / total, 0, 1);
  }

  chaserPlayer(p: Player, now: number): ChaserPlayer {
    const c: ChaserPlayer = { id: p.id, floor: p.f, pos: { x: p.x, z: p.z }, lvl: p.lvl, state: p.state, run: p.run, crouch: p.crouch, immune: now < p.graceUntil };
    if (p.state === 'hidden' && p.hideSpot) { c.hide = p.hideSpot; c.hideAt = p.hideAt; }
    if (p.style & STYLE_MASK) c.style = p.style & STYLE_MASK;   // 멋 부린 학생은 더 멀리서 보인다(T4-7, 멋마다 STYLE.SIGHT)
    if (!p.flash && p.team >= 1 && this.prog(p.team).items.includes('flashlight')) c.dark = true;   // 손전등을 껐다: 조금 더 가까이 와야 알아본다(T5-89)
    if (canSpare(p.style, p.spares)) c.spare = true;             // 틴트 봐주기가 남았다 → 잡으면 짧게 멈춤(T5-34)
    return c;
  }

  private addScore(team: number, v: number): void {
    if (team >= 1 && team <= this.teams) this.scores[team - 1]! += v;
  }
  worldKey(p: Player): number {
    return this.mode === 'separate' && this.phase !== 'lobby' && p.team >= 1 ? p.team : 0;
  }
  private world(wk: number): ObjWorld {
    let w = this.worlds.get(wk);
    if (!w) this.worlds.set(wk, (w = createWorld()));
    return w;
  }
  worldOf(p: Player): ObjWorld { return this.world(this.worldKey(p)); }

  /** 서버가 위치를 정한다(시작 좌석·졸음 이동·T2-3 잡힘/풀려남). 연결돼 있으면 correct 를 보낸다. */
  place(p: Player, s: Spot, why: 'spawn' | 'caught' | 'release', now: number): void {
    p.lvl = trackLevel(LAYOUT, s.f, 0, s.f, { x: s.x, z: s.z });
    p.f = s.f; p.x = s.x; p.z = s.z; p.yaw = s.yaw; p.run = false; p.crouch = false;
    p.move = freshMove(s.f, s.x, s.z, now); p.correctedAt = now; p.anchor = { ...s };
    this.send(p.sess, { t: 'correct', f: s.f, x: s.x, z: s.z, yaw: s.yaw, why });
  }

  /** 복도 자리. 대기 중 welcome.pos 자리 표시(3층 2-n반 앞 복도, 의미 없음)·시작 교실이 없을 때의 대신 자리. 같은 i 는 같은 자리. */
  spawnSpot(floor: FloorId, i: number): Spot {
    const fl = FLOORS.get(floor) ?? FLOORS.get(SRV.LOBBY_FLOOR)!;
    let x0 = annexEdge(fl) + SRV.SPAWN_EDGE, x1 = floorExtent(fl) - SRV.SPAWN_EDGE;
    if (fl.id === SRV.LOBBY_FLOOR) {
      const rooms = SRV.TEAM_ROOMS.slice(0, this.teams).map((id) => getRoom(LAYOUT, id)).filter((r) => r && r.floor === fl.id);
      if (rooms.length > 0) { x0 = Math.min(...rooms.map((r) => r!.rect.x0)); x1 = Math.max(...rooms.map((r) => r!.rect.x1)); }
    }
    const k = (i * 0.618034) % 1;                 // 황금비 수열: 사람 수와 상관없이 고르게 퍼짐
    const z = (((i % 5) - 2) / 2) * SRV.SPAWN_Z;
    return { f: fl.id, x: r2(x0 + (x1 - x0) * k), z: r2(z), yaw: 0 };
  }

  private noise(world: number, floor: FloorId, pos: Vec2, kind: NoiseKind, by?: number): void {
    this.noises.push({ world, floor, pos, kind, by });
    const to: Session[] = [];
    for (const p of this.players.values()) if (p.sess && this.viewFloor(p) === floor && this.viewWorld(p) === world) to.push(p.sess);
    if (to.length) this.sendRaw(to, JSON.stringify({ t: 'noise', f: floor, x: r2(pos.x), z: r2(pos.z), kind } satisfies S2C));
  }

  /** 끝난 판에서 결과·크레딧을 아직 보고 있는 학생(대기실 명단에만, T5-143) */
  protected watchingEnd(p: Player): boolean { void p; return false; }
  roster(): PlayerInfo[] {
    const wait = this.phase === 'lobby';
    return [...this.players.values()].map((p) => ({ id: p.id, name: p.name, team: p.team, state: p.state, style: p.style, ...(p.look !== null ? { look: p.look } : {}), ...(this.watchingEnd(p) ? { after: true as const } : {}), ...(wait && p.sess && p.load !== null && p.load < 100 ? { load: p.load } : {}) }));
  }
  protected broadcastRoster(): void { this.lookAt = 0; this.toAll({ t: 'roster', players: this.roster() }); this.own?.host.changed(); }

  teamStatus(): TeamStatus[] {
    if (this.own) return [this.statusOf(this.own.team)];
    return Array.from({ length: this.teams }, (_, i) => this.statusOf(i + 1));
  }
  /** 조 하나의 TeamStatus(items·notes 는 T4-1a 부터 늘 싣는다) */
  statusOf(team: number): TeamStatus {
    const g = this.prog(team);
    return {
      team, keys: [...g.keys], solved: [...g.solved], score: this.scores[team - 1] ?? 0, escapedRank: g.escapedRank,
      broadcastsLeft: Math.max(0, RULES.BROADCASTS_PER_TEAM - (this.broadcastUsed.get(team) ?? 0)),
      items: [...g.items], notes: [...g.notes], ...(g.clues.length ? { clues: [...g.clues] } : {}), ...(g.answered ? { answered: true as const } : {}), ...(g.stars ? { stars: g.stars } : {}), ...(g.outS !== undefined ? { outS: g.outS } : {}),
    };
  }
  /** 조 진행(없으면 빈 진행을 만들어 둔다) */
  prog(team: number): TeamProg {
    let g = this.progress.get(team);
    if (!g) this.progress.set(team, (g = freshProg()));
    return g;
  }
  /** 그 조의 연결된 학생에게 */
  private toTeam(team: number, msg: S2C): void {
    const to: Session[] = [];
    for (const p of this.players.values()) if (p.sess && p.team === team) to.push(p.sess);
    if (to.length) this.sendRaw(to, JSON.stringify(msg));
  }

  /** 그 세계·층에서 사람 사이를 막는 것: 층의 벽 + 지금 닫히거나 잠긴 문(내린 블라인드). except = 판정 대상 사물 자신 */
  private blockers(wk: number, f: FloorId, except?: string): Segment[] {
    const fl = FLOORS.get(f);
    if (!fl) return [];
    const w = this.world(wk);
    return sightWalls(fl, (id) => (id === except ? 'open' : w.states.get(id)));
  }

  /** 그 세계의 플레이어 + 그 세계를 관전 중인 교사(T3-16) */
  private toWorld(wk: number, msg: S2C): void {
    const to: Session[] = [];
    for (const p of this.players.values()) if (p.sess && this.viewWorld(p) === wk) to.push(p.sess);
    for (const [sess, w] of this.watches) if (w.by === TEACHER_ID && w.wk === wk) to.push(sess);   // 탈출한 학생 관전자는 위에서 이미 받음
    if (to.length) this.sendRaw(to, JSON.stringify(msg));
  }
  /** 플레이어 전원 + 교사 (roster·phase·board·announce·end) */
  protected toAll(msg: S2C): void {
    const to: Session[] = [...this.teachers];
    for (const p of this.players.values()) if (p.sess && p.sess.room === this) to.push(p.sess);      // 대기실의 명단에는 판에 들어간 학생도 있다(T5-143)
    if (to.length) this.sendRaw(to, JSON.stringify(msg));
  }
  protected error(sess: Session, code: Extract<S2C, { t: 'error' }>['code'], msg: string): void {
    this.send(sess, { t: 'error', code, msg });
  }
  protected send(sess: Session | null, msg: S2C): void {
    if (sess) this.sendRaw([sess], JSON.stringify(msg));
  }
  /** droppable: 느린 연결에는 건너뛰어도 되는 메시지(snap·team). 버퍼가 HARD_BUF 를 넘은 연결은 끊는다(다음 Hub 틱이 졸음 처리) */
  protected sendRaw(to: Session[], data: string, droppable = false): void {
    for (const s of to) {
      if (s.dead) continue;
      const buf = s.conn.buffered?.() ?? 0;
      if (buf > SRV.HARD_BUF) {
        s.dead = true;
        try { if (s.conn.terminate) s.conn.terminate(); else s.conn.close(); } catch { /* 이미 끊김 */ }
        continue;
      }
      if (droppable && buf > SRV.SLOW_BUF) continue;
      try { s.conn.send(data); } catch { /* 끊긴 연결: close 이벤트가 정리한다 */ }
    }
  }
}
