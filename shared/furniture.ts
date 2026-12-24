// 가구를 돌아가는 길과 가구에 가린 시선(T3-52). 교무부장님(서버)과 학생의 길 화살표(T5-110, client/src/ui/wayGoal.ts)가 같이 쓴다. T5-110 에 server/src 에서 옮겨 왔다.
// Layout.furniture(data/footprints.json — 월드 충돌 상자 중 몸 높이에 걸치는 것)로
//  ① 길: findPath(길찾기 그래프)가 준 경로에서 가구를 가로지르는 직선 구간만 격자 A*로 가구를 돌아가는 길로 바꾼다(detour).
//     목표·중간 노드가 가구 안이면 가장 가까운 빈 자리로 옮긴다. 돌아갈 길이 없으면 그 구간은 옛 직선 그대로(갇히지 않게).
//  ② 시야: 윗면이 FURN.SIGHT_H(1.2m) 이상인 가구만 시선을 가린다. 낮은 책상·의자 너머는 보인다. 눈이나 대상이 그 가구 안
//     (사물함 속 은신 등)이면 그 가구는 가리지 않는다 — 숨기 규칙(CONTRACTS 4절)은 그대로.
// furniture 가 없는 Layout(테스트·sim 의 옛 레이아웃)은 아무것도 바꾸지 않는다. Node API 없음(solo 가 브라우저에서 import).
import { segmentsBlock, stairAt, type PathPoint } from './layout';
import type { FloorId, FloorLayout, Footprint, Layout, Segment, Vec2 } from './types';

export const FURN = {
  PAD: 0.2,       // 교무부장님 몸 반지름(가구에서 떨어지는 거리). 플레이어(PLAYER.RADIUS 0.3)가 지나는 틈은 교무부장님도 지난다
  CELL: 0.15,     // 격자 칸(m). PAD 와 함께: 0.6m 틈(플레이어가 겨우 지남)에도 칸 중심이 하나는 들어간다
  SIGHT_H: 1.2,   // 윗면이 이 높이 이상인 가구만 시선을 가린다
  MARGIN: 3,      // 돌아갈 길을 찾는 창 = 구간을 감싼 상자 + 이만큼(못 찾으면 MARGIN_WIDE, 그래도 못 찾으면 층 전체)
  MARGIN_WIDE: 10,
  SNAP_MAX: 3,    // 목표가 가구 안이면 이 거리 안의 빈 칸으로 옮긴다
  HEUR_W: 1,      // A* 어림값 가중. 1 = 최단 길(1.5 로 올리면 펼치는 칸이 1/3 이지만 길이 달라져 추격 균형이 바뀐다 — 실제 틱에서는 A* 몫이 작아 1 유지, T3-10 ⑤)
  MAX_EXPAND: 30_000, // 한 칸 쌍 길찾기(창 3단계 합)에서 펼치는 칸 상한. 넘으면 못 가는 것으로 보고 기억(서버 틱 5ms 안, T3-10 ⑤)
} as const;

/** data/footprints.json 모양({floors: {층: [x0,z0,x1,z1,h][]}}) → Layout.furniture */
export function loadFootprints(json: { floors: Partial<Record<string, number[][]>> }): NonNullable<Layout['furniture']> {
  const out: NonNullable<Layout['furniture']> = {};
  for (const [id, rows] of Object.entries(json.floors)) {
    out[id as FloorId] = (rows ?? []).map(([x0, z0, x1, z1, h]) => ({ x0: x0!, z0: z0!, x1: x1!, z1: z1!, h: h! }));
  }
  return out;
}

// ───────────── 층 격자 ─────────────

const BUCKET = 4;   // 선분 검사용 x 구간(m)

interface Rects { r: Float64Array; n: number; buckets: number[][]; x0: number }
interface Grid {
  fl: FloorLayout;
  ox: number; oz: number; W: number; H: number;
  free: Uint8Array;           // 1 = 칸 중심이 부풀린 가구 밖
  wallE: Uint8Array;          // (i,j)→(i+1,j) 가 벽에 막힘
  wallS: Uint8Array;          // (i,j)→(i,j+1)
  pad: Rects;                 // 길: PAD 만큼 부풀린 가구
  sight: Rects;               // 시야: 키 큰 가구(부풀리지 않음)
  walls: Segment[][];         // 벽 x 구간별
  stamp: Uint32Array; tick: number;
  /** 빈 칸의 연결 덩어리 번호(0 = 가구 칸). 다른 덩어리면 A* 없이 못 간다(T3-10 ⑤). 처음 필요할 때 만든다 */
  comp?: Int32Array;
}

