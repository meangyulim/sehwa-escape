// 할 일 메모(GDD 8절, Q-12)의 줄 목록과 '지금 할 일'. 순수 함수 — 클라 UI·테스트·T4-6 봇이 같은 함수를 쓴다(T4-0).
// 입력은 조 진행(TeamStatus 의 solved·keys·escapedRank·notes)과 메모 뼈대뿐이고 사람마다 다른 상태가 없다.
// 글자(ui.memo.*·startBoard.spare)는 여기서 고르지 않는다 — 구조만 돌려주고 UI 가 lines.json 으로 채운다.
// 이 함수가 다루지 않는 줄: 제목(ui.memo.title + notes 수), 잡힌 조원 줄(roster), 멋 부린 본인의 별 줄(T4-7).
import { RULES } from './constants';
import type { KeyId, MemoLineId, PuzzleDef, PuzzleKind } from './types';

/** 메모 뼈대 한 칸 = 메모에 오르는 퍼즐 하나(goal·memoLine 이 있는 것), puzzles.json 순서.
 *  정답·단서가 없어 클라에 보내도 된다 — 서버가 학생 welcome.memo 로 보낸다(클라는 puzzles.json 을 싣지 않는다) */
export interface MemoStep {
  id: string; line: MemoLineId; goal: string; key?: KeyId; note?: string;
  // T4-2-1: 클라가 '어느 방에서 이 퍼즐을 여는가'를 알도록 정답 없는 자리 정보를 같이 싣는다(정답·단서·보기는 puzzle 메시지로만).
  kind?: PuzzleKind; title?: string; clueName?: string; room?: string; clueRoom?: string; syncRooms?: [string, string]; requires?: string[];
  tip?: string;   // 앞 쪽지 끝의 '다음 힌트'(T5-95, PuzzleDef.tip)
  held?: string;  // 단서 종이를 주는 퍼즐 id(T5-102, PuzzleDef.clueHeld): 그것을 풀었으면 단서 그림을 어디서나 물어볼 수 있다
}

/** puzzles.json puzzles → 메모 뼈대. goal·memoLine 이 없는 퍼즐은 뺀다 */
export function memoSkeleton(puzzles: readonly PuzzleDef[]): MemoStep[] {
  const out: MemoStep[] = [];
  for (const p of puzzles) {
    if (!p.goal || !p.memoLine) continue;
    const s: MemoStep = { id: p.id, line: p.memoLine, goal: p.goal };
    if (p.reward.key) s.key = p.reward.key;
    if (p.reward.noteId) s.note = p.reward.noteId;
    s.kind = p.kind; s.title = p.title; s.room = p.roomId;
    // T5-62: 단서 소품 앞 손 버튼 글자 = clue 글의 쌍점 앞 낱말('학생회 메모'·'실험 노트'). 변형마다 같은 낱말이라 첫 변형에서 얻는다(답·단서 내용은 싣지 않는다)
    const cn = /^([^:]{1,12}):/.exec(p.variants?.[0]?.clue ?? '')?.[1]?.trim();
    if (cn) s.clueName = cn;
    if (p.clueRoomId) s.clueRoom = p.clueRoomId;
    if (p.syncRoomIds) s.syncRooms = [...p.syncRoomIds];
    if (p.requires?.length) s.requires = [...p.requires];
    if (p.tip) s.tip = p.tip;
    if (p.clueHeld) s.held = p.clueHeld;
    out.push(s);
  }
  return out;
}

/** puzzles.json 의 '@start' = 그 조의 시작 교실 3-N반(startRooms 는 조 번호 순서, GDD 6절). 테스트가 startRooms 와 같음을 지킨다 */
export const startRoomOf = (team: number): string => `3-${Math.max(1, Math.trunc(team))}`;
/** 퍼즐 방(들)·단서 방을 그 조 기준 방 id 로 푼다(서버 puzzleRooms·clueRoomId 와 같은 규칙) */
export function stepRooms(s: MemoStep, team: number): { puzzle: string[]; clue: string } {
  const r = (id: string) => (id === '@start' ? startRoomOf(team) : id);
  const puzzle = (s.kind === 'sync' && s.syncRooms ? s.syncRooms : [s.room ?? '']).map(r);
  return { puzzle, clue: r(s.clueRoom ?? s.room ?? '') };
}

const KEY_LINES = ['A', 'B', 'C'] as const;
export type KeyLineId = (typeof KEY_LINES)[number];

/** 열쇠 조각 줄의 순서 = 그 조 칠판 lines.startBoard.routes[(조 번호 − 1) mod 3](GDD 7절 '첫 5분'). 조 0(미정)도 같은 식 */
export function keyLineOrder(team: number): KeyLineId[] {
  const k = (((Math.trunc(team) - 1) % 3) + 3) % 3;
  return [...KEY_LINES.slice(k), ...KEY_LINES.slice(0, k)];
}

