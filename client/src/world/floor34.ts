// 3·4층 복도의 실제 모습(T5-36, SPACES '3·4층 복도·4층 음악실 입구' — 선생님 사진 6장을 글로 옮긴 것). 방 배치는 그대로, 생김새만.
// 방 쪽 벽: 흰 벽 + 문 사이 기둥 아래 그 층 색 사선 칠 + 같은 색 걸레받이(floor.ts 가 floor2f 와 같은 흰 벽 가지를 쓴다) · 천장 전선 트레이·배관 ·
// 창 밑 살림(태블릿 충전함·분리수거함·우산꽂이·신발장·서서 쓰는 책상·공기청정기·청소기) · 4층: 여자 화장실 앞(소화전함·분전함·정수기) ·
// 음악실 입구 전실(돌기 고무 타일 + 파란 띠, 스테인리스 유리 양문, '쉿! 조용히', 계단 접이식 유리문).
// 밤 조명은 바꾸지 않는다: 새 점광·발광 없음. 성능: 각진 상자 + 이미 있는 재질 키로 청크 묶음에 합친다. 새 그리기 = 종이·글자 한 장(층당 메시 1).
import * as THREE from 'three';
import type { RoomLayout } from '@sehwa/shared/types';
import { box, paint, at, textTexture } from '../art/geo';
import * as P from '../art/props';
import type { FloorCtx } from './ctx';
import { T, CEIL_CORR, DOOR_H } from './dims';
import { waterPurifier } from './kit';
import { rng, hashStr, mergeAll } from './util';
import { themeOf } from './floorTheme';

export const is34F = (ctx: FloorCtx): boolean => ctx.floor.id === '3F' || ctx.floor.id === '4F';

const FACE_S = 1.5 - T / 2;     // 남쪽 줄(방) 벽의 복도 쪽 면
const FACE_N = -1.5 + T / 2;    // 북쪽 벽의 복도 쪽 면
const STEEL = 0xb9bec6, STEEL_D = 0x8f959e;

export interface Corr34Info { southRooms: RoomLayout[]; northRooms: RoomLayout[]; ext: number }

/** 음악실 입구 전실 치수(4층, 복도 서쪽, T5-52): 레이아웃에서 뽑는다. 음악실(서쪽 끝 방) 동쪽 벽 + PASSAGE_M 이 유리 양문 틀의 x,
 *  전실 동쪽 끝 x = 서쪽 끝 교실(2-12)의 동쪽 벽. 문 틀 서쪽 = 짧은 통로(음악실 문), 계단·2-12반 문 앞이 전실이다. 위치는 data/building.json(endW) 한 곳 */
const PASSAGE_M = 3.4;
function vestOf(ctx: FloorCtx): { frameX: number; x1: number } {
  const music = ctx.floor.rooms.find((r) => r.deadEnd), first = ctx.floor.rooms.filter((r) => !r.deadEnd && !r.annex && r.rect.z0 > 0).sort((a, b) => a.rect.x0 - b.rect.x0)[0];
  const a = music?.rect.x1 ?? 8;
  return { frameX: a + PASSAGE_M, x1: first?.rect.x1 ?? a + 10.3 };
}

