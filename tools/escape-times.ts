// 조별 탈출 시각 지표(T5-3 지표 요청, P-27 ⑤). 봇이 걸어서(순간이동 없음, PLAYER 속도, findPath 경로) 메모의 '지금 할 일'을 따라
// 퍼즐 방을 돌며 푼다. 실제 Hub·Room 을 메모리에서 돌린다(소켓 없음). 교무부장님은 켜 둔다(잡히면 잡힌 대로 코코아 시간 뒤 일어남).
// 사용: npx tsx tools/escape-times.ts [--games 20] [--seed 1] [--teams 6] [--per-team 5] [--think 0] [--difficulty easy] [--minutes 27] [--out <폴더>]
//  --think: 퍼즐 방에 도착한 뒤 푸는 데 쓰는 생각 시간(초). 0 = 걷기만(하한). 실제 학생은 이보다 오래 걸린다.
// 단순화: 구출·숨기·소리 내기·달리기 없음(항상 걷기 속도, 잡히면 그 자리에서 코코아가 끝나기를 기다린다). 조원은 길잡이 뒤를 따라다닌다.
//  정답은 서버 데이터로 계산(테스트 모드 정답 받기 대용). 게임 코드·상수는 읽기만 한다.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { NET, PLAYER, RULES, type Difficulty } from '@sehwa/shared/constants';
import { findPath, getRoom, roomCenter, type PathPoint } from '@sehwa/shared/layout';
import { memoView, stepRooms, type MemoStep } from '@sehwa/shared/memo';
import type { S2C, TeamStatus } from '@sehwa/shared/protocol';
import type { FloorId, PuzzleDef } from '@sehwa/shared/types';
import { LAYOUT, PUZZLES, QUIZ } from '../server/src/data';
import { Hub } from '../server/src/hub';
import { pickQuiz, pickVariant } from '../server/src/puzzles';
import type { Session } from '../server/src/room';

const argv = process.argv.slice(2);
const arg = (k: string, d: string) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1]! : d; };
const GAMES = Number(arg('games', '20')), SEED0 = Number(arg('seed', '1')), TEAMS = Number(arg('teams', '6')), PER = Number(arg('per-team', '5'));
const THINK_S = Number(arg('think', '0')), DIFF = arg('difficulty', 'easy') as Difficulty, MINUTES = Number(arg('minutes', String(RULES.GAME_MIN)));
const OUT = resolve(arg('out', join(import.meta.dirname, 'out', 'escape-times')));
const DT_MS = 1000 / NET.TICK_HZ;
const EXIT_ROOM = '1f-door-main';

class FakeConn {
  by = new Map<string, S2C>();
  send(d: string) { const m = JSON.parse(d) as S2C; this.by.set(m.t, m); }
  close() { /* noop */ }
  last<T extends S2C['t']>(t: T): Extract<S2C, { t: T }> | undefined { return this.by.get(t) as Extract<S2C, { t: T }> | undefined; }
}
function mulberry(a: number) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const byId = (id: string): PuzzleDef => PUZZLES.find((p) => p.id === id)!;
const median = (a: number[]) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };

interface Bot { id: number; s: Session; c: FakeConn; team: number; route: PathPoint[]; routeFor: string; routeAt: number; stuck: number; catches: number; waitedSince: number; }
interface Step { key: string; wps: { room: string; open: boolean; sync?: boolean }[]; i: number; arrivedAt: number | null; tried: boolean; }
interface TeamAI { team: number; bots: Bot[]; step: Step | null; doer: number; syncDownAt: number | null; }
interface GameOut { seed: number; escape: (number | null)[]; ended: boolean; catches: number; rejected: number; stuck: number; }

