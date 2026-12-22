// 방 살림 소품(T5-84): 천장 에어컨·블라인드·콘센트 같은 공통 설비 + 휴게실·실험실·체육·에듀테크·무용실 물건.
// 규칙은 kit.ts 와 같다: 원점 = 바닥 가운데(벽걸이는 벽 면 x 0, 천장 설비는 천장 y 0), 앞 = -x. 재질은 버텍스 색 'props' 위주.
import * as THREE from 'three';
import { box, rbox, cyl, sphere, paint, at } from '../art/geo';
import * as P from '../art/props';
import { BOOK_COLORS, BookBuf } from '../art/books';
import { lathe } from './instruments';
import { bx, bxr, cy, metal, pp, rod } from './roomKit';

const dk = (c: number, k = 0.72): number => new THREE.Color(c).multiplyScalar(k).getHex();
/** 부품 묶음을 옮긴다(회전 뒤 이동) */
export const mv = (parts: P.Part[], x: number, y: number, z: number, ry = 0, s = 1): P.Part[] => parts.map((p) => ({ key: p.key, g: at(s === 1 ? p.g : p.g.scale(s, s, s), x, y, z, ry) }));

// ───────────── 공통 설비 ─────────────
/** 천장형 에어컨(원점 = 천장 면): 네 방향 날개 + 가운데 흡입 그릴 */
export function ceilAC(): P.Part[] {
  const p: P.Part[] = [pp(at(rbox(0.92, 0.05, 0.92, 0.02), 0, -0.024, 0), 0xeef0f0, 0xd9dcdc), pp(at(rbox(0.5, 0.012, 0.5, 0.005), 0, -0.053, 0), 0xd4d8d8)];
  for (let k = 0; k < 9; k++) p.push(bx(0.46, 0.004, 0.012, 0xa9aeb0, 0, -0.061, -0.2 + k * 0.05));
  for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a); p.push(bxr(0.07, 0.006, 0.6, 0x7e8588, c * 0.35, -0.051, -s * 0.35, a), bxr(0.05, 0.008, 0.58, 0xf4f5f5, c * 0.355, -0.056, -s * 0.355, a, 0, 0.25)); }
  p.push(bx(0.02, 0.004, 0.05, 0x3f9a5a, 0.24, -0.061, 0.24));
  return p;
}
/** 연기 감지기(원점 = 천장 면) */
export const smokeDot = (): P.Part[] => [cy(0.055, 0.062, 0.022, 0xf2f1ec, 0, -0.011, 0, 18), cy(0.026, 0.03, 0.02, 0xdedcd4, 0, -0.03, 0, 14), pp(at(sphere(0.005, 6, 5), 0.032, -0.024, 0), 0xe0463c)];
/** 롤 블라인드(폭 = x, 원점 = 위 가운데, 천 두께 앞뒤 대칭): 원통 상자 + 천 + 아래 무게봉 + 줄 */
export function rollBlind(w: number, drop: number, c: number): P.Part[] {
  return [pp(at(new THREE.CylinderGeometry(0.03, 0.03, w + 0.04, 12).rotateZ(Math.PI / 2), 0, 0, 0), 0xe4e6e6), bx(w, drop, 0.004, c, 0, -drop / 2, 0.012, dk(c, 0.88)),
    pp(at(rbox(w + 0.004, 0.024, 0.014, 0.004), 0, -drop, 0.012), 0xd6d9da), bx(0.003, Math.min(0.9, drop + 0.25), 0.003, 0xf2f2ee, w / 2 + 0.012, -Math.min(0.9, drop + 0.25) / 2, 0.02)];
}
/** 벽 콘센트 */
export const outlet = (): P.Part[] => [bx(0.01, 0.075, 0.12, 0xf4f3ee, -0.005, 0, 0), ...[-0.028, 0.028].map((z) => bx(0.002, 0.034, 0.034, 0xc9c8c2, -0.011, 0, z))];
/** 걸레받이 + 벽 아래 띠(폭 = z 방향 L) */
export const baseBoard = (L: number, c = 0x8a6444): P.Part[] => [bx(0.022, 0.1, L, c, -0.011, 0.05, 0, dk(c, 0.8)), bx(0.014, 0.012, L, dk(c, 1.15), -0.011, 0.106, 0)];
/** 액자(벽 면): 짙은 테만. 그림은 Pics 로 얹는다 */
export const frame = (w: number, h: number, c = 0x6a4a30): P.Part[] => [pp(at(rbox(0.026, h + 0.07, w + 0.07, 0.006), -0.013, 0, 0), c, dk(c, 0.82))];
/** 공기청정기 */
export const airPurifier = (): P.Part[] => { const p: P.Part[] = [pp(at(rbox(0.28, 0.62, 0.36, 0.04, 2), 0, 0.32, 0), 0xf2f3f2, 0xd3d6d6), pp(at(rbox(0.2, 0.01, 0.28, 0.004), 0, 0.632, 0), 0x8a9094)]; for (let k = 0; k < 12; k++) p.push(bx(0.004, 0.014, 0.28, 0xb9bebf, -0.141, 0.1 + k * 0.032, 0)); p.push({ key: 'exitGlow', g: at(box(0.004, 0.01, 0.05), -0.142, 0.56, 0) }); return p; };
/** 스탠드 조명(꺼짐) */
export const floorLamp = (shade = 0xf0e2c4): P.Part[] => [cy(0.13, 0.15, 0.025, 0x3a3632, 0, 0.0125, 0, 24), rod([0, 0.02, 0], [0, 1.42, 0], 0.011, 0x4a453f), pp(at(new THREE.CylinderGeometry(0.13, 0.2, 0.26, 28, 1, true), 0, 1.5, 0), shade, dk(shade, 0.86)), pp(at(sphere(0.045, 12, 9), 0, 1.47, 0), 0xfff6dc)];
/** 낮은 책장(폭 z = L, 높이 h, 단 n) */
export function lowShelf(L: number, h: number, n: number, seed: number, c = 0xc49a68): P.Part[] {
  const p: P.Part[] = [bx(0.012, h - 0.02, L - 0.01, dk(c, 0.86), 0.142, (h - 0.02) / 2, 0)], b = new BookBuf(seed), st = (h - 0.05) / n;
  for (const s of [-1, 1]) p.push(pp(at(rbox(0.3, h - 0.02, 0.024, 0.004), 0, (h - 0.02) / 2, s * (L / 2 - 0.012)), c, dk(c, 0.84)));
  for (let k = 0; k <= n; k++) p.push(pp(at(rbox(k === n ? 0.32 : 0.29, 0.024, L - (k === n ? -0.02 : 0.03), 0.004), 0, k === n ? h - 0.012 : 0.05 + k * st, 0), c, dk(c, 0.9)));
  for (let k = 0; k < n; k++) for (let z = -L / 2 + 0.05, i = 0; z < L / 2 - 0.1; i++) {
    const m = 3 + ((seed * 7 + k * 5 + i * 3) % 5);
    for (let j = 0; j < m && z < L / 2 - 0.07; j++) { const t = 0.022 + ((i * 5 + j * 3 + k) % 4) * 0.007, hh = Math.min(st - 0.05, 0.2 + ((i + j * 7 + seed) % 5) * 0.016), col = BOOK_COLORS[(i * 11 + j * 5 + k * 3 + seed) % BOOK_COLORS.length]!; p.push(bx(0.17, hh, t - 0.002, col, -0.03, 0.062 + k * st + hh / 2, z + t / 2)); z += t; }
    z += 0.04 + ((i * 3 + k) % 3) * 0.05;
  }
  void b; return p;
}
/** 작은 화분 탁자 위 꽃병 */
export function flowerVase(c: number): P.Part[] {
  const p: P.Part[] = [pp(at(lathe([[0.001, 0], [0.035, 0], [0.05, 0.05], [0.042, 0.11], [0.024, 0.15], [0.03, 0.17]], 18), 0, 0, 0), 0xe8efef, 0xb9c8cc)];
  for (let k = 0; k < 7; k++) { const a = k * 0.9, r = 0.03 + (k % 3) * 0.022, y = 0.27 + (k % 4) * 0.028; p.push(rod([0, 0.15, 0], [Math.cos(a) * r, y, Math.sin(a) * r], 0.0025, 0x4f7a45, 4), pp(at(sphere(0.024, 8, 6), Math.cos(a) * r, y + 0.012, Math.sin(a) * r), k % 3 ? c : 0xf7f1e4)); }
  return p;
}