const cache = new WeakMap<Layout, Map<FloorId, Grid | null>>();

function rects(list: readonly Footprint[], pad: number, x0: number): Rects {
  const r = new Float64Array(list.length * 4);
  const buckets: number[][] = [];
  list.forEach((f, k) => {
    r[k * 4] = f.x0 - pad; r[k * 4 + 1] = f.z0 - pad; r[k * 4 + 2] = f.x1 + pad; r[k * 4 + 3] = f.z1 + pad;
    for (let b = Math.floor((r[k * 4]! - x0) / BUCKET); b <= Math.floor((r[k * 4 + 2]! - x0) / BUCKET); b++) (buckets[b] ??= []).push(k);
  });
  return { r, n: list.length, buckets, x0 };
}

function gridOf(layout: Layout, floor: FloorId): Grid | null {
  let m = cache.get(layout);
  if (!m) cache.set(layout, (m = new Map()));
  if (m.has(floor)) return m.get(floor)!;
  const list = layout.furniture?.[floor];
  const fl = layout.floors.find((f) => f.id === floor);
  let g: Grid | null = null;
  if (list && list.length && fl) g = buildGrid(fl, list);
  m.set(floor, g);
  return g;
}

function buildGrid(fl: FloorLayout, list: readonly Footprint[]): Grid {
  const C = FURN.CELL;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  const grow = (x: number, z: number) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); };
  for (const w of fl.walls) { grow(w.a.x, w.a.z); grow(w.b.x, w.b.z); }
  for (const r of fl.rooms) { grow(r.rect.x0, r.rect.z0); grow(r.rect.x1, r.rect.z1); }
  for (const f of list) { grow(f.x0, f.z0); grow(f.x1, f.z1); }
  const ox = minX - 1, oz = minZ - 1;
  const W = Math.ceil((maxX + 1 - ox) / C), H = Math.ceil((maxZ + 1 - oz) / C);
  const free = new Uint8Array(W * H).fill(1);
  const pad = rects(list, FURN.PAD, ox);
  for (let k = 0; k < pad.n; k++) {
    const x0 = pad.r[k * 4]!, z0 = pad.r[k * 4 + 1]!, x1 = pad.r[k * 4 + 2]!, z1 = pad.r[k * 4 + 3]!;
    const i0 = Math.max(0, Math.ceil((x0 - ox) / C - 0.5)), i1 = Math.min(W - 1, Math.floor((x1 - ox) / C - 0.5));
    const j0 = Math.max(0, Math.ceil((z0 - oz) / C - 0.5)), j1 = Math.min(H - 1, Math.floor((z1 - oz) / C - 0.5));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const cx = ox + (i + 0.5) * C, cz = oz + (j + 0.5) * C;
      if (cx > x0 && cx < x1 && cz > z0 && cz < z1) free[j * W + i] = 0;
    }
  }
  const wallE = new Uint8Array(W * H), wallS = new Uint8Array(W * H);
  const walls: Segment[][] = [];
  for (const w of fl.walls) {
    const ax = Math.min(w.a.x, w.b.x), bx = Math.max(w.a.x, w.b.x), az = Math.min(w.a.z, w.b.z), bz = Math.max(w.a.z, w.b.z);
    for (let b = Math.floor((ax - ox) / BUCKET); b <= Math.floor((bx - ox) / BUCKET); b++) (walls[b] ??= []).push(w);
    const one = [w];
    const i0 = Math.max(0, Math.floor((ax - ox) / C - 0.5) - 1), i1 = Math.min(W - 1, Math.ceil((bx - ox) / C - 0.5) + 1);
    const j0 = Math.max(0, Math.floor((az - oz) / C - 0.5) - 1), j1 = Math.min(H - 1, Math.ceil((bz - oz) / C - 0.5) + 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const p = { x: ox + (i + 0.5) * C, z: oz + (j + 0.5) * C };
      if (i + 1 < W && !wallE[j * W + i] && segmentsBlock(one, p, { x: p.x + C, z: p.z })) wallE[j * W + i] = 1;
      if (j + 1 < H && !wallS[j * W + i] && segmentsBlock(one, p, { x: p.x, z: p.z + C })) wallS[j * W + i] = 1;
    }
  }
  const sight = rects(list.filter((f) => f.h >= FURN.SIGHT_H), 0, ox);
  return { fl, ox, oz, W, H, free, wallE, wallS, pad, sight, walls, stamp: new Uint32Array(Math.max(pad.n, 1)), tick: 0 };
}

