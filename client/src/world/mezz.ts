// 반층 방(P-10): 2.5층·3.5층 급식실, 4.5층 강당. 본관 북쪽에 붙은 별도 건물 안의 방으로, 바닥은 아래층 + 1.8m(계단 층참 높이).
// 방 안쪽 가구는 방 하나당 별도 묶음(group)으로 만들어 카메라가 계단실 쪽·방 안에 있을 때만 보인다(31×20m라 청크 가시성에 맡기면 비효율).
// 벽·창 없는 외벽은 층 공통 벽 생성기(floor.ts)가 layout.walls 대로 세운다. 여기서는 바닥·천장·가구·조명·문틀·문짝 자리, 그리고 건물 바깥 껍데기.
import * as THREE from 'three';
import type { Layout, RoomLayout } from '@sehwa/shared/types';
import type { Art } from '../art';
import { Batch, box, rbox, cyl, paint, at } from '../art/geo';
import * as P from '../art/props';
import type { Chunk, FloorCtx } from './ctx';
import { CEIL_MEZZ, DOOR_H, T } from './dims';
import { blk, sq, solid, blob, inst, lights, glowPlane, makeRm, type Rm, type Xf } from './furn';

export interface MezzBuild { room: RoomLayout; group: THREE.Group }

const LIME = 0xa8c64a, LIME_D = 0x86a238;
const part = (key: string, g: THREE.BufferGeometry): P.Part => ({ key, g });
const pp = (g: THREE.BufferGeometry, c: number, bottom?: number): P.Part => part('props', paint(g, c, bottom));
const at0 = (p: P.Part, x: number, y: number, z: number): P.Part => ({ key: p.key, g: at(p.g, x, y, z) });

/** 방 안쪽 하단 띠(벽 안쪽 면에 얇게) */
function band(rm: Rm, h: number, color: number, key = 'props', bottom?: number): void {
  const t = 0.03;
  const add = (w: number, d: number, x: number, z: number) => rm.b.add(key, at(paint(box(w, h, d), color, bottom), x, rm.base + h / 2, z));
  add(rm.w, t, rm.cx, rm.z0 + t / 2); add(rm.w, t, rm.cx, rm.z1 - t / 2);
  add(t, rm.d, rm.x0 + t / 2, rm.cz); add(t, rm.d, rm.x1 - t / 2, rm.cz);
}