// ───────────── 휴게실 ─────────────
/** 간이 주방(길이 z = L): 하부장 + 상판 + 개수대 + 타일 뒷벽 + 상부장. 위 물건은 놓는 쪽에서 */
export function kitchenette(L: number, c = 0xe9e4d8, wood = 0xb98d5e): P.Part[] {
  const p: P.Part[] = [pp(at(rbox(0.54, 0.8, L, 0.008), 0, 0.46, 0), c, dk(c, 0.84)), bx(0.48, 0.08, L - 0.04, 0x5a554c, 0.02, 0.04, 0), pp(at(rbox(0.6, 0.035, L + 0.02, 0.01), -0.01, 0.878, 0), wood, dk(wood, 0.85))], n = Math.round(L / 0.5);
  for (let k = 0; k < n; k++) { const z = -L / 2 + (L / n) * (k + 0.5), w = L / n - 0.02; p.push(pp(at(rbox(0.012, 0.7, w, 0.004), -0.274, 0.48, 0).translate(0, 0, z), dk(c, 1.02), dk(c, 0.88)), metal(at(box(0.012, 0.012, 0.13), -0.288, 0.78, z))); }
  const sz = L * 0.24;   // 개수대 + 수전
  p.push(pp(at(rbox(0.36, 0.006, 0.46, 0.002), -0.02, 0.898, sz), 0xb8bec3), bx(0.31, 0.004, 0.4, 0x6c7378, -0.02, 0.9025, sz), cy(0.02, 0.02, 0.003, 0x2c3034, -0.02, 0.906, sz, 12));
  p.push(metal(at(cyl(0.013, 0.016, 0.22, 10), 0.2, 1.0, sz)), rod([0.2, 1.1, sz], [0.03, 1.13, sz], 0.01, null), rod([0.03, 1.13, sz], [0.03, 1.08, sz], 0.01, null), metal(at(box(0.05, 0.01, 0.014), 0.2, 1.12, sz + 0.03)));
  for (let r = 0; r < 4; r++) for (let k = 0, m = Math.round(L / 0.2); k < m; k++) p.push(bx(0.008, 0.108, L / m - 0.006, (r * 3 + k * 5) % 7 === 0 ? 0xcfe0dc : 0xf1f2ec, 0.281, 0.955 + r * 0.114, -L / 2 + (L / m) * (k + 0.5)));   // 타일
  p.push(pp(at(rbox(0.32, 0.6, L, 0.006), 0.13, 1.72, 0), c, dk(c, 0.86)));
  for (let k = 0; k < n; k++) { const z = -L / 2 + (L / n) * (k + 0.5), w = L / n - 0.02; p.push(pp(at(rbox(0.012, 0.56, w, 0.004), -0.036, 1.72, z), dk(c, 1.02), dk(c, 0.9)), metal(at(box(0.012, 0.1, 0.012), -0.046, 1.52, z + (k % 2 ? -1 : 1) * (w / 2 - 0.05)))); }
  return p;
}
/** 두 문 냉장고(높이 1.72) */
export const tallFridge = (c = 0xdfe3e4): P.Part[] => [pp(at(rbox(0.62, 1.72, 0.66, 0.02), 0, 0.88, 0), c, dk(c, 0.82)), pp(at(rbox(0.02, 0.58, 0.64, 0.006), -0.315, 1.42, 0), dk(c, 1.04), c), pp(at(rbox(0.02, 1.08, 0.64, 0.006), -0.315, 0.57, 0), dk(c, 1.04), dk(c, 0.9)),
  metal(at(rbox(0.022, 0.32, 0.022, 0.006), -0.345, 1.3, 0.25)), metal(at(rbox(0.022, 0.42, 0.022, 0.006), -0.345, 0.84, 0.25)), bx(0.002, 0.09, 0.07, 0xf4d98a, -0.327, 1.5, -0.12), bxr(0.002, 0.12, 0.09, 0xf7f4ea, -0.327, 1.42, 0.02, 0, 0.08), bx(0.002, 0.07, 0.07, 0xe8a0a8, -0.327, 0.98, -0.16), pp(at(sphere(0.012, 8, 6), -0.33, 1.53, -0.12), 0xd8483a)];
