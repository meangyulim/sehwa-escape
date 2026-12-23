// T4-6 자동 완주: 학생 4명(1조)이 메모의 '지금 할 일'만 따라 처음부터 탈출까지.
// 실제 Hub·Room 을 메모리에서 돌린다(네트워크 없음). 정답은 서버 데이터(pickVariant·pickQuiz)에서 직접 계산 = 테스트 모드 정답 받기.
// 걷기는 room.place 로 순간이동(층 이동 걷기·추격은 tools/stairs-walk·sim-chase 몫) — 교무부장님은 멀리 둔다.
import { beforeEach, describe, expect, it } from 'vitest';
import { RULES, SCORE } from '@sehwa/shared/constants';
import { getRoom, roomCenter } from '@sehwa/shared/layout';
import { memoView, stepRooms, type MemoStep } from '@sehwa/shared/memo';
import type { S2C, TeamStatus } from '@sehwa/shared/protocol';
import type { PuzzleDef } from '@sehwa/shared/types';
import { createChaser } from '../server/src/chaser';
import { LAYOUT, PUZZLES, QUIZ, START_ROOMS } from '../server/src/data';
import { Hub } from '../server/src/hub';
import { pickQuiz, pickVariant } from '../server/src/puzzles';
import type { Room, Session } from '../server/src/room';
import { SRV } from '../server/src/tuning';

class FakeConn {
  msgs: S2C[] = [];
  send(d: string) { this.msgs.push(JSON.parse(d) as S2C); }
  close() { /* noop */ }
  of<T extends S2C['t']>(t: T): Extract<S2C, { t: T }>[] { return this.msgs.filter((m) => m.t === t) as Extract<S2C, { t: T }>[]; }
  last<T extends S2C['t']>(t: T): Extract<S2C, { t: T }> | undefined { return this.of(t).at(-1); }
}

let now = 1_000_000;
let hub: Hub;
let tok = 0;
beforeEach(() => { now = 1_000_000; tok = 0; hub = new Hub({ teacherPin: '4321', newToken: () => `tok${++tok}` }); });

const send = (s: Session, m: object) => hub.message(s, JSON.stringify(m), now);
function connect() { const c = new FakeConn(); return { c, s: hub.open(c, now) }; }

interface Bot { id: number; s: Session; c: FakeConn; memo: MemoStep[] }

function setup(n = 4) {
  const tc = connect();
  send(tc.s, { t: 'hello', room: '', name: '', role: 'teacher', pin: '4321' });
  const code = tc.c.last('welcome')!.room;
  const room = hub.rooms.get(code)!;
  const bots: Bot[] = [];
  for (let i = 0; i < n; i++) {
    const b = connect();
    send(b.s, { t: 'hello', room: code, name: `bot${i}`, role: 'student' });
    const w = b.c.last('welcome')!;
    send(tc.s, { t: 'setTeam', id: w.you, team: 1 });
    bots.push({ id: w.you, s: b.s, c: b.c, memo: w.memo ?? [] });
  }
  send(tc.s, { t: 'admin', cmd: 'start' });
  now += RULES.INTRO_S * 1000; hub.tick(now);
  room.chasers.set(0, createChaser('B1', { x: 60, z: 0 }, 1, 0));   // 교무부장님은 멀리(완주 논리만 본다)
  return { tc, code, room, bots };
}

const into = (room: Room, bot: Bot, roomId: string) => {
  const r = getRoom(LAYOUT, roomId)!;
  const c = roomCenter(r);
  room.place(room.players.get(bot.id)!, { f: r.floor, x: c.x, z: c.z, yaw: 0 }, 'spawn', now);
};
const status = (bot: Bot): TeamStatus => bot.c.last('teamStatus')!.status;
const byId = (id: string): PuzzleDef => PUZZLES.find((p) => p.id === id)!;

/** 서버 데이터로 계산한 정답(테스트 모드 정답 받기 대용). quiz 는 S puzzle.quiz 에 정답이 없으므로 서버 pickQuiz 로 */
function answerOf(p: PuzzleDef, code: string): unknown {
  if (p.kind === 'quiz') return pickQuiz(p, QUIZ, code, 1).map((q) => q.answer);
  return pickVariant(p, code, 1)!.answer;
}
function wrongOf(p: PuzzleDef): unknown {
  if (p.kind === 'quiz') return Array(p.quizCount ?? 3).fill(99);
  if (p.kind === 'sequence') return ['?'];
  return 'zzzz';
}

