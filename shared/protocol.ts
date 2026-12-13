// 클라이언트 <-> 서버 메시지. 모든 메시지는 JSON 객체이고 t 필드로 구분한다.
import type { FloorId, ObjAction, ObjState } from './types';
import type { LootKind, NoiseKind } from './interactables';

export type Role = 'student' | 'teacher';
export type PState = 'free' | 'hidden' | 'caught' | 'escaped' | 'asleep';
// 스냅샷의 한 사람: [id, x, z, yaw, state코드(STATE_CODE), 자세코드(POSTURE_CODE)]  (층은 snap.f 로 공통)
export type PoseTuple = [number, number, number, number, number, number];
/** 스냅샷의 추격자: [x, z, yaw, 상태코드(CHASER_STATE), 추격 대상 플레이어 id(CHASE 아닐 때 NO_TARGET)]. 교무부장님의 층은 snap.cf */
export type ChaserTuple = [number, number, number, number, number];
/** 교사 평면도(overview)의 한 사람: [id, 층, x, z, state코드] — team.mates 와 같은 모양 */
export type OverviewPlayer = [number, FloorId, number, number, number];
/** 교사 평면도의 추격자: [층, 세계(0 = 공용, separate 모드 밤은 조 번호), x, z, yaw, 상태코드(CHASER_STATE), 추격 대상 id(NO_TARGET)] */
export type OverviewChaser = [FloorId, number, number, number, number, number, number];
export type RoomMode = 'shared' | 'separate';
/** 서버가 정한 위치(층·좌표·바라보는 방향). 강제 이동과 재접속 복구에 쓴다 */
export interface Spot { f: FloorId; x: number; z: number; yaw: number }
/** 강제 이동 이유: speed=속도·벽 관통 되돌림, spawn=로비 입장·밤 시작(5층), caught=잡혀서 대기 방(BuildingDef.holdRoomId),
 *  release=풀려남(구출 또는 코코아 다 마시고 standUp) — 대기 방 문 앞, 이후 CHASER.RESCUE_GRACE_S 무적 */
export type MoveWhy = 'speed' | 'spawn' | 'caught' | 'release';
/** 교사 관전(T3-16) 대상: { p: 플레이어 id } 또는 { c: 세계 } (그 세계의 교무부장님. 0 = 공용, separate 모드 밤은 조 번호) */
export type WatchTarget = { p: number } | { c: number };

// ---------- 클라 -> 서버 ----------
// 한 수업 = 한 방(T3-17): 서버에는 '지금 수업' 방이 하나뿐이고 방 코드는 없다. room 은 옛 클라 호환으로 받기만 하고 무시한다(8자 이하 문자열).
// 교사(T1-6b): hello role 'teacher' 는 pin 이 서버 환경변수 TEACHER_PIN 과 같아야 한다(없거나 다르면 error badPin 후 연결 종료,
//   서버에 TEACHER_PIN 이 없으면 교사 접속 전부 거부). 끝나지 않은 지금 수업이 있으면 거기에 붙고, 없으면(없거나 끝난 판) 새로 연다(mode, 기본 shared).
//   교사 token 으로 재접속하면 pin 은 다시 묻지 않는다. admin·setTeam 은 교사로 확인된 연결에서만 받고, 그 밖에서는 error notAllowed.
//   teams: 새 수업의 조 수(4~RULES.MAX_TEAMS, 기본 RULES.MAX_TEAMS, 범위 밖은 가까운 값으로). 교사가 새 수업을 열 때만 쓰고 나머지는 무시.
// 학생: 지금 수업에 들어간다. 수업이 없거나 끝난 판이면 error noClass(연결은 그대로) — 클라 net 이 CLASS_RETRY_MS 마다 같은 hello 를 다시 보낸다.
export type C2S =
  | { t: 'hello'; room?: string; name: string; role: Role; token?: string; pin?: string; mode?: RoomMode; teams?: number }  // token 있으면 재접속
  | { t: 'team'; team: number }                                                    // 로비에서 조 선택 (1~6)
  | { t: 'pose'; f: FloorId; x: number; z: number; yaw: number; run: 0 | 1; crouch: 0 | 1 }
  | { t: 'hide'; spot: string | null }                                             // 숨기/나오기
  | { t: 'puzzleOpen'; id: string }
  | { t: 'puzzleTry'; id: string; answer: string | string[] | number[] }           // quiz는 선택 번호 배열
  | { t: 'syncPress'; id: string; roomId: string; down: boolean }
  | { t: 'rescue'; target: number; hold: boolean }
  | { t: 'standUp' }                                                               // 잡힌 본인이 '일어나기'(caught.releaseAt 이후만, 아니면 error notAllowed)
  | { t: 'broadcast'; floor: FloorId }
  | { t: 'useExit' }
  | { t: 'interact'; id: string; action: ObjAction }                               // 사물 조작 (은신처는 hide). 소리 크기는 서버가 최근 pose 의 run/crouch 로 정한다
  | { t: 'throw'; x: number; z: number }                                           // 들고 있는 분필을 그 지점에 던짐 (PLAYER.THROW_RANGE 안, 같은 층)
  | { t: 'land' }                                                                  // 점프 착지 → 서버가 최근 pose 위치에서 noise land. 점프 자체는 서버에 보내지 않는다
  // kick 의 arg = 플레이어 id. new = 끝난 판 다음 새 판(T3-17): 판이 ended 일 때만(아니면 error notAllowed). arg = 새 판 조 수(없으면 지금과 같게), mode 는 그대로.
  //   새 수업 방을 열고 지금 연결된 교사·학생을 모두 옮긴다(각자 새 token 의 welcome, phase lobby, 학생 조는 미정 0). 끊겨 있던 학생은 옛 token 이 사라져 다음 hello 때 새로 들어온다
  | { t: 'admin'; cmd: 'start' | 'pause' | 'resume' | 'end' | 'kick' | 'new'; arg?: string | number }
  | { t: 'setTeam'; id: number; team: number }                                     // 교사가 학생 조 옮기기: 판이 끝나기 전까지(밤에도, T2-5a), 1~조 수, 교실 위치 무관, 정원은 지킴(넘으면 error full)
  | { t: 'watch'; target: WatchTarget | null }                                     // 교사 관전 시작·바꾸기(target), 그만두기(null). 교사 아니면 error notAllowed (T3-16)
  | { t: 'greet' };                                                                // 낮(lobby)에 교무부장님 앞에서 '조사' → 같은 층·CHASER.GREET_DIST 안이면 멈춰 합장 인사(S chaserSay dayBow). 그 밖은 무시

