// '스토리만 보기'(T5-112, 12/25 선생님: "부장님 없는 테스트도 있나 스토리만 빠르게 보려고"): ?mode=story
// 혼자 하기와 같은 게임이다. 걷고 푸는 대신 '다음'을 누르면 그 방으로 옮겨 이 탭의 서버가 문제를 풀어 준다 → 그림·편지·명단·현관의 물음·결말은 학생이 보는 화면 그대로다.
// 장면은 저마다 '그 앞까지 푼 상태'에서 시작한다(before). 그래서 앞으로도 뒤로도 갈 수 있고, 급히 여러 번 눌러도 어긋나지 않는다.
// 교무부장님은 강당 장면에만 잠깐 온다(달을 보고, 숨은 커튼 앞에서 한마디 하고 나간다). 잡으러 다니지 않는다.
import { CHASER, DIFFICULTY, RULES } from '@sehwa/shared/constants';
import { getRoom, hallTour } from '@sehwa/shared/layout';
import { LIST as ROLL, endingTier, type EndingTier } from '@sehwa/shared/story';
import type { FloorId, PuzzleDef } from '@sehwa/shared/types';
import lines from '../../../data/lines.json';
import { createChaser } from '../../../server/src/chaser';
import { LAYOUT, PUZZLES } from '../../../server/src/data';
import { applySolve, freshProg, type TeamProg } from '../../../server/src/puzzles';
import type { Stage, StageHandle } from '../ui/game';
import { sceneOf } from '../ui/storyScenes';
import type { Solo, SoloClock, SoloOptions } from './host';
import { createBar } from './storyBar';

const T = lines.ui.tell;

/** 장면 하나: 서는 자리와 보는 곳(문제 물건이 화면 가운데에서 조금 오른쪽: 왼쪽에는 그림 한 장이 뜬다) */
export interface Step {
  id: string; f: FloorId; x: number; z: number; yaw: number; pitch: number;
  /** 이 장면에서 풀리는 문제 */
  puzzle?: string;
  /** 그림이 뜨지 않는 앞 문제: 장면 앞에서 조용히 풀어 둔다 */
  first?: readonly string[];
}
const at = (id: string, f: FloorId, x: number, z: number, yaw: number, pitch: number, first?: readonly string[]): Step => ({ id, puzzle: id, f, x, z, yaw, pitch, ...(first ? { first } : {}) });
/** 차례: 1조 칠판의 순서(음악실 → 2-3반 → 식당) → 열쇠 셋 → 명단 → 안 풀어도 되는 넷(마지막이 식지 않은 머그) → 현관 */
export const STEPS: readonly Step[] = [
  { id: 'start', f: '5F', x: 24.5, z: 3.32, yaw: 1.84, pitch: 0.04 },
  at('p-5f-locker', '5F', 27.97, 4.99, -1.25, -0.12),
  at('p-4f-piano', '4F', 2.6, 5.2, 0.28, -0.12),
  at('p-4f-hall', '4F', 15.95, -13.4, 0, -0.03),
  at('p-3f-switch', '3F', 30.67, 3.25, 0.18, -0.05),
  at('p-2f-keybox', '2F', 60.08, 3.94, 1.64, -0.05),
  at('p-2f-tray', '2F', 12.12, -14.2, 2.32, -0.5),
  at('p-1f-indicator', '1F', 123.86, 4.08, -1.14, -0.08),
  { id: 'list', f: '1F', x: 78.4, z: 0, yaw: 3.14, pitch: 0 },
  at('p-1f-library', '1F', 21.73, 2.87, 1.5, -0.15),
  at('p-b1-earth', 'B1', 84.25, 3.96, 1.04, -0.18, ['p-b1-circuit']),
  at('p-2f-pc', '2F', 36.28, 5.8, -2.9, -0.2),
  at('p-6f-cafe', '6F', 2.99, 3.78, 1.76, -0.12),
  { id: 'door', f: '1F', x: 78.4, z: 5.2, yaw: 3.14, pitch: -0.03 },
];
const LIST = STEPS.findIndex((s) => s.id === 'list'), DOOR = STEPS.length - 1;
/** n번째 장면이 시작할 때 이미 풀려 있는 문제들 */
export const before = (n: number): string[] => [...STEPS.slice(0, n).flatMap((s) => [...(s.first ?? []), ...(s.puzzle ? [s.puzzle] : [])]), ...(STEPS[n]?.first ?? [])];
/** 그 결말로 나가는 조가 푼 것: 탈출 = 열쇠 셋만, 나머지 = 흔적까지 다 */
export const solvedFor = (end: EndingTier): string[] => before(end === 'low' ? LIST : DOOR);
const def = (id: string): PuzzleDef => PUZZLES.find((p) => p.id === id)!;
const learn = (ids: readonly string[]): TeamProg => ids.reduce((g, id) => applySolve(g, def(id)), freshProg());

