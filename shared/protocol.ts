// 클라이언트 <-> 서버 메시지. 모든 메시지는 JSON 객체이고 t 필드로 구분한다.
import type { FloorId, ObjAction, ObjState } from './types';
import type { LootKind, NoiseKind } from './interactables';

export type Role = 'student' | 'teacher';
export type PState = 'free' | 'hidden' | 'caught' | 'escaped' | 'asleep';
// 스냅샷의 한 사람: [id, x, z, yaw, state코드, 자세코드]  (층은 snap.f 로 공통)
export type PoseTuple = [number, number, number, number, number, number];

// ---------- 클라 -> 서버 ----------
export type C2S =
  | { t: 'hello'; room: string; name: string; role: Role; token?: string }         // token 있으면 재접속
  | { t: 'team'; team: number }                                                    // 로비에서 조 선택 (1~6)
  | { t: 'pose'; f: FloorId; x: number; z: number; yaw: number; run: 0 | 1; crouch: 0 | 1 }
  | { t: 'hide'; spot: string | null }                                             // 숨기/나오기
  | { t: 'puzzleOpen'; id: string }
  | { t: 'puzzleTry'; id: string; answer: string | string[] | number[] }           // quiz는 선택 번호 배열
  | { t: 'syncPress'; id: string; roomId: string; down: boolean }
  | { t: 'rescue'; target: number; hold: boolean }
  | { t: 'broadcast'; floor: FloorId }
  | { t: 'useExit' }
  | { t: 'interact'; id: string; action: ObjAction }                               // 사물 조작 (은신처는 hide). 소리 크기는 서버가 최근 pose 의 run/crouch 로 정한다
  | { t: 'throw'; x: number; z: number }                                           // 들고 있는 분필을 그 지점에 던짐 (PLAYER.THROW_RANGE 안, 같은 층)
  | { t: 'land' }                                                                  // 점프 착지 → 서버가 최근 pose 위치에서 noise land. 점프 자체는 서버에 보내지 않는다
  | { t: 'admin'; cmd: 'create' | 'start' | 'pause' | 'resume' | 'end' | 'kick'; arg?: string | number; mode?: 'shared' | 'separate' };

// ---------- 서버 -> 클라 ----------
// style: 멋 부리기 비트(GDD 4-2, STYLE_BIT). 0 = 교복 그대로. 바뀌면 S `roster` 로 다시 알린다. 동작은 T4-7
export interface PlayerInfo { id: number; name: string; team: number; state: PState; style: number }
export interface TeamStatus { team: number; keys: string[]; solved: string[]; score: number; escapedRank: number | null }
export type S2C =
  | { t: 'welcome'; you: number; token: string; room: string; phase: 'lobby' | 'playing' | 'paused' | 'ended'; players: PlayerInfo[]; endsAt: number | null }
  | { t: 'roster'; players: PlayerInfo[] }
  | { t: 'phase'; phase: 'lobby' | 'playing' | 'paused' | 'ended'; endsAt: number | null }
  | { t: 'snap'; f: FloorId; ts: number; p: PoseTuple[]; c: [number, number, number, number] | null }  // c: 추격자 [x,z,yaw,상태코드] (이 층에 없으면 null)
  | { t: 'team'; mates: [number, FloorId, number, number, number][] }              // [id, 층, x, z, state코드]
  | { t: 'chaserHint'; floor: FloorId; near: boolean }                             // 추격자가 있는 층, 가까움 여부(소리용)
  | { t: 'correct'; x: number; z: number }                                         // 속도 위반 되돌림
  | { t: 'caught'; id: number; line: string }
  | { t: 'rescued'; id: number; by: number }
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
  | { t: 'error'; code: 'roomNotFound' | 'full' | 'badName' | 'notAllowed' | 'cooldown'; msg: string };

export const STATE_CODE: Record<PState, number> = { free: 0, hidden: 1, caught: 2, escaped: 3, asleep: 4 };
export const CHASER_STATE = { PATROL: 0, SUSPECT: 1, CHASE: 2, SEARCH: 3 } as const;
/** PlayerInfo.style 비트(GDD 4-2): 틴트·사복 후드·귀걸이. 켠 비트 수만큼 교무부장님 시야 보정(T4-7) */
export const STYLE_BIT = { TINT: 1, HOOD: 2, EARRING: 4 } as const;
export const STYLE_MASK = 7;
