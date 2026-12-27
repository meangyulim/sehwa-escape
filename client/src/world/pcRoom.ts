// 교육정보실(2f-info): 기사님이 학교 컴퓨터를 관리하는 작은 방(12/27 선생님: "문이 하나고 사실상 컴퓨터 관리하는 공간이야").
// 동쪽 벽 = 수리 작업대, 서쪽 벽 = 부품 선반, 창 앞 = 기사님 책상(화면이 문 쪽으로 보인다), 복도 창 아래 = 충전함. 가운데는 비운다.
import * as THREE from 'three';
import { at, cyl, rbox } from '../art/geo';
import * as P from '../art/props';
import { CEIL_CLASS } from './dims';
import { blob, face, lights, solid, type Rm } from './furn';
import { boxStack, chargeCart, coatStand, serverRack, steelShelf } from './kit';
import * as K from './lifeKit';
import { chairCoat, deskKit, deskUnit, flatCart, monitorOn, officeChair, openCarton } from './officeKit';
import { Wall } from './posters';
import { barStool, bx, bxr, cableCoil, cy, pp, rod, tumbler } from './roomKit';

const PC = 0x2a2e35, PCD = 0x1a1d22, SIL = 0xb4bac0, WOOD = 0xc49a68, WOODD = 0x9a7446;