/** &end=low|mid|full: 그 결말만 바로('다른 결말'을 누르면 이 주소로 다시 연다) */
export function endingOf(q: URLSearchParams): EndingTier | null { const e = q.get('end'); return e === 'low' || e === 'mid' || e === 'full' ? e : null; }
/** 교무부장님 없이, 바닥 화살표 없는 난이도로. 결말만 볼 때는 낮 장면을 건너뛴다 */
export const storyOptions = (q: URLSearchParams): Pick<SoloOptions, 'chaser' | 'floor' | 'difficulty' | 'intro'> => ({ chaser: false, floor: null, difficulty: 'easy', intro: !endingOf(q) });

const nameOf = (s: Step): string => (s.puzzle ? `${s.f === 'B1' ? lines.ui.basement : lines.ui.floorNumber.replace('{n}', s.f[0]!)} ${def(s.puzzle).title}` : T[s.id as 'start' | 'list' | 'door']);

/** 풀린 뒤 그림이 뜨기까지 / 옮긴 뒤 그 층이 그려지고 나서 문제가 풀리기까지 / 같은 단추를 두 번 톡톡 눌러도 한 번으로 / 남은 시간이 이보다 적으면 다시 채운다(ms) */
const PAGE_MS = 900, SETTLE_MS = 550, AGAIN_MS = 350, REFILL_MS = 15 * 60_000;
/** 강당: 불이 켜진 뒤 커튼으로 가서 숨기까지, 그때 교무부장님이 서 있는 복도 자리(발소리가 몇 걸음 들린 뒤 들어온다) */
const HIDE_MS = 3200, CURTAIN = { f: '4F', x: 1.74, z: -20.6, yaw: 0 } as const, FROM = { x: 25, z: 0, yaw: Math.PI } as const;
const HALL = getRoom(LAYOUT, 'm45-hall')!, TOUR = hallTour(LAYOUT, 'm45-hall')!;

/** 게임 화면에서 쓰는 것만(시험에서는 흉내 낸 화면) */
export type Screen = Pick<StageHandle, 'root' | 'net'> & {
  night: { readonly tell: { begin(): void; readonly ready: boolean; clear(): void; readonly visiting: boolean; passed(): void }; readonly puzzle: { showNotes(scene: string | null): void } };
  player: { pitch: number }; input: { pressInteract(): void }; flow: { readonly cutting: boolean; seek(s: number): void };
};