function buildCafeteria(rm: Rm): void {
  const H = CEIL_MEZZ.cafeteria!;
  band(rm, 1.2, LIME, 'props', LIME_D);
  band(rm, 0.05, 0xf4f1e8);
  // 높은 곳의 가로 띠창(북쪽·서쪽 벽, 달빛 색)
  for (let k = 0; k < 6; k++) rm.b.add('moonGlow', at(box(3.6, 0.5, 0.02), rm.x0 + 2.6 + k * 5.0, rm.base + H - 0.7, rm.z0 + 0.03));
  // 식탁 5줄 × 4: 베이지 긴 식탁(5.4×0.8) + 양쪽 갈색 회전 의자 + 투명 아크릴 칸막이
  const tbl = (): P.Part[] => [
    at0(pp(rbox(5.4, 0.05, 0.8, 0.012), 0xe6d8bc, 0xcdbd9c), 0, 0.74, 0),
    at0(pp(box(0.06, 0.72, 0.6), 0x8a7a62), -2.5, 0.36, 0), at0(pp(box(0.06, 0.72, 0.6), 0x8a7a62), 2.5, 0.36, 0),
    at0(pp(box(0.06, 0.72, 0.6), 0x8a7a62), 0, 0.36, 0),
  ];
  const chr = (): P.Part[] => [
    at0(pp(cyl(0.2, 0.2, 0.05, 10), 0x6a4a32), 0, 0.46, 0), at0(pp(rbox(0.04, 0.3, 0.34, 0.02), 0x6a4a32), 0.2, 0.68, 0),
    at0(pp(cyl(0.025, 0.025, 0.44, 6), 0x6b7078), 0, 0.22, 0), at0(pp(cyl(0.2, 0.2, 0.02, 8), 0x3a3f47), 0, 0.01, 0),
  ];
  const tx: Xf[] = [], cx: Xf[] = [];
  const rows = 5, cols = 4;
  const z1 = rm.z1 - 3.8, pitchZ = 2.7;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = rm.x0 + 3.3 + c * 7.0, z = z1 - r * pitchZ;
    tx.push({ x, y: rm.base, z });
    solid(rm, x, z, 5.5, 1.1, 0.8); blob(rm, x, z, 5.8, 1.6);
    for (let k = 0; k < 6; k++) for (const e of [-1, 1]) cx.push({ x: x - 2.25 + k * 0.9, y: rm.base, z: z + e * 0.72, ry: e > 0 ? -Math.PI / 2 : Math.PI / 2 });
    for (let k = 0; k < 4; k++) rm.b.add('glass', at(box(0.02, 0.5, 0.8), x - 2.0 + k * 1.35, rm.base + 1.0, z));
  }
  inst(rm, tbl(), tx); inst(rm, chr(), cx);
  // 흰 원기둥(하단 연두) + TV
  for (let c = 0; c < cols - 1; c++) for (const r of [1, 3]) {
    const x = rm.x0 + 3.3 + c * 7.0 + 3.5, z = z1 - r * pitchZ - pitchZ / 2 * 0;
    rm.b.add('props', at(paint(cyl(0.32, 0.32, H, 14), 0xf1efe8), x, rm.base + H / 2, z));
    rm.b.add('props', at(paint(cyl(0.34, 0.34, 1.2, 14), LIME, LIME_D), x, rm.base + 0.6, z));
    rm.b.add('props', at(paint(rbox(0.08, 0.5, 0.9, 0.02), 0x15171a), x, rm.base + 2.3, z - 0.32, Math.PI / 2));
    rm.b.add('screen', at(box(0.03, 0.44, 0.8), x, rm.base + 2.3, z - 0.37, Math.PI / 2));
    solid(rm, x, z, 0.7, 0.7, H);
  }
  // 배식대(북쪽 벽): 스테인리스 카운터 + 아크릴 가드 + 식판 쌓기
  const cz = rm.z0 + 1.2;
  blk(rm, 1.0, 0.95, rm.w - 8, rm.cx, 0, cz, 0xc9ced4, 0x9aa0a8); solid(rm, rm.cx, cz, 1.0, rm.w - 8, 1.0);
  rm.b.add('glass', at(box(0.02, 0.5, rm.w - 8), rm.cx + 0.4, rm.base + 1.2, cz));
  for (let k = 0; k < 6; k++) sq(rm, 0.3, 0.12, 0.4, rm.x0 + 5.5 + k * 3.8, 0.95, cz - 0.1, 0xb4b8bc);
  // 문 쪽 벽 급식표 · 시계
  P.place(rm.b, P.bulletin(2.2, 0.9, 11), rm.x0 + 0.04, rm.base + 1.7, rm.cz + 3, 0);
  P.place(rm.b, P.clock(12, 10), rm.x0 + 0.04, rm.base + 2.7, rm.cz - 3);
  lights(rm, 6, 4, H, 6);
}