/** 컴퓨터 본체(원점 = 바닥 가운데, 앞 = -x). open = 옆판(+z 쪽)을 떼어 속이 보인다 */
export function pcTower(open = false, c = PC): P.Part[] {
  const L = 0.42, H = 0.4, W = 0.19, p: P.Part[] = [];
  if (open) {
    p.push(bx(L, H, 0.012, c, 0, H / 2, -W / 2), bx(L, 0.012, W, c, 0, 0.006, 0), bx(L, 0.012, W, c, 0, H - 0.006, 0), bx(0.012, H, W, c, L / 2, H / 2, 0),
      bx(0.29, 0.3, 0.006, 0x2f7a52, 0.03, 0.225, -W / 2 + 0.012),
      pp(at(cyl(0.046, 0.046, 0.034, 18).rotateX(Math.PI / 2), 0.04, 0.28, -W / 2 + 0.034), 0x8f979f, 0x5f666e), bx(0.13, 0.09, 0.14, SIL, 0.13, 0.06, 0), bx(0.2, 0.03, 0.09, 0x3a4048, 0.03, 0.17, -W / 2 + 0.06),
      ...[0, 1].map((k) => bx(0.014, 0.12, 0.03, k ? 0x3f6fb0 : 0x24272d, 0.115 + k * 0.024, 0.28, -W / 2 + 0.03)), ...[0xd9b45a, 0xc8503f, 0x24272d].map((q, k) => rod([0.08, 0.1, 0.01 + k * 0.012], [-0.08, 0.3 - k * 0.04, -0.03], 0.0045, q, 5)));
  } else p.push(pp(at(rbox(L, H, W, 0.008), 0, H / 2, 0), c, PCD));
  p.push(bx(0.014, H, W, 0x15171b, -L / 2 - 0.004, H / 2, 0), bx(0.004, 0.03, 0.13, 0x3a3f47, -L / 2 - 0.012, H - 0.05, 0), bx(0.004, 0.018, 0.018, SIL, -L / 2 - 0.012, H - 0.12, 0.05), bx(0.004, 0.11, 0.11, 0x24282e, -L / 2 - 0.012, 0.12, 0));
  return p;
}
/** 꺼진 모니터(앞 = -x) */
export const spareMonitor = (w = 0.52, h = 0.32): P.Part[] => [pp(at(rbox(0.03, h, w, 0.008), 0, 0.1 + h / 2, 0), 0x202329, 0x15171b), bx(0.003, h - 0.03, w - 0.03, 0x0d0f12, -0.0165, 0.105 + h / 2, 0), bx(0.03, 0.12, 0.05, 0x2a2e35, 0.022, 0.07, 0), pp(at(rbox(0.16, 0.012, 0.22, 0.005), 0.01, 0.006, 0), 0x2a2e35)];
/** 부품 서랍장(등 = +x): 작은 투명 서랍이 층층이 */
function partsDrawers(w = 0.9, cols = 6, rows = 9): P.Part[] {
  const H = 1.42, p: P.Part[] = [pp(at(rbox(0.32, H, w, 0.01), 0, H / 2, 0), 0x5f7088, 0x47566a)], cw = (w - 0.06) / cols, ch = (H - 0.08) / rows;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const z = -w / 2 + 0.03 + cw * (c + 0.5), y = 0.04 + ch * (r + 0.5), k = (r * 5 + c * 3) % 7;
    p.push(bx(0.012, ch - 0.016, cw - 0.014, [0xdfe6ea, 0xcfdbe2, 0xe6e2d2, 0xd3e0da][k % 4]!, -0.162, y, z, 0xb4c0c8), bx(0.004, 0.026, cw * 0.55, k ? 0xf6f3ea : 0xf2d86a, -0.17, y + ch * 0.18, z), bx(0.014, 0.012, 0.03, 0x7c8a98, -0.172, y - ch * 0.22, z));
  }
  return p;
}
/** 수리 작업대(등 = +x, 길이 z): 나무 상판 + 철제 다리 + 아래 선반 + 공구 걸이판 */
function repairBench(L: number): P.Part[] {
  const T = 0.8, p: P.Part[] = [pp(at(rbox(0.72, 0.045, L, 0.01), 0, T - 0.022, 0), WOOD, WOODD), bx(0.6, 0.02, L - 0.16, 0x9aa0a6, 0.02, 0.2, 0)];
  for (const s of [-1, 1]) for (const x of [-0.3, 0.3]) p.push(bx(0.05, T - 0.045, 0.05, 0x4a5668, x, (T - 0.045) / 2, s * (L / 2 - 0.08), 0x353f4e));
  p.push(bx(0.02, 0.7, L - 0.1, 0xd9d6cc, 0.35, 1.36, 0, 0xc2beb2), bx(0.03, 0.03, L - 0.06, 0x8a8f96, 0.345, 1.72, 0), bx(0.03, 0.03, L - 0.06, 0x8a8f96, 0.345, 1.0, 0));
  const X = 0.325, z = (q: number): number => -L / 2 + 0.2 + q;   // 걸이판의 공구: 드라이버 여섯 · 펜치 · 니퍼 · 망치 · 줄자 · 랜선
  [0xd9483b, 0xe8b04a, 0x3f78b8, 0xd9483b, 0x4a9a62, 0x24272d].forEach((c, k) => p.push(cy(0.014, 0.012, 0.09, c, X, 1.52, z(k * 0.075), 10), cy(0.0045, 0.0045, 0.15 - (k % 3) * 0.02, SIL, X, 1.41, z(k * 0.075), 6)));
  for (const [q, c] of [[0.56, 0xd9483b], [0.7, 0x3f78b8]] as const) for (const s of [-1, 1]) p.push(bxr(0.014, 0.13, 0.02, c, X, 1.4, z(q) + s * 0.022, 0, s * 0.16), bxr(0.014, 0.07, 0.018, SIL, X, 1.5, z(q) - s * 0.006, 0, -s * 0.1));
  p.push(cy(0.011, 0.013, 0.24, WOOD, X, 1.4, z(0.88), 10), bx(0.03, 0.035, 0.12, 0x3a4048, X, 1.53, z(0.88)), pp(at(cyl(0.045, 0.045, 0.034, 20).rotateZ(Math.PI / 2), X, 1.5, z(1.06)), 0xe8c23a, 0xb8961c));
  [0x3f78b8, 0xe8b04a, 0x9aa0a6].forEach((c, k) => { for (const r of [0.085, 0.07]) p.push(pp(at(new THREE.TorusGeometry(r, 0.008, 6, 22).rotateY(Math.PI / 2), X, 1.4, z(1.32 + k * 0.24)), c)); });
  return p;
}
const deskLamp = (): P.Part[] => [cy(0.075, 0.085, 0.02, 0x2f3338, 0, 0.01, 0, 20), rod([0, 0.02, 0], [0.09, 0.3, 0], 0.009, 0x8f979f, 8), rod([0.09, 0.3, 0], [-0.13, 0.46, 0], 0.009, 0x8f979f, 8), pp(at(new THREE.CylinderGeometry(0.03, 0.075, 0.1, 18, 1, false).rotateZ(-0.5), -0.15, 0.43, 0), 0xd9483b, 0xa8322a)];