export function tellStory(solo: Solo, clock: SoloClock, query: URLSearchParams, makeBar: typeof createBar = createBar): Stage {
  const { room } = solo, end = endingOf(query);
  const me = () => [...room.players.values()][0]!;
  let n = 0, run = 0, left = false, pressed = -Infinity;
  /** 그 사이에 다른 장면으로 넘어갔으면 하지 않는다 */
  const after = (ms: number, fn: () => void) => { const mine = run; clock.later(() => { if (mine === run) fn(); }, ms); };
  /** 주소를 바꿔 다시 연다: 끝난 판의 화면은 되돌릴 수 없다 */
  const open = (to: EndingTier | null) => { const q = new URLSearchParams(location.search); if (to) q.set('end', to); else q.delete('end'); location.search = q.toString(); };

  function keepTime() {      // 읽는 데에는 시간제한이 없다
    const now = clock.now();
    if (room.phase !== 'playing' || room.endsAt === null || room.endsAt - now > REFILL_MS) return;
    room.endsAt = now + RULES.GAME_MIN * 60_000; room['toAll']({ t: 'phase', phase: 'playing', endsAt: room.endsAt });
  }
  /** 조가 여기까지 풀었다고 친다 */
  function know(ids: readonly string[]) {
    const team = me().team;
    if (room.prog(team).solved.join() === ids.join()) return;
    room.progress.set(team, learn(ids)); room['toTeam'](team, { t: 'teamStatus', status: room.statusOf(team) });
  }
  function put(s: { f: FloorId; x: number; z: number; yaw: number }) {
    const p = me(), now = clock.now();
    if (p.state === 'hidden') room['onHide'](p, null, now);      // 커튼 뒤에서 옮겨 왔다: 숨은 채로는 현관을 나갈 수 없다
    room.place(p, { f: s.f, x: s.x, z: s.z, yaw: s.yaw }, 'release', now);
  }
  /** 그 그림을 화면 가득 띄운다(T5-125). 저절로 닫히지 않고, 다음 장면으로 넘길 때 거둔다 */
  const page = (id: string) => { const now = clock.now(); room['toTeam'](me().team, { t: 'story', id, ts: now, at: now + PAGE_MS, until: now + REFILL_MS }); };
  const goHome = () => { solo.guest = false; room.chasers.clear(); room['rushes'].clear(); room['tells'].clear(); };

  function ready(h: Screen) {
    const { tell } = h.night;
    tell.begin();
    const bar = makeBar(h.root, h.net.signal, { next, back: () => { if (once() && n > 0) go(n - 1); }, letter: () => { const p = STEPS[n]!.puzzle; if (p) h.night.puzzle.showNotes(sceneOf(p)); }, low: () => { if (once()) leave('low'); }, open });
    const timer = clock.every(keepTime, 60_000);
    h.net.signal.addEventListener('abort', () => { run++; clock.cancel(timer); }, { once: true });
    h.net.on('end', (m) => { left = true; run++; const t = m.teams.find((q) => q.team === me().team); bar.ending(endingTier(t?.solved ?? [], !!t?.answered)); });

    function once() { const now = clock.now(), ok = !left && now - pressed > AGAIN_MS; if (ok) pressed = now; return ok; }
    /** n번째 장면을 처음부터 */
    function go(to: number) {
      const s = STEPS[(n = to)]!;
      run++; keepTime(); goHome(); tell.clear(); know(before(n)); put(s);
      bar.scene({ n: n + 1, of: STEPS.length, name: nameOf(s), letter: !!s.puzzle, back: n > 0, door: n === DOOR });
      after(0, () => { tell.clear(); h.player.pitch = s.pitch; });      // 건너뛴 문제들의 그림은 띄우지 않는다
      after(SETTLE_MS, () => {
        if (s.puzzle) { room['solve'](me(), def(s.puzzle)); room['tells'].clear(); }      // 차례는 읽는 사람이 정한다
        if (s.puzzle && def(s.puzzle).visit) after(HIDE_MS, hide); else if (s.puzzle) page(s.puzzle);
        if (n === LIST) page(ROLL);
        if (n === DOOR) room['toTeam'](me().team, { t: 'exitAsk', until: clock.now() + REFILL_MS });
      });
    }
    function next() {
      if (!once()) return;
      if (h.flow.cutting) { room.nightAt = clock.now(); room.introAt = room.nightAt - RULES.INTRO_S * 1000; h.flow.seek(RULES.INTRO_S); return; }
      if (!tell.ready) return;
      if (tell.visiting) { run++; goHome(); tell.passed(); page(STEPS[n]!.puzzle!); return; }      // 교무부장님이 다녀가는 것은 건너뛰고 그림부터
      if (n < DOOR) go(n + 1);
    }
    // ---------- 강당에 불이 켜진 뒤: 커튼에 숨고, 교무부장님이 다녀간다 ----------
    function hide() { put(CURTAIN); after(350, () => { h.input.pressInteract(); after(700, call); }); }
    function call() {
      const wk = room.worldKey(me());
      solo.guest = true;
      room.chasers.set(wk, createChaser(HALL.floor, FROM, 1, FROM.yaw, 'PATROL', 'main', DIFFICULTY.easy));
      room['rushes'].set(wk, { team: me().team, wait: 0, left: CHASER.VISIT_S, tour: TOUR });
      const watch = (seen: boolean) => after(200, () => {
        const c = room.chasers.get(wk), r = HALL.rect, here = !!c && c.floor === HALL.floor && c.pos.x > r.x0 && c.pos.x < r.x1 && c.pos.z > r.z0 && c.pos.z < r.z1;
        if (seen && !here) { goHome(); after(900, () => page(STEPS[n]!.puzzle!)); } else watch(here);
      });
      watch(false);
    }
    // ---------- 결말 ----------
    /** 현관 단추를 거치지 않고 그 결말로 나간다 */
    function leave(kind: EndingTier) {
      run++; goHome(); tell.clear(); know(solvedFor(kind)); left = true;
      after(60, () => room['onUseExit'](me(), clock.now(), kind === 'low' ? undefined : kind === 'full'));
    }

    /** 밤이 열리기를 기다린다. 낮 장면은 '다음'으로 건너뛸 수 있다 */
    function wait() {
      if (h.net.signal.aborted || left) return;
      if (!tell.ready) { if (h.flow.cutting) bar.cut(); else bar.hide(); clock.later(wait, 100); return; }
      if (!end) { go(0); return; }
      n = DOOR; know(before(n)); put(STEPS[n]!); after(0, () => { tell.clear(); h.player.pitch = STEPS[n]!.pitch; }); after(900, () => leave(end));
    }
    wait();
  }
  return { ready, home: () => open(null) };
}