// ---------- 서버 -> 클라 ----------
// style: 멋 부리기 비트(GDD 4-2, STYLE_BIT). 0 = 교복 그대로. 바뀌면 S `roster` 로 다시 알린다. 동작은 T4-7
export interface PlayerInfo { id: number; name: string; team: number; state: PState; style: number }
export interface TeamStatus { team: number; keys: string[]; solved: string[]; score: number; escapedRank: number | null }
export type S2C =
  // you: 플레이어 id(1부터). 교사는 0 이고 players·snap·추격 대상·현관 과반 모수에 들지 않는다. pos: 서버가 정한 현재 위치(재접속이면 끊기기 전 위치), 교사는 null
  // teams: 이 방의 조 수(교사가 방을 만들 때 정함, 판 동안 바뀌지 않는다). room: 서버 안쪽의 판 번호(4자리, T3-17부터 화면에 보일 필요 없음 — 새 판이면 바뀐다)
  | { t: 'welcome'; you: number; role: Role; token: string; room: string; phase: 'lobby' | 'playing' | 'paused' | 'ended'; players: PlayerInfo[]; endsAt: number | null; pos: Spot | null; teams: number }
  | { t: 'roster'; players: PlayerInfo[] }
  | { t: 'phase'; phase: 'lobby' | 'playing' | 'paused' | 'ended'; endsAt: number | null }
  // c: 추격자 (이 층에 없으면 null). cf: 교무부장님 층 − f (T3-10). 계단의 예고로 바로 위·아래층 계단실에 보일 때만 ±1, 같은 층이면 생략(0)
  | { t: 'snap'; f: FloorId; ts: number; p: PoseTuple[]; c: ChaserTuple | null; cf?: number }
  | { t: 'team'; mates: [number, FloorId, number, number, number][] }              // [id, 층, x, z, state코드]
  | { t: 'chaserHint'; floor: FloorId; near: boolean }                             // 추격자가 있는 층, 가까움 여부(소리용). 바뀔 때만(층은 바로, near 는 HINT_GAP_MS 에 한 번까지) + 접속 직후 한 번(T3-10)
  | { t: 'overview'; ts: number; p: OverviewPlayer[]; c: OverviewChaser[] }        // 교사에게만, NET.TEAM_HZ: 모든 층의 플레이어 전원 + 추격자 전부(교사 평면도)
  // 교사 관전 상태(T3-16): watch 받을 때, 따라가는 학생의 세계가 바뀔 때(world 새 값), 대상이 사라질 때(target null, gone true — 강퇴, 그 세계 교무부장님이 없어짐).
  //  관전 중에는 대상의 세계·층 snap(그 층 학생과 같은 빈도, 층 바뀌면 따라감)과 그 세계의 objs(시작·세계 바뀔 때)·obj 를 받는다
  | { t: 'watching'; target: WatchTarget | null; world: number | null; gone?: true }
  | { t: 'correct'; f: FloorId; x: number; z: number; yaw: number | null; why: MoveWhy }  // 본인 위치를 서버 값으로 덮어씀. yaw null = 방향 유지(speed)
  // releaseAt: 잡힌 사람이 standUp 할 수 있게 되는 서버 시각(ms, endsAt 과 같은 시계) = 잡힌 시각 + RULES.SELF_RELEASE_S. 코코아 머그 연출용
  | { t: 'caught'; id: number; line: string; releaseAt: number }
  | { t: 'rescued'; id: number; by: number | null }                                // by null = 코코아 다 마시고 스스로 일어남(standUp). 본인에게는 correct release 가 따로 간다
  | { t: 'puzzle'; id: string; prompt: string; clue?: string; options?: string[]; quiz?: { q: string; choices: string[] }[] }
  | { t: 'puzzleResult'; id: string; ok: boolean; reward?: { key?: string; item?: string; note?: string } }
  | { t: 'teamStatus'; status: TeamStatus }
  | { t: 'board'; teams: TeamStatus[] }                                            // 순위표 (5초마다 + 변동 시)
  | { t: 'announce'; kind: 'broadcast' | 'escape' | 'timeWarn' | 'story'; text: string; floor?: FloorId }
  | { t: 'end'; teams: TeamStatus[] }
  | { t: 'obj'; id: string; state: ObjState }                                      // 사물 상태 변화 (방 전체)
  | { t: 'objs'; s: [string, ObjState][] }                                         // 배치 때와 다른 사물 상태 전부 (welcome 직후·재접속 시 1회)
  | { t: 'loot'; id: string; item: LootKind }                                      // 조작한 본인에게만: 분필 획득 / 간식(스태미나 회복)
  | { t: 'noise'; f: FloorId; x: number; z: number; kind: NoiseKind }              // 소리 (그 층 전체). 반경은 NOISE_RADIUS[kind]
  // 교무부장님 대사 중 상태 변화(snap.c)로 알 수 없는 것. 교무부장님이 있는 층(같은 세계)의 플레이어에게. line 은 서버가 lines.chaser[key] 에서 고른 것,
  //  to = 대사를 들은 학생 id(dayRun: 달린 학생, dayBow: 인사한 학생 — 클라는 dayBow 에서 합장 인사 동작)
  | { t: 'chaserSay'; f: FloorId; key: ChaserSayKey; line: string; to: number }
  // noClass(T3-17): 학생 hello 때 지금 수업이 없거나 끝난 판 — 기다리기(클라 net 이 다시 시도). roomNotFound 는 더 쓰지 않는다(옛 클라 호환으로 남김)
  | { t: 'error'; code: 'roomNotFound' | 'noClass' | 'full' | 'badName' | 'badPin' | 'notAllowed' | 'cooldown'; msg: string };