// ───────────── 기하 ─────────────

/** 선분 a→b 가 열린 사각형(경계 제외) 안을 길이가 있게 지나가는가(Liang–Barsky). 경계를 스치기만 하면 false */
function segHitsRect(ax: number, az: number, bx: number, bz: number, x0: number, z0: number, x1: number, z1: number): boolean {
  let t0 = 0, t1 = 1;
  const dx = bx - ax, dz = bz - az;
  // 네 면(p·t ≤ q)을 차례로 잘라낸다. 평행(p≈0)이면 q > 0(안쪽)이어야 한다. 클로저 없이(틱마다 수천 번 부른다)
  for (let k = 0; k < 4; k++) {
    const p = k === 0 ? -dx : k === 1 ? dx : k === 2 ? -dz : dz;
    const q = k === 0 ? ax - x0 : k === 1 ? x1 - ax : k === 2 ? az - z0 : z1 - az;
    if (Math.abs(p) < 1e-12) { if (q <= 0) return false; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return t1 - t0 > 1e-9;
}

function nextTick(g: Grid): number {
  if (++g.tick >= 0xffffffff) { g.stamp.fill(0); g.tick = 1; }
  return g.tick;
}

/** a→b 가 가로지르는 사각형(rs)이 있는가. skipInside = 끝점이 들어 있는 사각형은 무시(시야) */
function hitsAny(g: Grid, rs: Rects, a: Vec2, b: Vec2, skipInside: boolean): boolean {
  if (!rs.n) return false;
  const t = nextTick(g);
  const b0 = Math.floor((Math.min(a.x, b.x) - rs.x0) / BUCKET), b1 = Math.floor((Math.max(a.x, b.x) - rs.x0) / BUCKET);
  for (let q = b0; q <= b1; q++) {
    for (const k of rs.buckets[q] ?? []) {
      if (g.stamp[k] === t) continue;
      g.stamp[k] = t;
      const x0 = rs.r[k * 4]!, z0 = rs.r[k * 4 + 1]!, x1 = rs.r[k * 4 + 2]!, z1 = rs.r[k * 4 + 3]!;
      if (skipInside) {
        const m = 0.05;
        const inA = a.x > x0 - m && a.x < x1 + m && a.z > z0 - m && a.z < z1 + m;
        const inB = b.x > x0 - m && b.x < x1 + m && b.z > z0 - m && b.z < z1 + m;
        if (inA || inB) continue;
      }
      if (segHitsRect(a.x, a.z, b.x, b.z, x0, z0, x1, z1)) return true;
    }
  }
  return false;
}

function inPad(g: Grid, p: Vec2): boolean {
  const q = Math.floor((p.x - g.pad.x0) / BUCKET);
  for (const k of g.pad.buckets[q] ?? []) {
    const r = g.pad.r;
    if (p.x > r[k * 4]! && p.x < r[k * 4 + 2]! && p.z > r[k * 4 + 1]! && p.z < r[k * 4 + 3]!) return true;
  }
  return false;
}

function wallsBlock(g: Grid, a: Vec2, b: Vec2): boolean {
  const b0 = Math.floor((Math.min(a.x, b.x) - g.ox) / BUCKET), b1 = Math.floor((Math.max(a.x, b.x) - g.ox) / BUCKET);
  for (let q = b0; q <= b1; q++) { const ws = g.walls[q]; if (ws && segmentsBlock(ws, a, b)) return true; }   // 여러 구간에 걸친 벽은 두 번 볼 수 있다(무해)
  return false;
}

/** 교무부장님이 a→b 를 곧장 걸어도 되는가(벽·부풀린 가구 둘 다 안 걸림) */
const clear = (g: Grid, a: Vec2, b: Vec2): boolean => !hitsAny(g, g.pad, a, b, false) && !wallsBlock(g, a, b);

// ───────────── 격자 길찾기 ─────────────

const center = (g: Grid, c: number): Vec2 => ({ x: g.ox + ((c % g.W) + 0.5) * FURN.CELL, z: g.oz + (Math.floor(c / g.W) + 0.5) * FURN.CELL });
function cellAt(g: Grid, p: Vec2): number {
  const i = Math.floor((p.x - g.ox) / FURN.CELL), j = Math.floor((p.z - g.oz) / FURN.CELL);
  return i < 0 || j < 0 || i >= g.W || j >= g.H ? -1 : j * g.W + i;
}

/** (i,j)→(i+di,j+dj) 한 칸 이동이 벽에 막히나(대각선은 둘러싼 네 변 모두 트여야) */
function edgeOpen(g: Grid, i: number, j: number, di: number, dj: number): boolean {
  const W = g.W;
  if (dj === 0) return !g.wallE[j * W + Math.min(i, i + di)];
  if (di === 0) return !g.wallS[Math.min(j, j + dj) * W + i];
  const ia = Math.min(i, i + di), ja = Math.min(j, j + dj);
  return !g.wallE[j * W + ia] && !g.wallE[(j + dj) * W + ia] && !g.wallS[ja * W + i] && !g.wallS[ja * W + i + di];
}

const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** p 근처(벽 너머 아님)에서 가장 가까운 빈 칸. 벽은 넘지 않고 가구 칸은 지나며 찾는다. 없으면 -1 */
function nearestFree(g: Grid, p: Vec2, maxD: number): number {
  const seeds: number[] = [];
  const c0 = cellAt(g, p);
  if (c0 < 0) return -1;
  if (g.free[c0] && !wallsBlock(g, p, center(g, c0))) return c0;   // 흔한 경우: 제 칸이 비었다
  const i0 = c0 % g.W, j0 = Math.floor(c0 / g.W);
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const i = i0 + di, j = j0 + dj;
    if (i < 0 || j < 0 || i >= g.W || j >= g.H) continue;
    if (!wallsBlock(g, p, center(g, j * g.W + i))) seeds.push(j * g.W + i);
  }
  const seen = new Set<number>(seeds);
  let best = -1, bestD = Infinity;
  const queue = [...seeds];
  for (let h = 0; h < queue.length; h++) {
    const c = queue[h]!;
    const q = center(g, c), d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d > maxD) continue;
    if (g.free[c] && d < bestD) { best = c; bestD = d; }
    if (g.free[c]) continue;   // 빈 칸 너머는 더 멀다
    const i = c % g.W, j = Math.floor(c / g.W);
    for (let k = 0; k < 4; k++) {
      const [di, dj] = DIRS[k]!;
      const ni = i + di, nj = j + dj, n = nj * g.W + ni;
      if (ni < 0 || nj < 0 || ni >= g.W || nj >= g.H || seen.has(n) || !edgeOpen(g, i, j, di, dj)) continue;
      seen.add(n);
      queue.push(n);
    }
  }
  return best;
}

