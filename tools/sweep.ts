// 자동 순회 점검 (T3-50). 사람 대신 층마다 모든 방을 돌며 기계 점검 + 캡처, 결과를 docs/SWEEP.md 한 표로 쓴다.
//   npx tsx tools/sweep.ts [--floors B1,1F,...] [--rooms <방 id 정규식>] [--jobs 2] [--shots 1|0] [--walk 1|0] [--chaser 1|0]
//                          [--out tools/out/sweep] [--doc docs/SWEEP.md] [--url http://localhost:5173/]
// 점검(?mode=solo&chaser=0&debug=1, 진짜 PlayerController):
//   ① 가구 뚫림 — tools/walkthrough-check.ts 를 그대로 돌려 결과를 방별로 묶는다(--walk 0 이면 건너뜀)
//   ② 끼임 — 방마다 빈 칸 격자를 만들어 문 앞으로 가는 길을 컨트롤러로 실제로 걷는다. 3초에 0.3 m 못 가면 끼임. 은신처 들어갔다 나오기. 문 앞에서 못 닿는 닫힌 빈터
//   ③ 떠 있거나 묻힌 물건 — 층 메시를 용접 꼭짓점 단위로 덩어리로 나눠(인스턴스는 개별) 바닥과 아래면 차이가 5 cm 넘고 받침·벽 붙음이 없는 것
//   ④ 문 — 문 앞 1 m 에서 조사 → 3.5초 안에 열리나, 열린 뒤 3초 걸어서 문 너머 0.6 m 까지 가나(설계상 잠긴 문은 잠김 안내만 확인)
//   ⑤ 빈 방 — 방 안 충돌 상자(가구) 3개 미만
//   ⑥ 콘솔 오류 — 방을 돌던 중 나온 console.error · pageerror (어느 방에서 나왔는지 함께)
//   + T3-52: 교무부장님(서버 두뇌 stepChaser, 플레이어 없는 순찰)이 3초 넘게 같은 자리에 머무는 곳
// 캡처: 방 가운데·문 앞(안쪽 0.8 m) 각 4방향 → <out>/<층>/<방>-<c|d>-<N|E|S|W>.jpg. 게임 코드는 건드리지 않는다.
// 개발 서버 5173 은 여러 에이전트가 같이 쓴다: 없으면 띄우되(분리 실행) 끝나도 끄지 않는다.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { chromium, type Page } from 'playwright';
import { NET } from '@sehwa/shared/constants';
import type { FloorId, FloorLayout, ObjState, RoomLayout } from '@sehwa/shared/types';
import { LAYOUT } from '../server/src/data';
import { createChaser, stepChaser, type ChaserState } from '../server/src/chaser';

