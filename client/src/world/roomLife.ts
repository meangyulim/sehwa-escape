// 방 살림(T5-84): 방마다의 본 꾸밈(special.ts·roomsB1.ts) 뒤에 얹는 한 겹. 선생님: "디테일 많이 떨어지는 방이 많아서".
//  ① 모든 방 공통: 천장 에어컨·감지기·콘센트, 북쪽 줄 방의 걸레받이, 바깥 창의 블라인드/커튼  ② 방별 빈자리 채우기(LIFE 표)
// 규칙: 문 앞 1.5m·문 폭·퍼즐과 단서 자리·은신처는 비운다. 통로가 1m 아래로 좁아지지 않게 하고, 선 물건에는 충돌 상자를 함께 둔다.
import * as THREE from 'three';
import type { RoomLayout } from '@sehwa/shared/types';
import { rbox, cyl, sphere, paint, at } from '../art/geo';
import * as P from '../art/props';
import type { Chunk, FloorCtx } from './ctx';
import { CEIL_CLASS, IWIN, T, WIN_S } from './dims';
import { blk, blob, face, inst, lights, makeRm, solid, southWindows, sq, type Rm, type Xf } from './furn';
import { speaker } from './instruments';
import { boxStack, chargeCart, coffeeMachine, groupTable, gymBag, lockerRow, longBench, microwave, serverRack, simpleChair, steelShelf, waterPurifier } from './kit';
import * as K from './lifeKit';
import { flatCart, openCarton } from './officeKit';
import { Wall, warmPosters } from './posters';
import { barStool, bx, bxr, cy, labGlass, leafyPlant, pleatCurtain, pp, rod, sinkCounter } from './roomKit';
import { lowTable, sofa } from './special';

const put = (rm: Rm, parts: P.Part[], x: number, z: number, ry = 0, h = 0): void => P.place(rm.b, parts, x, rm.base + h, z, ry);
/** 방 직사각형 왼쪽 위 모서리에서 잰 자리 → 월드 */
const at2 = (rm: Rm) => ({ x: (u: number): number => rm.r.rect.x0 + u, z: (v: number): number => rm.r.rect.z0 + v });
const F = { n: face(0, 1), s: face(0, -1), w: Math.PI, e: 0 } as const;   // 그 벽에 등을 댄 가구의 방향
/** 남쪽 바깥벽은 10cm 더 두꺼워 안쪽 면이 5cm 들어와 있다 */
const southFace = (rm: Rm): number => (rm.r.rect.z1 > 8.9 ? rm.z1 - 0.05 : rm.z1);

// ───────────── ① 공통 ─────────────
type Shade = { k: 'roll'; c: number; d: number[] } | { k: 'drape'; c: number; w?: number };
const ROLL = (c: number, ...d: number[]): Shade => ({ k: 'roll', c, d });
const SHADES: Record<string, Shade> = {
  '1f-bio': ROLL(0xb4c2b8, 0.72, 0.5, 0.86), '1f-chem': ROLL(0xaebccb, 0.6, 0.82, 0.5), '1f-sci-prep': ROLL(0xaebccb, 0.8, 0.62), '1f-art': ROLL(0xe6dcc4, 0.5, 0.78, 0.4), '1f-broadcast': ROLL(0x4d5664, 1.52, 1.52, 1.2),
  '1f-health': ROLL(0xcfe4dc, 0.7, 0.5, 0.84), '1f-library': ROLL(0xe2d6bc, 0.42, 0.3, 0.42), '1f-counsel': { k: 'drape', c: 0xd9b48f }, '1f-meeting': ROLL(0xc9c2b4, 0.7), '1f-admin': ROLL(0xc9c2b4, 0.6),
  '2f-computer': ROLL(0x9aa8b8, 1.0, 0.8, 1.1), '2f-info': ROLL(0xb4c0cc, 0.7, 0.9, 0.6), '2f-g1-office': ROLL(0xe0d8c6, 0.62, 0.8, 0.5), '2f-g2-office': ROLL(0xe0d8c6, 0.7, 0.5, 0.8), '4f-g3-office': ROLL(0xe0d8c6, 0.8, 0.6, 0.7),
  '2f-principal': { k: 'drape', c: 0x55705c, w: 0.62 }, '2f-lounge-m': { k: 'drape', c: 0x9fb0a4, w: 0.72 }, '2f-lounge-f': { k: 'drape', c: 0xd8a9ac, w: 0.72 },
};
function windows(rm: Rm): void {
  const s = SHADES[rm.r.id]; if (!s) return;
  const { xs, ww } = southWindows(rm.r), z = rm.z1 - 0.13;
  xs.forEach((x, k) => {
    if (rm.r.doors.some((d) => d.isExit && Math.abs(d.pos.x - x) < ww / 2 + 0.6)) return;
    if (s.k === 'roll') { put(rm, K.rollBlind(ww + 0.06, s.d[k % s.d.length]!, s.c), x, z, Math.PI, WIN_S[1] + 0.05); return; }
    const w = s.w ?? 0.55, y = WIN_S[1] + 0.12;
    put(rm, [rod([-ww / 2 - 0.28, 0, 0], [ww / 2 + 0.28, 0, 0], 0.012, 0xb08a4a, 8), ...[-1, 1].map((e) => pp(at(sphere(0.026, 10, 8), e * (ww / 2 + 0.29), 0, 0), 0xb08a4a))], x, z - 0.1, 0, y + 0.05);
    for (const e of [-1, 1]) { put(rm, pleatCurtain(w, y - 0.42, s.c), x + e * (ww / 2 + 0.1 - w / 2 + 0.08), z - 0.1, 0, y); put(rm, [bx(w * 0.94, 0.05, 0.125, 0xe8dcc0, 0, 0, 0)], x + e * (ww / 2 + 0.1 - w / 2 + 0.08), z - 0.1, 0, 1.12); }
  });
}
function common(rm: Rm): void {
  const grid = rm.ctx.lampGrid.get(rm.r.id);
  if (grid) {   // 형광등 사이 빈 칸에 에어컨: 형광등 자리에서 가장 먼 후보
    const [nx, nz] = grid, L: [number, number][] = []; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) L.push([rm.x0 + (rm.w * (i + 0.5)) / nx, rm.z0 + (rm.d * (j + 0.5)) / nz]);
    const n = rm.w > 10.5 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const x0 = rm.x0 + (rm.w * (k + 0.5)) / n; let best = -1, bp: [number, number] = [x0, rm.cz];
      for (const dx of [0, -0.6, 0.6]) for (const f of [0.5, 0.33, 0.67, 0.25]) { const x = x0 + dx, z = rm.z0 + rm.d * f, q = Math.min(1.4, ...L.map(([a, b]) => Math.max(Math.abs(a - x) - 0.63, Math.abs(b - z) - 0.09))) - Math.abs(dx) * 0.05 - Math.abs(f - 0.5) * 0.2; if (q > best) { best = q; bp = [x, z]; } }
      if (best > 0.47) put(rm, K.ceilAC(), bp[0], bp[1], 0, CEIL_CLASS);
    }
    put(rm, K.smokeDot(), rm.x0 + rm.w * 0.36, rm.z0 + rm.d * 0.2, 0, CEIL_CLASS);
  }
  if (rm.r.rect.z1 < -1 && rm.r.id !== '1f-office') {   // 북쪽 줄 방은 나무 허리판이 없어 벽과 바닥이 맞붙어 보였다
    put(rm, K.baseBoard(rm.d), rm.x0, rm.cz, F.w); put(rm, K.baseBoard(rm.d), rm.x1, rm.cz, F.e); put(rm, K.baseBoard(rm.w), rm.cx, rm.z0, F.n);
    const xs = [rm.x0, ...rm.r.doors.filter((d) => Math.abs(d.pos.z - rm.r.rect.z1) < 0.1).flatMap((d) => [d.pos.x - 0.54, d.pos.x + 0.54]), rm.x1]; for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1]! - xs[i]! > 0.1) put(rm, K.baseBoard(xs[i + 1]! - xs[i]!), (xs[i]! + xs[i + 1]!) / 2, rm.z1, F.s);
  }
  put(rm, K.outlet(), rm.x1 - 0.022, rm.z0 + rm.d * 0.45, F.e, 0.28); put(rm, K.outlet(), rm.x0 + 0.022, rm.z0 + rm.d * 0.6, F.w, 0.28);
}

