// 퍼즐 판정·조 진행(ARCHITECTURE 7절, CONTRACTS 3절 5번·4절). 입출력이 분명한 순수 함수만 둔다 — 방(room.ts)이 상태를 들고 부른다.
// T4-1a(첫 5분 한 바퀴): code 형 엔진 + 조 공동 보상(열쇠·아이템·쪽지·점수) + 열쇠 조각 3개·현관 과반 판정의 최소형.
// sequence·quiz·sync 엔진은 T4-1 — 그 전에는 열기를 거부한다(ENGINES).
import { RULES, SCORE } from '@sehwa/shared/constants';
import type { KeyId, PuzzleDef, PuzzleKind, PuzzleVariant } from '@sehwa/shared/types';
import { variantIndex } from './variant';

/** 조 하나의 진행(TeamStatus 의 keys·solved·items·notes·escapedRank 원본). 점수는 방이 따로 센다 */
export interface TeamProg { solved: string[]; keys: KeyId[]; items: string[]; notes: string[]; escapedRank: number | null }

export function freshProg(): TeamProg { return { solved: [], keys: [], items: [], notes: [], escapedRank: null }; }

/** 지금 판정할 수 있는 퍼즐 종류. 나머지는 T4-1 */
export const ENGINES: ReadonlySet<PuzzleKind> = new Set<PuzzleKind>(['code']);

/** 퍼즐이 놓인 방 id. '@start' = 그 조의 시작 교실(puzzles.json startRooms[team−1], CONTRACTS 4절) */
export function puzzleRoomId(p: PuzzleDef, team: number, startRooms: readonly string[]): string | undefined {
  return p.roomId === '@start' ? startRooms[team - 1] : p.roomId;
}
/** 단서가 놓인 방 id(clueRoomId, 없으면 퍼즐 방) */
export function clueRoomId(p: PuzzleDef, team: number, startRooms: readonly string[]): string | undefined {
  return p.clueRoomId ?? puzzleRoomId(p, team, startRooms);
}

/** 그 판·그 조의 변형(variant.ts 같은 고르기). 변형이 없는 퍼즐은 undefined */
export function pickVariant(p: PuzzleDef, roomCode: string, team: number): PuzzleVariant | undefined {
  const vs = p.variants ?? [];
  const i = variantIndex(roomCode, team, p.id, vs.length);
  return i >= 0 ? vs[i] : undefined;
}

export type OpenVerdict = 'ok' | 'solved' | 'locked' | 'engine';
/** 열 수 있나: 이미 푼 퍼즐 / requires 를 다 풀지 않음 / 아직 엔진이 없는 종류 */
export function openVerdict(p: PuzzleDef, prog: TeamProg): OpenVerdict {
  if (prog.solved.includes(p.id)) return 'solved';
  if (!ENGINES.has(p.kind)) return 'engine';
  if ((p.requires ?? []).some((r) => !prog.solved.includes(r))) return 'locked';
  return 'ok';
}

/** code 형: 문자열, 공백을 뺀 글자가 변형 answer 와 같으면 정답. 배열·숫자는 틀림 */
export function judgeCode(answer: unknown, v: PuzzleVariant | undefined): boolean {
  if (!v || typeof answer !== 'string' || typeof v.answer !== 'string') return false;
  return answer.replace(/\s+/g, '') === v.answer;
}

/** 종류별 판정. 엔진이 없는 종류는 늘 틀림 */
export function judge(p: PuzzleDef, v: PuzzleVariant | undefined, answer: unknown): boolean {
  switch (p.kind) {
    case 'code': return judgeCode(answer, v);
    default: return false;
  }
}

/** 푼 점수: 퍼즐마다 SCORE.PUZZLE(GDD 4절 '푼 퍼즐 수') + reward.score(보너스, 없으면 0) */
export function puzzleScore(p: PuzzleDef): number { return SCORE.PUZZLE + (p.reward.score ?? 0); }

/** 조가 풀었다 → 새 진행(원본은 그대로). 열쇠·아이템·쪽지는 조 공동이고 중복 없이 모은 순서대로 */
export function applySolve(prog: TeamProg, p: PuzzleDef): TeamProg {
  const add = <T>(a: readonly T[], v: T | undefined): T[] => (v === undefined || a.includes(v) ? [...a] : [...a, v]);
  return {
    solved: add(prog.solved, p.id),
    keys: add(prog.keys, p.reward.key),
    items: add(prog.items, p.reward.item),
    notes: add(prog.notes, p.reward.noteId),
    escapedRank: prog.escapedRank,
  };
}

/** 틀린 횟수 n(이번 것 포함)이면 실패음을 내나: RULES.QUIZ_FAILS_TO_NOISE 번째마다(GDD 7절 — 퀴즈 3번 틀리면 큰 소리, 번호 찍기에도 같게) */
export function failNoise(n: number): boolean { return n > 0 && n % RULES.QUIZ_FAILS_TO_NOISE === 0; }

/** 모은 열쇠 조각 수(BONUS 포함 — keyRule: A·B·C 어느 것이든 BONUS 하나로 대신) */
export function keyCount(keys: readonly string[]): number { return new Set(keys).size; }

export type ExitVerdict = 'ok' | 'done' | 'keys' | 'majority';
/** 현관 판정(GDD 4절 '승리'): 아직 탈출 안 함 + 열쇠 RULES.KEYS_TO_WIN 개 이상 + 조원 과반이 현관 구역.
 *  members = 조원 수(끊긴 졸음 학생은 빼고, 잡힌 학생은 넣는다), inZone = 그중 현관 방 안에 서 있는 학생 수 */
export function exitVerdict(prog: TeamProg, members: number, inZone: number): ExitVerdict {
  if (prog.escapedRank !== null) return 'done';
  if (keyCount(prog.keys) < RULES.KEYS_TO_WIN) return 'keys';
  if (!(inZone * 2 > members)) return 'majority';
  return 'ok';
}

/** 탈출 순위 점수(SCORE.ESCAPE, 순위가 표보다 뒤면 마지막 값) */
export function escapeScore(rank: number): number {
  const t = SCORE.ESCAPE;
  return t[Math.min(Math.max(rank, 1), t.length) - 1]!;
}