const root = resolve(import.meta.dirname, '..');
const arg = (n: string, d: string): string => { const i = process.argv.indexOf(`--${n}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : d; };
const base = arg('url', 'http://localhost:5173/');
const FLOORS = arg('floors', 'B1,1F,2F,3F,4F,5F,6F').split(',') as FloorId[];
const ROOM_RE = new RegExp(arg('rooms', '.'));
const JOBS = Math.max(1, Number(arg('jobs', '2')));
const SHOTS = arg('shots', '1') !== '0';
const WALK = arg('walk', '1') !== '0';
const CHASE = arg('chaser', '1') !== '0';
const SELFTEST = arg('selftest', '0') === '1';   // 가짜 떠 있는/묻힌 상자를 넣어 도구가 잡는지 확인
const OUT = resolve(root, arg('out', 'tools/out/sweep'));
const DOC = resolve(root, arg('doc', 'docs/SWEEP.md'));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const r2 = (n: number): number => Math.round(n * 100) / 100;
async function isUp(url: string): Promise<boolean> { try { return (await fetch(url, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } }

// ───────────────────────── 결과 모델 ─────────────────────────
type Kind = '뚫림' | '교무부장님 길' | '끼임' | '닫힌 빈터' | '은신 나오기' | '떠 있음' | '묻힘' | '문 안 열림' | '문 막힘' | '잠김 안내 없음' | '빈 방' | '콘솔 오류' | '교무부장님 머무름' | '점검 실패' | '가구 목록 오래됨';
interface Issue { floor: string; room: string; roomName: string; kind: Kind; detail: string; shot: string; owner: string; sev: 'fail' | 'info' }
const issues: Issue[] = [];
const stats = { rooms: 0, doors: 0, doorsOpened: 0, doorsLocked: 0, stuckStarts: 0, shots: 0, floating: 0, buriedN: 0, comps: 0 };
const roomCount: Record<string, number> = {};
const furniture: Record<string, number> = {};

function roomsOf(fl: FloorLayout): RoomLayout[] { return fl.rooms.filter((r) => r.type !== 'stair' as string); }
function roomAtXZ(fl: FloorLayout, x: number, z: number): RoomLayout | null {
  // 반층 방은 아래층 방 위에 겹칠 수 있다: 더 작은 사각형을 우선
  let best: RoomLayout | null = null, bestA = Infinity;
  for (const r of fl.rooms) {
    const { x0, x1, z0, z1 } = r.rect;
    if (x >= x0 && x <= x1 && z >= z0 && z <= z1) { const a = (x1 - x0) * (z1 - z0); if (a < bestA) { best = r; bestA = a; } }
  }
  return best;
}
function add(i: Omit<Issue, 'sev'> & { sev?: Issue['sev'] }): void { issues.push({ sev: 'fail', ...i }); }
const shotDir = (f: string, id: string): string => `tools/out/sweep/${f}/${id}-*.jpg`;

// ───────────────────────── 페이지 안(직렬화되어 넘어가는 함수들) ─────────────────────────
/** 한 번 깔아 두는 도우미. window.__sw */
function installKit(): void {
  const w = window as any;
  const S = w.__sehwa, room = w.__solo.room;
  const R = 0.3, BODY_STEP = 0.2, BODY_TOP = 1.5;
  const pid = [...room.players.keys()][0];
  const me = () => room.players.get(pid);
  const sleepP = (ms: number) => new Promise<void>((res) => setTimeout(res, ms));
  const kit: any = {
    S, R,
    sleep: sleepP,
    g: (x: number, z: number, ny?: number): number => S.world.groundAt(x, z, ny),
    /** 서버가 위치를 정하게 한다(서버가 pose 를 되돌리지 못하게). 클라이언트는 correct 를 받아 그 자리로 간다 */
    async warp(f: string, x: number, z: number, yaw: number, wait = 350): Promise<void> {
      room.place(me(), { f, x, z, yaw }, 'spawn', Date.now());
      await sleepP(wait);
      S.player.update(1 / 60);
    },
    /** 동기 걷기를 한 뒤 서버가 지금 자리를 알게 한다 */
    resync(): void { const p = S.player; room.place(me(), { f: S.world.floorId, x: p.pos.x, z: p.pos.z, yaw: p.yaw }, 'spawn', Date.now()); },
    inBand: (b: any, y: number): boolean => b.max.y > y + BODY_STEP && b.min.y < y + BODY_TOP,
    boxDist(p: { x: number; z: number }, b: any): number {
      const cx = Math.max(b.min.x, Math.min(p.x, b.max.x)), cz = Math.max(b.min.z, Math.min(p.z, b.max.z));
      const d = Math.hypot(p.x - cx, p.z - cz);
      return d > 0 ? d : -Math.min(p.x - b.min.x, b.max.x - p.x, p.z - b.min.z, b.max.z - p.z);
    },
    segDist(p: { x: number; z: number }, s: { a: any; b: any }): number {
      const dx = s.b.x - s.a.x, dz = s.b.z - s.a.z, l2 = dx * dx + dz * dz;
      const t = l2 ? Math.max(0, Math.min(1, ((p.x - s.a.x) * dx + (p.z - s.a.z) * dz) / l2)) : 0;
      return Math.hypot(p.x - (s.a.x + t * dx), p.z - (s.a.z + t * dz));
    },
    stateOf: (id: string) => S.world.getInteractables().find((i: any) => i.def.id === id)?.state,
  };
  w.__sw = kit;
}

/** 문 하나: 앞에서 조사 → 열림? → 열린 뒤 통과? */
async function doorProbe(o: { id: string; x: number; z: number; dx: number; dz: number; fid: string; initial: string }): Promise<any> {
  const K = (window as any).__sw, S = K.S;
  const start = { x: o.x - o.dx * 1.0, z: o.z - o.dz * 1.0 };
  const yaw = Math.atan2(-o.dx, -o.dz);
  await K.warp(o.fid, start.x, start.z, yaw);
  S.player.update(1 / 60);
  const prompt = S.player.prompt?.key ?? null;
  const before = K.stateOf(o.id);
  const res: any = { before, prompt, opened: false, ms: 0, reached: 0, at: null as any, blockedBy: null as any };
  if (before === 'locked') return res;
  if (before !== 'open') {
    if (prompt !== 'door.open') { res.note = `조사 문구 ${prompt}`; }
    S.input.pressInteract(); S.player.update(1 / 60);
    const t0 = performance.now();
    while (performance.now() - t0 < 3500 && K.stateOf(o.id) !== 'open') await K.sleep(80);
    res.ms = Math.round(performance.now() - t0);
    res.opened = K.stateOf(o.id) === 'open';
    if (!res.opened) return res;
  } else res.opened = true;
  // 열린 문 통과: 문 방향으로 3초 걷는다. s = 출발점에서 문 방향으로 간 거리(문은 s=1.0)
  S.input.kbX = 0; S.input.kbY = 1; S.input.runHeld = false; S.input.runLatched = false;
  S.player.yaw = yaw; S.player.pitch = 0;
  let s = 0, p = S.player.pos;
  for (let f = 0; f < 180; f++) {
    S.player.update(1 / 60); p = S.player.pos;
    s = (p.x - start.x) * o.dx + (p.z - start.z) * o.dz;
    if (s >= 1.9) break;
  }
  S.input.kbY = 0;
  res.reached = Math.round(s * 100) / 100; res.at = { x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100 };
  if (s < 1.6) {
    // 무엇이 막았나: 앞 0.6 m 안의 상자
    const boxes = S.world.colliders();
    const near = boxes.filter((b: any) => K.inBand(b, K.g(p.x, p.z)) && K.boxDist({ x: p.x - o.dx * 0.0, z: p.z }, b) < 0.65).slice(0, 2).map((b: any) => [b.min.x, b.min.z, b.max.x, b.max.z].map((v: number) => Math.round(v * 100) / 100));
    res.blockedBy = near;
  }
  K.resync();
  return res;
}

/** 방 안 끼임: 격자 → 문 앞으로 실제 걷기 + 은신처 */
function stuckProbe(o: { rect: { x0: number; x1: number; z0: number; z1: number }; fid: string; front: { x: number; z: number } | null; hides: { id: string; x: number; z: number }[]; maxStarts: number }): any {
  const K = (window as any).__sw, S = K.S, R = K.R;
  const CELL = 0.25, PAD = 0.04;
  const { x0, x1, z0, z1 } = o.rect;
  const boxesAll: any[] = S.world.colliders();
  const wallsAll: any[] = S.world.walls();
  const m = 1.0;
  const boxes = boxesAll.filter((b) => b.max.x > x0 - m && b.min.x < x1 + m && b.max.z > z0 - m && b.min.z < z1 + m);
  const walls = wallsAll.filter((w) => Math.max(w.a.x, w.b.x) > x0 - m && Math.min(w.a.x, w.b.x) < x1 + m && Math.max(w.a.z, w.b.z) > z0 - m && Math.min(w.a.z, w.b.z) < z1 + m);
  const nx = Math.max(1, Math.floor((x1 - x0 - 0.2) / CELL)), nz = Math.max(1, Math.floor((z1 - z0 - 0.2) / CELL));
  const cx = (i: number) => x0 + 0.1 + (i + 0.5) * ((x1 - x0 - 0.2) / nx), cz = (j: number) => z0 + 0.1 + (j + 0.5) * ((z1 - z0 - 0.2) / nz);
  const free = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const p = { x: cx(i), z: cz(j) }; const y = K.g(p.x, p.z);
    const ok = boxes.every((b) => !K.inBand(b, y) || K.boxDist(p, b) >= R + PAD) && walls.every((w) => K.segDist(p, w) >= R + PAD);
    free[j * nx + i] = ok ? 1 : 0;
  }
  const out: any = { cells: nx * nz, free: free.reduce((a: number, b: number) => a + b, 0), islands: [] as any[], stuck: [] as any[], hide: [] as any[], unreachableFront: false, starts: 0 };
  // 문 앞 칸(없으면 방 가운데에서 가장 가까운 빈 칸)
  const near = (p: { x: number; z: number }): number => {
    let best = -1, bd = 1e9;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (free[j * nx + i]) { const d = Math.hypot(cx(i) - p.x, cz(j) - p.z); if (d < bd) { bd = d; best = j * nx + i; } }
    return best;
  };
  const tgt = o.front ?? { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
  const goal = near(tgt);
  if (goal < 0) { out.unreachableFront = true; return out; }
  // BFS(8방향, 대각선은 양옆이 모두 빈 칸일 때만)
  const dist = new Int32Array(nx * nz).fill(-1), prev = new Int32Array(nx * nz).fill(-1);
  const q = [goal]; dist[goal] = 0;
  for (let h = 0; h < q.length; h++) {
    const c = q[h]!, ci = c % nx, cj = (c - ci) / nx;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = ci + di, nj = cj + dj;
      if (ni < 0 || nj < 0 || ni >= nx || nj >= nz || !free[nj * nx + ni] || dist[nj * nx + ni] >= 0) continue;
      if (di && dj && (!free[cj * nx + ni] || !free[nj * nx + ci])) continue;
      dist[nj * nx + ni] = dist[c]! + 1; prev[nj * nx + ni] = c; q.push(nj * nx + ni);
    }
  }
  // 닫힌 빈터: 빈 칸인데 문 앞에서 못 닿는 덩어리(0.5 m² 이상만)
  const seen = new Uint8Array(nx * nz);
  for (let s = 0; s < nx * nz; s++) {
    if (!free[s] || dist[s] >= 0 || seen[s]) continue;
    const comp = [s]; seen[s] = 1;
    for (let h = 0; h < comp.length; h++) {
      const c = comp[h]!, ci = c % nx, cj = (c - ci) / nx;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const ni = ci + di, nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= nx || nj >= nz || !free[nj * nx + ni] || seen[nj * nx + ni] || dist[nj * nx + ni] >= 0) continue;
        seen[nj * nx + ni] = 1; comp.push(nj * nx + ni);
      }
    }
    const area = comp.length * CELL * CELL;
    if (area >= 0.5) {
      const mx = comp.reduce((a, c) => a + cx(c % nx), 0) / comp.length, mz = comp.reduce((a, c) => a + cz(Math.floor(c / nx)), 0) / comp.length;
      out.islands.push({ area: Math.round(area * 100) / 100, x: Math.round(mx * 100) / 100, z: Math.round(mz * 100) / 100 });
    }
  }
  // 걸어 볼 시작점: 닿는 칸 중 가장 먼 것부터 서로 멀리(farthest-point) + 방 가운데에 가까운 칸
  const reach: number[] = [];
  for (let c = 0; c < nx * nz; c++) if (dist[c]! >= 0) reach.push(c);
  const picks: number[] = [];
  if (reach.length) {
    const centerC = reach.reduce((a, c) => (Math.hypot(cx(c % nx) - (x0 + x1) / 2, cz(Math.floor(c / nx)) - (z0 + z1) / 2) < Math.hypot(cx(a % nx) - (x0 + x1) / 2, cz(Math.floor(a / nx)) - (z0 + z1) / 2) ? c : a), reach[0]!);
    picks.push(centerC);
    while (picks.length < Math.min(o.maxStarts, reach.length)) {
      let best = -1, bd = -1;
      for (const c of reach) {
        const d = Math.min(...picks.map((p) => Math.hypot(cx(c % nx) - cx(p % nx), cz(Math.floor(c / nx)) - cz(Math.floor(p / nx)))));
        if (d > bd) { bd = d; best = c; }
      }
      if (bd < 0.6) break;
      picks.push(best);
    }
  }
  const P = S.player;
  const walk = (startC: number): any => {
    const pts: { x: number; z: number }[] = [];
    for (let c = startC; c >= 0; c = prev[c]!) pts.push({ x: cx(c % nx), z: cz(Math.floor(c / nx)) });
    const first = pts[0]!;
    P.teleport(o.fid, { x: first.x, z: first.z }); P.pitch = 0;
    S.input.kbX = 0; S.input.kbY = 1; S.input.runHeld = false; S.input.runLatched = false;
    let wi = 1;
    const hist: { x: number; z: number }[] = [];
    const maxF = Math.ceil((pts.length * CELL * 1.5 / 2.2 + 4) * 60);
    let verdict = 'ok';
    for (let f = 0; f < maxF; f++) {
      if (wi >= pts.length) break;
      const wp = pts[wi]!;
      let dx = wp.x - P.pos.x, dz = wp.z - P.pos.z, d = Math.hypot(dx, dz);
      while (d < 0.2 && wi < pts.length - 1) { wi++; const n = pts[wi]!; dx = n.x - P.pos.x; dz = n.z - P.pos.z; d = Math.hypot(dx, dz); }
      if (wi >= pts.length - 1 && d < 0.2) break;
      P.yaw = Math.atan2(-dx, -dz);
      P.update(1 / 60);
      hist.push({ x: P.pos.x, z: P.pos.z });
      if (hist.length > 180) {
        const a = hist[hist.length - 181]!;
        if (Math.hypot(P.pos.x - a.x, P.pos.z - a.z) < 0.3) { verdict = 'stuck'; break; }
      }
      if (f === maxF - 1) verdict = 'slow';
    }
    S.input.kbY = 0;
    return { verdict, from: { x: Math.round(first.x * 100) / 100, z: Math.round(first.z * 100) / 100 }, at: { x: Math.round(P.pos.x * 100) / 100, z: Math.round(P.pos.z * 100) / 100 } };
  };
  for (const c of picks) {
    out.starts++;
    const r = walk(c);
    if (r.verdict !== 'ok') {
      const near2 = boxes.filter((b) => K.inBand(b, K.g(r.at.x, r.at.z)) && K.boxDist(r.at, b) < 0.55).slice(0, 2).map((b: any) => [b.min.x, b.min.z, b.max.x, b.max.z].map((v: number) => Math.round(v * 100) / 100));
      out.stuck.push({ ...r, near: near2 });
    }
  }
  // 은신처: 1.0~1.4 m 떨어진 빈 칸에서 바라보고 들어갔다 나온 뒤 3초 안에 1 m 벗어나는지
  for (const h of o.hides) {
    let sc = -1, sd = 1e9;
    for (const c of reach) { const d = Math.hypot(cx(c % nx) - h.x, cz(Math.floor(c / nx)) - h.z); if (d >= 0.9 && d < sd) { sd = d; sc = c; } }
    if (sc < 0) { out.hide.push({ id: h.id, note: '은신처 1 m 근처에 빈 칸 없음' }); continue; }
    const sx = cx(sc % nx), sz = cz(Math.floor(sc / nx));
    P.teleport(o.fid, { x: sx, z: sz });
    P.yaw = Math.atan2(-(h.x - sx), -(h.z - sz)); P.pitch = 0;
    P.update(1 / 60);
    const key = P.prompt?.key ?? null;
    if (key !== 'hideSpot.enter') { out.hide.push({ id: h.id, note: `들어가기 문구 ${key} (${Math.round(sd * 100) / 100} m 앞)` }); continue; }
    S.input.pressInteract(); P.update(1 / 60);
    const inHide = (P as any).hiddenIn === h.id;
    S.input.pressInteract(); P.update(1 / 60);
    const out2 = (P as any).hiddenIn === null;
    const p1 = { x: P.pos.x, z: P.pos.z };
    // 4방향으로 1.5초씩 걸어 가장 멀리 간 거리
    let far = 0;
    for (const yw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      P.teleport(o.fid, p1); P.yaw = yw; S.input.kbY = 1;
      for (let f = 0; f < 90; f++) P.update(1 / 60);
      S.input.kbY = 0;
      far = Math.max(far, Math.hypot(P.pos.x - p1.x, P.pos.z - p1.z));
    }
    if (!inHide || !out2 || far < 1.0) out.hide.push({ id: h.id, note: `들어감 ${inHide} 나옴 ${out2} 벗어남 ${Math.round(far * 100) / 100} m`, at: { x: Math.round(p1.x * 100) / 100, z: Math.round(p1.z * 100) / 100 } });
  }
  K.resync();
  return out;
}

/** 층 메시를 덩어리로 나눠 떠 있거나 묻힌 것 찾기 */
function floatProbe(o: { fid: string; inject: { x0: number; x1: number; z0: number; z1: number } | null }): any {
  const K = (window as any).__sw, S = K.S, W = S.world;
  const fg = W.root.children.find((c: any) => c.name === `floor-${o.fid}`);
  if (!fg) return { error: 'floor group 없음' };
  // 자체 시험(--selftest): 가짜 상자를 넣어 도구가 잡는지 본다(런타임에만, 게임 코드는 안 바뀜)
  const proto = fg.getObjectByProperty('isMesh', true) as any;
  const spots: { x: number; z: number }[] = [];
  if (o.inject) {
    const bx: any[] = W.colliders(), wl: any[] = W.walls();
    for (let x = o.inject.x0 + 0.6; x < o.inject.x1 - 0.6 && spots.length < 2; x += 0.2) for (let z = o.inject.z0 + 0.6; z < o.inject.z1 - 0.6 && spots.length < 2; z += 0.2) {
      const pt = { x, z };
      if (bx.every((b) => Math.abs(K.boxDist(pt, b)) > 0.7 || b.max.y < K.g(x, z) + 0.01) && wl.every((w) => K.segDist(pt, w) > 0.7) && spots.every((q) => Math.hypot(q.x - x, q.z - z) > 1.0)) spots.push(pt);
    }
  }
  spots.forEach((p, n) => {
    const geo = new proto.geometry.constructor(), mat = proto.material;
    const h = 0.4, y0 = n % 2 === 0 ? K.g(p.x, p.z) + 0.35 : K.g(p.x, p.z) - 0.45;   // 짝수: 0.35 m 떠 있음, 홀수: 윗면이 바닥 아래 5 cm
    const v: number[] = [], ix: number[] = [];
    for (const dx of [-0.2, 0.2]) for (const dy of [0, h]) for (const dz of [-0.2, 0.2]) v.push(p.x + dx, y0 + dy, p.z + dz);
    const q = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]];
    for (const f of q) ix.push(f[0]!, f[1]!, f[2]!, f[0]!, f[2]!, f[3]!);
    geo.setAttribute('position', new (proto.geometry.getAttribute('position').constructor)(new Float32Array(v), 3));
    geo.setIndex(ix);
    const m = new proto.constructor(geo, mat); m.name = 'SELFTEST'; fg.add(m);
  });
  fg.updateMatrixWorld(true);
  const SKIP = /^(floor|ceiling|wall|wainscot|brick|glass|frost|lamp|exit|moon|wc|glow|ledRed|decals|switch|mirror|board|screen|paper)/i;
  interface C { name: string; parent: string; min: number[]; max: number[]; tris: number }
  const comps: C[] = [];
  const key = (x: number, y: number, z: number) => `${Math.round(x * 500)},${Math.round(y * 500)},${Math.round(z * 500)}`;
  fg.traverse((m: any) => {
    if (!m.isMesh || !m.geometry) return;
    const nm = m.name || m.parent?.name || '-';
    if (SKIP.test(m.name || '')) return;
    const g = m.geometry, pos = g.getAttribute('position'); if (!pos) return;
    const E = m.matrixWorld.elements;
    if (m.isInstancedMesh) {
      g.computeBoundingBox(); const bb = g.boundingBox;
      const im = new m.matrixWorld.constructor(), full = new m.matrixWorld.constructor();
      for (let i = 0; i < m.count; i++) {
        m.getMatrixAt(i, im); full.multiplyMatrices(m.matrixWorld, im);
        const e = full.elements; const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
        for (const cx of [bb.min.x, bb.max.x]) for (const cy of [bb.min.y, bb.max.y]) for (const cz of [bb.min.z, bb.max.z]) {
          const p = [e[0] * cx + e[4] * cy + e[8] * cz + e[12], e[1] * cx + e[5] * cy + e[9] * cz + e[13], e[2] * cx + e[6] * cy + e[10] * cz + e[14]];
          for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k]!, p[k]!); mx[k] = Math.max(mx[k]!, p[k]!); }
        }
        comps.push({ name: `${nm}#inst`, parent: m.parent?.name ?? '', min: mn, max: mx, tris: 12 });
      }
      return;
    }
    const idx = g.getIndex(), a = pos.array as ArrayLike<number>;
    const nTri = (idx ? idx.count : pos.count) / 3;
    const vid = new Map<string, number>(); const parent: number[] = []; const vmin: number[][] = [], vmax: number[][] = [], vtri: number[] = [];
    const find = (x: number): number => { while (parent[x] !== x) { parent[x] = parent[parent[x]!]!; x = parent[x]!; } return x; };
    const idOf = (k: number): number => {
      const x = a[k * 3]!, y = a[k * 3 + 1]!, z = a[k * 3 + 2]!;
      const wx = E[0]! * x + E[4]! * y + E[8]! * z + E[12]!, wy = E[1]! * x + E[5]! * y + E[9]! * z + E[13]!, wz = E[2]! * x + E[6]! * y + E[10]! * z + E[14]!;
      const kk = key(wx, wy, wz); let id = vid.get(kk);
      if (id === undefined) { id = parent.length; vid.set(kk, id); parent.push(id); vmin.push([wx, wy, wz]); vmax.push([wx, wy, wz]); vtri.push(0); }
      else { const mn = vmin[id]!, mx = vmax[id]!; mn[0] = Math.min(mn[0]!, wx); mn[1] = Math.min(mn[1]!, wy); mn[2] = Math.min(mn[2]!, wz); mx[0] = Math.max(mx[0]!, wx); mx[1] = Math.max(mx[1]!, wy); mx[2] = Math.max(mx[2]!, wz); }
      return id;
    };
    for (let t = 0; t < nTri; t++) {
      const i0 = idOf(idx ? idx.getX(t * 3) : t * 3), i1 = idOf(idx ? idx.getX(t * 3 + 1) : t * 3 + 1), i2 = idOf(idx ? idx.getX(t * 3 + 2) : t * 3 + 2);
      const r0 = find(i0), r1 = find(i1), r2_ = find(i2);
      if (r1 !== r0) parent[r1] = r0;
      const r = find(i0); if (r2_ !== r) parent[find(r2_)] = r;
    }
    const agg = new Map<number, C>();
    for (let v = 0; v < parent.length; v++) {
      const r = find(v); let c = agg.get(r);
      if (!c) { c = { name: nm, parent: m.parent?.name ?? '', min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9], tris: 0 }; agg.set(r, c); }
      for (let k = 0; k < 3; k++) { c.min[k] = Math.min(c.min[k]!, vmin[v]![k]!); c.max[k] = Math.max(c.max[k]!, vmax[v]![k]!); }
    }
    for (const c of agg.values()) comps.push(c);
  });
  // 받침 후보: 모든 덩어리(+충돌 상자)의 윗면
  const grid = new Map<string, { top: number; x0: number; x1: number; z0: number; z1: number }[]>();
  const put = (x0: number, x1: number, z0: number, z1: number, top: number) => {
    for (let gx = Math.floor(x0); gx <= Math.floor(x1); gx++) for (let gz = Math.floor(z0); gz <= Math.floor(z1); gz++) {
      const k = `${gx},${gz}`; const l = grid.get(k) ?? []; l.push({ top, x0, x1, z0, z1 }); grid.set(k, l);
    }
  };
  for (const c of comps) if (c.max[0]! - c.min[0]! < 8 && c.max[2]! - c.min[2]! < 8) put(c.min[0]!, c.max[0]!, c.min[2]!, c.max[2]!, c.max[1]!);
  for (const b of W.colliders()) put(b.min.x, b.max.x, b.min.z, b.max.z, b.max.y);
  const supported = (c: C): boolean => {
    for (let gx = Math.floor(c.min[0]!); gx <= Math.floor(c.max[0]!); gx++) for (let gz = Math.floor(c.min[2]!); gz <= Math.floor(c.max[2]!); gz++) {
      for (const s of grid.get(`${gx},${gz}`) ?? []) {
        if (Math.abs(s.top - c.min[1]!) > 0.05) continue;
        const ox = Math.min(s.x1, c.max[0]!) - Math.max(s.x0, c.min[0]!), oz = Math.min(s.z1, c.max[2]!) - Math.max(s.z0, c.min[2]!);
        if (ox > 0.005 && oz > 0.005) return true;
      }
    }
    return false;
  };
  const walls: any[] = W.walls();
  const rectSegDist = (c: C, w: any): number => {
    const x0 = c.min[0]!, x1 = c.max[0]!, z0 = c.min[2]!, z1 = c.max[2]!;
    const inR = (p: any) => p.x >= x0 && p.x <= x1 && p.z >= z0 && p.z <= z1;
    const dRect = (p: any) => Math.hypot(Math.max(x0 - p.x, 0, p.x - x1), Math.max(z0 - p.z, 0, p.z - z1));
    if (inR(w.a) || inR(w.b)) return 0;
    let d = Math.min(dRect(w.a), dRect(w.b));
    for (const p of [{ x: x0, z: z0 }, { x: x0, z: z1 }, { x: x1, z: z0 }, { x: x1, z: z1 }]) d = Math.min(d, K.segDist(p, w));
    return d;
  };
  // 덩어리끼리 3D 상자가 3 cm 안으로 닿거나 겹치면 한 묶음(화분 잎·줄기·화분처럼 용접은 안 됐지만 이어진 것). 묶음 단위로 판정
  const small: number[] = [];
  comps.forEach((c, i) => { if (c.max[0]! - c.min[0]! <= 6 && c.max[2]! - c.min[2]! <= 6 && !((c.max[1]! - c.min[1]!) < 0.1 && (c.max[0]! - c.min[0]!) * (c.max[2]! - c.min[2]!) > 4)) small.push(i); });
  const uf = comps.map((_, i) => i);
  const ufFind = (x: number): number => { while (uf[x] !== x) { uf[x] = uf[uf[x]!]!; x = uf[x]!; } return x; };
  const cg = new Map<string, number[]>();
  for (const i of small) { const c = comps[i]!; for (let gx = Math.floor(c.min[0]!); gx <= Math.floor(c.max[0]!); gx++) for (let gz = Math.floor(c.min[2]!); gz <= Math.floor(c.max[2]!); gz++) { const k = `${gx},${gz}`; const l = cg.get(k); if (l) l.push(i); else cg.set(k, [i]); } }
  const M = 0.03;
  for (const l of cg.values()) for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) {
    const A = comps[l[a]!]!, B = comps[l[b]!]!;
    if (A.min[0]! <= B.max[0]! + M && B.min[0]! <= A.max[0]! + M && A.min[1]! <= B.max[1]! + M && B.min[1]! <= A.max[1]! + M && A.min[2]! <= B.max[2]! + M && B.min[2]! <= A.max[2]! + M) {
      const ra = ufFind(l[a]!), rb = ufFind(l[b]!); if (ra !== rb) uf[rb] = ra;
    }
  }
  const groups = new Map<number, number[]>();
  for (const i of small) { const r = ufFind(i); const l = groups.get(r); if (l) l.push(i); else groups.set(r, [i]); }
  const found: any[] = [];
  const n = comps.length;
  const rd = (v: number) => Math.round(v * 100) / 100;
  for (const mem of groups.values()) {
    const cs = mem.map((i) => comps[i]!);
    // 얇은 판(포스터·종이·스위치 판)만으로 된 묶음은 건너뜀
    if (cs.every((c) => Math.min(c.max[0]! - c.min[0]!, c.max[1]! - c.min[1]!, c.max[2]! - c.min[2]!) < 0.03)) continue;
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (const c of cs) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k]!, c.min[k]!); mx[k] = Math.max(mx[k]!, c.max[k]!); }
    const low = cs.reduce((a, c) => (c.min[1]! < a.min[1]! ? c : a), cs[0]!);
    const cx = (low.min[0]! + low.max[0]!) / 2, cz = (low.min[2]! + low.max[2]!) / 2;
    const gLow = K.g(cx, cz, low.min[1]!);
    const gap = mn[1]! - gLow;
    const dxg = mx[0]! - mn[0]!, dyg = mx[1]! - mn[1]!, dzg = mx[2]! - mn[2]!;
    const rec = (k: string) => ({ k, name: low.name, chunk: low.parent, members: cs.length, gap: rd(gap), x: rd((mn[0]! + mx[0]!) / 2), z: rd((mn[2]! + mx[2]!) / 2), y0: rd(mn[1]!), size: [rd(dxg), rd(dyg), rd(dzg)] });
    if (gap > 0.05) {
      if (gap > 2.0 || mx[1]! > gLow + 3.2) continue;                      // 천장·높은 벽 물건
      // 묶음 안 어느 덩어리든 바닥에 닿았거나 받쳐졌거나 벽에 붙었으면 괜찮다
      if (cs.some((c) => c.min[1]! - K.g((c.min[0]! + c.max[0]!) / 2, (c.min[2]! + c.max[2]!) / 2, c.min[1]!) <= 0.05)) continue;
      if (cs.some((c) => supported(c))) continue;
      if (cs.some((c) => walls.some((w) => rectSegDist(c, w) <= 0.1))) continue;
      found.push(rec('float'));
    } else if (gap < -0.05 && (mx[1]! < gLow + 0.02 || dyg <= 0.5)) found.push(rec('buried'));
  }
  // 방별 가구 수(충돌 상자 중심이 든 개수)용 목록
  const boxes = W.colliders().map((b: any) => [(b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2]);
  return { comps: n, found, boxes };
}