// ───────────── ② 방별 ─────────────
/** 교직원 휴게실(다시 지음). u = 가전 벽에서 잰 거리: 남 = 서쪽부터, 여 = 동쪽부터(좌우 거울). 복도 창은 커튼으로 늘 가린다 */
function* buildLoungeRoom(rm: Rm): Generator<void, void, void> {
  const male = rm.r.id === '2f-lounge-m', X = (u: number): number => (male ? rm.x0 + u : rm.x1 - u), A = male ? F.w : F.e, B = male ? F.e : F.w, N = rm.z0, S = southFace(rm), out = male ? 1 : -1;
  const C = male ? { sofa: 0x55718a, cush: 0x7391aa, rug: 0x8fa6a0, rug2: 0x6f8a86, cur: 0x9fb0a4, a: 0x6f8fb0, b: 0xb8cbd8, chair: 0x5a4438 } : { sofa: 0xa86f7a, cush: 0xc99aa0, rug: 0xd9b8a8, rug2: 0xb8918a, cur: 0xd8a9ac, a: 0xd99aa4, b: 0xf0d4cf, chair: 0x8a6a62 };
  // 복도 쪽 창: 천장 레일에서 허리 아래까지 내려온 주름 커튼 두 폭(살짝 겹침). 밖에서 안이 보이지 않는다
  const ds = rm.r.doors.map((d) => d.pos.x).sort((a, b) => a - b), w0 = ds[0]! + 0.57, w1 = ds[1]! - 0.57, L = (w1 - w0) / 2 + 0.06, top = IWIN[1] + 0.16;
  put(rm, [bx(w1 - w0 + 0.12, 0.05, 0.08, 0xe9e6de, 0, 0.05, 0, 0xc9c4b8)], (w0 + w1) / 2, N + 0.12, 0, top);
  for (const e of [0, 1]) put(rm, pleatCurtain(L, top - 0.78, C.cur), w0 + (e ? w1 - w0 - L / 2 : L / 2), N + 0.115 + e * 0.035, 0, top);
  // 창 아래: 낮은 신발장 + 실내화
  const mx = rm.cx; put(rm, [pp(at(rbox(0.32, 0.42, 1.9, 0.01), 0, 0.23, 0), 0xd9c3a0, 0xb29a74), pp(at(rbox(0.36, 0.03, 1.96, 0.01), 0, 0.455, 0), 0xb98d5e), ...[-0.63, 0, 0.63].flatMap((z) => [bx(0.006, 0.34, 0.6, 0xe6d3b2, -0.162, 0.23, z), bx(0.01, 0.014, 0.1, 0x8a7350, -0.17, 0.36, z)])], mx, N + 0.2, F.n); solid(rm, mx, N + 0.2, 1.96, 0.36, 0.48);
  [0, 1, 2].forEach((k) => put(rm, [-0.055, 0.055].flatMap((z) => [pp(at(rbox(0.25, 0.022, 0.09, 0.01), 0, 0.011, z), [0x6f8fb0, 0xd99aa4, 0x8fae8a][k]!), pp(at(rbox(0.1, 0.045, 0.092, 0.018), -0.05, 0.035, z), [0x86a5c4, 0xe6b2ba, 0xa8c4a2][k]!)]), mx - 0.62 + k * 0.4, N + 0.56, F.n + (k - 1) * 0.12));
  yield;
  // 가전 벽(A): 간이 주방 → 냉장고 → 정수기
  const kz = N + 2.95; put(rm, K.kitchenette(2.3, male ? 0xe4e6e2 : 0xf2e8e2), X(0.29), kz, A); solid(rm, X(0.29), kz, 0.6, 2.34, 0.92); blob(rm, X(0.35), kz, 1.0, 2.7);
  const kt = (parts: P.Part[], dz: number, du = 0.27): void => put(rm, parts, X(du), kz + dz * (male ? -1 : 1), A, 0.896);
  kt(microwave(), -0.78, 0.22); kt(K.mv(coffeeMachine(), 0, 0, 0, 0, 0.62), -0.2, 0.24); kt(K.kettle(male ? 0xdfe4e6 : 0xf0c4c8), 0.2, 0.2); kt([0, 1, 2, 3].map((k) => cy(0.036, 0.031, 0.085, [0xf4f1e8, 0xd9776c, 0x7fa0c4, 0xe8c06a][k]!, -0.02 + (k % 2) * 0.09, 0.043, k * 0.075 - 0.1, 14)), 1.0, 0.22);
  put(rm, K.tallFridge(), X(0.34), N + 4.5, A); solid(rm, X(0.34), N + 4.5, 0.64, 0.68, 1.75); put(rm, waterPurifier(), X(0.24), N + 5.15, A); solid(rm, X(0.24), N + 5.15, 0.4, 0.36, 1.0);
  yield;
  // 소파 + 탁자 + 러그(A 벽 안쪽), 맞은편은 온돌 평상
  const sz = S - 1.05, SX = X(0.45); rm.b.add('props', at(paint(cyl(1.12, 1.12, 0.012, 44), C.rug2), X(1.55), rm.base + 0.006, sz)); rm.b.add('props', at(paint(cyl(1.02, 1.02, 0.018, 44), C.rug), X(1.55), rm.base + 0.009, sz));
  put(rm, sofa(1.7, C.sofa, C.cush), SX, sz, A); solid(rm, SX, sz, 0.78, 1.7, 0.85); put(rm, [pp(at(rbox(0.13, 0.36, 0.38, 0.06, 2), 0.03, 0.62, -0.52, 0.2, 0, -0.3), 0xe8c06a, 0xb8923e), pp(at(rbox(0.13, 0.34, 0.36, 0.06, 2), 0.04, 0.61, 0.54, -0.2, 0, -0.3), C.b, C.a)], SX, sz, A);
  put(rm, lowTable(0.95, 0.5, 0xb98d5e, 0x8c6c4a), X(1.5), sz, 0); solid(rm, X(1.5), sz, 0.5, 0.95, 0.45); blob(rm, X(1.0), sz, 2.2, 2.0); put(rm, [bxr(0.2, 0.012, 0.27, 0xd9776c, 0, 0.006, 0, 0.3), bxr(0.2, 0.012, 0.27, 0x6f9ab8, 0.02, 0.018, 0.02, -0.1)], X(1.52), sz + 0.05, 0, 0.445);
  yield;
  const OX = rm.w - 1.2, oz = S - 1.24; put(rm, K.ondol(2.36, 2.4), X(OX), oz, B); solid(rm, X(OX), oz, 2.38, 2.42, 0.34); blob(rm, X(OX), oz, 2.8, 2.8);
  put(rm, K.beddingStack(C.a, C.b), X(rm.w - 0.42), S - 0.55, B, 0.32); put(rm, K.beddingStack(0xe6cf9a, C.a), X(rm.w - 0.42), S - 1.42, B + 0.03, 0.32); put(rm, K.soban(), X(OX - 0.35), oz + 0.05, 0.4, 0.32);
  put(rm, K.floorCushion(C.a), X(OX - 0.35), oz + 0.66, 0.1, 0.32); put(rm, K.floorCushion(0xe0b86a), X(OX - 0.38), oz - 0.62, -0.15, 0.32);
  yield;
  // B 벽 앞쪽: 개인 사물함 + (여) 화장대 / (남) 옷걸이, 가운데는 안마의자
  const nl = male ? 5 : 3, lz = N + 1.45 + nl * 0.21; put(rm, lockerRow(nl, [], 3), X(rm.w - 0.27), lz, B); solid(rm, X(rm.w - 0.27), lz, 0.54, nl * 0.42, 1.9);
  if (!male) { put(rm, K.vanity(), X(rm.w - 0.27), N + 3.42, B); solid(rm, X(rm.w - 0.27), N + 3.42, 0.5, 0.95, 0.8); }
  yield;
  put(rm, K.massageChair(C.chair), X(rm.w - 1.05), N + 4.35, B - out * 0.25); solid(rm, X(rm.w - 1.1), N + 4.35, 1.45, 0.9, 1.2); blob(rm, X(rm.w - 1.0), N + 4.35, 1.5, 1.2);
  yield;
  // 가운데: 둥근 식탁 + 의자 셋
  const tx = X(2.95), tz = N + 3.15; put(rm, [cy(0.5, 0.5, 0.032, 0xf0e8da, 0, 0.72, 0, 40, 0xcabfa8), cy(0.505, 0.505, 0.012, 0xb98d5e, 0, 0.7, 0, 40), cy(0.04, 0.05, 0.68, 0xb98d5e, 0, 0.35, 0, 16), cy(0.27, 0.3, 0.025, 0x8c6c4a, 0, 0.0125, 0, 30)], tx, tz); solid(rm, tx, tz, 0.86, 0.86, 0.75); blob(rm, tx, tz, 1.7, 1.7);
  put(rm, K.flowerVase(male ? 0xf2c27a : 0xe8a0b0), tx, tz - 0.1, 0, 0.736); put(rm, [cy(0.11, 0.09, 0.03, 0xf4efe4, 0, 0.015, 0, 24), ...[0, 1, 2, 3].map((k) => pp(at(sphere(0.034, 12, 9), Math.cos(k * 1.7) * 0.045, 0.05, Math.sin(k * 1.7) * 0.045), k % 2 ? 0xe8963a : 0xf0a848, 0xc0702a))], tx + 0.16, tz + 0.18, 0, 0.736);
  inst(rm, simpleChair(male ? 0x7f9ab0 : 0xc49098), [0.5, 2.6, 4.7].map((a) => ({ x: tx + Math.cos(a) * 0.72, y: rm.base, z: tz + Math.sin(a) * 0.72, ry: face(-Math.cos(a), -Math.sin(a)) })));
  yield;
  // 벽: 안내·그림·시계, 구석: 화분·스탠드
  const w = new Wall(rm), wallA = X(0) + out * 0.012, wallB = X(rm.w) - out * 0.028; w.put('lounge', 0.62, wallA, 1.62, N + 1.05, male ? Math.PI / 2 : -Math.PI / 2); put(rm, K.frame(0.86, 0.62), X(rm.w), oz, B, 1.72); w.put(male ? 'paintA' : 'paintB', 0.86, wallB, 1.72, oz, male ? -Math.PI / 2 : Math.PI / 2); w.done();
  put(rm, P.clock(10, 10), X(0) + out * 0.01, sz, male ? 0 : Math.PI, 2.2); put(rm, K.floorLamp(male ? 0xf0e2c4 : 0xf6dcd4), X(0.35), S - 0.0 - 0.3 - 1.75 + 0.62, 0); put(rm, leafyPlant(male ? 21 : 34, 0xe6e2d8), X(rm.w - 2.75), S - 0.4); solid(rm, X(rm.w - 2.75), S - 0.4, 0.4, 0.4, 0.9);
  lights(rm, 2, 2, CEIL_CLASS, 1);
}