/** 3·4층 복도 살림. 사진 속 사물을 층마다 같은 규칙으로(문 사이마다 하나씩 달리 놓음) */
export function dressCorridor34(ctx: FloorCtx, info: Corr34Info): void {
  const { FY, Y } = ctx;
  const th = themeOf(ctx.floor.id), VEST = vestOf(ctx);
  const rnd = rng(hashStr(`${ctx.floor.id}-corridor`));
  const solid = (x: number, z: number, w: number, d: number, h: number) => ctx.boxes.push(new THREE.Box3(new THREE.Vector3(x - w / 2, FY, z - d / 2), new THREE.Vector3(x + w / 2, FY + h, z + d / 2)));
  const blob = (x: number, z: number, sx: number, sz: number) => ctx.blobs.push({ x, z, sx, sz });
  const doorNear = (x: number, wallZ: number, r = 0.85) => ctx.floor.rooms.some((q) => q.doors.some((d) => Math.abs(d.pos.z - wallZ) < 0.01 && Math.abs(d.pos.x - x) < r));
  const stairNear = (x: number, r = 2.2) => ctx.floor.stairs.some((s) => x > s.x0 - r && x < s.x1 + r);
  const bx = (b: ReturnType<typeof ctx.chunkAt>['batch'], w: number, h: number, d: number, c: number, x: number, y: number, z: number, bottom?: number) => b.add('props', paint(at(box(w, h, d), x, y, z), c, bottom));

  // (1) 문 사이 흰 기둥(방 경계) + 아래 1.1m 연한 바탕에 그 층 색 큰 삼각 사선 + 걸레받이 + 기둥 위 방송 스피커
  const pillarXs = info.southRooms.slice(1).map((r) => r.rect.x0).filter((x) => !doorNear(x, 1.5, 0.85) && !(ctx.floor.id === '4F' && x > VEST.frameX - 1 && x < VEST.x1));
  for (const x of pillarXs) {
    const b = ctx.chunkAt(x).batch, zf = FACE_S - 0.1;
    b.add('wall', at(box(0.5, CEIL_CORR - 1.1, 0.1), x, Y(1.1 + (CEIL_CORR - 1.1) / 2), FACE_S - 0.05));
    bx(b, 0.5, 1.1, 0.1, th.pale, x, Y(0.55), FACE_S - 0.05);
    solid(x, FACE_S - 0.05, 0.5, 0.1, CEIL_CORR);
    for (const s of [-1, 1]) bx(b, 0.004, 0.12, 0.1, th.base, x + s * 0.252, Y(0.06), FACE_S - 0.05);
    bx(b, 0.5, 0.12, 0.004, th.base, x, Y(0.06), zf - 0.003);
    const hTop = 0.55 + rnd() * 0.5, left = rnd() < 0.5, sh = new THREE.Shape();
    if (left) { sh.moveTo(-0.25, 0.12); sh.lineTo(0.25, 0.12); sh.lineTo(0.25, 0.12 + hTop * 0.35); sh.lineTo(-0.25, 0.12 + hTop); }
    else { sh.moveTo(-0.25, 0.12); sh.lineTo(0.25, 0.12); sh.lineTo(0.25, 0.12 + hTop); sh.lineTo(-0.25, 0.12 + hTop * 0.3); }
    b.add('props', paint(new THREE.ShapeGeometry(sh).rotateY(Math.PI).translate(x, FY, zf - 0.004), th.strong));
    bx(b, 0.26, 0.32, 0.16, 0xd8ccb4, x, Y(2.28), zf - 0.08, 0xbdb196);
    bx(b, 0.2, 0.22, 0.004, 0x9c9280, x, Y(2.28), zf - 0.162);
  }

  // (2) 천장: 방 쪽을 따라 금속 사다리형 전선 트레이 + 회색 배관, 복도 쪽으로 굵은 흰 보온 배관 한 줄
  for (const c of ctx.chunks) {
    const len = c.x1 - c.x0, cx = (c.x0 + c.x1) / 2, b = c.batch, yT = Y(CEIL_CORR - 0.2);
    for (const dz of [-0.15, 0.15]) bx(b, len, 0.035, 0.022, STEEL_D, cx, yT, 1.0 + dz);
    for (let x = c.x0 + 0.4; x < c.x1 - 0.2; x += 0.9) bx(b, 0.02, 0.02, 0.3, STEEL_D, x, yT, 1.0);
    b.add('metal', at(new THREE.CylinderGeometry(0.035, 0.035, len, 8).rotateZ(Math.PI / 2), cx, Y(CEIL_CORR - 0.1), 1.3));
    b.add('props', paint(at(new THREE.CylinderGeometry(0.07, 0.07, len, 10).rotateZ(Math.PI / 2), cx, Y(CEIL_CORR - 0.1), 0.62), 0xeeeee8, 0xd2d2cc));
  }

  // (3) 창 쪽(북쪽) 벽 아래 줄지어: 창 구간마다 하나(태블릿 충전함·분리수거함·우산꽂이·신발장·서서 쓰는 책상·공기청정기·청소기)
  const kinds = ['cart', 'bins', 'umbrella', 'shoe', 'stand', 'purifier', 'vac'] as const;
  ctx.northWin.forEach(([w0, w1], i) => {
    const w = w1 - w0, kind = kinds[(i + Math.floor(rnd() * 3)) % kinds.length]!;
    const need = kind === 'bins' ? 2.2 : 1.1;
    if (w < need + 0.4) return;
    if (stairNear((w0 + w1) / 2, 1.2)) return;
    const x = w0 + w * (0.3 + rnd() * 0.4), b = ctx.chunkAt(x).batch, z0 = FACE_N;
    switch (kind) {
      case 'cart': {   // 흰 태블릿 충전 보관함(바퀴)
        bx(b, 0.9, 0.82, 0.5, 0xf0f0ec, x, Y(0.5), z0 + 0.27, 0xd6d8d6);
        bx(b, 0.92, 0.04, 0.52, 0xc4c8cc, x, Y(0.93), z0 + 0.27);
        bx(b, 0.5, 0.012, 0.004, 0x5a7a9a, x, Y(0.72), z0 + 0.525);
        for (const sx of [-0.38, 0.38]) for (const sz of [0.08, 0.46]) bx(b, 0.05, 0.08, 0.05, 0x24272c, x + sx, Y(0.05), z0 + sz);
        solid(x, z0 + 0.27, 0.92, 0.52, 0.95); blob(x, z0 + 0.27, 1.1, 0.7);
        break;
      }
      case 'bins': {   // 4칸 원목 분리수거함(칸마다 색 이름표)
        const lab = [0x2f9e5a, 0x2f6fb8, 0xe6b422, 0xc8453a];
        bx(b, 2.0, 0.08, 0.48, 0xb08458, x, Y(0.04), z0 + 0.26);
        for (let k = 0; k < 4; k++) {
          const cx = x - 0.75 + k * 0.5;
          bx(b, 0.46, 0.7, 0.44, 0xc79a68, cx, Y(0.43), z0 + 0.26, 0x9a7048);
          bx(b, 0.34, 0.07, 0.004, lab[k]!, cx, Y(0.7), z0 + 0.485);
        }
        solid(x, z0 + 0.26, 2.0, 0.5, 0.8); blob(x, z0 + 0.26, 2.2, 0.7);
        break;
      }
      case 'umbrella': {   // 우산꽂이 걸이: 벽에 막대 + 우산들
        bx(b, 0.9, 0.03, 0.03, 0x8a9098, x, Y(0.95), z0 + 0.03);
        for (let k = 0; k < 5; k++) {
          const ux = x - 0.36 + k * 0.18, col = [0x2d3a5a, 0x1c1e22, 0x7a2f3a, 0x2f5a4a, 0x3a3e46][k]!;
          b.add('props', paint(at(new THREE.CylinderGeometry(0.035, 0.03, 0.78, 6), ux, Y(0.52), z0 + 0.07), col));
          bx(b, 0.02, 0.1, 0.04, 0x5a4a3a, ux, Y(0.9), z0 + 0.05);
        }
        break;
      }
      case 'shoe': {   // 신발장: 3단 신발 칸
        bx(b, 0.9, 0.78, 0.34, 0xe0d8c8, x, Y(0.41), z0 + 0.19, 0xc4baa6);
        for (let k = 0; k < 3; k++) bx(b, 0.84, 0.012, 0.3, 0x9a8f7a, x, Y(0.17 + k * 0.24), z0 + 0.2);
        for (let k = 0; k < 3; k++) bx(b, 0.2, 0.08, 0.12, k % 2 ? 0x2f3a5a : 0xe8e4dc, x - 0.25 + k * 0.25, Y(0.22 + (k % 3) * 0.24), z0 + 0.2);
        solid(x, z0 + 0.19, 0.92, 0.36, 0.8); blob(x, z0 + 0.19, 1.1, 0.6);
        break;
      }
      case 'stand': {   // 서서 쓰는 책상(흰 상판, 연두 다리)
        bx(b, 0.9, 0.04, 0.45, 0xf4f4ef, x, Y(1.0), z0 + 0.25);
        for (const sx of [-0.4, 0.4]) for (const sz of [0.06, 0.44]) bx(b, 0.04, 0.98, 0.04, 0x9cc45a, x + sx, Y(0.49), z0 + sz);
        bx(b, 0.8, 0.03, 0.3, 0xc8d6a8, x, Y(0.45), z0 + 0.25);
        solid(x, z0 + 0.25, 0.92, 0.47, 1.0); blob(x, z0 + 0.25, 1.1, 0.65);
        break;
      }
      case 'purifier': {   // 회색 공기청정기 상자
        bx(b, 0.42, 0.88, 0.3, 0xb8bcc2, x, Y(0.46), z0 + 0.17, 0x9aa0a8);
        bx(b, 0.34, 0.2, 0.004, 0x4a5058, x, Y(0.72), z0 + 0.322);
        b.add('props', paint(at(new THREE.CylinderGeometry(0.02, 0.02, 0.004, 8).rotateX(Math.PI / 2), x + 0.12, Y(0.5), z0 + 0.322), 0x6a9a6a));
        solid(x, z0 + 0.17, 0.44, 0.32, 0.9); blob(x, z0 + 0.17, 0.6, 0.5);
        break;
      }
      case 'vac': {   // 청소기(세워 둔 몸통 + 호스)
        b.add('props', paint(at(new THREE.CylinderGeometry(0.13, 0.15, 0.4, 10), x, Y(0.22), z0 + 0.2), 0x5a8ac8, 0x3a6aa8));
        bx(b, 0.04, 0.9, 0.04, 0x8a9098, x + 0.05, Y(0.62), z0 + 0.1);
        bx(b, 0.12, 0.04, 0.3, 0x2a2d33, x + 0.05, Y(0.04), z0 + 0.24);
        solid(x, z0 + 0.2, 0.34, 0.34, 0.5);
        break;
      }
    }
  });

  // (4) 방 쪽 문 옆: 서서 쓰는 책상(교실 문 사이 벽, 두 문 사이 가운데) — 반 몇 곳만
  for (const r of info.southRooms) {
    if (r.type !== 'classroom' || rnd() < 0.55) continue;
    const x = (r.rect.x0 + r.rect.x1) / 2;
    if (doorNear(x, 1.5, 1.4) || (ctx.floor.id === '4F' && x < VEST.x1)) continue;
    const b = ctx.chunkAt(x).batch, z = FACE_S - 0.28;
    bx(b, 0.9, 0.04, 0.4, 0xf4f4ef, x, Y(1.0), z);
    for (const sx of [-0.4, 0.4]) for (const sz of [-0.15, 0.15]) bx(b, 0.04, 0.98, 0.04, 0x9cc45a, x + sx, Y(0.49), z + sz);
    solid(x, z, 0.92, 0.42, 1.0); blob(x, z, 1.1, 0.6);
  }

  if (ctx.floor.id === '4F') dress4F(ctx, info, solid, blob, doorNear);
}