// ───────────────────────── 방 순회 ─────────────────────────
interface RoomPlan { room: RoomLayout; fl: FloorLayout; doors: { id: string; x: number; z: number; dx: number; dz: number; state: string }[]; hides: { id: string; x: number; z: number }[] }
function planRooms(fl: FloorLayout): RoomPlan[] {
  const plans: RoomPlan[] = [];
  for (const r of roomsOf(fl)) {
    if (!ROOM_RE.test(r.id)) continue;
    const doors = fl.objects.filter((o) => o.kind === 'door' && o.roomId === r.id).map((o) => ({ id: o.id, x: o.pos.x, z: o.pos.z, dx: o.dir.x, dz: o.dir.z, state: o.state as string }));
    const hides = fl.objects.filter((o) => o.kind === 'hideSpot' && o.roomId === r.id).map((o) => ({ id: o.id, x: o.pos.x, z: o.pos.z }));
    plans.push({ room: r, fl, doors, hides });
  }
  return plans;
}

const YAWS: [string, number][] = [['N', 0], ['W', Math.PI / 2], ['S', Math.PI], ['E', -Math.PI / 2]];

async function sweepFloor(browser: import('playwright').Browser, fid: FloorId): Promise<void> {
  const fl = LAYOUT.floors.find((f) => f.id === fid)!;
  const ctx = await browser.newContext({ viewport: { width: 800, height: 500 } });
  await ctx.addInitScript('window.__name = (f) => f');
  const page: Page = await ctx.newPage();
  let label = '(로딩)';
  const errs: { label: string; text: string }[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push({ label, text: m.text().slice(0, 200) }); });
  page.on('pageerror', (e) => errs.push({ label, text: String(e).slice(0, 200) }));
  await page.goto(`${base}?mode=solo&chaser=0&floor=${fid}&debug=1&q=${SHOTS ? 'high' : 'low'}`, { waitUntil: 'load' });
  try {
    await page.waitForFunction((f) => { const s = (window as any).__sehwa; return !!s && !!(window as any).__solo && s.night.active && s.world.floorId === f && s.world.colliders().length > 0; }, fid, { timeout: 120_000 });
  } catch {
    add({ floor: fid, room: '-', roomName: '-', kind: '점검 실패', detail: `밤이 시작되지 않음(120초). 콘솔 ${errs.map((e) => e.text).slice(0, 2).join(' | ')}`, shot: '', owner: 'integrator' });
    await ctx.close(); return;
  }
  await page.evaluate(installKit);
  await sleep(3000);   // 밤 시작 암전이 걷힐 때까지
  const dir = join(OUT, fid); mkdirSync(dir, { recursive: true });

  // 층 전체: 떠 있음·묻힘·가구 수
  label = `${fid} 메시 검사`;
  const firstRoom = roomsOf(fl).find((q) => q.type !== "corridor" as string && q.rect.x1 - q.rect.x0 > 4 && q.rect.z1 - q.rect.z0 > 4);
    const fp = await page.evaluate(floatProbe, { fid, inject: SELFTEST && firstRoom ? firstRoom.rect : null });
  if (SELFTEST) {
    const st = (fp.found ?? []).filter((f: any) => f.name === 'SELFTEST');
    console.log(`자체 시험 ${fid}: 떠 있음 ${st.filter((f: any) => f.k === 'float').length}/1, 묻힘 ${st.filter((f: any) => f.k === 'buried').length}/1`);
    if (st.length !== 2) add({ floor: fid, room: '-', roomName: '-', kind: '점검 실패', detail: `자체 시험: 가짜 떠 있음·묻힘 상자 2개 중 ${st.length}개만 잡음`, shot: '', owner: 'qa-runner(도구)' });
  }
  const boxCenters: number[][] = fp.boxes ?? [];
  if (fp.error) add({ floor: fid, room: '-', roomName: '-', kind: '점검 실패', detail: fp.error, shot: '', owner: 'integrator' });
  stats.comps += fp.comps ?? 0;
  const perRoomFloat = new Map<string, any[]>();
  for (const f of fp.found ?? []) {
    const r = roomAtXZ(fl, f.x, f.z);
    if (r && (r.type === 'stair' as string)) continue;
    const id = r?.id ?? '복도';
    const l = perRoomFloat.get(id) ?? []; l.push(f); perRoomFloat.set(id, l);
  }

  for (const plan of planRooms(fl)) {
    const r = plan.room, { x0, x1, z0, z1 } = r.rect;
    stats.rooms++;
    label = `${fid} ${r.id}`;
    const designLocked = plan.doors.length > 0 && plan.doors.every((d) => d.state === 'locked');
    const rn = r.name;
    // ⑤ 빈 방
    const nBox = boxCenters.filter(([x, z]) => x! >= x0 && x! <= x1 && z! >= z0 && z! <= z1).length;
    furniture[r.id] = nBox;
    roomCount[fid] = (roomCount[fid] ?? 0) + 1;
    if (nBox < 3) add({ floor: fid, room: r.id, roomName: rn, kind: '빈 방', detail: `충돌 상자 ${nBox}개${designLocked ? ' (문이 설계상 잠김 — 의도한 빈 방일 수 있음)' : ''}`, shot: shotDir(fid, r.id), owner: designLocked ? 'world-builder (의도 확인)' : 'world-builder', sev: designLocked ? 'info' : 'fail' });
    // ③ 떠 있음·묻힘
    const fl3 = (perRoomFloat.get(r.id) ?? []).sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
    for (const f of fl3.slice(0, 6)) {
      const kind: Kind = f.k === 'float' ? '떠 있음' : '묻힘';
      if (f.k === 'float') stats.floating++; else stats.buriedN++;
      add({ floor: fid, room: r.id, roomName: rn, kind, detail: `${f.name}${f.chunk ? `(${f.chunk})` : ""} 조각 ${f.members}개 묶음, 아래면 ${f.y0} m, 바닥과 ${f.gap > 0 ? '+' : ''}${f.gap} m, 묶음 크기 ${f.size.join('×')} @ (${f.x}, ${f.z})${fl3.length > 6 ? ` — 이 방 ${fl3.length}건 중 큰 6건` : ''}`, shot: shotDir(fid, r.id), owner: 'world-builder' });
    }
    // ④ 문
    for (const d of plan.doors) {
      stats.doors++;
      label = `${fid} ${r.id} ${d.id}`;
      let res: any;
      try { res = await page.evaluate(doorProbe, { id: d.id, x: d.x, z: d.z, dx: d.dx, dz: d.dz, fid, initial: d.state }); }
      catch (e) { add({ floor: fid, room: r.id, roomName: rn, kind: '점검 실패', detail: `문 ${d.id}: ${String(e).slice(0, 120)}`, shot: '', owner: 'integrator' }); continue; }
      if (res.before === 'locked') {
        stats.doorsLocked++;
        if (res.prompt !== 'door.locked') add({ floor: fid, room: r.id, roomName: rn, kind: '잠김 안내 없음', detail: `문 ${d.id} 잠김인데 조사 문구 ${res.prompt}`, shot: '', owner: 'client-dev', sev: 'info' });
        continue;
      }
      if (!res.opened) { add({ floor: fid, room: r.id, roomName: rn, kind: '문 안 열림', detail: `문 ${d.id} 앞 1 m 에서 조사 후 3.5초 안에 안 열림${res.prompt !== "door.open" ? " — 문 대신 다른 사물이 조사 대상으로 잡힘(문 곁 사물이 문을 가리는 UX 문제일 수 있음)" : ""}(문구 ${res.prompt}, 처음 상태 ${res.before}${res.note ? ', ' + res.note : ''})`, shot: shotDir(fid, r.id), owner: 'integrator (상호작용·서버 판정)' }); continue; }
      stats.doorsOpened++;
      if (res.reached < 1.6) add({ floor: fid, room: r.id, roomName: rn, kind: '문 막힘', detail: `문 ${d.id} 열린 뒤 3초 걸어 문 너머 ${r2(res.reached - 1)} m 까지만(필요 0.6 m), 끝 (${res.at.x}, ${res.at.z})${res.blockedBy?.length ? ', 가까운 상자 [x0,z0,x1,z1] ' + JSON.stringify(res.blockedBy) : ''}`, shot: shotDir(fid, r.id), owner: res.blockedBy?.length ? 'world-builder (문 앞 가구) / integrator (충돌)' : 'integrator (문 틀 충돌)' });
    }
    // ② 끼임·은신·닫힌 빈터 (문 앞 안쪽 0.8 m 를 목표로)
    label = `${fid} ${r.id} 끼임`;
    const d0 = plan.doors.find((d) => d.state !== 'locked') ?? plan.doors[0];
    const front = d0 ? { x: d0.x + d0.dx * 0.8, z: d0.z + d0.dz * 0.8 } : null;
    let sp: any;
    try { sp = await page.evaluate(stuckProbe, { rect: r.rect, fid, front, hides: plan.hides, maxStarts: 8 }); }
    catch (e) { add({ floor: fid, room: r.id, roomName: rn, kind: '점검 실패', detail: `끼임 점검: ${String(e).slice(0, 140)}`, shot: '', owner: 'integrator' }); sp = null; }
    if (sp) {
      stats.stuckStarts += sp.starts ?? 0;
      if (sp.unreachableFront) add({ floor: fid, room: r.id, roomName: rn, kind: '끼임', detail: '방 안에 빈 칸이 하나도 없음(격자 기준 몸이 들어갈 자리 없음)', shot: shotDir(fid, r.id), owner: 'world-builder' });
      for (const s of sp.stuck ?? []) add({ floor: fid, room: r.id, roomName: rn, kind: '끼임', detail: `(${s.from.x}, ${s.from.z})에서 문 앞으로 걷다 ${s.verdict === 'stuck' ? '3초 넘게 0.3 m 도 못 감' : '시간 안에 못 감'}, 멈춘 자리 (${s.at.x}, ${s.at.z})${s.near?.length ? ', 가까운 상자 [x0,z0,x1,z1] ' + JSON.stringify(s.near) : ''}`, shot: shotDir(fid, r.id), owner: s.near?.length ? 'integrator (충돌 모서리) / world-builder (좁은 틈)' : 'integrator (벽 충돌)' });
      for (const i of sp.islands ?? []) add({ floor: fid, room: r.id, roomName: rn, kind: '닫힌 빈터', detail: `문 앞에서 닿지 않는 빈 자리 ${i.area} m² @ (${i.x}, ${i.z}) — 가구로 둘러싸임`, shot: shotDir(fid, r.id), owner: 'world-builder', sev: 'info' });
      for (const h of sp.hide ?? []) add({ floor: fid, room: r.id, roomName: rn, kind: '은신 나오기', detail: `${h.id}: ${h.note}${h.at ? ` @ (${h.at.x}, ${h.at.z})` : ''}`, shot: shotDir(fid, r.id), owner: 'integrator (은신 자리·충돌)' });
    }
    // 캡처: 방 가운데 · 문 앞
    if (SHOTS) {
      label = `${fid} ${r.id} 캡처`;
      const ctr = await page.evaluate(({ rect, front2 }) => {
        const K = (window as any).__sw;
        // 방 가운데에서 가장 가까운 몸이 들어가는 자리
        const boxes = K.S.world.colliders().filter((b: any) => b.max.x > rect.x0 && b.min.x < rect.x1 && b.max.z > rect.z0 && b.min.z < rect.z1);
        const walls = K.S.world.walls();
        const cxm = (rect.x0 + rect.x1) / 2, czm = (rect.z0 + rect.z1) / 2;
        const ok = (p: any) => p.x > rect.x0 + 0.4 && p.x < rect.x1 - 0.4 && p.z > rect.z0 + 0.4 && p.z < rect.z1 - 0.4 && boxes.every((b: any) => !K.inBand(b, K.g(p.x, p.z)) || K.boxDist(p, b) >= K.R + 0.05) && walls.every((w: any) => K.segDist(p, w) >= K.R + 0.05);
        let best: any = null, bd = 1e9;
        for (let dx = -(rect.x1 - rect.x0) / 2; dx <= (rect.x1 - rect.x0) / 2; dx += 0.25) for (let dz = -(rect.z1 - rect.z0) / 2; dz <= (rect.z1 - rect.z0) / 2; dz += 0.25) {
          const p = { x: cxm + dx, z: czm + dz }; const d = Math.hypot(dx, dz);
          if (d < bd && ok(p)) { bd = d; best = p; }
        }
        let fr: any = null;
        if (front2) { let b2 = 1e9; for (let dx = -0.6; dx <= 0.6; dx += 0.1) for (let dz = -0.6; dz <= 0.6; dz += 0.1) { const p = { x: front2.x + dx, z: front2.z + dz }; const d = Math.hypot(dx, dz); if (d < b2 && ok(p)) { b2 = d; fr = p; } } }
        return { center: best, front: fr };
      }, { rect: r.rect, front2: front });
      const stops: [string, { x: number; z: number } | null][] = [['c', ctr.center], ['d', ctr.front]];
      for (const [tag, p] of stops) {
        if (!p) continue;
        // 문 앞은 방 안쪽(문 방향)부터 보고 한 바퀴
        await page.evaluate(({ f, x, z }) => (window as any).__sw.warp(f, x, z, 0, 400), { f: fid, x: p.x, z: p.z });
        for (const [nm, yaw] of YAWS) {
          await page.evaluate((y) => { const P = (window as any).__sehwa.player; P.yaw = y; P.pitch = -0.05; }, yaw);
          await sleep(160);
          await page.screenshot({ path: join(dir, `${r.id}-${tag}-${nm}.jpg`), type: 'jpeg', quality: 72 });
          stats.shots++;
        }
      }
    }
  }
  // 복도(방 사각형 밖)의 떠 있음·묻힘
  if (ROOM_RE.test('복도')) {
    const cl = (perRoomFloat.get('복도') ?? []).sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
    for (const f of cl.slice(0, 8)) {
      if (f.k === 'float') stats.floating++; else stats.buriedN++;
      add({ floor: fid, room: '복도', roomName: '복도', kind: f.k === 'float' ? '떠 있음' : '묻힘', detail: `${f.name}${f.chunk ? `(${f.chunk})` : ''} 조각 ${f.members}개 묶음, 아래면 ${f.y0} m, 바닥과 ${f.gap > 0 ? '+' : ''}${f.gap} m, 묶음 크기 ${f.size.join('×')} @ (${f.x}, ${f.z})${cl.length > 8 ? ` — 복도 ${cl.length}건 중 큰 8건` : ''}`, shot: '', owner: 'world-builder' });
    }
  }
  // 콘솔 오류: 어느 방에서 나왔는지
  const byLabel = new Map<string, number>();
  for (const e of errs) byLabel.set(`${e.label}\u0000${e.text}`, (byLabel.get(`${e.label}\u0000${e.text}`) ?? 0) + 1);
  for (const [k, n] of byLabel) {
    const [lab, text] = k.split('\u0000');
    const rid = (lab ?? '').split(' ')[1] ?? '-';
    const rr = fl.rooms.find((q) => q.id === rid);
    add({ floor: fid, room: rr ? rid : '-', roomName: rr?.name ?? '-', kind: '콘솔 오류', detail: `${n}회 · 때: ${lab} · ${text}`, shot: rr ? shotDir(fid, rid) : '', owner: 'client-dev / integrator' });
  }
  await ctx.close();
  console.log(`${fid.padEnd(3)} 방 ${roomsOf(fl).filter((r) => ROOM_RE.test(r.id)).length} 완료`);
}