function playGame(seed: number): GameOut {
  const rnd = mulberry(seed);
  let tok = 0;
  const hub = new Hub({ teacherPin: '4321', newToken: () => `t${++tok}`, random: rnd });
  let now = 1_000_000;
  const open = () => { const c = new FakeConn(); return { c, s: hub.open(c, now) }; };
  const send = (s: Session, m: object) => hub.message(s, JSON.stringify(m), now);
  const tc = open();
  send(tc.s, { t: 'hello', room: '', name: '', role: 'teacher', pin: '4321' });
  const code = tc.c.last('welcome')!.room;
  const room = hub.rooms.get(code)!;
  if (DIFF !== 'easy') send(tc.s, { t: 'admin', cmd: 'difficulty', arg: DIFF });
  if (TEAMS !== 6) send(tc.s, { t: 'admin', cmd: 'teams', arg: TEAMS });
  const ais: TeamAI[] = [];
  let skel: MemoStep[] = [];
  for (let t = 1; t <= TEAMS; t++) {
    const bots: Bot[] = [];
    for (let i = 0; i < PER; i++) {
      const b = open();
      send(b.s, { t: 'hello', room: code, name: `b${t}-${i}`, role: 'student' });
      const w = b.c.last('welcome')!;
      if (!skel.length && w.memo) skel = w.memo;
      send(tc.s, { t: 'setTeam', id: w.you, team: t });
      bots.push({ id: w.you, s: b.s, c: b.c, team: t, route: [], routeFor: '', routeAt: -1e9, stuck: 0, catches: 0, waitedSince: 0 });
    }
    ais.push({ team: t, bots, step: null, doer: bots[0]!.id, syncDownAt: null });
  }
  send(tc.s, { t: 'admin', cmd: 'start' });
  now += RULES.INTRO_S * 1000; hub.tick(now);
  const nightStart = now;
  const out: GameOut = { seed, escape: Array(TEAMS).fill(null), ended: false, catches: 0, rejected: 0, stuck: 0 };
  const wasCaught = new Set<number>();

  const status = (ai: TeamAI): TeamStatus | undefined => { for (const b of ai.bots) { const s = b.c.last('teamStatus')?.status; if (s) return s; } return undefined; };
  const pl = (b: Bot) => room.players.get(b.id)!;
  const here = (b: Bot): PathPoint => { const p = pl(b); return { floor: p.f, pos: { x: p.x, z: p.z } }; };
  const roomPt = (id: string): PathPoint => { const r = getRoom(LAYOUT, id)!; return { floor: r.floor, pos: roomCenter(r) }; };

  /** 목표까지 한 틱 걷는다. 경로는 findPath, 속도 PLAYER.WALK. 순간이동 없음. 도착하면 true */
  function walk(b: Bot, goalKey: string, goal: PathPoint): boolean {
    const p = pl(b), me = here(b);
    if (b.routeFor !== goalKey || now - b.routeAt > 4000) {
      b.route = (findPath(LAYOUT, me, goal) ?? []).slice(1).map((q) => ({ floor: q.floor, pos: { ...q.pos } }));
      b.routeFor = goalKey; b.routeAt = now;
    }
    let budget = PLAYER.WALK * (DT_MS / 1000);
    let f: FloorId = p.f, x = p.x, z = p.z, yaw = p.yaw;
    while (budget > 1e-6 && b.route.length) {
      const n = b.route[0]!;
      if (n.floor !== f) {   // 층 이동: 계단 끝점에서 다음 층 점으로(노드 사이 거리만큼 걷기 예산을 쓴다)
        const d = Math.hypot(n.pos.x - x, n.pos.z - z);
        if (d > budget) { x += ((n.pos.x - x) / d) * budget; z += ((n.pos.z - z) / d) * budget; break; }
        f = n.floor; x = n.pos.x; z = n.pos.z; b.route.shift(); break;   // 층을 바꾼 틱은 여기서 끝(한 pose 에 층 하나)
      }
      const d = Math.hypot(n.pos.x - x, n.pos.z - z);
      if (d <= budget) { budget -= d; x = n.pos.x; z = n.pos.z; b.route.shift(); }
      else { x += ((n.pos.x - x) / d) * budget; z += ((n.pos.z - z) / d) * budget; budget = 0; }
      yaw = Math.atan2(-(n.pos.x - p.x), -(n.pos.z - p.z));
    }
    if (f !== p.f || x !== p.x || z !== p.z) send(b.s, { t: 'pose', f, x, z, yaw, run: 0, crouch: 0 });
    return b.route.length === 0 && Math.hypot(goal.pos.x - x, goal.pos.z - z) < 0.6 && f === goal.floor;
  }
  const inside = (b: Bot, roomId: string) => { const r = getRoom(LAYOUT, roomId)!; const p = pl(b); return p.f === r.floor && p.x >= r.rect.x0 && p.x <= r.rect.x1 && p.z >= r.rect.z0 && p.z <= r.rect.z1; };

  for (let tick = 0; tick < MINUTES * 60 * NET.TICK_HZ; tick++) {
    now += DT_MS;

    for (const ai of ais) {
      const st = status(ai);
      if (!st || st.escapedRank != null) continue;
      const free = ai.bots.filter((b) => pl(b).state === 'free' || pl(b).state === 'hidden');
      // 잡힌 봇: 코코아가 끝나면 일어난다
      for (const b of ai.bots) {
        const p = pl(b);
        if (p.state === 'caught') {
          if (!wasCaught.has(b.id)) { wasCaught.add(b.id); out.catches++; b.catches++; }
          if (p.caught && now >= p.caught.releaseAt && tick % 5 === 0) send(b.s, { t: 'standUp' });
        } else wasCaught.delete(b.id);
      }
      if (free.length === 0) continue;
      if (!free.some((b) => b.id === ai.doer)) { ai.doer = free[0]!.id; ai.step = null; ai.syncDownAt = null; }   // 길잡이가 잡히면 다른 조원이 이어받는다
      const doer = ai.bots.find((b) => b.id === ai.doer)!;
      const mate = free.find((b) => b.id !== doer.id) ?? doer;
      const nowLine = memoView(st, skel).now;
      if (!nowLine) continue;


      if (nowLine.kind === 'exit') {

        for (const b of free) walk(b, `exit`, roomPt(EXIT_ROOM));
        if (free.every((b) => inside(b, EXIT_ROOM)) && free.length * 2 > ai.bots.length) {
          send(doer.s, { t: 'useExit' });
        }
        continue;
      }
      const ms = skel.find((s) => s.id === nowLine.row.id)!;
      if (!ai.step || ai.step.key !== ms.id) {
        const { puzzle, clue } = stepRooms(ms, ai.team);
        const wps: Step['wps'] = [];
        if (ms.kind === 'sync') wps.push({ room: puzzle[0]!, open: true, sync: true });
        else { if (clue !== puzzle[0]) wps.push({ room: clue, open: true }); wps.push({ room: puzzle[0]!, open: true }); }
        ai.step = { key: ms.id, wps, i: 0, arrivedAt: null, tried: false };
        ai.syncDownAt = null;
      }
      const sp = ai.step, p = byId(ms.id), wp = sp.wps[sp.i]!;
      const rooms = stepRooms(ms, ai.team).puzzle;

      if (wp.sync) {   // 두 방에 한 명씩. 길잡이 r1, 짝 r2
        const a = walk(doer, `${ms.id}|r1`, roomPt(rooms[0]!)), c = mate === doer ? false : walk(mate, `${ms.id}|r2`, roomPt(rooms[1]!));
        for (const b of free) if (b !== doer && b !== mate) walk(b, `follow${doer.id}`, here(doer));
        if (mate === doer) { /* 혼자 남음: 혼자 눌러도 풀린다 */ }
        if (a && (c || mate === doer)) {
          sp.arrivedAt ??= now;
          if (now - sp.arrivedAt >= THINK_S * 1000 && !sp.tried) {
            sp.tried = true;
            send(doer.s, { t: 'puzzleOpen', id: p.id }); send(mate.s, { t: 'puzzleOpen', id: p.id });
            send(doer.s, { t: 'syncPress', id: p.id, roomId: rooms[0]!, down: true });
            ai.syncDownAt = now;
          }
        }
        if (ai.syncDownAt !== null && now - ai.syncDownAt >= 500 && mate !== doer && sp.tried) {
          send(mate.s, { t: 'syncPress', id: p.id, roomId: rooms[1]!, down: true });
          ai.syncDownAt = null;
        }
        if (sp.tried && ai.syncDownAt === null && now - sp.arrivedAt! > THINK_S * 1000 + 6000) { sp.tried = false; sp.arrivedAt = null; }   // 안 풀렸으면 다시
        continue;
      }
      for (const b of free) if (b !== doer) { if (Math.hypot(pl(b).x - pl(doer).x, pl(b).z - pl(doer).z) > 2.5 || pl(b).f !== pl(doer).f) walk(b, `follow${doer.id}`, here(doer)); }
      if (walk(doer, `${ms.id}|${sp.i}`, roomPt(wp.room)) && inside(doer, wp.room)) {
        sp.arrivedAt ??= now;
        if (now - sp.arrivedAt < (sp.i === sp.wps.length - 1 ? THINK_S * 1000 : 0)) continue;
        send(doer.s, { t: 'puzzleOpen', id: p.id });
        if (sp.i < sp.wps.length - 1) { sp.i++; sp.arrivedAt = null; continue; }
        if (tick % 8 === 0) {   // 시도 간격 PUZZLE_TRY_MS 이상
          const ans = p.kind === 'quiz' ? pickQuiz(p, QUIZ, code, ai.team).map((q) => q.answer) : pickVariant(p, code, ai.team)!.answer;
          send(doer.s, { t: 'puzzleTry', id: p.id, answer: ans });
        }
      } else sp.arrivedAt = null;
    }
    hub.tick(now);
    for (const ai of ais) {
      const s = status(ai);
      if (s && s.escapedRank != null && out.escape[ai.team - 1] === null) out.escape[ai.team - 1] = (now - nightStart) / 1000;
    }
    if (room.phase === 'ended') { out.ended = true; break; }
  }
  if (process.env.ESC_DEBUG) for (const ai of ais) { const s = status(ai); const d = ai.bots[0]!; const p = pl(d); console.error(`team${ai.team} solved=${s?.solved.join(',')} step=${ai.step?.key}/${ai.step?.i} pos=${p.f} ${p.x.toFixed(1)},${p.z.toFixed(1)} state=${p.state} route=${d.route.length} err=${JSON.stringify(d.c.last('error'))} cor=${JSON.stringify(d.c.last('correct'))}`); }
  for (const ai of ais) for (const b of ai.bots) { const e = b.c.last('error'); if (e && /speed|floor|wall/.test(JSON.stringify(e))) out.rejected++; }
  return out;
}