/** 실험실 공통: 실험대마다 과목 물건, 뒷벽 낮은 장 + 전시, 앞쪽 가운 걸이와 안전 수칙 */
function* labLife(rm: Rm): Generator<void, void, void> {
  const id = rm.r.id, kind = id.includes('bio') ? 'bio' : id.includes('chem') ? 'chem' : id.includes('earth') ? 'earth' : 'physics', w = new Wall(rm), S = southFace(rm), { z } = at2(rm);
  const cols = [rm.x0 + rm.w / 3, rm.x0 + (2 * rm.w) / 3], rows = [rm.cz - 2.4, rm.cz, rm.cz + 2.4], top = 0.927;
  for (let k = 0; k < 6; k++) {
    const x = cols[Math.floor(k / 3)]!, bz = rows[k % 3]!; if (k === 0 && kind !== 'bio') continue; yield;   // 첫 실험대 = 퍼즐·단서 자리
    const o = (parts: P.Part[], dx: number, dz: number, ry = 0): void => put(rm, parts, x + dx, bz + dz, ry, top);
    o([bxr(0.21, 0.003, 0.29, 0xfbf8ee, 0, 0.002, 0, 0.2 - k * 0.1), rod([0.02, 0.008, -0.1], [0.05, 0.008, 0.05], 0.004, 0x3a5a9a, 6)], -0.32, 0.12 - (k % 2) * 0.35);
    if (kind === 'bio') { o(K.microscope(), 0.26, 0.02, Math.PI + 0.2); if (k % 2) o(K.microscope(), -0.26, -0.3, 0.15); o([0, 1, 2].flatMap((i) => [cy(0.045, 0.045, 0.012, 0xdfeaf0, 0, 0.007 + i * 0.014, 0, 20), cy(0.036, 0.036, 0.002, [0xe6b8a0, 0xb8d4a0, 0xe8dca8][i]!, 0, 0.0145 + i * 0.014, 0, 16)]), 0.02, 0.14); }
    else if (kind === 'earth') { if (k % 3 === 0) o([0, 1, 2, 3, 4, 5].map((i) => pp(at(sphere(0.035 + (i % 3) * 0.011, 7, 5).scale(1.2, 0.8, 1), (i % 3) * 0.12 - 0.12, 0.03, Math.floor(i / 3) * 0.13, i), [0x8a8078, 0xc9b69a, 0x5a5a62, 0xb06a4a, 0xd8d2c4, 0x6a7a6a][i]!)), 0.05, -0.12); else if (k % 3 === 1) o([pp(at(rbox(0.44, 0.03, 0.34, 0.008), 0, 0.015, 0), 0x8a6644), ...[0, 1, 2, 3].map((i) => bx(0.42, 0.022, 0.32 - i * 0.0, [0xc9a878, 0xa9845c, 0xd6bd8e, 0x7f6248][i]!, 0, 0.042 + i * 0.022, 0)), pp(at(rbox(0.1, 0.012, 0.3, 0.003), 0.1, 0.125, 0, 0, 0, 0.5), 0x7f6248)], 0.08, -0.08); else o(K.scaleBox(), 0.2, -0.1, Math.PI); if (k % 2) o([cy(0.05, 0.05, 0.012, 0x2f343b, 0, 0.006, 0, 20), cy(0.042, 0.042, 0.003, 0xf6f3ea, 0, 0.0135, 0, 20), bxr(0.06, 0.002, 0.007, 0xd8483a, 0, 0.0165, 0, 0.7)], -0.08, 0.16); }
    else if (kind === 'physics') { if (k % 3 === 0) o(K.cartTrack(), 0.24, -0.02); else if (k % 3 === 1) o(K.newtonCradle(), 0.18, -0.06, 0.3); else o(K.prismSet(), 0.12, -0.06, 0.15); if (k % 2) o(K.scaleBox(), -0.24, 0.12, 0.1); }
    else if (k % 2) o(K.scaleBox(), -0.28, 0.1, 0.1);
  }
  yield;
  // 뒷벽(동쪽) 낮은 장 + 위 전시(화학실은 시약장이 있어 비운다)
  if (kind !== 'chem') {
    const L = 3.3, cz = z(3.35), ex = rm.x1 - 0.17; put(rm, K.lowShelf(L, 0.92, 2, 7 + rm.r.id.length, 0xb9a184), ex, cz, F.e); solid(rm, ex, cz, 0.34, L, 0.95); blob(rm, ex, cz, 0.7, L + 0.3);
    const o = (parts: P.Part[], dz: number, ry = 0): void => put(rm, parts, ex, cz + dz, ry, 0.92);
    if (kind === 'bio') { o(K.specimenJars(6), -1.05); o(K.microscope(), 0.1, 0.2); o(K.specimenJars(5), 1.0); }
    else if (kind === 'earth') { o(K.specimenJars(4), -1.2); o([pp(at(rbox(0.22, 0.03, 0.5, 0.006), 0, 0.015, 0), 0x8a6644), ...[0, 1, 2, 3, 4, 5].map((i) => pp(at(sphere(0.042, 7, 5).scale(1, 0.75, 1.1), (i % 2) * 0.1 - 0.05, 0.055, -0.17 + Math.floor(i / 2) * 0.17, i * 1.3), [0xb06a4a, 0xd8d2c4, 0x5a5a62, 0x8fa08a, 0xc9b69a, 0x7a4a6a][i]!))], 0.0); o([cy(0.09, 0.11, 0.02, 0x4a3a2a, 0, 0.01, 0, 22), rod([0, 0.02, 0], [0, 0.1, 0], 0.012, 0xb08a4a, 8), pp(at(sphere(0.14, 22, 16), 0, 0.25, 0), 0x3f7fb0, 0x2a5a86), pp(at(new THREE.SphereGeometry(0.1415, 10, 7, 0.4, 1.3, 0.7, 0.9), 0, 0.25, 0), 0x8fb070), pp(at(new THREE.SphereGeometry(0.1415, 10, 7, 3.2, 1.0, 1.0, 0.9), 0, 0.25, 0), 0xc9b070)], 1.15); }
    else { o(K.scope(), -1.15); o(K.newtonCradle(), -0.35, 0.3); o(K.scope(), 0.45, 0.1); o([cy(0.1, 0.11, 0.016, 0x3a3f47, 0, 0.008, 0, 22), rod([0.07, 0.01, 0], [0.07, 0.42, 0], 0.006, null), rod([0.07, 0.4, 0], [-0.05, 0.4, 0], 0.005, null), ...[0, 1, 2, 3, 4, 5, 6].map((i) => pp(at(new THREE.TorusGeometry(0.018, 0.0025, 5, 14).rotateX(Math.PI / 2), -0.05, 0.37 - i * 0.018, 0), 0xb9c0c6)), cy(0.022, 0.022, 0.05, 0xd8b45a, -0.05, 0.22, 0, 16)], 1.15); }
  }
  yield;
  put(rm, K.labCoats(2), rm.x0 + 0.02, z(0.95), F.w); w.put('safety', 0.62, rm.x0 + 0.03, 1.62, z(6.78), Math.PI / 2);
  if (kind === 'earth') { put(rm, K.solarMobile(), (cols[0]! + cols[1]!) / 2, rm.cz, 0, CEIL_CLASS); put(rm, K.frame(2.5, 1.44, 0x4a5a6a), rm.cx - 4.9, S, F.s, 1.65); w.put('worldmap', 2.5, rm.cx - 4.9, 1.65, S - 0.028, Math.PI); put(rm, K.frame(2.4, 0.87, 0x3a3f58), rm.cx + 4.9, S, F.s, 1.75); w.put('planets', 2.4, rm.cx + 4.9, 1.75, S - 0.028, Math.PI); w.put('strata', 0.95, rm.cx + 2.6, 1.6, S - 0.012, Math.PI); }
  if (kind === 'physics') { w.put('forces', 1.25, rm.cx - 4.6, 1.65, S - 0.012, Math.PI); w.put('light', 1.25, rm.cx - 2.9, 1.65, S - 0.012, Math.PI); put(rm, K.frame(2.3, 1.47, 0x4a5a6a), rm.cx + 3.6, S, F.s, 1.66); w.put('periodic', 2.3, rm.cx + 3.6, 1.66, S - 0.028, Math.PI); }
  if (kind === 'bio') w.put('cell', 0.86, rm.x1 - 0.012, 1.62, z(5.55), -Math.PI / 2);
  w.done();
}