/** 펼친 메모의 줄 하나(GDD 8절 '줄 하나'). 화면: done ? ✓ : □ + goal + (total > 1 이고 !done 이면 `step/total`) + key 면 열쇠 그림(keyGot 이면 채움) */
export interface MemoRow {
  line: MemoLineId;
  id: string;        // 표시하는 단계의 퍼즐 id
  goal: string;      // 표시하는 글자 = 지금 단계의 goal, 끝난 줄은 마지막 단계의 goal
  step: number;      // 지금 단계(1부터). 끝난 줄은 total
  total: number;     // 그 줄의 단계 수
  done: boolean;     // 그 줄의 단계를 모두 풀었음 → ✓
  key?: KeyId;       // 이 줄이 주는 열쇠 조각(마지막으로 key 가 붙은 단계의 것)
  keyGot: boolean;   // 그 열쇠를 조가 가졌음
  hint?: true;       // 여벌 줄의 첫 단계를 풀기 전: □ 없이 lines.startBoard.spare 글자만(goal 은 쓰지 않음)
}
/** 띠 한 줄(GDD 8절 '지금 할 일 고르는 규칙'): exit = ui.memo.exitNow / row = 그 줄의 goal / null = 고를 줄이 없음(띠는 head 글자) */
export type MemoNow = { kind: 'exit' } | { kind: 'row'; row: MemoRow } | null;
export interface MemoView {
  now: MemoNow;
  /** ui.memo.head 줄: 모은 열쇠 조각 수(BONUS 포함), ready = RULES.KEYS_TO_WIN 이상(형광펜 + exitRule), escaped = 탈출함(✓) */
  head: { keys: number; ready: boolean; escaped: boolean };
  /** first → 열쇠 줄 셋(keyLineOrder) → spare → extra(푼 것만, 퍼즐마다 한 줄, 파일 순서). 뼈대에 없는 줄은 빠진다 */
  rows: MemoRow[];
  /** ui.memo.notes 의 n/max: n = 조가 모은 쪽지 수(TeamStatus.notes, 없으면 푼 퍼즐의 쪽지로 셈), max = 뼈대의 쪽지 종류 수 */
  notes: { n: number; max: number };
}
/** TeamStatus 와 같은 모양(필요한 필드만) */
export interface MemoTeam { team: number; solved: readonly string[]; keys: readonly string[]; escapedRank?: number | null; notes?: readonly string[]; clues?: readonly string[] }

function rowOf(line: MemoLineId, steps: readonly MemoStep[], solved: ReadonlySet<string>, keys: ReadonlySet<string>): MemoRow {
  const i = steps.findIndex((s) => !solved.has(s.id));
  const done = i < 0;
  const cur = steps[done ? steps.length - 1 : i]!;
  let key: KeyId | undefined;
  for (const s of steps) if (s.key) key = s.key;
  const row: MemoRow = { line, id: cur.id, goal: cur.goal, step: done ? steps.length : i + 1, total: steps.length, done, keyGot: !!key && keys.has(key) };
  if (key) row.key = key;
  if (line === 'spare' && i === 0) row.hint = true;
  return row;
}

/** 조 진행 + 뼈대 → 메모 줄 목록과 '지금 할 일'(GDD 8절). 같은 입력이면 늘 같은 결과 */
export function memoView(t: MemoTeam, skel: readonly MemoStep[]): MemoView {
  const solved = new Set(t.solved), keys = new Set(t.keys);
  const byLine = new Map<MemoLineId, MemoStep[]>();
  for (const s of skel) {
    const a = byLine.get(s.line);
    if (a) a.push(s); else byLine.set(s.line, [s]);
  }
  const rows: MemoRow[] = [];
  const main: MemoRow[] = [];   // '지금 할 일' 후보: 맨 윗줄 → 열쇠 줄 셋
  for (const line of ['first', ...keyLineOrder(t.team)] as MemoLineId[]) {
    const steps = byLine.get(line);
    if (!steps) continue;
    const r = rowOf(line, steps, solved, keys);
    rows.push(r); main.push(r);
  }
  const spare = byLine.get('spare');
  if (spare) rows.push(rowOf('spare', spare, solved, keys));
  for (const s of byLine.get('extra') ?? []) if (solved.has(s.id)) rows.push(rowOf('extra', [s], solved, keys));

  const n = keys.size;
  const ready = n >= RULES.KEYS_TO_WIN;
  const next = main.find((r) => !r.done);
  const now: MemoNow = ready ? { kind: 'exit' } : next ? { kind: 'row', row: next } : null;

  const allNotes = new Set<string>();
  for (const s of skel) if (s.note) allNotes.add(s.note);
  const got = t.notes ? new Set(t.notes) : new Set(skel.filter((s) => s.note && solved.has(s.id)).map((s) => s.note!));
  return { now, head: { keys: n, ready, escaped: t.escapedRank != null }, rows, notes: { n: got.size, max: allNotes.size } };
}

/** 퍼즐 id 를 푼 그때의 '다음'(T5-95): 보상 종이와 그 퍼즐의 쪽지 끝에 붙는 힌트가 가리키는 곳. 조마다 칠판 순서가 달라 쪽지 글에 고정하지 않는다.
 *  그때까지 푼 것만 보므로(solved 는 푼 순서) 나중에 다시 읽어도 같은 말이다. 같은 줄의 다음 단계 → 메모 띠의 '지금 할 일' → 열쇠가 다 모였으면 현관 */
export type NextUp = { kind: 'exit' } | { kind: 'step'; step: MemoStep } | null;
export function nextAfter(team: number, solved: readonly string[], skel: readonly MemoStep[], id: string): NextUp {
  const me = skel.find((s) => s.id === id);
  if (!me) return null;
  const at = solved.indexOf(id), by = at < 0 ? [...solved, id] : solved.slice(0, at + 1);
  const keys = skel.filter((s) => s.key && by.includes(s.id)).map((s) => s.key!);
  const now = memoView({ team, solved: by, keys }, skel).now;
  if (now?.kind === 'exit') return now;
  const own = me.line === 'extra' ? undefined : skel.find((s) => s.line === me.line && !by.includes(s.id));
  if (own) return { kind: 'step', step: own };
  const step = now ? skel.find((s) => s.id === now.row.id) : undefined;
  return step ? { kind: 'step', step } : null;
}