// ───────────────────────── 교무부장님 머무름 (T3-52) ─────────────────────────
function chaserDwell(): void {
  const seeds = Number(arg('chaser-seeds', '14')), seconds = Number(arg('chaser-seconds', '420'));
  const objs = new Map<string, ObjState>();
  for (const f of LAYOUT.floors) for (const o of f.objects) objs.set(o.id, o.state);
  const DT = 1 / NET.TICK_HZ;
  const agg = new Map<string, { floor: string; room: string; roomName: string; n: number; maxS: number; x: number; z: number; why: Set<string> }>();
  let total = 0;
  for (let s = 0; s < seeds; s++) {
    const fid = LAYOUT.floors[s % LAYOUT.floors.length]!.id;
    const corridor = LAYOUT.nav.filter((n) => n.floor === fid && n.pos.z === 0 && !n.dy);
    const startNode = corridor[(s * 7 + 3) % corridor.length]!;
    let st: ChaserState = createChaser(fid, startNode.pos, s + 11, 0, 'PATROL', 'main');
    const o2 = new Map(objs);
    let still = 0, last = { ...st.pos }, lastFloor = st.floor, flagged = false;
    for (let t = 0; t < seconds * NET.TICK_HZ; t++) {
      const before = st;
      const step = stepChaser(st, { layout: LAYOUT, players: [], dt: DT, objs: o2 });
      st = step.state;
      for (const ev of step.events) if (ev.t === 'obj') o2.set(ev.id, ev.state);
      const legit = !!(before.door || st.door || before.pauseS > 0 || st.pauseS > 0 || st.spot || before.tasks[0]?.k === 'look' || before.tasks[0]?.k === 'revert' || st.tasks[0]?.k === 'look' || st.tasks[0]?.k === 'revert' || st.lure?.until != null);
      const moved = Math.hypot(st.pos.x - last.x, st.pos.z - last.z) > 0.02 || st.floor !== lastFloor;
      if (moved || legit) { still = 0; last = { ...st.pos }; lastFloor = st.floor; flagged = false; continue; }
      still++;
      if (still / NET.TICK_HZ > 3 && !flagged) {
        flagged = true; total++;
        const fl = LAYOUT.floors.find((f) => f.id === st.floor)!;
        const r = roomAtXZ(fl, st.pos.x, st.pos.z);
        const key = `${st.floor}|${r?.id ?? '복도'}`;
        const e = agg.get(key) ?? { floor: st.floor, room: r?.id ?? '복도', roomName: r?.name ?? '복도', n: 0, maxS: 0, x: r2(st.pos.x), z: r2(st.pos.z), why: new Set<string>() };
        e.n++; e.why.add(`${st.mode}/${st.tasks[0]?.k ?? '-'}${st.stuckS > 0 ? '/stuckS' : ''}`);
        agg.set(key, e);
      }
      if (flagged) { const e = [...agg.values()].find((q) => q.floor === st.floor); if (e) e.maxS = Math.max(e.maxS, still / NET.TICK_HZ); }
    }
  }
  for (const e of agg.values()) {
    add({ floor: e.floor, room: e.room, roomName: e.roomName, kind: '교무부장님 머무름', detail: `순찰 중 3초 넘게 같은 자리 ${e.n}회(최장 약 ${r2(e.maxS)}초), 예 (${e.x}, ${e.z}), 상태 ${[...e.why].join(', ')} · ${seeds}판×${seconds}초 시뮬`, shot: '', owner: 'integrator (서버 길찾기·가구 발자국)' });
  }
  console.log(`교무부장님 순찰 ${seeds}판×${seconds}초: 3초 넘게 머문 곳 ${total}번(${agg.size}곳)`);
}