export const STATE_CODE: Record<PState, number> = { free: 0, hidden: 1, caught: 2, escaped: 3, asleep: 4 };
/** PoseTuple 6번째 값. 서버가 그 사람의 최근 pose 의 run/crouch 로 정한다(crouch 가 run 보다 우선). 걷기·멈춤은 클라가 보간 속도로 구분 */
export const POSTURE_CODE = { STAND: 0, RUN: 1, CROUCH: 2 } as const;
/** 서버가 일부러 끊을 때의 WebSocket close 코드. 클라 net 은 4000 이상이면 다시 접속하지 않는다(그 밖의 끊김은 token 으로 재접속).
 *  TIMEOUT = hello 없음, 또는 끝난 방 정리(판이 끝나고 서버 SRV.ENDED_KEEP_MS 뒤, T2-5a). 하트비트·버퍼 초과로 끊을 때는 코드 없이 끊는다(재접속) */
export const CLOSE = { KICKED: 4001, REPLACED: 4002, BAD_PIN: 4003, TIMEOUT: 4004, ABUSE: 4005 } as const;
/** 교사 연결의 welcome.you. 플레이어 id 는 1부터 */
export const TEACHER_ID = 0;
/** DAY = 낮 대기실(phase lobby)의 교무부장님: 랜턴 없이 순찰만, 잡지 않는다(P-14). 밤 시작 때 PATROL 로 바뀐다 */
export const CHASER_STATE = { PATROL: 0, SUSPECT: 1, CHASE: 2, SEARCH: 3, DAY: 4 } as const;
/** S chaserSay 의 key (lines.chaser 의 묶음 이름). dayHum = 낮 순찰 혼잣말(to = NO_TARGET, T3-2) */
export type ChaserSayKey = 'dayRun' | 'dayBow' | 'dayHum';
/** ChaserTuple 5번째 값: 쫓는 사람이 없음. 플레이어 id 는 1부터라 겹치지 않는다 */
export const NO_TARGET = 0;
/** PlayerInfo.style 비트(GDD 4-2): 틴트·사복 후드·귀걸이. 켠 비트 수만큼 교무부장님 시야 보정(T4-7) */
export const STYLE_BIT = { TINT: 1, HOOD: 2, EARRING: 4 } as const;
export const STYLE_MASK = 7;
