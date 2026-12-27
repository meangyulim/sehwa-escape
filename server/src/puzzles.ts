// 퍼즐 판정·조 진행(ARCHITECTURE 7절, CONTRACTS 3절 5번·4절). 입출력이 분명한 순수 함수만 둔다 — 방(room.ts)이 상태를 들고 부른다.
// T4-1a(첫 5분 한 바퀴): code 형 엔진 + 조 공동 보상(열쇠·아이템·쪽지·점수) + 열쇠 조각 3개·현관 과반 판정의 최소형.
// T4-1: sequence·quiz·sync 엔진, 퍼즐 방(sync 는 두 방)·단서 방 열기.
import { RULES, SCORE, seatNo } from '@sehwa/shared/constants';
import type { KeyId, PuzzleDef, PuzzleKind, PuzzleVariant, QuizItem } from '@sehwa/shared/types';
import { hash32, variantIndex } from './variant';

/** 조 하나의 진행(TeamStatus 의 keys·solved·items·notes·escapedRank 원본). 점수는 방이 따로 센다 */
export interface TeamProg { solved: string[]; keys: KeyId[]; items: string[]; notes: string[]; /** 조원이 본 단서(T5-106) */ clues: string[]; escapedRank: number | null; /** 현관에서 '여기 있어요'라고 대답했다(T5-102) */ answered?: true; /** 나갈 때까지 걸린 밤(초, T5-143) */ outS?: number; /** 나간 조의 별(T5-105) */ stars?: 1 | 2 }

export function freshProg(): TeamProg { return { solved: [], keys: [], items: [], notes: [], clues: [], escapedRank: null }; }

/** 판정할 수 있는 퍼즐 종류(ARCHITECTURE 7절 네 가지 모두, T4-1). 여기 없는 종류는 열기 거부 */
export const ENGINES: ReadonlySet<PuzzleKind> = new Set<PuzzleKind>(['code', 'sequence', 'quiz', 'sync']);

/** 퍼즐이 놓인 방 id. '@start' = 그 조의 시작 교실(puzzles.json startRooms[team−1], CONTRACTS 4절) */
export function puzzleRoomId(p: PuzzleDef, team: number, startRooms: readonly string[]): string | undefined {
  return p.roomId === '@start' ? startRooms[seatNo(team) - 1] : p.roomId;
}
/** 답을 낼 수 있는 방들: sync 는 syncRoomIds 두 방(어느 쪽에서나 열고 그 방 스위치를 누름), 나머지는 퍼즐 방 하나 */
export function puzzleRooms(p: PuzzleDef, team: number, startRooms: readonly string[]): string[] {
  if (p.kind === 'sync' && p.syncRoomIds) return [...p.syncRoomIds];
  const r = puzzleRoomId(p, team, startRooms);
  return r ? [r] : [];
}
/** 단서가 놓인 방 id(clueRoomId, 없으면 퍼즐 방) */
export function clueRoomId(p: PuzzleDef, team: number, startRooms: readonly string[]): string | undefined {
  return p.clueRoomId ?? puzzleRoomId(p, team, startRooms);
}

/** 단서 종이가 조 손에 있나(T5-102): clueHeld 퍼즐을 풀었으면 방과 무관하게 단서를 볼 수 있다 */
export function holdsClue(p: PuzzleDef, prog: TeamProg): boolean { return !!p.clueHeld && prog.solved.includes(p.clueHeld); }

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

/** sequence 형: 문자열 배열, 변형 answer 와 길이·순서·글자(앞뒤 공백 무시)가 모두 같으면 정답 */
export function judgeSequence(answer: unknown, v: PuzzleVariant | undefined): boolean {
  if (!v || !Array.isArray(v.answer) || !Array.isArray(answer) || answer.length !== v.answer.length) return false;
  return answer.every((a, i) => typeof a === 'string' && a.trim() === v.answer[i]);
}

/** 그 판·그 조·그 퍼즐의 퀴즈 문제(GDD 7절 '조별 무작위 출제'): quizTags 중 하나라도 가진 문항(태그가 없으면 전부)을
 *  seed = hash(roomCode, team, puzzleId)로 섞어 앞에서 quizCount(기본 3)개. 같은 입력이면 늘 같은 문제·같은 순서(다시 열어도, 재접속해도) */