mkdirSync(OUT, { recursive: true });
const games: GameOut[] = [];
const t0 = Date.now();
for (let g = 0; g < GAMES; g++) {
  const r = playGame(SEED0 + g);
  games.push(r);
  const f = (v: number | null) => (v === null ? '  --' : (v / 60).toFixed(1).padStart(4));
  console.log(`seed ${r.seed}: ${r.escape.map(f).join(' ')} min  catches=${r.catches}  (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
}
const firsts: number[] = [], lasts: number[] = [], spans: number[] = [], notOut: number[] = [], all: number[] = [], catches: number[] = [];
for (const g of games) {
  const e = g.escape.filter((v): v is number => v !== null);
  all.push(...e); notOut.push(g.escape.length - e.length); catches.push(g.catches);
  if (e.length) { firsts.push(Math.min(...e)); lasts.push(Math.max(...e)); if (e.length === g.escape.length) spans.push(Math.max(...e) - Math.min(...e)); }
}
const rng = (a: number[]) => (a.length ? [Math.min(...a), Math.max(...a)] : null);
const result = {
  params: { games: GAMES, seed0: SEED0, teams: TEAMS, perTeam: PER, thinkS: THINK_S, difficulty: DIFF, minutes: MINUTES, walkSpeed: PLAYER.WALK },
  firstTeamEscapeS: { median: median(firsts), range: rng(firsts) },
  lastTeamEscapeS: { median: median(lasts), range: rng(lasts) },
  spectateS: { median: median(spans), range: rng(spans), n: spans.length, note: '마지막 조 - 첫 조 (전 조가 나간 판만)' },
  allTeamsEscapeS: { median: median(all), range: rng(all) },
  teamsNotOutPerGame: { median: median(notOut), total: notOut.reduce((a, b) => a + b, 0), gamesWithAny: notOut.filter((n) => n > 0).length },
  catchesPerGame: { median: median(catches) },
  games,
};
writeFileSync(join(OUT, 'result.json'), JSON.stringify(result, null, 1));
const m = (v: number | null) => (v === null ? '--' : `${(v / 60).toFixed(1)}분`);
const r2 = (v: number[] | null) => (v ? `${m(v[0]!)} ~ ${m(v[1]!)}` : '--');
console.log('\n| 지표 | 중앙값 | 범위 |\n|---|---|---|');
console.log(`| 첫 조 탈출 | ${m(result.firstTeamEscapeS.median)} | ${r2(result.firstTeamEscapeS.range)} |`);
console.log(`| 마지막 조 탈출 | ${m(result.lastTeamEscapeS.median)} | ${r2(result.lastTeamEscapeS.range)} |`);
console.log(`| 관전 길이(마지막-첫) | ${m(result.spectateS.median)} | ${r2(result.spectateS.range)} (${spans.length}판) |`);
console.log(`| 전 조 탈출 시각 | ${m(result.allTeamsEscapeS.median)} | ${r2(result.allTeamsEscapeS.range)} |`);
console.log(`| 못 나간 조/판 | 중앙 ${result.teamsNotOutPerGame.median} | 합계 ${result.teamsNotOutPerGame.total}조, ${result.teamsNotOutPerGame.gamesWithAny}판 |`);
console.log(`(생각 시간 ${THINK_S}s, 난이도 ${DIFF}, ${GAMES}판, ${((Date.now() - t0) / 1000).toFixed(0)}s)`);