function buildHall(rm: Rm): void {
  const H = CEIL_MEZZ.hall!;
  const STAGE = 0x1f8a78, STAGE_D = 0x14665a;
  // 무대(북쪽): 청록 바닥·앞판 + 옆 계단
  const sd = 5.6, sz = rm.z0 + sd / 2;
  blk(rm, rm.w, 1.1, sd, rm.cx, 0, sz, STAGE, STAGE_D);
  sq(rm, rm.w, 0.04, 0.3, rm.cx, 1.1, rm.z0 + sd - 0.15, 0x15171a);
  solid(rm, rm.cx, sz, rm.w, sd, 1.1);
  for (const e of [-1, 1]) for (let k = 0; k < 4; k++) blk(rm, 1.0, 0.27 * (k + 1), 0.4, rm.cx + e * (rm.w / 2 - 1.2), 0, rm.z0 + sd + 0.2 + (3 - k) * 0.4, STAGE_D, STAGE);
  // 붉은 커튼(뒤·양옆): 주름 = 폭이 다른 세로 판 교대
  const n = Math.floor(rm.w / 0.5);
  for (let k = 0; k < n; k++) rm.b.add('props', at(paint(box(0.42, H - 1.3, 0.16), k % 2 ? 0xa82a2a : 0x8a1f1f, 0x4a0f0f), rm.x0 + 0.3 + k * 0.5, rm.base + 1.1 + (H - 1.3) / 2, rm.z0 + 0.14));
  for (const e of [-1, 1]) for (let k = 0; k < 8; k++) rm.b.add('props', at(paint(box(0.16, H - 1.6, 0.42), k % 2 ? 0xa82a2a : 0x8a1f1f, 0x4a0f0f), e < 0 ? rm.x0 + 0.14 : rm.x1 - 0.14, rm.base + 1.1 + (H - 1.6) / 2, rm.z0 + 0.4 + k * 0.5));
  // 대형 스크린(희미한 대기 화면)
  rm.b.add('props', at(paint(rbox(10.2, 5.0, 0.08, 0.02), 0x15171a), rm.cx, rm.base + 4.6, rm.z0 + 0.55));
  glowPlane(rm, 9.8, 4.6, new THREE.Vector3(rm.cx, rm.base + 4.6, rm.z0 + 0.6), 0, 0x4a68a0, 0.45);
  // 회색 접이식 의자: 좌우 두 블록 × 12줄
  const chair = (): P.Part[] => [
    at0(pp(rbox(0.44, 0.04, 0.42, 0.01), 0x8a9098), 0, 0.46, 0), at0(pp(rbox(0.04, 0.4, 0.42, 0.01), 0x8a9098, 0x70767e), 0.2, 0.7, 0),
    at0(pp(cyl(0.012, 0.012, 0.44, 5), 0x3a3f47), 0.17, 0.22, 0.17), at0(pp(cyl(0.012, 0.012, 0.44, 5), 0x3a3f47), 0.17, 0.22, -0.17),
    at0(pp(cyl(0.012, 0.012, 0.44, 5), 0x3a3f47), -0.17, 0.22, 0.17), at0(pp(cyl(0.012, 0.012, 0.44, 5), 0x3a3f47), -0.17, 0.22, -0.17),
  ];
  const cx: Xf[] = [];
  const perRow = 17, pitchX = 0.5, rowsN = 11, pitchZ = 0.9, zA = rm.z0 + sd + 2.0;
  for (const side of [-1, 1]) {
    const xs = rm.cx + side * (2.6 + (perRow * pitchX) / 2);
    for (let r = 0; r < rowsN; r++) for (let k = 0; k < perRow; k++) cx.push({ x: xs - (perRow * pitchX) / 2 + (k + 0.5) * pitchX, y: rm.base, z: zA + r * pitchZ, ry: -Math.PI / 2 });
    solid(rm, xs, zA + ((rowsN - 1) * pitchZ) / 2, perRow * pitchX, rowsN * pitchZ, 0.9);
  }
  inst(rm, chair(), cx);
  // 아래쪽 벽 나무 패널 + 스피커 + 비상 유도등 · 무대 조명
  band(rm, 1.2, 0xb98a5e, 'wainscot');
  for (const e of [-1, 1]) rm.b.add('props', at(paint(rbox(0.5, 0.8, 0.4, 0.04), 0x15171a), rm.cx + e * 9, rm.base + 5.2, rm.z0 + 0.8));
  for (let k = 0; k < 5; k++) rm.b.add('props', at(paint(cyl(0.12, 0.16, 0.25, 8), 0x2a2e35), rm.x0 + 4 + k * 5.6, rm.base + H - 0.5, rm.z0 + 3.2));
  lights(rm, 6, 5, H, 6);
}

/** 반층 방 하나(바닥·천장·가구·조명). 문짝 자리와 문틀도 여기서 등록한다 */
export function buildMezzRoom(ctx: FloorCtx, r: RoomLayout): MezzBuild {
  const group = new THREE.Group(); group.name = `mezz-${r.id}`;
  const mb = new Batch();
  const pseudo = { innerGroup: group } as unknown as Chunk;
  const rm = makeRm(ctx, pseudo, r, mb);
  const H = CEIL_MEZZ[r.type] ?? 3.3, base = rm.base;
  // 바닥·천장
  mb.add(r.type === 'hall' ? 'floorWood' : 'floorCorr', at(box(r.rect.x1 - r.rect.x0, 0.2, r.rect.z1 - r.rect.z0), (r.rect.x0 + r.rect.x1) / 2, base - 0.1, (r.rect.z0 + r.rect.z1) / 2));
  mb.add('ceiling', at(box(r.rect.x1 - r.rect.x0, 0.12, r.rect.z1 - r.rect.z0), (r.rect.x0 + r.rect.x1) / 2, base + H + 0.06, (r.rect.z0 + r.rect.z1) / 2));
  if (r.type === 'cafeteria') buildCafeteria(rm); else if (r.type === 'hall') buildHall(rm);
  // 문틀(계단실 뒷벽 z1 의 문 구멍)과 문짝
  const dz = r.rect.z1;
  r.doors.forEach((d, i) => {
    mb.add('props', at(paint(rbox(1.12, 0.08, T + 0.04, 0.01), 0xd9d4c8), d.pos.x, base + DOOR_H + 0.04, dz));
    for (const e of [-1, 1]) mb.add('props', at(paint(rbox(0.06, DOOR_H, T + 0.04, 0.01), 0xd9d4c8), d.pos.x + e * 0.53, base + DOOR_H / 2, dz));
    ctx.doorLeaves.push({ id: `${r.id}-door${i + 1}`, x: d.pos.x, z: dz - (T / 2 + 0.03), slide: (i % 2 === 0 ? -1 : 1) * 0.92, y: base });
  });
  const mats = ctx.M as unknown as Record<string, THREE.Material>;
  const built = mb.build(mats, { cast: ['ceiling', 'props', 'metal'] });
  group.add(built);
  group.visible = false;
  return { room: r, group };
}