export function pickQuiz(p: PuzzleDef, bank: readonly QuizItem[], roomCode: string, team: number): QuizItem[] {
  const tags = p.quizTags ?? [];
  const pool = bank.filter((q) => tags.length === 0 || q.tags.some((t) => tags.includes(t)));
  let s = hash32(`${roomCode}|${team}|${p.id}|quiz`) || 1;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 0x100000000; };   // xorshift32
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  return pool.slice(0, Math.max(0, p.quizCount ?? 3));
}

/** quiz 형: 고른 보기 번호(0부터) 배열, 문제 수와 같은 길이로 모두 맞아야 정답(부분 점수 없음). 문제가 없으면 틀림 */
export function judgeQuiz(answer: unknown, items: readonly QuizItem[]): boolean {
  if (items.length === 0 || !Array.isArray(answer) || answer.length !== items.length) return false;
  return answer.every((a, i) => a === items[i]!.answer);
}

/** 종류별 판정(puzzleTry). quiz 는 pickQuiz 결과를 넘긴다. sync 는 puzzleTry 로 풀 수 없다(syncStep) */
export function judge(p: PuzzleDef, v: PuzzleVariant | undefined, answer: unknown, quiz: readonly QuizItem[] = []): boolean {
  switch (p.kind) {
    case 'code': return judgeCode(answer, v);
    case 'sequence': return judgeSequence(answer, v);
    case 'quiz': return judgeQuiz(answer, quiz);
    default: return false;
  }
}

/** sync 형 누름 하나: 방 id → 누른 학생·서버 시각 */
export interface SyncPress { pid: number; at: number }
export type SyncState = Readonly<Record<string, SyncPress>>;
/** sync 형(ARCHITECTURE 7절): 조의 누름 상태 s 에 roomId 방 스위치를 pid 학생이 now 에 눌렀다 → 새 상태와 풀렸으면 함께 누른 학생 id 들.
 *  누름은 누른 순간부터 windowMs 동안 유효(손을 떼도 — 탭으로 충분), 지난 누름은 버린다. rooms 의 모든 방에 windowMs 안의 누름이 있고
 *  누른 학생이 서로 다르면 풀림(done = [이번 학생, 나머지 방 학생…], 상태는 비움). roomId 가 rooms 에 없으면 그대로.
 *  solo(Q-16 ②, T4-10): 끊기지 않은 조원이 이 학생 한 명뿐인 조 — 한 번 누르면 바로 풀림(done = [이번 학생]) */
export function syncStep(s: SyncState, rooms: readonly string[], roomId: string, pid: number, now: number, windowMs: number, solo = false): { state: SyncState; done: number[] | null } {
  if (!rooms.includes(roomId)) return { state: s, done: null };
  if (solo) return { state: {}, done: [pid] };
  const next: Record<string, SyncPress> = {};
  for (const r of rooms) { const e = s[r]; if (e && now - e.at <= windowMs) next[r] = e; }
  next[roomId] = { pid, at: now };
  const others = rooms.filter((r) => r !== roomId).map((r) => next[r]);
  const pids = [pid, ...others.map((e) => e?.pid ?? -1)];
  if (others.every((e) => e !== undefined) && new Set(pids).size === pids.length) return { state: {}, done: pids };
  return { state: next, done: null };
}

/** 동시 스위치 기다림(T4-1b, S syncWait): '조|퍼즐 id' → 그 조·퍼즐·마감(서버 ms) */
export interface SyncWait { team: number; puzzle: string; until: number }
/** 마감이 지난(now > until) 기다림의 키들 — 방이 취소 syncWait 를 한 번 보내고 지운다. syncStep 의 창 끝(포함)과 맞춘다 */
export function expiredSyncWaits(waits: ReadonlyMap<string, SyncWait>, now: number): string[] {
  const out: string[] = [];
  for (const [k, w] of waits) if (now > w.until) out.push(k);
  return out;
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
    clues: prog.clues.filter((c) => c !== p.id),      // 다 쓴 단서는 치운다(T5-106)
    escapedRank: prog.escapedRank,
    ...(prog.answered ? { answered: true as const } : {}),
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