/** 퍼즐 하나를 푼다. 단서 방에서 열어 clue 를 받고 → 퍼즐 방에서 열어 → 틀린 답 한 번 → 맞는 답. 풀리면 true */
function solve(ctx: ReturnType<typeof setup>, step: MemoStep, who: Bot, mate: Bot, trace: string[]): boolean {
  const p = byId(step.id);
  const team = 1;
  const { puzzle: rooms, clue } = stepRooms(step, team);
  if (p.kind === 'sync') {
    const [r1, r2] = rooms as [string, string];
    into(ctx.room, who, r1); into(ctx.room, mate, r2);
    send(who.s, { t: 'puzzleOpen', id: p.id }); send(mate.s, { t: 'puzzleOpen', id: p.id });
    now += SRV.PUZZLE_TRY_MS;
    send(who.s, { t: 'syncPress', id: p.id, roomId: r1, down: true });
    now += 500;
    send(mate.s, { t: 'syncPress', id: p.id, roomId: r2, down: true });
  } else {
    if (clue !== rooms[0]) {
      into(ctx.room, who, clue);
      send(who.s, { t: 'puzzleOpen', id: p.id });
      const view = who.c.last('puzzle');
      if (!view || view.id !== p.id) throw Error(`${p.id}: clue room ${clue} did not open the puzzle: ${JSON.stringify(who.c.last('error'))}`);
    }
    into(ctx.room, who, rooms[0]!);
    send(who.s, { t: 'puzzleOpen', id: p.id });
    const view = who.c.last('puzzle');
    if (!view || view.id !== p.id) throw Error(`${p.id}: open failed: ${JSON.stringify(who.c.last('error'))}`);
    now += SRV.PUZZLE_TRY_MS;
    send(who.s, { t: 'puzzleTry', id: p.id, answer: wrongOf(p) });
    if (who.c.last('puzzleResult')?.ok !== false) throw Error(`${p.id}: wrong answer was not refused`);
    now += SRV.PUZZLE_TRY_MS;
    send(who.s, { t: 'puzzleTry', id: p.id, answer: answerOf(p, ctx.code) });
  }
  hub.tick(now);
  const ok = status(who).solved.includes(p.id);
  trace.push(`${p.id}${ok ? '' : ' FAILED'}`);
  return ok;
}

describe('T4-6 automatic full run (4 bots, team 1)', () => {
  it('follows only the memo "now" line from waking to escape; every puzzle, key, note and the exit run once', () => {
    const ctx = setup(4);
    const { room, bots, tc } = ctx;
    const [A, B] = bots as [Bot, Bot];
    const skel = A.memo;
    expect(skel.length).toBeGreaterThan(0);
    expect(START_ROOMS[0]).toBe('3-1');

    const trace: string[] = [];
    const nowLine = () => memoView(status(A), skel).now;
    // 1) memo-driven: until the team has enough keys, the "now" row decides the next puzzle (memo must never leave the bots lost)
    for (let guard = 0; guard < 30; guard++) {
      const n = nowLine();
      expect(n, 'memo has no now-line before the exit is ready').not.toBeNull();
      if (n!.kind === 'exit') break;
      const step = skel.find((s) => s.id === n!.row.id)!;
      expect(step, `memo row id ${n!.row.id} is not in skeleton`).toBeDefined();
      expect(solve(ctx, step, A, B, trace), `stuck at ${step.id}; trace=${trace.join(',')}`).toBe(true);
      now += 1000; hub.tick(now);
    }
    expect(nowLine()).toMatchObject({ kind: 'exit' });
    expect(memoView(status(A), skel).head.ready).toBe(true);

    // 2) side puzzles that are not on any key line (library, cafe...) — run each once, in requires order
    const todo = PUZZLES.filter((p) => !status(A).solved.includes(p.id));
    for (let pass = 0; pass < 4 && todo.length; pass++) {
      for (const p of [...todo]) {
        if (!(p.requires ?? []).every((r) => status(A).solved.includes(r))) continue;
        const step: MemoStep = skel.find((s) => s.id === p.id) ?? { id: p.id, line: 'extra', goal: '', kind: p.kind, title: p.title, room: p.roomId, clueRoom: p.clueRoomId, syncRooms: p.syncRoomIds as [string, string] | undefined, requires: p.requires };
        expect(solve(ctx, step, A, B, trace), `stuck at ${p.id}; trace=${trace.join(',')}`).toBe(true);
        todo.splice(todo.indexOf(p), 1);
        now += 1000; hub.tick(now);
      }
    }
    expect(todo.map((p) => p.id)).toEqual([]);
    const st = status(A);
    expect(st.solved.sort()).toEqual(PUZZLES.map((p) => p.id).sort());
    expect(new Set(st.keys)).toEqual(new Set(['A', 'B', 'C', 'BONUS']));
    const view = memoView(st, skel);
    expect(view.notes.n).toBe(view.notes.max);          // 쪽지 전부 = 엔딩 full 분기 조건(tierOf)
    expect(st.notes?.length).toBeGreaterThanOrEqual(7);

    // 3) every teammate sees the same status (team property)
    for (const b of bots) expect(status(b).solved.sort()).toEqual(st.solved.sort());

    // 4) exit: whole team in the hall, useExit
    for (const b of bots) into(room, b, '1f-door-main');
    send(A.s, { t: 'useExit' });
    expect(A.c.last('exitAsk'), 'the team found every trace, so the voice at the door asks first (T5-102)').toBeTruthy();
    send(A.s, { t: 'useExit', answer: true });
    hub.tick(now);
    expect(A.c.last('announce')).toMatchObject({ kind: 'escape' });
    expect(status(A).answered).toBe(true);
    expect(status(A).escapedRank).toBe(1);
    expect(status(A).score).toBeGreaterThanOrEqual(SCORE.ESCAPE[0]);
    expect(room.phase).toBe('ended');                    // 한 조뿐 → 마지막 조가 나가면 종료
    const end = tc.c.last('end')!;
    expect(end.teams.find((t) => t.team === 1)!.escapedRank).toBe(1);
    expect(A.c.last('end') ?? tc.c.last('end')).toBeDefined();   // 결과 체크리스트 화면의 입력(end.teams)
  });

  it('exit is refused while the memo still says a key line is open', () => {
    const { room, bots } = setup(2);
    const [A] = bots as [Bot];
    into(room, A, '1f-door-main');
    send(A.s, { t: 'useExit' });
    expect(A.c.last('error')).toMatchObject({ code: 'notAllowed' });
    expect(status(A).escapedRank).toBeNull();
  });
});