export const kettle = (c = 0xe6e8e8): P.Part[] => [pp(at(lathe([[0.001, 0.02], [0.082, 0.02], [0.085, 0.05], [0.066, 0.19], [0.05, 0.205], [0.001, 0.212]], 22), 0, 0, 0), c, dk(c, 0.78)), cy(0.088, 0.092, 0.02, 0x2a2d33, 0, 0.01, 0, 22), pp(at(new THREE.TorusGeometry(0.06, 0.011, 7, 16, Math.PI).rotateZ(-Math.PI / 2).rotateY(Math.PI / 2), 0, 0.12, 0.07), 0x2a2d33), pp(at(sphere(0.012, 8, 6), 0, 0.218, 0), 0x2a2d33)];
/** 온돌 평상(앞 = −x, 너비 z = L, 깊이 x = D, 높이 0.32): 나무 틀 + 노란 장판 */
export function ondol(D: number, L: number): P.Part[] {
  const W = 0xa9784a, p: P.Part[] = [pp(at(rbox(D, 0.3, L, 0.01), 0, 0.15, 0), W, dk(W, 0.7)), pp(at(rbox(D - 0.12, 0.02, L - 0.12, 0.004), 0, 0.306, 0), 0xe6c98a, 0xd0b070), pp(at(rbox(D + 0.03, 0.035, L + 0.03, 0.01), 0, 0.287, 0), 0xbc8c5a, 0x966a3e)];
  for (let k = 0; k <= Math.round(L / 0.6); k++) p.push(bx(0.012, 0.22, 0.04, dk(W, 0.62), -D / 2 - 0.004, 0.13, -L / 2 + 0.05 + (k * (L - 0.1)) / Math.round(L / 0.6)));
  for (let k = 1; k < 3; k++) p.push(bx(D - 0.14, 0.0012, 0.005, 0xb99a5e, 0, 0.3168, -L / 2 + (k * L) / 3));
  return p;
}
/** 방석 */
export const floorCushion = (c: number): P.Part[] => [pp(at(rbox(0.52, 0.07, 0.52, 0.032, 2), 0, 0.036, 0), c, dk(c, 0.7)), pp(at(rbox(0.36, 0.012, 0.36, 0.005), 0, 0.071, 0), dk(c, 1.14)), pp(at(sphere(0.014, 8, 6), 0, 0.078, 0), dk(c, 0.62))];
/** 개어 둔 이불 + 베개 둘 */
export const beddingStack = (a: number, b: number): P.Part[] => { const p: P.Part[] = []; [a, 0xf3ede0, b].forEach((c, k) => p.push(pp(at(rbox(0.62, 0.1, 0.84, 0.045, 2), (k % 2) * 0.012, 0.055 + k * 0.1, 0), c, dk(c, 0.76)))); for (const s of [-1, 1]) p.push(pp(at(rbox(0.3, 0.12, 0.4, 0.055, 2), 0, 0.375, s * 0.21, s * 0.06), s > 0 ? 0xf6f1e6 : dk(a, 1.2), 0xcfc6b4)); return p; };
/** 소반(둥근 밥상) + 찻주전자·잔 */
export const soban = (): P.Part[] => { const W = 0x7a4526, p: P.Part[] = [cy(0.31, 0.3, 0.02, W, 0, 0.27, 0, 32, dk(W, 0.7)), pp(at(new THREE.TorusGeometry(0.31, 0.012, 7, 32).rotateX(Math.PI / 2), 0, 0.283, 0), dk(W, 1.15))]; for (let k = 0; k < 4; k++) { const a = k * (Math.PI / 2) + 0.785; p.push(rod([Math.cos(a) * 0.2, 0.26, Math.sin(a) * 0.2], [Math.cos(a) * 0.25, 0.0, Math.sin(a) * 0.25], 0.017, W, 8)); }
  p.push(pp(at(lathe([[0.001, 0], [0.05, 0], [0.075, 0.045], [0.05, 0.09], [0.001, 0.1]], 20), 0.04, 0.282, -0.05), 0x5f7d72, 0x3f574e), rod([0.04, 0.335, -0.12], [0.04, 0.365, -0.155], 0.009, 0x5f7d72, 8)); for (const [x, z] of [[-0.12, 0.08], [0.06, 0.15]] as const) p.push(pp(at(lathe([[0.001, 0], [0.024, 0], [0.034, 0.04], [0.031, 0.04], [0.001, 0.012]], 16), x, 0.282, z), 0xe8efe9, 0xb8c8c0)); return p; };
/** 안마의자(앞 = −x, 폭 0.8) */
export function massageChair(c = 0x6a4a3a): P.Part[] {
  const L = dk(c, 1.25), p: P.Part[] = [pp(at(rbox(1.02, 0.26, 0.74, 0.05, 2), 0.05, 0.15, 0), 0x34302e, 0x1f1c1b), pp(at(rbox(0.6, 0.18, 0.5, 0.075, 2), -0.08, 0.4, 0), L, c), pp(at(rbox(0.24, 0.98, 0.52, 0.1, 2), 0.36, 0.84, 0, 0, 0, -0.42), L, c), pp(at(rbox(0.16, 0.24, 0.42, 0.07, 2), 0.47, 1.22, 0, 0, 0, -0.42), dk(L, 1.12), L), pp(at(rbox(0.2, 0.46, 0.5, 0.07, 2), -0.46, 0.27, 0, 0, 0, 0.35), L, c)];
  for (const s of [-1, 1]) p.push(pp(at(rbox(0.86, 0.36, 0.16, 0.07, 2), 0.02, 0.42, s * 0.34), 0x3a3634, 0x242120), pp(at(rbox(0.5, 0.03, 0.12, 0.014, 2), -0.06, 0.61, s * 0.34), dk(L, 1.1)), pp(at(rbox(0.14, 0.44, 0.13, 0.06, 2), -0.47, 0.27, s * 0.16, 0, 0, 0.35), dk(c, 0.8)));
  for (let k = 0; k < 4; k++) p.push(bxr(0.012, 0.012, 0.44, dk(c, 0.6), 0.2 + k * 0.066, 0.62 + k * 0.15, 0, 0));
  p.push(pp(at(rbox(0.02, 0.12, 0.08, 0.006), -0.22, 0.68, -0.34, 0, 0, 0.5), 0x1c1d20), { key: 'moonGlow', g: at(box(0.002, 0.05, 0.05), -0.233, 0.69, -0.34, 0, 0, 0.5) });
  return p;
}
/** 화장대: 서랍 책상 + 둥근 거울 + 작은 의자 + 병들 */
export function vanity(c = 0xf0e6dc): P.Part[] {
  const p: P.Part[] = [pp(at(rbox(0.42, 0.12, 0.9, 0.012), 0, 0.68, 0), c, dk(c, 0.86)), pp(at(rbox(0.45, 0.024, 0.94, 0.008), 0, 0.752, 0), 0xc99f72)];
  for (const x of [-0.17, 0.17]) for (const s of [-1, 1]) p.push(rod([x, 0.62, s * 0.4], [x * 1.05, 0, s * 0.42], 0.014, 0xc99f72, 8));
  for (const s of [-1, 1]) p.push(bx(0.006, 0.085, 0.42, dk(c, 1.02), -0.212, 0.68, s * 0.22), pp(at(sphere(0.012, 8, 6), -0.222, 0.68, s * 0.22), 0xd8b45a));
  p.push(pp(at(new THREE.TorusGeometry(0.27, 0.014, 8, 36).rotateY(Math.PI / 2), 0.17, 1.12, 0), 0xd8b45a), { key: 'mirror', g: paint(at(new THREE.CylinderGeometry(0.265, 0.265, 0.008, 36).rotateZ(Math.PI / 2), 0.172, 1.12, 0), 0xc8d0da, 0x7c8896) }, rod([0.18, 0.76, 0], [0.18, 0.86, 0], 0.016, 0xd8b45a, 8));
  ([[0.03, 0.12, 0xe8a7b0], [0.022, 0.16, 0xf2e6c8], [0.034, 0.07, 0x8fb8b0], [0.02, 0.1, 0xc9788a]] as const).forEach(([r, h, k], i) => p.push(cy(r, r, h, k, 0.02 + (i % 2) * 0.07, 0.764 + h / 2, 0.24 + i * 0.055 - (i % 2) * 0.03, 14, dk(k, 0.8)), cy(r * 0.5, r * 0.5, 0.022, 0xf6f2ea, 0.02 + (i % 2) * 0.07, 0.775 + h, 0.24 + i * 0.055 - (i % 2) * 0.03, 10)));
  p.push(pp(at(rbox(0.13, 0.05, 0.2, 0.012), 0.03, 0.79, -0.28), 0xf4ece2, 0xd8cbbb), pp(at(rbox(0.09, 0.02, 0.15, 0.008), 0.03, 0.823, -0.28), 0xfaf6ee));
  p.push(cy(0.17, 0.16, 0.08, 0xd9a0a4, -0.42, 0.43, 0, 26, 0xa8747a)); for (let k = 0; k < 4; k++) { const a = k * 1.57 + 0.78; p.push(rod([-0.42 + Math.cos(a) * 0.11, 0.4, Math.sin(a) * 0.11], [-0.42 + Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16], 0.012, 0xc99f72, 8)); }
  return p;
}