const LIFE: Record<string, (rm: Rm) => void | Generator<void, void, void>> = {
  '1f-bio': labLife, '1f-chem': labLife, 'b1-earth': labLife, 'b1-physics': labLife,
  '1f-sci-prep': (rm) => {   // 가운데 준비대 · 문 사이 낮은 장 · 가스통 · 가운 걸이
    const { x, z } = at2(rm), w = new Wall(rm), ix = x(4.65), iz = z(3.85);
    blk(rm, 2.9, 0.82, 0.86, ix, 0.06, iz, 0xdfe3e4, 0xb4babd); sq(rm, 2.8, 0.06, 0.78, ix, 0, iz, 0x5a6168); blk(rm, 3.0, 0.045, 0.96, ix, 0.88, iz, 0x3f464e); for (let k = 0; k < 6; k++) for (const s of [-1, 1]) { sq(rm, 0.45, 0.7, 0.008, ix - 1.2 + k * 0.48, 0.12, iz + s * 0.432, 0xeef0f0, 0xc9cecf); sq(rm, 0.12, 0.014, 0.014, ix - 1.2 + k * 0.48, 0.74, iz + s * 0.442, 0x7a828a); }
    solid(rm, ix, iz, 3.0, 0.96, 0.95); blob(rm, ix, iz, 3.5, 1.5); put(rm, labGlass(2), ix - 0.9, iz, Math.PI / 2, 0.925); put(rm, K.scaleBox(), ix + 0.1, iz + 0.12, F.s, 0.925); put(rm, K.microscope(), ix + 0.75, iz - 0.05, F.s + 0.2, 0.925); put(rm, K.specimenJars(4), ix + 1.15, iz + 0.1, Math.PI / 2, 0.925); put(rm, [bxr(0.21, 0.003, 0.29, 0xfbf8ee, 0, 0.002, 0, 0.3), bxr(0.24, 0.02, 0.32, 0x7a5a3a, 0, -0.0, 0, 0.3)].reverse(), ix + 0.35, iz - 0.2, 0, 0.936);
    inst(rm, barStool(0.49, 0x5f7f98, 0x3f5a70), [{ x: ix - 0.7, y: rm.base, z: iz + 0.8 }, { x: ix + 0.6, y: rm.base, z: iz + 0.84 }]);
    const nz = rm.z0 + 0.19; put(rm, K.lowShelf(3.0, 0.88, 2, 23, 0xc9c4b4), x(4.6), nz, F.n); solid(rm, x(4.6), nz, 3.0, 0.36, 0.9); put(rm, K.specimenJars(7), x(3.7), nz, F.n, 0.88); [0, 1, 2].forEach((k) => put(rm, [pp(at(rbox(0.24, 0.2, 0.34, 0.01), 0, 0.1, 0), [0xe0cfa8, 0xb8cbd8, 0xe0cfa8][k]!, 0xb0a27c), bx(0.002, 0.07, 0.16, 0xf8f5ea, -0.121, 0.11, 0)], x(4.7) + k * 0.42, nz, F.n, 0.88));
    put(rm, K.gasCylinders(), rm.x1 - 0.17, z(5.35), F.e); solid(rm, rm.x1 - 0.17, z(5.35), 0.3, 0.62, 1.4); put(rm, K.labCoats(3), rm.x0 + 0.02, z(1.15), F.w); put(rm, K.frame(1.7, 1.085, 0x4a5a6a), rm.x0 + 0.02, z(3.5), F.w, 1.85); w.put('periodic', 1.7, rm.x0 + 0.05, 1.85, z(3.5), Math.PI / 2); w.put('safety', 0.56, rm.x1 - 0.03, 1.6, z(1.0), -Math.PI / 2); w.done();
  },
  '1f-data': (rm) => {   // 가운데 열람 탁자 + 사다리 + 풀다 만 상자
    const { x, z } = at2(rm), w = new Wall(rm), tx = x(2.35), tz = z(3.35); put(rm, [pp(at(rbox(0.86, 0.04, 1.7, 0.01), 0, 0.73, 0), 0xc9a878, 0xa3835a), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => rod([a * 0.36, 0, b * 0.76], [a * 0.36, 0.71, b * 0.76], 0.02, 0x4a5058, 8)))], tx, tz, Math.PI / 2); solid(rm, tx, tz, 1.7, 0.86, 0.76); blob(rm, tx, tz, 2.2, 1.4);
    put(rm, [bxr(0.5, 0.012, 0.3, 0x2f5c8a, 0, 0.007, 0, 0), ...[-1, 1].map((s) => bxr(0.22, 0.02, 0.28, 0xfbf8ee, s * 0.12, 0.02, 0, 0)), ...[0, 1, 2, 3].map((k) => bx(0.17, 0.001, 0.004, 0x9a948a, 0.12, 0.031, -0.09 + k * 0.05))], tx - 0.35, tz + 0.05, 0.1, 0.75); put(rm, [0, 1, 2].map((k) => bxr(0.24, 0.05, 0.31, [0xb0463c, 0x3a6a9a, 0xd8b04a][k]!, 0, 0.026 + k * 0.052, 0, k * 0.12 - 0.1)), tx + 0.5, tz - 0.05, 0, 0.75); put(rm, [pp(at(cyl(0.05, 0.06, 0.02, 16), 0, 0.01, 0), 0x2f343b), rod([0, 0.02, 0], [0.03, 0.3, 0], 0.008, 0x2f343b), pp(at(new THREE.CylinderGeometry(0.03, 0.075, 0.09, 18, 1, true), 0.06, 0.31, 0, 0, 0, -0.5), 0x4a7a6a, 0x305448)], tx + 0.05, tz - 0.26, 0.5, 0.75);
    put(rm, K.stepLadder(), x(5.05), z(4.35), 0.5); solid(rm, x(5.05), z(4.35), 0.75, 0.7, 1.2); put(rm, openCarton(0.42, 0.32, 0.34), x(1.5), z(4.75), 0.3); solid(rm, x(1.5), z(4.75), 0.5, 0.45, 0.35); w.put('archive', 0.8, x(5.3), 1.6, rm.z1 - 0.012, Math.PI); w.done(); put(rm, P.clock(10, 10), x(1.6), rm.z1 - 0.01, Math.PI / 2, 2.1);
  },
  '1f-print': (rm) => {
    const { x, z } = at2(rm), w = new Wall(rm); w.put('copier', 0.62, x(2.25), 1.66, rm.z0 + 0.012, 0); w.put('savepaper', 0.86, x(4.95), 1.62, rm.z0 + 0.012, 0); w.done(); put(rm, P.bulletin(1.6, 0.85, 31), x(1.7), rm.z1 - 0.01, Math.PI / 2, 1.55);
    put(rm, flatCart(), x(5.35), z(4.75), 0.2); solid(rm, x(5.35), z(4.75), 0.95, 0.7, 0.9); put(rm, [pp(at(rbox(0.42, 0.44, 0.42, 0.02), 0, 0.23, 0), 0x4f86c0, 0x35608c), bx(0.36, 0.01, 0.36, 0xf0ece0, 0, 0.44, 0), bxr(0.21, 0.004, 0.29, 0xfaf7ee, 0.02, 0.448, 0, 0.4)], x(0.5), z(5.4), 0); solid(rm, x(0.5), z(5.4), 0.42, 0.42, 0.5); put(rm, P.clock(10, 10), rm.x1 - 0.01, z(4.4), Math.PI, 2.1);
  },
  '1f-office': (rm) => {
    const { x, z } = at2(rm); put(rm, [cy(0.5, 0.5, 0.03, 0xe6dccb, 0, 0.72, 0, 36, 0xbfb29a), cy(0.035, 0.035, 0.7, 0x8a9098, 0, 0.36, 0, 14), cy(0.26, 0.28, 0.02, 0x8a9098, 0, 0.01, 0, 28)], x(5.35), z(4.75)); solid(rm, x(5.35), z(4.75), 0.9, 0.9, 0.75); inst(rm, simpleChair(0x6f8aa0), [{ x: x(4.65), y: rm.base, z: z(4.75), ry: F.w }, { x: x(6.05), y: rm.base, z: z(4.75), ry: F.e }]);
    put(rm, K.flowerVase(0xe8a0a8), x(5.35), z(4.7), 0, 0.735); put(rm, [bxr(0.21, 0.012, 0.29, 0x5a8ab0, 0, 0.006, 0, 0.4)], x(5.15), z(4.95), 0, 0.735); put(rm, leafyPlant(41), x(0.5), z(5.45)); solid(rm, x(0.5), z(5.45), 0.4, 0.4, 0.9); put(rm, P.bulletin(1.5, 0.85, 17), rm.x1 - 0.01, z(1.55), Math.PI, 1.6); put(rm, K.airPurifier(), rm.x1 - 0.25, z(5.55), F.e); solid(rm, rm.x1 - 0.25, z(5.55), 0.3, 0.38, 0.65);
  },
  '2f-meeting': (rm) => {
    const { x, z } = at2(rm), w = new Wall(rm); for (const [i, c] of [0x7f8f9a, 0x9fb0b8, 0x8c9ca6].entries()) sq(rm, 5.2 - i * 0.16, 0.006 + i * 0.004, 3.3 - i * 0.16, x(3.5), 0, z(2.6), c);
    put(rm, K.lowShelf(1.9, 0.8, 2, 51, 0x9a7450), x(1.45), rm.z1 - 0.18, F.s); solid(rm, x(1.45), rm.z1 - 0.18, 1.9, 0.36, 0.82); put(rm, K.kettle(), x(0.8), rm.z1 - 0.2, F.s, 0.8); put(rm, [0, 1, 2, 3].map((k) => cy(0.034, 0.03, 0.08, 0xf4f1e8, (k % 2) * 0.09, 0.04, Math.floor(k / 2) * 0.09, 14)), x(1.15), rm.z1 - 0.24, 0, 0.8); put(rm, K.flowerVase(0xf2c27a), x(2.05), rm.z1 - 0.19, 0, 0.8);
    [['paintA', 0.95], ['paintB', 2.0]].forEach(([n, u]) => { put(rm, K.frame(0.8, 0.576), x(u as number), rm.z1, F.s, 1.62); w.put(n as 'paintA', 0.8, x(u as number), 1.62, rm.z1 - 0.028, Math.PI); }); w.done();
  },
  '1f-meeting': (rm) => { const { x, z } = at2(rm), w = new Wall(rm); for (const [i, c] of [0x6f5a52, 0x8f766a, 0x7d665c].entries()) sq(rm, 3.1 - i * 0.16, 0.006 + i * 0.004, 5.9 - i * 0.16, x(2.25), 0, z(3.75), c); [['paintA', 2.4], ['paintB', 5.0]].forEach(([n, v]) => { put(rm, K.frame(1.0, 0.72), rm.x0 + 0.02, z(v as number), F.w, 1.75); w.put(n as 'paintA', 1.0, rm.x0 + 0.05, 1.75, z(v as number), Math.PI / 2); }); w.done(); },
  '3f-rights': (rm) => {   // 낯선 회의실이 아니라 편히 이야기하는 방: 러그·소파·스탠드·그림·꽃
    const { x, z } = at2(rm), w = new Wall(rm); for (const [i, c] of [0xc9a48a, 0xe6cdb4, 0xd9b99e].entries()) sq(rm, 3.5 - i * 0.18, 0.006 + i * 0.004, 2.9 - i * 0.18, x(3.5), 0, z(3.1), c);
    put(rm, sofa(1.6, 0x7f9a8c, 0x9db5a6), x(0.52), z(3.1), F.w); solid(rm, x(0.52), z(3.1), 0.78, 1.6, 0.85); blob(rm, x(0.55), z(3.1), 1.1, 1.9); put(rm, [pp(at(rbox(0.13, 0.36, 0.38, 0.06, 2), 0.03, 0.62, -0.48, 0.2, 0, -0.3), 0xe8b48a, 0xb8845a)], x(0.52), z(3.1), F.w);
    put(rm, K.floorLamp(), x(0.45), z(1.75)); put(rm, K.lowShelf(1.5, 0.78, 2, 61), x(1.6), rm.z1 - 0.18, F.s); solid(rm, x(1.6), rm.z1 - 0.18, 1.5, 0.36, 0.8); put(rm, K.flowerVase(0xf0b0a0), x(1.25), rm.z1 - 0.19, 0, 0.78); put(rm, K.plushBear(), x(2.0), rm.z1 - 0.2, F.s, 0.78);
    w.put('calm', 0.62, rm.x0 + 0.03, 1.46, z(3.1), Math.PI / 2); put(rm, K.frame(0.9, 0.648), x(1.7), rm.z0, F.n, 1.65); w.put('paintB', 0.9, x(1.7), 1.65, rm.z0 + 0.028, 0); w.done(); put(rm, waterPurifier(), rm.x1 - 0.24, z(4.6), 0); solid(rm, rm.x1 - 0.24, z(4.6), 0.4, 0.36, 1.0);
  },
  '5f-career': (rm) => {
    const { x, z } = at2(rm), w = new Wall(rm); for (const [i, c] of [0x4a6a80, 0x6f93a8, 0x5c7f95].entries()) sq(rm, 3.4 - i * 0.18, 0.006 + i * 0.004, 2.7 - i * 0.18, x(3.5), 0, z(2.85), c);
    put(rm, K.lowShelf(2.0, 1.16, 3, 71), x(1.4), rm.z1 - 0.18, F.s); solid(rm, x(1.4), rm.z1 - 0.18, 2.0, 0.36, 1.18); put(rm, K.flowerVase(0xf2d27a), x(0.75), rm.z1 - 0.19, 0, 1.16); put(rm, [cy(0.07, 0.09, 0.018, 0x4a3a2a, 0, 0.009, 0, 20), pp(at(sphere(0.11, 20, 14), 0, 0.2, 0), 0x3f7fb0, 0x2a5a86), pp(at(new THREE.SphereGeometry(0.1115, 10, 7, 0.4, 1.3, 0.7, 0.9), 0, 0.2, 0), 0x8fb070), rod([0, 0.018, 0], [0, 0.09, 0], 0.01, 0xb08a4a, 8)], x(1.95), rm.z1 - 0.19, 0, 1.16);
    w.put('path', 0.68, x(5.35), 1.6, rm.z1 - 0.012, Math.PI); w.put('future', 0.6, rm.x1 - 0.012, 1.6, z(1.35), -Math.PI / 2); w.done(); put(rm, K.floorLamp(0xe6dcc0), x(6.5), z(5.0));
    const dx = x(0.5), dz = z(4.35) - 0.35; put(rm, [pp(at(rbox(0.56, 0.03, 1.1, 0.01), 0, 0.72, 0), 0xd2b083, 0xa88a5e), ...[-0.5, 0.5].map((s) => bx(0.5, 0.7, 0.03, 0xb99668, 0, 0.35, s))], dx, dz, F.w); solid(rm, dx, dz, 0.56, 1.1, 0.75); put(rm, K.openLaptop(), dx - 0.02, dz, F.w, 0.737); inst(rm, simpleChair(0x6a7a8a), [{ x: dx + 0.55, y: rm.base, z: dz, ry: F.e }]);
  },
  '2f-info': (rm) => {
    const { x, z } = at2(rm), w = new Wall(rm); for (const u of [3.3, 4.4, 5.5]) { put(rm, chargeCart(0x8fa3b4, u < 5), x(u), rm.z0 + 0.32, F.n); solid(rm, x(u), rm.z0 + 0.32, 0.86, 0.54, 0.95); }
    put(rm, serverRack(), rm.x1 - 0.45, z(6.75), F.e); solid(rm, rm.x1 - 0.45, z(6.75), 0.8, 0.66, 1.6); put(rm, blkCab(0.5, 0.72, 1.2, 0xd4dade), rm.x0 + 0.3, z(6.55), F.w); solid(rm, rm.x0 + 0.3, z(6.55), 0.5, 1.2, 0.75); put(rm, K.printer3d(), rm.x0 + 0.3, z(6.3), F.w, 0.74); put(rm, K.roverBot(), rm.x0 + 0.3, z(6.85), F.w + 0.3, 0.74);
    w.put('coding', 0.68, rm.x0 + 0.03, 1.66, z(2.6), Math.PI / 2); w.put('future', 0.68, rm.x0 + 0.03, 1.66, z(3.6), Math.PI / 2); w.done();
  },
  '2f-computer': (rm) => {   // 뒤쪽 빈 바닥: 모둠 탁자 둘 + 책장
    const { x, z } = at2(rm), w = new Wall(rm), ch: Xf[] = []; [[13.7, 2.75, 0x3a9a8a], [13.7, 5.55, 0xe08a4a]].forEach(([u, v, c]) => { put(rm, groupTable(c!), x(u!), z(v!), Math.PI / 2); solid(rm, x(u!), z(v!), 1.9, 1.1, 0.8); blob(rm, x(u!), z(v!), 2.5, 2.2); for (const d of [-0.5, 0.5]) { ch.push({ x: x(u!) + d, y: rm.base, z: z(v!) - 0.82, ry: F.n }, { x: x(u!) + d, y: rm.base, z: z(v!) + 0.82, ry: F.s }); put(rm, K.openLaptop(0xb9c4cc), x(u!) + d, z(v!) - 0.22, F.n, 0.74); } put(rm, K.roverBot(c!), x(u!), z(v!) + 0.22, 0.6, 0.74); });
    inst(rm, simpleChair(0x5f7488), ch); put(rm, K.lowShelf(2.4, 1.16, 3, 81, 0xb8bec4), rm.x1 - 0.17, z(4.15), F.e); solid(rm, rm.x1 - 0.17, z(4.15), 0.36, 2.4, 1.18); w.put('coding', 0.74, rm.x1 - 0.03, 1.72, z(2.1), -Math.PI / 2); w.put('future', 0.74, rm.x1 - 0.03, 1.72, z(6.2), -Math.PI / 2); w.done();
  },
  '1f-counsel': (rm) => { const { x, z } = at2(rm), w = new Wall(rm); put(rm, K.floorLamp(0xf6e0c0), x(1.55), z(2.45)); put(rm, K.plushBear(), x(2.55), z(3.35), F.w, 0.43); w.put('calm', 0.7, rm.x1 - 0.03, 1.66, z(2.1), -Math.PI / 2); put(rm, K.frame(1.0, 0.72), rm.x1 - 0.02, z(5.9), F.e, 1.75); w.put('paintA', 1.0, rm.x1 - 0.05, 1.75, z(5.9), -Math.PI / 2); w.done(); },
  'b1-pe-office': (rm) => {
    const { x, z } = at2(rm), w = new Wall(rm), S = southFace(rm); for (const [k, u] of [1.05, 2.3, 3.55, 4.8].entries()) { if (k % 2) put(rm, K.openLaptop(), x(u), z(7.05), F.s, 0.77); else put(rm, [cy(0.038, 0.034, 0.09, [0xd9776c, 0, 0x7fb08a][k]!, -0.05, 0.045, -0.36, 14), bxr(0.24, 0.03, 0.32, 0x3f6a9a, 0, 0.016, 0.1, 0.15), bxr(0.21, 0.003, 0.29, 0xfbf8ee, -0.01, 0.034, 0.1, 0.05), ...[0, 1, 2].map((q) => cy(0.034, 0.034, 0.016, [0xe8b04a, 0xd8dcde, 0xc8413a][q]!, 0.05, 0.009 + q * 0.017, -0.18, 16)), pp(at(new THREE.TorusGeometry(0.05, 0.004, 5, 20).rotateX(Math.PI / 2), -0.08, 0.005, -0.2), 0x2a4a8a)], x(u), z(7.05), F.s, 0.77); }   // 초시계·호루라기 줄·출석부
    put(rm, K.ballRack(2.2), x(3.35), rm.z0 + 0.26, F.n); solid(rm, x(3.35), rm.z0 + 0.26, 2.25, 0.42, 1.15); put(rm, K.dumbbells(), rm.x0 + 0.35, z(1.75), F.w); solid(rm, rm.x0 + 0.35, z(1.75), 0.4, 0.9, 0.45); put(rm, K.scoreFlip(), x(5.85), z(1.9), -0.5); solid(rm, x(5.85), z(1.9), 0.5, 0.7, 1.1);
    sq(rm, 3.2, 0.008, 2.3, x(3.4), 0, z(4.45), 0x2f5c50); sq(rm, 3.06, 0.012, 2.16, x(3.4), 0, z(4.45), 0x3f7a68); for (const s of [-1, 1]) sq(rm, 2.7, 0.013, 0.04, x(3.4), 0, z(4.45) + s * 0.9, 0xe8e4d4);   // 고무 깔개 + 긴 의자
    put(rm, longBench(1.9), x(3.4), z(4.45), Math.PI / 2); solid(rm, x(3.4), z(4.45), 1.9, 0.4, 0.5); put(rm, gymBag(0x3a78d8), x(2.95), z(4.45), Math.PI / 2, 0.46); put(rm, K.ball(0.118, 0xf1f0ea), x(3.95), z(4.42), 0.4, 0.58);
    put(rm, K.frame(1.5, 1.045, 0x8a9098), rm.x0 + 0.02, z(5.35), F.w, 1.7); w.put('bracket', 1.5, rm.x0 + 0.05, 1.7, z(5.35), Math.PI / 2); w.put('stretch', 0.68, rm.x1 - 0.03, 1.66, z(5.5), -Math.PI / 2); w.put('gymrule', 0.6, x(1.7), 1.72, S - 0.012, Math.PI); w.done();
  },
  'b1-pe-store': (rm) => {
    const { x, z } = at2(rm), w = new Wall(rm), S = southFace(rm); put(rm, K.ballRack(2.6), x(3.9), rm.z0 + 0.26, F.n); solid(rm, x(3.9), rm.z0 + 0.26, 2.65, 0.42, 1.15); put(rm, K.hoopWall(), rm.x0 + 0.02, z(1.85), F.w); put(rm, K.racketWall(7), rm.x1 - 0.02, z(3.6), F.e);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) sq(rm, 0.98, 0.011, 0.98, x(1.92 + i), 0, z(2.0 + j), (i + j) % 2 ? 0x3f7f9a : 0x4a90ab);   // 조립 매트
    put(rm, K.foldedTable(), x(5.3), z(3.2), 0.06); solid(rm, x(5.3), z(3.2), 0.7, 1.6, 1.5); blob(rm, x(5.3), z(3.2), 1.1, 1.9); put(rm, K.scoreFlip(), x(2.35), z(3.3), 0.4); solid(rm, x(2.35), z(3.3), 0.5, 0.7, 1.1); w.put('gymrule', 0.72, x(3.05), 1.72, S - 0.012, Math.PI); w.put('stretch', 0.72, x(5.4), 1.72, S - 0.012, Math.PI); w.done();
    put(rm, [0, 1, 2, 3].flatMap((k) => K.mv(K.ball(0.118, [0xd9742a, 0xf1f0ea, 0xe9c43a, 0x3a78c8][k]!), Math.cos(k * 2) * 0.22, 0.118, Math.sin(k * 2.3) * 0.2, k)), x(6.0), z(5.9));
  },
  'b1-sports': (rm) => { const { x, z } = at2(rm), w = new Wall(rm); put(rm, K.dumbbells(), x(10.75), z(1.5), F.e); solid(rm, x(10.75), z(1.5), 0.4, 0.9, 0.45); w.put('stretch', 0.7, x(11.21) - T / 2 - 0.03, 1.66, z(1.5), -Math.PI / 2); w.done(); put(rm, K.beanBag(0x3f7fb0), x(9.7), z(5.4), 0.4); solid(rm, x(9.7), z(5.4), 0.7, 0.7, 0.6); },
  'b1-recycle': (rm) => {
    const { x, z } = at2(rm), w = new Wall(rm); w.put('recycle', 0.7, x(1.05), 1.72, rm.z0 + 0.012, 0); w.put('recycle', 0.7, rm.x0 + 0.012, 1.72, z(3.9), Math.PI / 2); w.put('savepaper', 0.8, x(5.9), 1.68, rm.z0 + 0.012, 0); w.done();
    put(rm, sinkCounter(1.3), x(1.75), rm.z1 - 0.32, F.s); solid(rm, x(1.75), rm.z1 - 0.32, 1.3, 0.6, 0.9); put(rm, K.cardboardLean(), rm.x1 - 0.02, z(4.25), F.e); solid(rm, rm.x1 - 0.12, z(4.25), 0.26, 0.9, 0.95); put(rm, K.mopBucket(), x(6.45), z(5.35), 0.6); solid(rm, x(6.45), z(5.35), 0.4, 0.4, 0.6);
    for (const [u, v, a, b] of [[3.25, 1.12, 3.8, 0.05], [1.05, 3.1, 0.05, 3.3]] as const) sq(rm, a, 0.004, b, x(u + (a > 1 ? 0.25 : 0)), 0.002, z(v), 0xe6b93a);   // 바닥 노란 줄
  },
  'b1-tools': (rm) => {
    const { x, z } = at2(rm), w = new Wall(rm), sx = rm.x1 - 0.27, sz = z(3.55); put(rm, steelShelf(2.7, 1.9, 4), sx, sz, F.e); solid(rm, sx, sz, 0.5, 2.8, 1.9); const lv = (t: number): number => 0.2 + t * (1.6 / 3) + 0.016;
    put(rm, K.specimenJars(5), sx - 0.05, sz - 0.75, 0, lv(1)); put(rm, K.microscope(), sx - 0.03, sz + 0.25, 0.1, lv(1)); put(rm, K.microscope(), sx - 0.03, sz + 0.75, -0.2, lv(1)); put(rm, K.newtonCradle(), sx - 0.05, sz - 0.9, 0, lv(2)); put(rm, K.scope(), sx - 0.02, sz - 0.2, 0, lv(2)); put(rm, K.roverBot(), sx - 0.05, sz + 0.5, 0.4, lv(2)); put(rm, K.roverBot(0xe8a04a), sx - 0.05, sz + 0.9, -0.3, lv(2));
    [0, 1, 2, 3].forEach((k) => put(rm, [pp(at(rbox(0.36, 0.28, 0.5, 0.01), 0, 0.14, 0), [0xe0cfa8, 0xb8cbd8, 0xd8b8a0, 0xe0cfa8][k]!, 0xb0a27c), bx(0.002, 0.08, 0.2, 0xf8f5ea, -0.181, 0.15, 0)], sx, sz - 0.98 + k * 0.64, 0, lv(0))); [0, 1, 2].forEach((k) => put(rm, [pp(at(cyl(0.05, 0.05, 0.9, 12).rotateX(Math.PI / 2), 0, 0.05, 0), [0xe8dcc0, 0xa8c0d0, 0xd0b0a0][k]!)], sx - 0.12 + k * 0.12, sz, 0, lv(3)));
    put(rm, [pp(at(rbox(0.8, 0.035, 1.5, 0.008), 0, 0.72, 0), 0xcfa777, 0xa3835a), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => rod([a * 0.33, 0, b * 0.66], [a * 0.33, 0.7, b * 0.66], 0.02, 0x4a5058, 8)))], x(3.4), z(3.05), Math.PI / 2); solid(rm, x(3.4), z(3.05), 1.5, 0.8, 0.75); blob(rm, x(3.4), z(3.05), 1.9, 1.2); put(rm, K.cartTrack(), x(3.4), z(3.2), Math.PI / 2, 0.738); put(rm, [bxr(0.5, 0.006, 0.36, 0x4f86c0, 0, 0.003, 0, 0.1), bxr(0.44, 0.004, 0.3, 0xe8f0f4, 0, 0.008, 0, 0.1)], x(3.0), z(2.85), 0, 0.738); put(rm, K.stepLadder(), x(1.7), z(4.9), 0.2); solid(rm, x(1.7), z(4.9), 0.75, 0.6, 1.2);
    put(rm, K.frame(1.5, 0.54, 0x3a3f58), x(5.35), rm.z1, F.s, 1.7); w.put('planets', 1.5, x(5.35), 1.7, rm.z1 - 0.028, Math.PI); w.done();
  },
  'b1-archive': (rm) => { const { x } = at2(rm), w = new Wall(rm); w.put('archive', 0.9, x(5.4), 1.6, rm.z1 - 0.012, Math.PI); w.done(); put(rm, boxStack(3, 0x9ab8cc), x(0.5), rm.z1 - 0.4); solid(rm, x(0.5), rm.z1 - 0.4, 0.6, 0.55, 1.0); },
  'b1-art2': (rm) => {
    const { x, z } = at2(rm), w = new Wall(rm); for (const v of [3.3, 5.4]) put(rm, K.spotRail(5.2, 5), x(4.5), z(v), 0, CEIL_CLASS); put(rm, K.freeBarre(1.9), x(1.55), z(5.35), 0.04); solid(rm, x(1.55), z(5.35), 0.5, 1.9, 1.05); put(rm, K.theatreMasks(), rm.x0 + 0.02, z(1.5), F.w); w.put('dance', 0.74, rm.x1 - 0.03, 1.66, z(1.35), -Math.PI / 2); w.put('play', 0.74, rm.x1 - 0.03, 1.66, z(2.3), -Math.PI / 2); w.done();
    put(rm, [...K.mv([pp(sphere(0.33, 24, 18), 0xe89ab0, 0xb8647c)], 0, 0.33, 0), ...K.mv([pp(sphere(0.28, 24, 18), 0x7fb0d0, 0x4f7f9f)], -0.62, 0.28, 0.2)], x(8.45), z(4.3)); solid(rm, x(8.17), z(4.37), 1.25, 0.82, 0.66); for (let k = 0; k < 4; k++) put(rm, K.floorCushion([0xd9776c, 0xe8b04a, 0x6fa88a, 0x8a7ac0][k]!), rm.x0 + 0.36, z(6.55), k * 0.1, k * 0.075);
  },
  'b1-av': (rm) => {
    const { x, z } = at2(rm), w = new Wall(rm), S = southFace(rm); put(rm, K.projector(), x(6.6), rm.cz, 0, CEIL_CLASS); for (const s of [-1, 1]) { put(rm, pleatCurtain(0.66, 2.62, 0x9a2a3a), rm.x0 + 0.2, rm.cz + s * (rm.d / 2 - 0.36), Math.PI / 2, 2.72); solid(rm, rm.x0 + 0.2, rm.cz + s * (rm.d / 2 - 0.36), 0.2, 0.7, 2.7); }
    put(rm, [bx(0.1, 0.16, rm.d - 0.1, 0x7a1f2c, 0, 0, 0, 0x5a1620)], rm.x0 + 0.2, rm.cz, 0, 2.7); for (const v of [1.95, 6.75]) { put(rm, speaker(), x(1.05), z(v), F.w); solid(rm, x(1.05), z(v), 0.45, 0.45, 1.8); }
    for (let k = 0; k < 7; k++) { const u = 3.2 + k * 1.05; blk(rm, 0.92, 1.5, 0.05, x(u), 0.95, S - 0.03, k % 2 ? 0x7a4048 : 0x8f5058, k % 2 ? 0x5e2f36 : 0x6e3a42); sq(rm, 0.92, 0.03, 0.06, x(u), 2.47, S - 0.035, 0xc9a26a); }
    w.put('movie', 0.72, rm.x1 - 0.03, 1.66, z(1.3), -Math.PI / 2); w.put('play', 0.72, rm.x1 - 0.03, 1.66, z(2.2), -Math.PI / 2); w.done();
    const bx0 = x(10.35), bz = z(4.9); put(rm, blkCab(0.6, 0.95, 1.7, 0x3a3f4a), bx0, bz, F.w); solid(rm, bx0, bz, 0.6, 1.7, 1.0); put(rm, K.openLaptop(), bx0, bz - 0.4, F.w, 0.96); put(rm, [pp(at(rbox(0.4, 0.06, 0.62, 0.012), 0, 0.03, 0, 0, 0, 0.08), 0x2a2d33), ...Array.from({ length: 24 }, (_, k) => pp(at(cyl(0.011, 0.011, 0.016, 8), -0.13 + (k % 4) * 0.08, 0.068 + (k % 4) * 0.006, -0.24 + Math.floor(k / 4) * 0.094), [0xe8e4da, 0xe0463c, 0x4ac26a, 0xf2c23a][k % 4]!))], bx0, bz + 0.35, F.w, 0.96);
  },
  'b1-edutech': (rm) => {
    const { x, z } = at2(rm), w = new Wall(rm), S = southFace(rm);
    // 앞(서쪽) 큰 전자칠판: 켜져 있다
    put(rm, K.smartBoard(2.2), rm.x0 + 0.5, rm.cz, F.w); solid(rm, rm.x0 + 0.5, rm.cz, 0.65, 1.7, 2.1); w.put('smart', 2.2, rm.x0 + 0.538, 1.45, rm.cz, Math.PI / 2, true);
    // 탁자 여섯 위: 로봇·노트북·고글
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const tx = rm.x0 + 2.4 + i * ((rm.w - 4.8) / 2), tz = rm.z0 + 2.0 + j * (rm.d - 4.0), k = i * 2 + j; put(rm, K.openLaptop(), tx - 0.38, tz - 0.12, F.n + 0.2, 0.765); put(rm, k % 3 === 0 ? K.roverBot([0x4ac2b0, 0xe8a04a][j]!) : k % 3 === 1 ? K.vrHeadset() : K.openLaptop(0xa8b4bc), tx + 0.3, tz + 0.1, k, 0.765); put(rm, [bxr(0.21, 0.003, 0.29, [0xfbe6a8, 0xcfe6f0, 0xf6cfd0][i]!, 0, 0.002, 0, k)], tx + 0.02, tz + 0.22, 0, 0.765); }
    // 남쪽 벽 만들기 작업대: 3D 프린터·고글·로봇 + 육각 흡음판
    const cx = rm.cx, cz2 = S - 0.36; put(rm, blkCab(0.62, 0.74, 5.2, 0xe4e8e8), cx, cz2, F.s); solid(rm, cx, cz2, 5.2, 0.66, 0.78); blob(rm, cx, cz2, 5.6, 1.1); [-2.1, -1.4].forEach((d) => put(rm, K.printer3d(), cx + d, cz2, F.s, 0.76)); [-0.6, -0.25, 0.1].forEach((d) => put(rm, K.vrHeadset(), cx + d, cz2, F.s, 0.76)); [0.75, 1.15, 1.55].forEach((d, k) => put(rm, K.roverBot([0x4ac2b0, 0xe8a04a, 0xd9708a][k]!), cx + d, cz2, F.s + (k - 1) * 0.3, 0.76)); put(rm, [0, 1, 2, 3].map((k) => pp(at(new THREE.TorusGeometry(0.075, 0.03, 8, 24), 0, 0.105, k * 0.075 - 0.11), [0xf08a2c, 0x4a9ad8, 0xe8e4da, 0x6ac07a][k]!)), cx + 2.15, cz2, F.s, 0.76);
    const HEX = [0x3f8f98, 0x6fb8b0, 0xe8b45a, 0xdfe8e6, 0x2f6a80]; for (let c = 0; c < 9; c++) for (let r = 0; r < 3; r++) { if ((c * 3 + r) % 7 === 5) continue; rm.b.add('props', at(paint(new THREE.CylinderGeometry(0.255, 0.255, 0.035, 6).rotateX(Math.PI / 2).rotateZ(Math.PI / 6), HEX[(c * 2 + r * 3) % 5]!), cx - 1.84 + c * 0.46, rm.base + 1.28 + r * 0.53 - (c % 2) * 0.265 + 0.12, S - 0.018)); }
    w.put('coding', 0.86, cx - 3.6, 1.68, S - 0.012, Math.PI); w.put('future', 0.86, cx + 3.6, 1.68, S - 0.012, Math.PI); w.done();
    // 쉬는 자리: 둥근 깔개 + 콩주머니 의자 + 낮은 책장
    for (const [u, c, d] of [[5.55, 0x5aa8a0, 0x3f8a84], [11.3, 0xe8b87a, 0xc8925a]] as const) { rm.b.add('props', at(paint(cyl(1.0, 1.0, 0.01, 40), d), x(u), rm.base + 0.005, rm.cz)); rm.b.add('props', at(paint(cyl(0.9, 0.9, 0.015, 40), c), x(u), rm.base + 0.0075, rm.cz)); [[-0.42, -0.35], [0.45, 0.3]].forEach(([a, b], k) => { put(rm, K.beanBag([[0xf2efe6, 0x2f6a80], [0xd9708a, 0xf2efe6]][u > 8 ? 1 : 0]![k]!), x(u) + a!, rm.cz + b!, k * 1.3); solid(rm, x(u) + a!, rm.cz + b!, 0.84, 0.84, 0.6); }); }
    put(rm, K.lowShelf(2.6, 1.16, 3, 91, 0xe2e4e0), rm.x1 - 0.17, z(3.4), F.e); solid(rm, rm.x1 - 0.17, z(3.4), 0.36, 2.6, 1.18); [0, 1, 2].forEach((k) => put(rm, k % 2 ? K.vrHeadset() : K.roverBot([0xd9708a, 0, 0x4ac2b0][k]!), rm.x1 - 0.17, z(2.6) + k * 0.8, F.e, 1.16));
  },
  'b1-pine': (rm) => { const { x, z } = at2(rm); put(rm, K.lowShelf(2.0, 1.16, 3, 101, 0x9a7450), rm.x1 - 0.17, z(4.4), F.e); solid(rm, rm.x1 - 0.17, z(4.4), 0.36, 2.0, 1.18); put(rm, leafyPlant(52), rm.x1 - 0.35, z(5.9)); solid(rm, rm.x1 - 0.35, z(5.9), 0.4, 0.4, 0.9); void x; },
  'b1-ulti': (rm) => { const { z } = at2(rm), w = new Wall(rm); w.put('worldmap', 1.9, rm.x1 - 0.03, 1.68, z(6.2), -Math.PI / 2); w.done(); },
};
/** 문 달린 낮은 장(앞 = −x): 상판 + 문 줄눈 + 손잡이 */
function blkCab(d: number, h: number, L: number, c: number): P.Part[] {
  const n = Math.max(1, Math.round(L / 0.6)), D = new THREE.Color(c).multiplyScalar(0.8).getHex(), p: P.Part[] = [pp(at(rbox(d - 0.04, h - 0.09, L - 0.02, 0.006), 0.01, (h - 0.09) / 2 + 0.06, 0), c, D), bx(d - 0.1, 0.06, L - 0.06, 0x4a5058, 0.02, 0.03, 0), pp(at(rbox(d, 0.032, L, 0.008), 0, h - 0.016, 0), 0xd2b083, 0xa88a5e)];
  for (let k = 0; k < n; k++) { const z = -L / 2 + (L / n) * (k + 0.5); p.push(bx(0.006, h - 0.16, L / n - 0.03, new THREE.Color(c).multiplyScalar(1.05).getHex(), -d / 2 + 0.028, h / 2 + 0.005, z, c), bx(0.014, 0.014, 0.12, 0x7a828a, -d / 2 + 0.02, h - 0.13, z)); }
  return p;
}

/** 살림이 필요 없는 방: 잠긴 방·현관·교무실(따로 지음)·음악실(천장 구름판) */
const SKIP = new Set(['2f-main-office', '2f-vice', '4f-music']);
export function* roomLife(ctx: FloorCtx, ch: Chunk, r: RoomLayout): Generator<void, void, void> {
  if (r.dy !== undefined || SKIP.has(r.id) || ['classroom', 'wc', 'exit', 'elevator', 'locked'].includes(r.type)) return;
  const rm = makeRm(ctx, ch, r), f = LIFE[r.id];
  if (r.id.startsWith('2f-lounge')) yield* buildLoungeRoom(rm);   // 형광등 자리가 정해진 뒤 에어컨을 놓는다
  yield* warmPosters(); common(rm); yield; windows(rm); yield;
  if (f) { const g = f(rm); if (g) yield* g; }
}