/** 빈 칸 4방향 연결 덩어리(벽 변은 못 넘음). 대각선 이동은 모서리 깎기 금지라 4방향 연결과 같다 */
function compOf(g: Grid): Int32Array {
  if (g.comp) return g.comp;
  const W = g.W, H = g.H, comp = new Int32Array(W * H), stack = new Int32Array(W * H);
  let label = 0;
  for (let c0 = 0; c0 < W * H; c0++) {
    if (!g.free[c0] || comp[c0]) continue;
    label++;
    let top = 0;
    stack[top++] = c0; comp[c0] = label;
    while (top) {
      const c = stack[--top]!, i = c % W, j = (c / W) | 0;
      for (let d = 0; d < 4; d++) {
        const di = DIRS[d]![0], dj = DIRS[d]![1], ni = i + di, nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
        const n = nj * W + ni;
        if (comp[n] || !g.free[n] || !edgeOpen(g, i, j, di, dj)) continue;
        comp[n] = label; stack[top++] = n;
      }
    }
  }
  return (g.comp = comp);
}

/** A* 작업 버퍼(층 격자 크기, 한 번 만들어 세대 번호로 재사용) */
interface Work { G: Float32Array; from: Int32Array; seen: Uint32Array; closed: Uint32Array; gen: number; hc: Int32Array; hf: Float32Array; hn: number }
const work = new WeakMap<Grid, Work>();
function workOf(g: Grid): Work {
  let w = work.get(g);
  if (!w) {
    const n = g.W * g.H;
    w = { G: new Float32Array(n), from: new Int32Array(n), seen: new Uint32Array(n), closed: new Uint32Array(n), gen: 0, hc: new Int32Array(1024), hf: new Float32Array(1024), hn: 0 };
    work.set(g, w);
  }
  if (++w.gen >= 0xffffffff) { w.seen.fill(0); w.closed.fill(0); w.gen = 1; }
  w.hn = 0;
  return w;
}
function heapPush(w: Work, c: number, f: number): void {
  if (w.hn === w.hc.length) {
    const hc = new Int32Array(w.hn * 2), hf = new Float32Array(w.hn * 2);
    hc.set(w.hc); hf.set(w.hf); w.hc = hc; w.hf = hf;
  }
  let k = w.hn++;
  while (k > 0) {
    const p = (k - 1) >> 1;
    if (w.hf[p]! <= f) break;
    w.hc[k] = w.hc[p]!; w.hf[k] = w.hf[p]!; k = p;
  }
  w.hc[k] = c; w.hf[k] = f;
}
function heapPop(w: Work): number {
  const top = w.hc[0]!;
  const n = --w.hn;
  if (n > 0) {
    const c = w.hc[n]!, f = w.hf[n]!;
    let k = 0;
    for (;;) {
      const l = 2 * k + 1;
      if (l >= n) break;
      const m = l + 1 < n && w.hf[l + 1]! < w.hf[l]! ? l + 1 : l;
      if (w.hf[m]! >= f) break;
      w.hc[k] = w.hc[m]!; w.hf[k] = w.hf[m]!; k = m;
    }
    w.hc[k] = c; w.hf[k] = f;
  }
  return top;
}