// ───────────── 실험실 ─────────────
/** 현미경(앞 = −x 접안 쪽) */
export function microscope(): P.Part[] {
  const W = 0xeef0f1, K = 0x2f343b, p: P.Part[] = [pp(at(rbox(0.22, 0.035, 0.15, 0.014), 0, 0.018, 0), K), pp(at(rbox(0.045, 0.27, 0.06, 0.016), 0.075, 0.17, 0), W, 0xc4cace), pp(at(rbox(0.15, 0.04, 0.06, 0.016), 0.0, 0.3, 0), W), bx(0.13, 0.012, 0.13, K, -0.025, 0.15, 0)];
  p.push(pp(at(cyl(0.021, 0.024, 0.13, 14), -0.095, 0.375, 0, 0, 0, 0.45), W, 0xc9ced2), pp(at(cyl(0.017, 0.017, 0.035, 12), -0.13, 0.448, 0, 0, 0, 0.45), K), cy(0.034, 0.034, 0.02, K, -0.035, 0.275, 0, 16)); for (let k = 0; k < 3; k++) p.push(pp(at(cyl(0.009, 0.007, 0.05, 10), -0.035 + Math.cos(k * 2.1 + 3.1) * 0.016, 0.24, Math.sin(k * 2.1 + 3.1) * 0.016, 0, 0, k ? 0 : 0.1), [0xd8b45a, 0xc9ced2, 0xc05a4a][k]!));
  for (const s of [-1, 1]) p.push(pp(at(new THREE.CylinderGeometry(0.023, 0.023, 0.018, 16).rotateX(Math.PI / 2), 0.075, 0.12, s * 0.04), K), pp(at(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 12).rotateX(Math.PI / 2), 0.075, 0.12, s * 0.05), 0x8f979d));
  p.push(bx(0.025, 0.002, 0.075, 0xcfe4ee, -0.03, 0.158, 0), cy(0.02, 0.024, 0.03, 0xf3f0d8, -0.03, 0.05, 0, 14)); return p;
}
/** 전자저울 */
export const scaleBox = (): P.Part[] => [pp(at(rbox(0.24, 0.05, 0.2, 0.014), 0, 0.027, 0), 0xe8eaeb, 0xc2c7ca), cy(0.065, 0.07, 0.012, 0xc9ced2, 0.03, 0.06, 0, 24), bxr(0.004, 0.026, 0.09, 0x23303a, -0.121, 0.034, -0.02, 0, 0, 0.12), { key: 'exitGlow', g: at(box(0.002, 0.01, 0.05), -0.124, 0.034, -0.02) }];
/** 표본병 줄(n 병, 길이 z): 노란 액 속 잎·돌 모양 */
export function specimenJars(n: number): P.Part[] {
  const p: P.Part[] = []; for (let k = 0; k < n; k++) { const z = (k - (n - 1) / 2) * 0.13, h = 0.15 + (k % 3) * 0.03; p.push(cy(0.044, 0.044, h, [0xd9cf9a, 0xc4d3b0, 0xdcc6a0][k % 3]!, 0, h / 2, z, 18, [0xb8a870, 0x9cb088, 0xb99c70][k % 3]!), cy(0.046, 0.046, 0.022, 0x3a3f47, 0, h + 0.011, z, 18), bx(0.002, 0.045, 0.05, 0xf8f5ea, -0.0445, h * 0.5, z)); } return p; }