// ───────────── 4층 ─────────────
type Solid = (x: number, z: number, w: number, d: number, h: number) => void;
type Blob = (x: number, z: number, sx: number, sz: number) => void;

function dress4F(ctx: FloorCtx, info: Corr34Info, solid: Solid, blob: Blob, doorNear: (x: number, wallZ: number, r?: number) => boolean): void {
  const { FY, Y } = ctx, VEST = vestOf(ctx);
  const bxc = (x: number, w: number, h: number, d: number, c: number, px: number, py: number, pz: number, bottom?: number) => ctx.chunkAt(x).batch.add('props', paint(at(box(w, h, d), px, py, pz), c, bottom));
  const papers: THREE.BufferGeometry[] = [];

  // (a) 여자 화장실 앞: 검은 사각 + 노란 테두리 여자 표지('W'), 분전함, 크림 소화전함(빨간 비상벨), 대피도·금연 종이, 흰 정수기(위에 분무기)
  const wc = info.northRooms.find((r) => r.type === 'wc' && r.id === '4f-wc2') ?? info.northRooms.find((r) => r.type === 'wc');
  if (wc) {
    const dx = wc.doors[0]!.pos.x, y = Y(DOOR_H + 0.3), z = FACE_N + 0.012;
    bxc(dx, 0.3, 0.3, 0.012, 0xf2c94c, dx, y, z);
    bxc(dx, 0.27, 0.27, 0.014, 0x16171a, dx, y, z + 0.002);
    papers.push(wLetter(dx, y, z + 0.011));
    const free = (x: number, hw: number) => !ctx.northWin.some(([a, c]) => x + hw > a - 0.1 && x - hw < c + 0.1) && !doorNear(x, -1.5, hw + 0.4) && !ctx.floor.stairs.some((s) => x + hw > s.x0 - 0.3 && x - hw < s.x1 + 0.3);
    const px = dx - 1.1;
    if (free(px, 0.25)) {   // 분전함 + 대피도·금연 종이
      bxc(px, 0.4, 0.6, 0.12, 0xb4b9bf, px, Y(1.5), FACE_N + 0.06, 0x9aa0a8);
      bxc(px, 0.3, 0.5, 0.004, 0x9aa0a8, px, Y(1.5), FACE_N + 0.122);
      bxc(px, 0.21, 0.29, 0.003, 0xf2efe6, px - 0.55, Y(1.5), FACE_N + 0.003);
      bxc(px, 0.15, 0.15, 0.003, 0xf2efe6, px - 0.55, Y(1.18), FACE_N + 0.003);
    }
    const hx = dx + 1.25;
    if (free(hx, 0.4)) {   // 소화전함(세로 '소화전'은 글자 없이 빨간 세로 띠, 빨간 비상벨)
      bxc(hx, 0.72, 1.15, 0.2, 0xe8e0c8, hx, Y(0.95), FACE_N + 0.1, 0xcfc6ae);
      bxc(hx, 0.02, 0.5, 0.004, 0xc4452f, hx - 0.22, Y(1.0), FACE_N + 0.202);
      ctx.chunkAt(hx).batch.add('props', paint(at(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 12).rotateX(Math.PI / 2), hx, Y(1.72), FACE_N + 0.03), 0xd0342a));
      bxc(hx, 0.1, 0.1, 0.04, 0xd0342a, hx + 0.2, Y(1.72), FACE_N + 0.02);
      solid(hx, FACE_N + 0.1, 0.72, 0.22, 1.5);
    }
    const wx = dx + 2.6;
    if (free(wx, 0.4)) {   // 흰 정수기 + 위 분무기 + 앞 회색 매트 타일
      P.place(ctx.chunkAt(wx).batch, waterPurifier(), wx, FY, FACE_N + 0.2, Math.PI / 2);
      bxc(wx, 0.07, 0.16, 0.07, 0x7ab0d4, wx, Y(1.08), FACE_N + 0.2);
      bxc(wx, 0.8, 0.008, 0.8, 0x8a8e94, wx, FY + 0.004, FACE_N + 0.55);
      solid(wx, FACE_N + 0.2, 0.34, 0.36, 1.0); blob(wx, FACE_N + 0.2, 0.6, 0.55);
    }
  }

  // (b) 음악실 입구 전실(복도 서쪽): 돌기 고무 타일 + 파란 테두리 띠, 스테인리스 유리 양문(열림), 위 유리 채광창, 파란 팻말, '쉿! 조용히'
  const xf = VEST.frameX, x1 = VEST.x1, b = ctx.chunkAt(xf).batch;
  {
    const bb = ctx.chunkAt((xf + x1) / 2).batch, cx = (xf + x1) / 2;
    bb.add('rubber', at(box(x1 - xf, 0.006, 3), cx, FY + 0.003, 0));
    for (const x of [xf + 0.05, x1 - 0.05]) bb.add('props', paint(at(box(0.1, 0.008, 3), x, FY + 0.004, 0), 0x2a4f9e));
    for (const z of [-1.45, 1.45]) bb.add('props', paint(at(box(x1 - xf, 0.008, 0.1), cx, FY + 0.004, z), 0x2a4f9e));
  }
  {
    // 틀: 위 가로 틀 + 문턱 + 벽 쪽 세로 틀 둘 + 양문이 달리는 세로 기둥 둘(z ±1.0)
    const topY = 2.15;
    bxc(xf, 0.08, 0.1, 3.0, STEEL, xf, Y(topY + 0.05), 0, STEEL_D);
    bxc(xf, 0.1, 0.012, 3.0, STEEL_D, xf, FY + 0.006, 0);
    for (const z of [-1.5 + 0.04, 1.5 - 0.04, -1.0, 1.0]) bxc(xf, 0.08, topY, 0.08, STEEL, xf, Y(topY / 2), z, STEEL_D);
    // 위 유리 채광창(전체 폭)
    b.add('glass', at(box(0.03, CEIL_CORR - topY - 0.1, 2.9), xf, Y(topY + 0.1 + (CEIL_CORR - topY - 0.1) / 2), 0));
    // 양옆 고정 유리(젖빛 아래 + 투명 위) + 건반 무늬 띠
    for (const s of [-1, 1]) {
      const zc = s * 1.25;
      b.add('frost', at(box(0.03, 0.8, 0.4), xf, Y(0.4 + 0.05), zc));
      b.add('glass', at(box(0.03, topY - 0.85, 0.4), xf, Y(0.85 + (topY - 0.85) / 2), zc));
      for (let k = 0; k < 8; k++) bxc(xf, 0.012, 0.16, 0.026, k % 2 ? 0x2a2d33 : 0xf4f4f0, xf + 0.02, Y(0.7), zc - 0.17 + k * 0.05);
    }
    // 양문 두 짝: 가운데에서 갈라져 기둥(z ±1.0)에 경첩, 서쪽(−x)으로 활짝 열려 통로 양 옆에 벽처럼 선다. 스테인리스 틀 + 아래 젖빛 + 위 투명 + 가운데 맞닿는 긴 손잡이
    for (const s of [-1, 1]) {
      const lx = xf - 0.5, lz = s * 0.98, w = 0.96;
      bxc(xf, w, 0.06, 0.04, STEEL, lx, Y(0.03), lz); bxc(xf, w, 0.06, 0.04, STEEL, lx, Y(2.07), lz);
      for (const dx of [-w / 2, w / 2]) bxc(xf, 0.06, 2.1, 0.04, STEEL, lx + dx, Y(1.05), lz, STEEL_D);
      b.add('frost', at(box(w - 0.08, 1.0, 0.012), lx, Y(0.6), lz));
      b.add('glass', at(box(w - 0.08, 0.95, 0.01), lx, Y(1.6), lz));
      bxc(xf, 0.03, 0.7, 0.03, 0x8a9098, lx - w / 2 + 0.01, Y(1.05), lz - s * 0.04);
      for (let k = 0; k < 6; k++) bxc(xf, 0.02, 0.14, 0.012, k % 2 ? 0x2a2d33 : 0xf4f4f0, lx - 0.3 + k * 0.1, Y(0.5), lz + s * 0.008);
      solid(lx, lz, w, 0.08, 2.1);
    }
    solid(xf, -1.25, 0.1, 0.5, 2.15); solid(xf, 1.25, 0.1, 0.5, 2.15);
    // 파란 팻말 '음악실'(문 오른쪽 = 북쪽, 위) · 젖빛 문 앞 '쉿! 조용히' 종이 두 장
    const plaque = textTexture([{ text: '음악실', x: 128, y: 48, size: 52, color: '#f2f4f8' }], 256, 96, '#27478f');
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.19), new THREE.MeshStandardMaterial({ map: plaque, roughness: 0.8 }));
    pm.rotation.y = Math.PI / 2; pm.position.set(xf + 0.045, Y(2.38), -0.62); pm.name = '4f-music-plaque'; ctx.group.add(pm);
    for (const zc of [1.15, 1.37]) papers.push(hushPaper(xf + 0.018, Y(1.4), zc));
  }

  // (c) 전실 오른쪽 계단 입구: 검은 틀 접이식 유리문(양쪽에 접어 둠) + 위 초록 비상구 등(floor.ts 가 이미 단다) + '여기부터 줄을 서주세요' 종이
  const st = ctx.floor.stairs.find((s) => s.x0 > xf && s.x0 < x1);
  if (st) {
    const cx = (st.x0 + st.x1) / 2, z = FACE_N, bs = ctx.chunkAt(cx).batch, BK = 0x1c1e22;
    for (const s of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        const px = cx + s * (1.06 + k * 0.12), dz = (k % 2 ? 1 : -1) * 0.025;
        const pz = z + 0.05 + dz;
        for (const e of [-0.05, 0.05]) bs.add('props', paint(at(box(0.022, 2.0, 0.035), px + e, Y(1.05), pz), BK));
        for (const yy of [0.08, 1.98]) bs.add('props', paint(at(box(0.12, 0.06, 0.035), px, Y(yy), pz), BK));
        bs.add('glass', at(box(0.08, 1.86, 0.01), px, Y(1.03), pz));
      }
    }
    bs.add('props', paint(at(box(2.16, 0.07, 0.07), cx, Y(2.12), z + 0.05), BK));
    papers.push(arrowPaper(cx + 1.95, Y(1.5), z + 0.004));
  }

  const g = mergeAll(papers);
  if (g) {
    const mesh = new THREE.Mesh(g, paperMaterial());
    mesh.name = '4f-music-papers'; mesh.renderOrder = 3; ctx.group.add(mesh);
  }
}