/** 창 [i0..i1]×[j0..j1] 안에서 빈 칸끼리 8방향 A*. 칸 번호 목록(시작·끝 포함), 못 가면 null */
function astar(g: Grid, s: number, t: number, i0: number, j0: number, i1: number, j1: number, budget: { left: number }): number[] | null {
  const W = g.W, w = workOf(g), gen = w.gen, G = w.G, from = w.from, seen = w.seen, closed = w.closed, free = g.free;
  const ti = t % W, tj = (t / W) | 0;
  const R2 = Math.SQRT2 - 1, HW = FURN.HEUR_W;
  seen[s] = gen; G[s] = 0; from[s] = -1;
  { const dx = Math.abs((s % W) - ti), dz = Math.abs(((s / W) | 0) - tj); heapPush(w, s, HW * (Math.max(dx, dz) + R2 * Math.min(dx, dz))); }
  while (w.hn) {
    const c = heapPop(w);
    if (closed[c] === gen) continue;
    if (c === t) {
      const out = [c];
      for (let k = from[c]!; k >= 0; k = from[k]!) out.push(k);
      return out.reverse();
    }
    closed[c] = gen;
    if (--budget.left < 0) return null;   // 칸 상한(FURN.MAX_EXPAND)
    const i = c % W, j = (c / W) | 0, gc = G[c]!;
    for (let d = 0; d < 8; d++) {
      const di = DIRS[d]![0], dj = DIRS[d]![1];
      const ni = i + di, nj = j + dj;
      if (ni < i0 || nj < j0 || ni > i1 || nj > j1) continue;
      const n = nj * W + ni;
      if (closed[n] === gen || !free[n] || !edgeOpen(g, i, j, di, dj)) continue;
      if (di && dj && (!free[j * W + ni] || !free[nj * W + i])) continue;   // 모서리 깎기 금지
      const ng = gc + (di && dj ? Math.SQRT2 : 1);
      if (seen[n] !== gen) { seen[n] = gen; G[n] = Infinity; }
      if (ng < G[n]!) {
        G[n] = ng; from[n] = c;
        const dx = Math.abs(ni - ti), dz = Math.abs(nj - tj);
        heapPush(w, n, ng + HW * (Math.max(dx, dz) + R2 * Math.min(dx, dz)));
      }
    }
  }
  return null;
}