/** 가스통 둘(벽 고정 사슬) */
export const gasCylinders = (): P.Part[] => { const p: P.Part[] = []; [[0x3f7a58, -0.16], [0x8a9096, 0.16]].forEach(([c, z]) => p.push(pp(at(lathe([[0.001, 0], [0.115, 0], [0.115, 1.12], [0.095, 1.22], [0.035, 1.28], [0.035, 1.34], [0.001, 1.34]], 22), 0, 0, z!), c!, dk(c!, 0.7)), cy(0.03, 0.03, 0.05, 0xc9a24a, 0, 1.37, z!, 12), rod([-0.07, 1.37, z!], [0.02, 1.37, z!], 0.012, 0xc9a24a, 8), cy(0.03, 0.03, 0.02, 0xf4f4f0, -0.085, 1.37, z!, 14))); p.push(rod([-0.118, 0.85, -0.29], [-0.118, 0.85, 0.29], 0.006, 0xb4b9be)); return p; };
/** 벽 옷걸이 + 실험복(흰 가운) n 벌 */
export function labCoats(n: number, c = 0xf4f4f0): P.Part[] {
  const L = n * 0.34, p: P.Part[] = [bx(0.022, 0.09, L + 0.1, 0xa8835a, -0.011, 1.72, 0)];
  for (let k = 0; k < n; k++) { const z = (k - (n - 1) / 2) * 0.34; p.push(metal(at(new THREE.CylinderGeometry(0.006, 0.006, 0.07, 8).rotateZ(Math.PI / 2), -0.05, 1.7, z))); const col = k % 2 ? c : dk(c, 0.95);
    p.push(pp(at(rbox(0.12, 0.88, 0.3, 0.04, 2), -0.08, 1.2, z), col, dk(col, 0.82)), pp(at(rbox(0.1, 0.62, 0.09, 0.035, 2), -0.09, 1.27, z - 0.17, 0, 0.1), col, dk(col, 0.8)), pp(at(rbox(0.1, 0.62, 0.09, 0.035, 2), -0.09, 1.27, z + 0.17, 0, -0.1), col, dk(col, 0.8)), bx(0.003, 0.8, 0.008, dk(col, 0.7), -0.142, 1.18, z), bx(0.003, 0.1, 0.1, dk(col, 0.9), -0.142, 1.02, z + 0.08), bxr(0.004, 0.2, 0.05, dk(col, 0.92), -0.142, 1.52, z - 0.035, 0, 0.25), bxr(0.004, 0.2, 0.05, dk(col, 0.92), -0.142, 1.52, z + 0.035, 0, -0.25)); }
  return p;
}
/** 매달린 태양계 모빌(원점 = 천장): 해 + 행성 여덟. 폭 약 2.6 */
export function solarMobile(): P.Part[] {
  const p: P.Part[] = [cy(0.05, 0.05, 0.015, 0x8a8f96, 0, -0.008, 0, 14), rod([0, -0.01, 0], [0, -0.42, 0], 0.003, 0xc9ced2), pp(at(sphere(0.17, 24, 18), 0, -0.58, 0), 0xf6b84a, 0xe0862e)];
  const S: [number, number, number, number, number][] = [[0.3, 0.025, 0xa89a8c, 0.4, -0.55], [0.42, 0.04, 0xe2c08a, 2.6, -0.62], [0.56, 0.043, 0x4a86c8, 4.4, -0.52], [0.68, 0.032, 0xc8603a, 1.3, -0.6], [0.88, 0.11, 0xd8ac7c, 3.3, -0.55], [1.06, 0.092, 0xe6cf9a, 5.5, -0.64], [1.2, 0.062, 0x9fd4da, 0.9, -0.5], [1.32, 0.06, 0x4a68c0, 2.2, -0.58]];
  for (const [r, s, c, a, y] of S) { const x = Math.cos(a) * r, z = Math.sin(a) * r; p.push(rod([0, -0.3 - r * 0.03, 0], [x, -0.3 - r * 0.03, z], 0.0035, 0xb4b9be), rod([x, -0.3 - r * 0.03, z], [x, y, z], 0.002, 0xd8dcde), pp(at(sphere(s, 18, 13), x, y - s, z), c, dk(c, 0.68)));
    if (c === 0xe6cf9a) p.push(pp(at(lathe([[s * 1.3, 0], [s * 2, 0], [s * 2, 0.004], [s * 1.3, 0.004]], 36), x, y - s, z, 0, 0.4), 0xcbb58a)); }
  return p;
}
/** 진자(뉴턴의 요람) */
export const newtonCradle = (): P.Part[] => { const p: P.Part[] = [pp(at(rbox(0.16, 0.02, 0.26, 0.008), 0, 0.01, 0), 0x5a3a24)]; for (const x of [-0.065, 0.065]) { for (const z of [-0.11, 0.11]) p.push(rod([x, 0.02, z], [x, 0.22, z], 0.004, null)); p.push(rod([x, 0.22, -0.11], [x, 0.22, 0.11], 0.004, null)); } for (let k = 0; k < 5; k++) { const z = k === 4 ? 0.115 : -0.05 + k * 0.03, y = k === 4 ? 0.105 : 0.07; for (const x of [-0.065, 0.065]) p.push(rod([x, 0.22, -0.05 + k * 0.03], [0, y, z], 0.001, 0xd8dcde, 3)); p.push(pp(at(sphere(0.0148, 12, 9), 0, y, z), 0xd4d9de, 0x848c94)); } return p; };
/** 오실로스코프: 켜지지 않은 초록 화면 + 손잡이들 */
export const scope = (): P.Part[] => { const p: P.Part[] = [pp(at(rbox(0.26, 0.2, 0.36, 0.014), 0, 0.105, 0), 0xdfe3e2, 0xb5bbba), bx(0.004, 0.13, 0.17, 0x1c3a34, -0.132, 0.115, -0.07)]; for (let k = 0; k < 6; k++) p.push(pp(at(new THREE.CylinderGeometry(0.012, 0.012, 0.014, 12).rotateZ(Math.PI / 2), -0.137, 0.15 - Math.floor(k / 3) * 0.05, 0.06 + (k % 3) * 0.04), 0x4a5058)); p.push(rod([-0.137, 0.05, 0.08], [-0.2, 0.012, 0.16], 0.004, 0xc83a32), rod([-0.137, 0.05, 0.12], [-0.22, 0.012, 0.08], 0.004, 0x202227)); for (let k = 0; k < 9; k++) { const y = Math.sin(k * 0.8) * 0.035; p.push({ key: 'exitGlow', g: at(box(0.002, 0.004, 0.017), -0.135, 0.115 + y, -0.145 + k * 0.018) }); } return p; };
/** 역학 수레 레일(길이 z 1.2) */
export const cartTrack = (): P.Part[] => [pp(at(rbox(0.12, 0.03, 1.2, 0.006), 0, 0.045, 0), 0xc4c9ce, 0x9096a0), ...[-0.5, 0.5].map((z) => cy(0.02, 0.026, 0.03, 0x33383f, 0, 0.015, z, 12)), pp(at(rbox(0.09, 0.045, 0.16, 0.01), 0, 0.093, -0.2), 0xd8483a, 0x9a2f26), pp(at(rbox(0.09, 0.045, 0.16, 0.01), 0, 0.093, 0.22), 0x3a78d8, 0x27539a), ...[-0.26, -0.14, 0.16, 0.28].flatMap((z) => [-0.05, 0.05].map((x) => pp(at(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 14).rotateZ(Math.PI / 2), x, 0.074, z), 0x23262b))), bx(0.002, 0.01, 1.16, 0xf6d24a, -0.0615, 0.05, 0)];
/** 프리즘과 분광 띠(빛 상자) */
export const prismSet = (): P.Part[] => [pp(at(rbox(0.12, 0.07, 0.09, 0.008), 0.18, 0.035, 0), 0x3a3f47), { key: 'glass', g: at(new THREE.CylinderGeometry(0.055, 0.055, 0.09, 3), 0, 0.046, 0) }, ...[0xe0463c, 0xf08a2c, 0xf2d24a, 0x4ac26a, 0x3a78d8, 0x8a58c8].map((c, k) => bxr(0.24, 0.001, 0.014, c, -0.17, 0.002, -0.035 + k * 0.014, 0.02 * (k - 2.5)))];