// ───────────────────────── ① 가구 뚫림 (walkthrough-check 재사용) ─────────────────────────
function walkthrough(): void {
  const json = join(OUT, 'walk.json');
  mkdirSync(OUT, { recursive: true });
  if (existsSync(json)) rmSync(json);
  console.log('walkthrough-check 실행…');
  const r = spawnSync('npx', ['tsx', 'tools/walkthrough-check.ts', '--floors', FLOORS.join(','), '--json', JSON.stringify(json), '--url', base], { cwd: root, shell: true, encoding: 'utf8' });
  if (!existsSync(json)) { add({ floor: '-', room: '-', roomName: '-', kind: '점검 실패', detail: `walkthrough-check 결과 없음(종료 ${r.status}) ${(r.stdout + r.stderr).split('\n').slice(-4).join(' / ').slice(0, 300)}`, shot: '', owner: 'integrator' }); return; }
  const rep = JSON.parse(readFileSync(json, 'utf8')) as Record<string, { fails: { box: number[]; dir: string; depth: number; at: number[] }[]; nav: string[]; stale: number; boxes: number; pushes: number }>;
  for (const [fid, res] of Object.entries(rep)) {
    const fl = LAYOUT.floors.find((f) => f.id === fid);
    if (!fl) continue;
    const by = new Map<string, { n: number; worst: number; ex: string }>();
    for (const f of res.fails) {
      const rm = roomAtXZ(fl, (f.box[0]! + f.box[2]!) / 2, (f.box[1]! + f.box[3]!) / 2);
      const id = rm?.id ?? '복도';
      const e = by.get(id) ?? { n: 0, worst: 0, ex: '' };
      e.n++; if (f.depth > e.worst) { e.worst = f.depth; e.ex = `상자 x ${f.box[0]}..${f.box[2]} z ${f.box[1]}..${f.box[3]} ${f.dir} 쪽에서 ${f.depth} m 들어감`; }
      by.set(id, e);
    }
    for (const [id, e] of by) { const rm = fl.rooms.find((q) => q.id === id); add({ floor: fid, room: id, roomName: rm?.name ?? '복도', kind: '뚫림', detail: `가구 상자 ${e.n}개 뚫림(최대 ${e.worst} m): ${e.ex}`, shot: '', owner: 'integrator (컨트롤러 충돌)' }); }
    for (const n of res.nav) {
      const [nm, cnt] = [n.slice(0, n.lastIndexOf(' ')), n.slice(n.lastIndexOf(' ') + 1)];
      const rm = fl.rooms.find((q) => q.id === nm);
      add({ floor: fid, room: nm, roomName: rm?.name ?? nm, kind: '교무부장님 길', detail: `교무부장님 길(nav 선)이 가구 상자 ${cnt}개를 가로지름`, shot: '', owner: 'integrator (서버 길찾기 detour)' });
    }
    if (res.stale) add({ floor: fid, room: '-', roomName: '-', kind: '가구 목록 오래됨', detail: `data/footprints.json 과 다른 상자 ${res.stale}개 → npx tsx tools/footprints.ts`, shot: '', owner: 'integrator' });
  }
}