// ───────────── 종이·글자(한 장 아틀라스 + 재질 하나) ─────────────
// 캔버스 256×128: x 0..85 'W'(검은 바탕) · 86..171 '쉿! 조용히' · 172..255 '여기부터 줄을 서주세요 →'
let paperMat: THREE.MeshStandardMaterial | null = null;
function paperMaterial(): THREE.MeshStandardMaterial {
  if (paperMat) return paperMat;
  let map: THREE.CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
    const g = cv.getContext('2d') as CanvasRenderingContext2D;
    const sans = "'Sehwa Sans', 'Pretendard', 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif";
    g.fillStyle = '#16171a'; g.fillRect(0, 0, 86, 128);
    g.fillStyle = '#f4f4f0'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 96px ${sans}`; g.fillText('W', 43, 68);
    g.fillStyle = '#f6f4ee'; g.fillRect(88, 2, 82, 124);
    g.fillStyle = '#1e1f22'; g.font = `800 28px ${sans}`; g.fillText('쉿!', 129, 36); g.font = `800 20px ${sans}`; g.fillText('조용히', 129, 72);
    g.fillStyle = '#c4452f'; g.fillRect(104, 92, 50, 5);
    g.fillStyle = '#f6f4ee'; g.fillRect(174, 2, 80, 124);
    g.fillStyle = '#1e1f22'; g.font = `800 15px ${sans}`; g.fillText('여기부터', 214, 26); g.fillText('줄을 서주세요', 214, 48);
    g.fillStyle = '#2a2d33'; g.fillRect(190, 80, 40, 6); g.beginPath(); g.moveTo(230, 68); g.lineTo(246, 83); g.lineTo(230, 98); g.fill();
    map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    if (fonts) void fonts.load("800 28px 'Sehwa Sans'", '쉿조용히여기부터줄을서주세요W').then(() => { map!.needsUpdate = true; }, () => undefined);
  }
  paperMat = new THREE.MeshStandardMaterial({ map, roughness: 0.92, color: 0xe4e1d8 });
  return paperMat;
}
/** 아틀라스 칸(u0..u1)을 붙인 평면. 앞면이 +x(동쪽 = 전실)를 본다 */
function quadX(w: number, h: number, u0: number, u1: number, x: number, y: number, z: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h), uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), uv.getY(i));
  return g.rotateY(Math.PI / 2).translate(x, y, z);
}
function wLetter(x: number, y: number, z: number): THREE.BufferGeometry {   // 화장실 위 여자 표지의 'W'(앞 = 남쪽 +z, 복도)
  const g = new THREE.PlaneGeometry(0.22, 0.22), uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (86 / 256) * uv.getX(i), uv.getY(i));
  return g.translate(x, y, z + 0.004);
}
function hushPaper(x: number, y: number, z: number): THREE.BufferGeometry { return quadX(0.2, 0.28, 86 / 256, 172 / 256, x + 0.014, y, z); }
function arrowPaper(x: number, y: number, z: number): THREE.BufferGeometry {   // 계단 입구 옆 벽(복도 쪽 = +z)
  const g = new THREE.PlaneGeometry(0.3, 0.2), uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (172 + 84 * uv.getX(i)) / 256, uv.getY(i));
  return g.translate(x, y, z);
}