// ───────────── 체육 ─────────────
const BALLS = [0xd9742a, 0xf1f0ea, 0xe9c43a, 0x3a78c8, 0xd9742a] as const;
/** 공 하나(배구·농구·축구): 줄무늬 두 줄 */
export const ball = (r: number, c: number): P.Part[] => [pp(at(sphere(r, 18, 13), 0, 0, 0), c, dk(c, 0.68)), ...[0, 1.1].map((a) => pp(at(new THREE.TorusGeometry(r * 1.002, r * 0.022, 4, 24), 0, 0, 0, a), c === 0xd9742a ? 0x2a1c14 : dk(c, 0.55)))];
/** 공 선반(길이 z = L, 세 단) */
export function ballRack(L: number): P.Part[] {
  const F = 0x3f464f, p: P.Part[] = [], n = Math.floor((L - 0.1) / 0.27);
  for (const s of [-1, 1]) { for (const x of [-0.17, 0.17]) p.push(rod([x, 0, s * (L / 2)], [x, 1.12, s * (L / 2)], 0.016, F, 8)); p.push(rod([-0.17, 1.12, s * (L / 2)], [0.17, 1.12, s * (L / 2)], 0.016, F, 8)); }
  for (let t = 0; t < 3; t++) { const y = 0.16 + t * 0.38; for (const x of [-0.13, 0.13]) p.push(rod([x, y, -L / 2], [x, y, L / 2], 0.011, 0x7c858e, 6)); for (let k = 0; k < n; k++) if ((t * 5 + k * 3) % 7) p.push(...mv(ball(0.118, BALLS[(t * 2 + k) % 5]!), 0, y + 0.075, -L / 2 + 0.05 + (L - 0.1) * ((k + 0.5) / n), k * 0.9)); }
  return p;
}
/** 라켓 벽걸이: 배드민턴 채 n 자루 */
export function racketWall(n: number): P.Part[] {
  const L = n * 0.26, p: P.Part[] = [bx(0.02, 0.07, L, 0xa8835a, -0.01, 1.86, 0)];
  for (let k = 0; k < n; k++) { const z = (k - (n - 1) / 2) * 0.26, c = [0xd8483a, 0x3a78d8, 0xe9c43a, 0x4aa86a][k % 4]!; p.push(pp(at(new THREE.TorusGeometry(0.1, 0.007, 6, 28).scale(1, 1.22, 1).rotateY(Math.PI / 2), -0.045, 1.68, z), c), rod([-0.045, 1.56, z], [-0.045, 1.28, z], 0.005, 0x6b7078), rod([-0.045, 1.3, z], [-0.045, 1.14, z], 0.012, 0x23262b, 8)); for (let j = -3; j <= 3; j++) { const w = Math.sqrt(1 - (j / 4) ** 2); p.push(bx(0.001, 0.23 * w, 0.0015, 0xf2f0e6, -0.045, 1.68, z + j * 0.024), bx(0.001, 0.0015, 0.19 * w, 0xf2f0e6, -0.045, 1.68 + j * 0.03, z)); } }
  return p;
}
/** 훌라후프 걸이 */
export const hoopWall = (): P.Part[] => [bx(0.04, 0.05, 0.3, 0xa8835a, -0.02, 1.9, 0), ...[0xe86a9a, 0x3a9ad8, 0xf2c23a, 0x5ac06a].map((c, k) => pp(at(new THREE.TorusGeometry(0.42, 0.013, 7, 40).rotateY(Math.PI / 2), -0.05 - k * 0.022, 1.48, (k - 1.5) * 0.06), c))];
/** 접어 세운 탁구대(길이 z 1.5) */
export const foldedTable = (): P.Part[] => { const p: P.Part[] = []; for (const s of [-1, 1]) p.push(pp(at(rbox(0.03, 1.3, 1.5, 0.006), s * 0.1, 0.88, 0), 0x2f6a5c, 0x204a40), bx(0.002, 1.26, 0.02, 0xf4f4f0, s * 0.1165, 0.88, 0), ...[-0.735, 0.735].map((z) => bx(0.002, 1.28, 0.02, 0xf4f4f0, s * 0.1165, 0.88, z)), ...[0.25, 1.51].map((y) => bx(0.002, 0.02, 1.48, 0xf4f4f0, s * 0.1165, y, 0))); for (const z of [-0.6, 0.6]) p.push(rod([-0.3, 0.06, z], [0.3, 0.06, z], 0.02, 0x3a4048, 8), rod([0, 0.06, z], [0, 1.0, z], 0.018, 0x3a4048, 8), ...[-0.3, 0.3].map((x) => pp(at(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 14).rotateX(Math.PI / 2), x, 0.04, z), 0x202227))); return p; };
/** 아령 거치대 */
export const dumbbells = (): P.Part[] => { const p: P.Part[] = [rod([-0.12, 0.3, -0.42], [-0.12, 0.3, 0.42], 0.018, 0x3a4048, 8), rod([0.1, 0.3, -0.42], [0.1, 0.3, 0.42], 0.018, 0x3a4048, 8)]; for (const z of [-0.42, 0.42]) p.push(rod([-0.16, 0, z], [-0.1, 0.32, z], 0.018, 0x3a4048, 8), rod([0.16, 0, z], [0.08, 0.32, z], 0.018, 0x3a4048, 8)); for (let k = 0; k < 5; k++) { const z = -0.33 + k * 0.165, c = [0x3a9ad8, 0xe86a9a, 0x5ac06a, 0xf08a2c, 0x7a58c0][k]!, r = 0.045 + k * 0.004; p.push(rod([-0.12, 0.36, z], [0.12, 0.36, z], 0.014, 0xc4c9ce, 8), ...[-0.1, 0.1].map((x) => pp(at(new THREE.CylinderGeometry(r, r, 0.07, 14).rotateZ(Math.PI / 2), x, 0.36, z), c, dk(c, 0.7)))); } return p; };
/** 넘기는 점수판 */
export const scoreFlip = (): P.Part[] => [pp(at(rbox(0.05, 0.34, 0.72, 0.01), 0, 0.95, 0), 0x2a2e36), ...[-0.18, 0.18].flatMap((z, k) => [bx(0.012, 0.26, 0.26, k ? 0x2f66b8 : 0xc8413a, -0.03, 0.95, z), bx(0.004, 0.17, 0.05, 0xf7f5ee, -0.038, 0.95, z - 0.06), bx(0.004, 0.17, 0.05, 0xf7f5ee, -0.038, 0.95, z + 0.05)]), ...[-0.28, 0.28].map((z) => rod([0, 0.78, z], [0, 0.03, z], 0.014, 0x8a9098, 8)), ...[-0.28, 0.28].map((z) => rod([-0.2, 0.02, z], [0.2, 0.02, z], 0.014, 0x8a9098, 8))];