/** 칸 → 칸 길 기억(같은 방 중심·은신처로 되풀이해 가는 길). 못 가는 쌍도 기억한다(층 전체를 다시 뒤지지 않게) */
const MEMO_MAX = 4096;
const memo = new WeakMap<Grid, Map<number, number[] | null>>();
/** 창은 s·t 칸만으로 정한다(같은 쌍이면 언제 불러도 같은 길 — 결정적) */
function cellPath(g: Grid, s: number, t: number): number[] | null {
  let m = memo.get(g);
  if (!m) memo.set(g, (m = new Map()));
  const key = s * g.W * g.H + t;
  const hit = m.get(key);
  if (hit !== undefined) return hit;
  const si = s % g.W, sj = (s / g.W) | 0, ti = t % g.W, tj = (t / g.W) | 0;
  let cells: number[] | null = null;
  const comp = compOf(g);
  if (comp[s] !== comp[t]) { if (m.size >= MEMO_MAX) m.clear(); m.set(key, null); return null; }   // 다른 덩어리: 층 전체를 뒤지지 않는다
  const budget = { left: FURN.MAX_EXPAND };
  for (const margin of [FURN.MARGIN, FURN.MARGIN_WIDE, Infinity]) {
    const k = margin === Infinity ? Math.max(g.W, g.H) : Math.ceil(margin / FURN.CELL);
    cells = astar(g, s, t, Math.max(0, Math.min(si, ti) - k), Math.max(0, Math.min(sj, tj) - k), Math.min(g.W - 1, Math.max(si, ti) + k), Math.min(g.H - 1, Math.max(sj, tj) + k), budget);
    if (cells || budget.left < 0) break;
  }
  if (m.size >= MEMO_MAX) m.clear();
  m.set(key, cells);
  return cells;
}

/** 칸 길 → 꺾이는 칸만 */
function corners(g: Grid, cells: number[]): Vec2[] {
  const out: Vec2[] = [];
  for (let k = 0; k < cells.length; k++) {
    if (k > 0 && k < cells.length - 1) {
      const a = cells[k - 1]!, b = cells[k]!, c = cells[k + 1]!;
      if (b - a === c - b) continue;
    }
    out.push(center(g, cells[k]!));
  }
  return out;
}

/** 점 목록을 곧은 선으로 당긴다(앞 점에서 곧장 보이는 가장 먼 점으로). 첫 점은 빼고 돌려준다 */
function pull(g: Grid, pts: Vec2[]): Vec2[] {
  const out: Vec2[] = [];
  let k = 0;
  while (k < pts.length - 1) {
    let m = k + 1;
    for (let q = pts.length - 1; q > k + 1; q--) if (clear(g, pts[k]!, pts[q]!)) { m = q; break; }
    out.push(pts[m]!);
    k = m;
  }
  return out;
}

/** a→b 한 구간: 곧장 가도 되면 [b], 아니면 가구를 돌아가는 점들(마지막 = b 또는 b 가 가구 안이면 가장 가까운 빈 자리).
 *  돌아갈 길이 없으면 null */
function refine(g: Grid, a: Vec2, b: Vec2): Vec2[] | null {
  if (clear(g, a, b)) return [b];
  const goalIn = inPad(g, b);
  const s = nearestFree(g, a, FURN.SNAP_MAX), t = nearestFree(g, b, FURN.SNAP_MAX);
  if (s < 0 || t < 0) return null;
  const cells = cellPath(g, s, t);
  if (!cells) return null;
  const pts = [a, ...corners(g, cells)];
  if (!goalIn) pts.push(b);   // 가구 안 목표는 마지막 칸(가장 가까운 빈 자리)에서 멈춘다
  const out = pull(g, pts);
  // 안전: 벽을 넘는 조각이 생기면(칸 중심과 실제 점 사이가 벽에 걸리는 드문 경우) 이 구간은 포기
  let prev = a;
  for (const p of out) { if (wallsBlock(g, prev, p)) return null; prev = p; }
  return out;
}