export function buildPcRoom(rm: Rm): void {
  const put = (parts: P.Part[], x: number, z: number, ry = 0, h = 0): void => P.place(rm.b, parts, x, rm.base + h, z, ry);
  const x = (u: number): number => rm.x0 + u, z = (v: number): number => rm.z0 + v, E = 0, W = Math.PI, N = face(0, 1), S = rm.z1 - 0.05;
  // 동쪽 벽: 수리 작업대 — 옆판을 뗀 본체, 시험 화면, 부품 접시
  const L = 2.7, bz = z(2.75), ex = rm.x1 - 0.37, bt = 0.8, on = (parts: P.Part[], dx: number, dz: number, ry = E): void => put(parts, ex + dx, bz + dz, ry, bt);
  put(repairBench(L), ex, bz, E); solid(rm, ex, bz, 0.74, L, 0.95); blob(rm, ex - 0.1, bz, 1.2, L + 0.4);
  on([pp(at(rbox(0.5, 0.006, 0.95, 0.002), 0, 0.003, 0), 0x2f6f8a)], -0.06, 0.1); on(pcTower(true), 0.02, 0.0, -Math.PI / 2 + 0.12); on([bxr(0.42, 0.012, 0.4, PC, 0, 0.012, 0, 0.3)], -0.12, 0.98);
  on(spareMonitor(), 0.14, 0.62, -0.18); on(deskLamp(), 0.2, -0.5, 0.25); on([bx(0.16, 0.02, 0.24, SIL, 0, 0.01, 0, 0x8a9098), ...[0, 1, 2, 3, 4].map((k) => bx(0.02, 0.012, 0.02, [0x2f7a52, 0xd9b45a, 0x3a4048][k % 3]!, ((k * 7) % 5 - 2) * 0.026, 0.025, (k - 2) * 0.04))], -0.2, 0.36, 0.1);
  on([bxr(0.012, 0.012, 0.13, 0xd9483b, 0, 0.012, 0, 0.5), bxr(0.006, 0.006, 0.12, SIL, 0.055, 0.012, 0.1, 0.5)], -0.24, -0.02); on(tumbler(0x3f6f8c), 0.05, -0.82); on(cableCoil(0x1c1e22), -0.02, -1.08); on(K.openLaptop(0x3a3f47), -0.05, 1.12, 0.2);
  for (const [dz, k] of [[-0.95, 0], [0.98, 1]] as const) put(openCarton(0.46, 0.3, 0.42), ex, bz + dz, k ? 0.1 : -0.06, 0.21);
  put(pcTower(), ex + 0.02, bz - 0.28, E, 0.21); put(pcTower(false, 0xc9ccd0), ex + 0.02, bz + 0.05, E, 0.21); put(pcTower(), ex + 0.02, bz + 0.38, 0.05, 0.21);
  put(barStool(0.6, 0x2f3a4a, 0x1e2733), ex - 0.68, bz + 0.12); solid(rm, ex - 0.68, bz + 0.12, 0.36, 0.36, 0.6);
  // 동쪽 벽 남은 곳: 부품 서랍장, 창가 구석의 서버 장
  put(partsDrawers(), rm.x1 - 0.17, z(4.72), E); solid(rm, rm.x1 - 0.17, z(4.72), 0.34, 0.9, 1.42); blob(rm, rm.x1 - 0.25, z(4.72), 0.7, 1.1);
  put(serverRack(), rm.x1 - 0.4, S - 0.44, face(0, -1)); solid(rm, rm.x1 - 0.4, S - 0.44, 0.66, 0.82, 1.6); blob(rm, rm.x1 - 0.4, S - 0.5, 1.0, 1.1);
  // 서쪽 벽: 부품 선반 둘(본체·모니터·상자)
  const H = 2.0, tier = (t: number): number => 0.215 + t * ((H - 0.3) / 3);
  for (const [k, sz] of [z(3.0), z(4.85)].entries()) {
    const sx = rm.x0 + 0.26, sh = (parts: P.Part[], t: number, dz: number, ry = W): void => put(parts, sx, sz + dz, ry, tier(t));
    put(steelShelf(1.7, H, 4), sx, sz, W); solid(rm, sx, sz, 0.46, 1.7, H); blob(rm, sx + 0.1, sz, 0.8, 1.9);
    if (k === 0) { for (let i = 0; i < 5; i++) sh(pcTower(false, i === 2 ? 0xc9ccd0 : PC), 0, -0.62 + i * 0.3, W + (i === 3 ? 0.06 : 0)); sh(spareMonitor(), 1, -0.5); sh(spareMonitor(0.48, 0.3), 1, 0.12, W + 0.1); sh(openCarton(0.36, 0.26, 0.34), 1, 0.6); sh(boxStack(1, 0x4a78b8), 2, -0.52); sh(boxStack(1, 0x4a9a62), 2, 0.05); sh(cableCoil(0x3f78b8), 2, 0.55); }
    else { sh(boxStack(1, 0xe0a03a), 0, -0.5); sh(boxStack(1, 0xe0a03a), 0, 0.12); sh(openCarton(0.38, 0.28, 0.36), 0, 0.62); for (let i = 0; i < 6; i++) sh([pp(at(rbox(0.15, 0.022, 0.44, 0.005), 0, 0.012 + i * 0.024, 0), i % 2 ? 0x24272d : 0x3a3f47)], 1, -0.55, W + (i % 3) * 0.03); sh(K.projector().map((q) => ({ key: q.key, g: at(q.g, 0, 0.41, 0) })), 1, 0.02); sh(cableCoil(0x1c1e22), 1, 0.52); for (let i = 0; i < 3; i++) sh([pp(at(rbox(0.3, 0.16, 0.36, 0.006), 0, 0.08, 0), [0xf0f0ec, 0x2f3a5a, 0xf0f0ec][i]!, 0xb8b8b2), bx(0.304, 0.05, 0.12, [0x3f78b8, 0xe8b04a, 0xc8503f][i]!, 0, 0.1, 0)], 2, -0.55 + i * 0.48); }
    sh(boxStack(1, [0x8a6ac0, 0xc8503f][k]!), 3, -0.4); sh(boxStack(1, 0x9aa0a6), 3, 0.3, W + 0.08);
  }
  // 창 앞: 기사님 책상(창을 보고 앉는다) — 켜 둔 화면 하나, 의자에 걸친 작업복
  const dx = x(2.9), dz = S - 0.4, dr = face(0, 1);
  put([...deskUnit(false, 0, true), ...deskKit(2)], dx, dz, dr); put(monitorOn(0, 1, 'dash'), dx, dz, dr); solid(rm, dx, dz, 1.42, 0.76, 1.1); blob(rm, dx, dz - 0.3, 1.9, 1.7);
  put([...officeChair(0x4a5668), ...chairCoat(0x3f5f8c, 0x2f4a70)], dx + 0.12, dz - 0.8, dr + 0.4);
  // 복도 창 아래: 태블릿·노트북 충전함 둘, 문 옆 상자
  for (const [k, u] of [3.35, 4.4].entries()) { put(chargeCart(0x8fa3b4, k === 0), x(u), rm.z0 + 0.32, N); solid(rm, x(u), rm.z0 + 0.32, 0.86, 0.54, 0.95); }
  put(boxStack(3, 0x4a78b8), rm.x1 - 0.36, rm.z0 + 0.32); solid(rm, rm.x1 - 0.36, rm.z0 + 0.32, 0.54, 0.44, 0.8);
  // 서쪽 창가 구석: 손수레에 실린 새 모니터 상자, 작업복 걸이
  const fx = x(0.62), fz = S - 0.72; put(flatCart(), fx, fz, 0.12); [0, 1].forEach((k) => put([pp(at(rbox(0.4, 0.17, 0.62, 0.006), 0, 0.085, 0), 0xc9a27a, 0x9a7a52), bx(0.404, 0.05, 0.3, 0x3f78b8, 0, 0.1, 0)], fx, fz, 0.12 + k * 0.08, 0.21 + k * 0.172)); solid(rm, fx, fz, 0.62, 0.9, 0.95); blob(rm, fx, fz, 1.0, 1.2);
  put(coatStand(0x3f5f8c), x(4.6), S - 0.32); solid(rm, x(4.6), S - 0.32, 0.4, 0.4, 1.7);
  const w = new Wall(rm); w.put('repair', 0.62, rm.x0 + 0.012, 1.62, z(1.62), Math.PI / 2); w.done(); put(P.clock(10, 10), rm.x1 - 0.01, z(4.72), W, 2.2);
  lights(rm, 2, 2, CEIL_CLASS, 1);
}