// ───────────── 에듀테크 · 시청각 · 무용 ─────────────
/** 큰 전자칠판(폭 z = w): 켜진 화면은 놓는 쪽이 얹는다. 받침 바퀴대 */
export const smartBoard = (w = 1.9): P.Part[] => { const h = w * 0.58, p: P.Part[] = [pp(at(rbox(0.07, h + 0.08, w + 0.08, 0.016), 0, 1.45, 0), 0x23262c, 0x15171b)]; for (const s of [-1, 1]) p.push(pp(at(rbox(0.06, 1.0, 0.08, 0.012), 0.05, 0.52, s * w * 0.3), 0xc9ced2, 0x9aa1a8), pp(at(rbox(0.62, 0.05, 0.08, 0.014), 0, 0.075, s * w * 0.3), 0xc9ced2, 0x9aa1a8), ...[-0.27, 0.27].map((x) => pp(at(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 14).rotateX(Math.PI / 2), x, 0.035, s * w * 0.3), 0x23262b))); p.push(bx(0.1, 0.02, w * 0.6, 0xb4bac0, -0.06, 1.45 - h / 2 - 0.05, 0), rod([-0.08, 1.45 - h / 2 - 0.03, -0.1], [-0.08, 1.45 - h / 2 - 0.03, 0.08], 0.008, 0x3a78d8, 8)); return p; };
/** 3D 프린터: 유리 상자 안 노즐과 만들다 만 모형 */
export const printer3d = (): P.Part[] => { const F = 0x2f343c, p: P.Part[] = [pp(at(rbox(0.44, 0.08, 0.44, 0.012), 0, 0.04, 0), F), pp(at(rbox(0.44, 0.05, 0.44, 0.012), 0, 0.52, 0), F), bx(0.004, 0.03, 0.12, 0x101317, -0.222, 0.045, 0.1), { key: 'moonGlow', g: at(box(0.002, 0.018, 0.09), -0.2245, 0.045, 0.1) }]; for (const x of [-0.2, 0.2]) for (const z of [-0.2, 0.2]) p.push(bx(0.028, 0.42, 0.028, F, x, 0.29, z)); p.push(bx(0.3, 0.012, 0.3, 0x6f8fb0, 0, 0.13, 0), rod([-0.19, 0.4, 0.02], [0.19, 0.4, 0.02], 0.008, null), bx(0.06, 0.07, 0.06, 0xd8dcde, 0.02, 0.38, 0.02), cy(0.012, 0.004, 0.03, 0xc9a24a, 0.02, 0.33, 0.02, 10), pp(at(new THREE.CylinderGeometry(0.03, 0.06, 0.12, 6), 0.02, 0.196, 0.02), 0xf08a2c, 0xc8641a), pp(at(new THREE.TorusGeometry(0.075, 0.03, 8, 24).rotateX(Math.PI / 2), 0, 0.58, 0), 0xf08a2c)); return p; };
/** 바퀴 로봇(코딩 교구) */
export const roverBot = (c = 0x4ac2b0): P.Part[] => [pp(at(rbox(0.2, 0.07, 0.15, 0.025, 2), 0, 0.075, 0), 0xf4f5f4, 0xcfd4d4), pp(at(sphere(0.07, 18, 12).scale(1, 0.8, 1), -0.02, 0.145, 0), c, dk(c, 0.7)), ...[-0.028, 0.028].map((z) => pp(at(sphere(0.013, 10, 8), -0.078, 0.16, z), 0x15181c)), rod([0.03, 0.19, 0], [0.05, 0.27, 0], 0.004, 0x6b7078), pp(at(sphere(0.012, 8, 6), 0.05, 0.275, 0), 0xe0463c), ...[-0.06, 0.06].flatMap((x) => [-0.085, 0.085].map((z) => pp(at(new THREE.CylinderGeometry(0.036, 0.036, 0.024, 18).rotateX(Math.PI / 2), x, 0.036, z), 0x2a2e35)))];
/** VR 고글(받침 위) */
export const vrHeadset = (): P.Part[] => [cy(0.07, 0.08, 0.015, 0xd9dcdc, 0, 0.008, 0, 20), rod([0, 0.015, 0], [0, 0.17, 0], 0.012, 0xd9dcdc, 8), pp(at(rbox(0.09, 0.1, 0.18, 0.036, 2), -0.05, 0.19, 0), 0xf0f1f0, 0xc9cdcd), pp(at(rbox(0.012, 0.075, 0.15, 0.005), -0.096, 0.19, 0), 0x1d2025), pp(at(new THREE.TorusGeometry(0.085, 0.013, 7, 24).rotateX(Math.PI / 2), 0.04, 0.2, 0), 0x3a3f47)];
/** 노트북(앞 = −x 앉는 쪽, 화면은 어둡게 절전) */
export const openLaptop = (c = 0xc4c9ce): P.Part[] => [pp(at(rbox(0.23, 0.014, 0.33, 0.005), 0, 0.008, 0), c, dk(c, 0.85)), bx(0.1, 0.001, 0.29, 0x2a2e35, 0.03, 0.0157, 0), bx(0.06, 0.001, 0.1, dk(c, 0.92), -0.07, 0.0157, 0), pp(at(rbox(0.01, 0.22, 0.33, 0.004), 0.145, 0.115, 0, 0, 0, -0.28), c, dk(c, 0.85)), pp(at(box(0.001, 0.19, 0.3), 0.1385, 0.115, 0, 0, 0, -0.28), 0x1f3350, 0x16233a)];
/** 콩주머니 의자 */
export const beanBag = (c: number): P.Part[] => [pp(at(lathe([[0.001, 0], [0.36, 0], [0.44, 0.1], [0.4, 0.26], [0.27, 0.42], [0.12, 0.56], [0.001, 0.6]], 26), 0, 0, 0), c, dk(c, 0.66)), pp(at(rbox(0.12, 0.04, 0.05, 0.015), 0, 0.6, 0, 0.4), dk(c, 0.8))];
/** 이동식 발레 바(길이 z = L) */
export const freeBarre = (L: number): P.Part[] => [...[1.05, 0.78].map((y) => rod([0, y, -L / 2], [0, y, L / 2], 0.02, 0xc99a62, 10)), ...[-1, 1].flatMap((s) => [rod([0, 0.04, s * (L / 2 - 0.15)], [0, 1.08, s * (L / 2 - 0.15)], 0.016, null), rod([-0.26, 0.02, s * (L / 2 - 0.15)], [0.26, 0.02, s * (L / 2 - 0.15)], 0.018, null)])];
/** 천장 레일 + 무대 조명 n 개(길이 x = L, 원점 = 천장) */
export function spotRail(L: number, n: number): P.Part[] {
  const K = 0x2a2d33, C = [0xf2d6a0, 0xe89ab0, 0x9ac8f0, 0xf2d6a0], p: P.Part[] = [bx(L, 0.03, 0.035, K, 0, -0.12, 0), ...[-0.45, 0, 0.45].map((k) => bx(0.012, 0.11, 0.012, K, k * L, -0.055, 0))];
  for (let k = 0; k < n; k++) { const x = -L / 2 + (L * (k + 0.5)) / n, a = 0.6; p.push(bx(0.02, 0.09, 0.02, K, x, -0.17, 0), pp(at(cyl(0.055, 0.07, 0.17, 16), x, -0.27, 0.035, 0, -a), K, 0x15171b), pp(at(cyl(0.062, 0.062, 0.004, 16), x, -0.342, 0.084, 0, -a), C[k % 4]!)); }
  return p;
}
/** 연극 탈 둘(웃는 얼굴·우는 얼굴, 벽걸이) */
export const theatreMasks = (): P.Part[] => { const p: P.Part[] = []; [[-0.17, 0xf6efdc, 1], [0.17, 0xd9b45a, -1]].forEach(([z, c, m]) => { p.push(pp(at(sphere(0.16, 22, 16).scale(0.34, 1.18, 0.9), -0.02, 1.7 - m! * 0.03, z!, 0, m! * 0.12), c!, dk(c!, 0.76)), ...[-0.055, 0.055].map((e) => pp(at(sphere(0.026, 10, 8).scale(0.3, 0.6, 1.2), -0.068, 1.74 - m! * 0.03, z! + e, 0, e > 0 ? 0.3 * m! : -0.3 * m!), 0x2a201a)), pp(at(new THREE.TorusGeometry(0.055, 0.012, 6, 16, Math.PI).rotateZ(m! > 0 ? Math.PI : 0).rotateY(Math.PI / 2), -0.064, m! > 0 ? 1.655 : 1.68, z!), 0x7a2a24)); }); return p; };
/** 천장 투사기 */
export const projector = (): P.Part[] => [rod([0, 0, 0], [0, -0.3, 0], 0.018, 0xc9ced2, 10), pp(at(rbox(0.3, 0.1, 0.36, 0.02), 0, -0.35, 0), 0xf0f1f0, 0xcfd3d3), pp(at(new THREE.CylinderGeometry(0.038, 0.038, 0.05, 18).rotateZ(Math.PI / 2), -0.165, -0.35, 0.08), 0x23262b), pp(at(new THREE.CylinderGeometry(0.028, 0.028, 0.052, 18).rotateZ(Math.PI / 2), -0.167, -0.35, 0.08), 0x6a8fb8)];