/** a 와 b(각각 가장 가까운 빈 칸)가 가구·벽을 피해 이어지나. 가구가 없는 층·Layout 이면 true(판정 안 함) */
export function furnitureReachable(layout: Layout, floor: FloorId, a: Vec2, b: Vec2): boolean {
  const g = gridOf(layout, floor);
  if (!g) return true;
  const s = nearestFree(g, a, FURN.SNAP_MAX), t = nearestFree(g, b, FURN.SNAP_MAX);
  if (s < 0 || t < 0) return false;
  const comp = compOf(g);
  return comp[s] === comp[t];
}

/** 층 격자·A* 작업 버퍼를 미리 만들고 길찾기 코드를 한 번씩 돌려 둔다. 처음 가는 층에서 격자를 만드느라 틱이 튀지 않게(서버 시작 때, T3-10 ⑤) */
export function warmFurniture(layout: Layout): void {
  if (!layout.furniture) return;
  for (const fl of layout.floors) {
    const g = gridOf(layout, fl.id);
    if (!g) continue;
    workOf(g); compOf(g);
    const r = fl.rooms.find((q) => q.type === 'classroom') ?? fl.rooms[0];   // 길찾기 코드 JIT 용 한 번
    if (r) refine(g, { x: r.rect.x0 + 0.5, z: r.rect.z0 + 0.5 }, { x: (r.rect.x0 + r.rect.x1) / 2, z: (r.rect.z0 + r.rect.z1) / 2 });
  }
}

/** findPath 결과(첫 점 = 출발)에서 가구를 가로지르는 같은 층 구간을 돌아가는 길로 바꾼다. 계단실 안 구간·층이 바뀌는 구간은 그대로.
 *  가구가 없는 층·Layout 이면 그대로 돌려준다 */
export function detour(layout: Layout, path: readonly PathPoint[]): PathPoint[] {
  if (!layout.furniture || path.length < 2) return [...path];
  const out: PathPoint[] = [path[0]!];
  let cur = path[0]!;
  for (let k = 1; k < path.length; k++) {
    const wp = path[k]!;
    const g = wp.floor === cur.floor ? gridOf(layout, wp.floor) : null;
    if (!g || stairAt(g.fl, cur.pos) || stairAt(g.fl, wp.pos)) { out.push(wp); cur = wp; continue; }
    const pts = refine(g, cur.pos, wp.pos);
    if (!pts) { out.push(wp); cur = wp; continue; }
    for (let q = 0; q < pts.length - 1; q++) out.push({ floor: wp.floor, pos: pts[q]! });
    const end: PathPoint = { ...wp, pos: { ...pts[pts.length - 1]! } };
    out.push(end);
    cur = end;
  }
  return out;
}

/** 키 큰 가구(윗면 FURN.SIGHT_H 이상)가 a→b 시선을 가리나. 눈·대상이 들어 있는 가구는 무시 */
export function furnitureBlocksSight(layout: Layout, floor: FloorId, a: Vec2, b: Vec2): boolean {
  const g = layout.furniture ? gridOf(layout, floor) : null;
  return !!g && hitsAny(g, g.sight, a, b, true);
}

/** 점검용(테스트·tools): a→b 가 가구 발자국을 shrink 만큼 줄인 사각형을 가로지르나 */
export function crossesFurniture(layout: Layout, floor: FloorId, a: Vec2, b: Vec2, shrink = 0): boolean {
  for (const f of layout.furniture?.[floor] ?? []) {
    if (f.x1 - f.x0 <= 2 * shrink || f.z1 - f.z0 <= 2 * shrink) continue;
    if (segHitsRect(a.x, a.z, b.x, b.z, f.x0 + shrink, f.z0 + shrink, f.x1 - shrink, f.z1 - shrink)) return true;
  }
  return false;
}

/** 점검용: p 가 부풀린 가구 안인가(교무부장님이 설 수 없는 자리) */
export function insideFurniture(layout: Layout, floor: FloorId, p: Vec2): boolean {
  const g = layout.furniture ? gridOf(layout, floor) : null;
  return !!g && inPad(g, p);
}