/** 본관 북쪽 별도 건물 껍데기(동·서·북 면 + 지붕 + 층별 가로 창띠). 남쪽 면은 층마다 다르게 가려지므로 floor.ts 가 한다. 복도 북쪽 창으로 보이는 큰 흰 벽 */
export function mezzFootprint(layout: Layout): { x0: number; x1: number; z0: number; z1: number; roofY: number; levels: { y: number; type: string }[] } | null {
  const rooms: { r: RoomLayout; y: number }[] = [];
  for (const f of layout.floors) for (const r of f.rooms) if (r.dy !== undefined) rooms.push({ r, y: f.y + r.dy });
  if (!rooms.length) return null;
  const x0 = Math.min(...rooms.map((q) => q.r.rect.x0)), x1 = Math.max(...rooms.map((q) => q.r.rect.x1));
  const z0 = Math.min(...rooms.map((q) => q.r.rect.z0)), z1 = Math.max(...rooms.map((q) => q.r.rect.z1));
  const roofY = Math.max(...rooms.map((q) => q.y + (CEIL_MEZZ[q.r.type] ?? 3.3))) + 0.35;
  return { x0, x1, z0, z1, roofY, levels: rooms.map((q) => ({ y: q.y, type: q.r.type })).sort((a, b) => a.y - b.y) };
}

export function buildMezzShell(layout: Layout, art: Art): THREE.Group | null {
  const fp = mezzFootprint(layout);
  if (!fp) return null;
  const b = new Batch();
  const { x0, x1, z0, z1, roofY } = fp;
  const e = 0.14;                                       // 안쪽 방 벽 바깥으로 살짝 띄운다(겹침 방지)
  const wall = (w: number, d: number, x: number, z: number) => b.add('wall', at(box(w, roofY + 0.2, d), x, (roofY - 0.2) / 2, z));
  wall(x1 - x0 + 2 * e, 0.06, (x0 + x1) / 2, z0 - e); wall(0.06, z1 - z0, x0 - e, (z0 + z1) / 2); wall(0.06, z1 - z0, x1 + e, (z0 + z1) / 2);
  b.add('ceiling', at(box(x1 - x0 + 0.8, 0.4, z1 - z0 + 0.8), (x0 + x1) / 2, roofY + 0.1, (z0 + z1) / 2));
  // 층별 가로 창띠(북·동·서 면): 어두운 유리
  for (const lv of fp.levels) {
    const wy = lv.type === 'hall' ? lv.y + 3.4 : lv.y + 2.2, wh = lv.type === 'hall' ? 2.2 : 0.7;
    for (let x = x0 + 2; x < x1 - 2; x += 5) b.add('screen', at(box(3.6, wh, 0.05), x + 1.8, wy, z0 - e - 0.04));
    for (let z = z0 + 2; z < z1 - 2; z += 5) for (const sx of [x0 - e - 0.04, x1 + e + 0.04]) b.add('screen', at(box(0.05, wh, 3.6), sx, wy, z + 1.8));
  }
  const g = b.build(art.materials as unknown as Record<string, THREE.Material>, { cast: [] });
  g.name = 'mezz-shell';
  for (const c of g.children) c.frustumCulled = false;
  return g;
}

/** 이 층의 남쪽 면(복도 북쪽 창에서 보이는 면): 북쪽 방·계단실이 붙은 구간을 뺀 나머지를 땅에서 지붕까지 덮고 층별 창띠를 단다 */
export function mezzSouthFace(ctx: FloorCtx, fp: NonNullable<ReturnType<typeof mezzFootprint>>, taken: [number, number][], batch: Batch): void {
  const z = fp.z1 + 0.14;
  let cur = fp.x0;
  const spans: [number, number][] = [];
  for (const [a, c] of [...taken].sort((p, q) => p[0] - q[0])) {
    if (c <= cur || a >= fp.x1) continue;
    if (a > cur) spans.push([cur, Math.min(a, fp.x1)]);
    cur = Math.max(cur, c);
  }
  if (cur < fp.x1) spans.push([cur, fp.x1]);
  for (const [a, c] of spans) {
    if (c - a < 0.3) continue;
    batch.add('wall', at(box(c - a, fp.roofY + 0.2, 0.06), (a + c) / 2, (fp.roofY - 0.2) / 2, z));
    for (const lv of fp.levels) {
      const wy = lv.type === 'hall' ? lv.y + 3.4 : lv.y + 2.2, wh = lv.type === 'hall' ? 2.2 : 0.7;
      for (let x = Math.ceil((a + 0.4) / 5) * 5 + 0.0; x + 3.6 <= c - 0.4; x += 5) batch.add('screen', at(box(3.6, wh, 0.05), x + 1.8, wy, z + 0.04));
    }
  }
  void ctx;
}