// ───────────── 정리 · 청소 ─────────────
/** 접이 사다리(A 자) */
export const stepLadder = (): P.Part[] => { const p: P.Part[] = []; for (const z of [-0.2, 0.2]) p.push(rod([-0.34, 0, z * 1.2], [-0.03, 1.2, z], 0.016, 0xc9ced2, 8), rod([0.34, 0, z * 1.2], [0.03, 1.2, z], 0.014, 0xaab0b6, 8)); for (let k = 0; k < 4; k++) { const t = (k + 0.6) / 4.4; p.push(pp(at(rbox(0.11, 0.022, 0.42, 0.006), -0.34 + t * 0.31, t * 1.2, 0), 0x4a5058)); } p.push(pp(at(rbox(0.2, 0.026, 0.42, 0.008), 0, 1.21, 0), 0xd8483a)); return p; };
/** 청소 수레: 양동이 + 대걸레 + 분무기 */
export const mopBucket = (): P.Part[] => [pp(at(new THREE.CylinderGeometry(0.17, 0.13, 0.28, 20, 1, false), 0, 0.18, 0), 0x3a78c8, 0x27539a), cy(0.155, 0.155, 0.004, 0x9ac4d8, 0, 0.31, 0, 20), rod([0.06, 0.1, 0.02], [0.24, 1.36, 0.1], 0.013, 0xc9a26a, 8), pp(at(new THREE.CylinderGeometry(0.05, 0.12, 0.17, 12), 0.05, 0.36, 0.02), 0xe8e4d8, 0xb8b2a4), ...[0, 1, 2, 3].map((k) => pp(at(sphere(0.022, 8, 6), Math.cos(k * 1.57) * 0.12, 0.022, Math.sin(k * 1.57) * 0.12), 0x23262b))];
/** 접은 골판지 묶음(벽에 기댐) */
export const cardboardLean = (): P.Part[] => [0, 1, 2, 3, 4, 5].map((k) => pp(at(box(0.012, 0.78 + (k % 3) * 0.12, 0.72 + (k % 2) * 0.14), -0.05 - k * 0.022, 0.42 + (k % 3) * 0.05, (k % 3 - 1) * 0.05, 0, 0, 0.12), [0xc9a070, 0xb98f5e, 0xd3ad7e][k % 3]!, 0x9a7448)).concat([bx(0.2, 0.02, 0.5, 0xe8e0c8, -0.1, 0.5, 0)]);
/** 곰 인형(앉음, 높이 0.34) */
export const plushBear = (c = 0xc99a6a): P.Part[] => { const L = dk(c, 1.25), p: P.Part[] = [pp(at(sphere(0.1, 16, 12).scale(0.95, 1.1, 1), 0, 0.1, 0), c, dk(c)), pp(at(sphere(0.085, 16, 12), -0.01, 0.255, 0), c, dk(c, 0.85)), pp(at(sphere(0.034, 10, 8), -0.082, 0.24, 0), L), pp(at(sphere(0.012, 8, 6), -0.114, 0.248, 0), 0x2a1c14), pp(at(sphere(0.06, 12, 9).scale(0.4, 1, 1), -0.085, 0.11, 0), L)]; for (const s of [-1, 1]) p.push(pp(at(sphere(0.03, 10, 8), 0.0, 0.33, s * 0.06), c), pp(at(sphere(0.01, 8, 6), -0.082, 0.275, s * 0.032), 0x1c1410), pp(at(sphere(0.042, 10, 8).scale(1.3, 0.9, 0.9), -0.09, 0.04, s * 0.07), c, dk(c)), pp(at(sphere(0.034, 10, 8).scale(0.9, 1.5, 0.9), -0.03, 0.14, s * 0.11, 0, s * 0.4), c, dk(c))); p.push(pp(at(rbox(0.02, 0.03, 0.075, 0.008), -0.085, 0.178, 0), 0xc8413a)); return p; };