// ───────────────────────── SWEEP.md ─────────────────────────
function writeDoc(seconds: number): void {
  const order = (f: string) => ['-', 'B1', '1F', '2F', '3F', '4F', '5F', '6F'].indexOf(f);
  const kinds: Kind[] = ['뚫림', '교무부장님 길', '끼임', '은신 나오기', '문 안 열림', '문 막힘', '떠 있음', '묻힘', '빈 방', '콘솔 오류', '교무부장님 머무름', '점검 실패', '가구 목록 오래됨', '닫힌 빈터', '잠김 안내 없음'];
  const fails = issues.filter((i) => i.sev === 'fail'), infos = issues.filter((i) => i.sev === 'info');
  const cnt = (k: Kind) => fails.filter((i) => i.kind === k).length;
  const rows = [...issues].sort((a, b) => order(a.floor) - order(b.floor) || a.room.localeCompare(b.room) || kinds.indexOf(a.kind) - kinds.indexOf(b.kind));
  const esc = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const L: string[] = [];
  L.push('# 자동 순회 점검 결과 (SWEEP)');
  L.push('');
  L.push(`T3-50 · 만든 도구 \`tools/sweep.ts\` · 실행 ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC · ${Math.round(seconds)}초 · 다시 돌리기 \`npx tsx tools/sweep.ts\` (옵션은 파일 맨 위)`);
  L.push('');
  L.push('이 표는 **보고만** 한다(고치지 않음). 총괄이 묶어서 world-builder·integrator 에 넘긴다. 심각도 \'정보\'는 의도일 수 있는 항목이다.');
  L.push('');
  L.push(`범위: 방 ${stats.rooms}개(계단실 제외) · 문 ${stats.doors}개(열림 확인 ${stats.doorsOpened}, 설계상 잠김 ${stats.doorsLocked}) · 끼임 걷기 ${stats.stuckStarts}회 · 메시 덩어리 ${stats.comps} · 캡처 ${stats.shots}장 (${SHOTS ? '`tools/out/sweep/<층>/<방>-<c=방 가운데|d=문 앞>-<N|W|S|E>.jpg`, gitignore' : '이번엔 --shots 0'})`);
  L.push('');
  L.push('| 종류 | 실패 |');
  L.push('|---|---|');
  for (const k of kinds) { const n = cnt(k); const m = infos.filter((i) => i.kind === k).length; if (n || m) L.push(`| ${k} | ${n}${m ? ` (정보 ${m})` : ''} |`); }
  L.push(`| 합계 | ${fails.length} (정보 ${infos.length}) |`);
  L.push('');
  L.push('점검 방식 요약');
  L.push('- 끼임: 방마다 0.25 m 격자(몸 반지름 0.3 + 4 cm, 몸 높이 0.2~1.5 m 상자·벽)로 문 앞 안쪽 0.8 m 까지 길을 찾아 **컨트롤러로 실제 걷는다**(방 가운데 + 서로 먼 시작점 최대 8곳). 3초에 0.3 m 못 가면 끼임. 은신처는 1 m 앞에서 들어갔다 나온 뒤 4방향 1.5초씩 걸어 1 m 이상 벗어나는지.');
  L.push('- 떠 있음·묻힘: 층 메시를 꼭짓점 용접(2 mm)으로 덩어리로 나눠(인스턴스는 개별) 바닥(groundAt)과 아래면 차이 5 cm 초과. 다른 덩어리·충돌 상자 윗면(5 cm 안)이 받치거나 벽에 10 cm 안으로 붙은 것은 뺀다. 이어 붙은 덩어리 안의 떠 있는 부분은 못 찾는다(휴리스틱).');
  L.push('- 문: 문 앞 1 m 에서 조사 → 서버(혼자 해 보기 호스트)가 열어 주는지 → 열린 뒤 3초 걸어 문 너머 0.6 m.');
  L.push('- 교무부장님 머무름: 서버 두뇌(stepChaser)를 플레이어 없이 층별로 돌려(문 여는 중·두리번·되돌리기·잡은 뒤 멈춤은 뺌) 3초 넘게 같은 자리인 곳.');
  L.push('');
  L.push('| 층 | 방 | 문제 | 상세 | 캡처 경로 | 고칠 담당(추정) |');
  L.push('|---|---|---|---|---|---|');
  for (const i of rows) L.push(`| ${i.floor} | ${esc(i.room === '-' ? '-' : `${i.roomName} (${i.room})`)} | ${i.kind}${i.sev === 'info' ? ' (정보)' : ''} | ${esc(i.detail)} | ${i.shot ? `\`${i.shot}\`` : '-'} | ${esc(i.owner)} |`);
  if (!rows.length) L.push('| - | - | 없음 | 모든 점검 통과 | - | - |');
  L.push('');
  writeFileSync(DOC, L.join('\n'));
}

// ───────────────────────── main ─────────────────────────
const t0 = Date.now();
if (!(await isUp(base))) {
  const dev = spawn('npm run dev -w client', [], { cwd: root, stdio: 'ignore', shell: true, detached: true });
  dev.unref();   // 끝나도 끄지 않는다(다른 에이전트가 같이 씀)
  for (let i = 0; i < 200 && !(await isUp(base)); i++) await sleep(200);
}
if (!(await isUp(base))) { console.log('개발 서버 5173 에 닿지 않음'); process.exit(2); }
if (SHOTS) { for (const f of FLOORS) { try { rmSync(join(OUT, f), { recursive: true, force: true }); } catch { /* ignore */ } } }
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
try {
  const queue = FLOORS.slice();
  await Promise.all(Array.from({ length: JOBS }, async () => {
    for (let f = queue.shift(); f; f = queue.shift()) {
      // 개발 서버가 다른 에이전트의 수정으로 페이지를 다시 불러오면 점검이 끊긴다: 그 층만 네 번까지 다시 한다
      for (let attempt = 1; attempt <= 5; attempt++) {
        try { await sweepFloor(browser, f); }
        catch (e) { add({ floor: f, room: '-', roomName: '-', kind: '점검 실패', detail: `층 점검 중단: ${String(e).slice(0, 200)}`, shot: '', owner: 'integrator' }); }
        const broke = issues.some((i) => i.kind === '점검 실패' && i.floor === f);
        if (!broke || attempt === 5) break;
        for (let k = issues.length - 1; k >= 0; k--) if (issues[k]!.floor === f) issues.splice(k, 1);   // 이 층 결과만 버리고 다시
        console.log(`${f} 점검이 끊겨 다시 함(${attempt})`);
      }
    }
  }));
} finally { await browser.close(); }
if (CHASE) chaserDwell();
if (WALK) walkthrough();
writeDoc((Date.now() - t0) / 1000);
writeFileSync(join(OUT, 'result.json'), JSON.stringify({ stats, roomCount, issues }, null, 1));
const nf = issues.filter((i) => i.sev === 'fail').length;
console.log(`합계 실패 ${nf} · 정보 ${issues.length - nf} · ${Math.round((Date.now() - t0) / 1000)}초 · ${relative(root, DOC)}`);
process.exit(nf ? 1 : 0);
