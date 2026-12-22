// 교무실 가구 한 벌(T5-81, SPACES office '실제 모습'): 칸막이 책상·모니터·사무용 의자·섬 끝 칸막이·책상 위 살림·큰 작업대·흰 의자.
// 모양은 전부 박스·원기둥 조합 + 버텍스 색(재질 'props')이라 방 묶음 하나에 합쳐진다. 켜진 화면만 'uiGlow'(버텍스 색 발광).
import * as THREE from 'three';
import { PAL } from '../art/palette';
import { box, rbox, cyl, sphere, paint, at } from '../art/geo';
import * as P from '../art/props';

const pp = (g: THREE.BufferGeometry, c: number, bottom?: number): P.Part => ({ key: 'props', g: paint(g, c, bottom) });
const bx = (w: number, h: number, d: number, c: number, x: number, y: number, z: number, bottom?: number): P.Part => pp(at(box(w, h, d), x, y, z), c, bottom);
/** 기울인 상자: rz = z축 회전(등받이), rx = x축, ry = y축 */
const bxr = (w: number, h: number, d: number, c: number, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, bottom?: number): P.Part => pp(at(box(w, h, d), x, y, z, ry, rx, rz), c, bottom);
/** 부품 묶음을 통째로 옮긴다(회전 뒤 이동) */
export const shift = (parts: P.Part[], x: number, y: number, z: number, ry = 0): P.Part[] => parts.map((p) => ({ key: p.key, g: at(p.g, x, y, z, ry) }));

export const DESK_TOP = 0.74;
const FAB = PAL.screenFab, FAB_D = 0x74889c, TRIM = PAL.trimWhite, PANEL = 0xc3c4c2;

/** 교무실 의자(앞 = -x): 흰 뼈대 + 회색 망사 등판 + 머리 받침 + 흰 다섯 갈래 다리. seat = 방석 색(회색 / 파랑) */
export function officeChair(seat = 0x7c828a): P.Part[] {
  const M = 0x8f959c, W = 0xe6e7e6, D = 0x3b4047, t = -0.12;
  const p: P.Part[] = [
    bx(0.47, 0.06, 0.46, seat, 0, 0.47, 0), bx(0.4, 0.03, 0.4, W, 0, 0.425, 0),
    bxr(0.025, 0.48, 0.4, M, 0.235, 0.82, 0, 0, 0, t, 0x7a8087),                               // 망사 등판
    bxr(0.035, 0.52, 0.03, W, 0.24, 0.82, -0.21, 0, 0, t), bxr(0.035, 0.52, 0.03, W, 0.24, 0.82, 0.21, 0, 0, t),
    bxr(0.035, 0.03, 0.44, W, 0.27, 1.07, 0, 0, 0, t), bxr(0.035, 0.05, 0.44, W, 0.21, 0.57, 0, 0, 0, t),
    bxr(0.04, 0.09, 0.23, M, 0.285, 1.175, 0, 0, 0, t, 0x737981), bx(0.03, 0.08, 0.06, W, 0.285, 1.11, 0),   // 머리 받침
    bx(0.05, 0.2, 0.06, W, 0.18, 0.5, 0),
    pp(at(cyl(0.026, 0.026, 0.3, 6), 0, 0.27, 0), 0xb8bcc2),
  ];
  for (const s of [-1, 1]) p.push(bx(0.035, 0.2, 0.035, W, 0.07, 0.57, s * 0.25), bx(0.25, 0.03, 0.065, D, 0.02, 0.68, s * 0.25));   // 팔걸이
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    p.push(bxr(0.27, 0.028, 0.04, W, Math.cos(a) * 0.14, 0.09, -Math.sin(a) * 0.14, a), bx(0.05, 0.07, 0.05, D, Math.cos(a) * 0.27, 0.035, -Math.sin(a) * 0.27));
  }
  return p;
}
/** 의자 등받이에 걸친 겉옷(검정 외투 / 크림 플리스). 원점·방향 = officeChair */
export function chairCoat(c: number, d: number): P.Part[] {
  return [
    bxr(0.09, 0.05, 0.47, c, 0.27, 1.08, 0, 0, 0, -0.12), bxr(0.03, 0.4, 0.46, c, 0.2, 0.87, 0, 0, 0, -0.12, d), bxr(0.04, 0.62, 0.48, c, 0.31, 0.77, 0, 0, 0, -0.12, d),
    bxr(0.07, 0.42, 0.09, d, 0.28, 0.8, 0.27, 0, 0.1, -0.12), bxr(0.07, 0.42, 0.09, d, 0.28, 0.8, -0.27, 0, -0.1, -0.12),
  ];
}

/** 모니터 한 대(책상 부품 좌표, 앞 = +x). w×h = 화면 판, z = 가운데, ry = 안쪽으로 살짝 튼 각도 */
function monitor(w: number, h: number, z: number, ry = 0): P.Part[] {
  const y = DESK_TOP + 0.12 + h / 2;
  return [
    bxr(0.022, h, w, 0x15181c, -0.2, y, z, ry), bxr(0.03, h * 0.5, w * 0.45, 0x1c1f24, -0.215, y, z, ry),
    bx(0.03, 0.17, 0.05, 0x22252a, -0.235, DESK_TOP + 0.09, z), bx(0.15, 0.012, 0.2, 0x22252a, -0.22, DESK_TOP + 0.006, z),
  ];
}
const MON = { a: [[0.56, 0.33, -0.3, -0.12], [0.56, 0.33, 0.3, 0.12]], b: [[0.6, 0.35, -0.2, -0.05], [0.32, 0.54, 0.38, 0.14]] } as const;
/** 켜 둔 화면(늦게까지 남은 자리). v = 책상 배치, m = 몇 번째 모니터, kind = 바탕·문서·남색 대시보드 */
export function monitorOn(v: 0 | 1, m: 0 | 1, kind: 'desk' | 'doc' | 'dash'): P.Part[] {
  const [w, h, z, ry] = MON[v ? 'b' : 'a'][m]!;
  const y0 = DESK_TOP + 0.12 + h / 2, p: P.Part[] = [];
  // 화면 위 (u 가로 −1..1, 오른쪽 = +) 조각 한 장. 화면 앞면은 +x, 보는 사람 왼쪽 = +z
  const quad = (u: number, q: number, uw: number, qh: number, c: number, lift = 0) => {
    const g = new THREE.PlaneGeometry(w * uw, h * qh);
    g.rotateY(Math.PI / 2); g.translate(0.0125 + lift, h * q, -w * u);
    p.push({ key: 'uiGlow', g: at(paint(g, c), -0.2, y0, z, ry) });
  };
  if (kind === 'doc') {
    quad(0, 0, 0.95, 0.96, 0xc9d3dc);
    quad(0, 0.45, 0.95, 0.06, 0x7f98b4, 0.001);
    for (let k = 0; k < 8; k++) quad(-0.06 - (k % 3) * 0.02, 0.32 - k * 0.09, 0.62 - (k % 3) * 0.1, 0.02, 0x7c8792, 0.001);
  } else if (kind === 'dash') {
    quad(0, 0, 0.95, 0.96, 0x18244e);
    quad(0, 0.44, 0.95, 0.08, 0xc9b65a, 0.001); quad(0, 0.05, 0.2, 0.36, 0x6a5ad0, 0.001); quad(0, 0.05, 0.14, 0.25, 0x18244e, 0.002);
    for (const u of [-0.3, 0, 0.3]) quad(u, -0.3, 0.12, 0.1, 0x3f9ac8, 0.001);
  } else {
    quad(0, 0, 0.95, 0.96, 0x4f8fc8);
    quad(0, -0.44, 0.95, 0.08, 0x274a70, 0.001); quad(0.12, 0.05, 0.55, 0.6, 0xdfe6ea, 0.001); quad(0.12, 0.31, 0.55, 0.07, 0x5f8f5a, 0.002);
    for (let k = 0; k < 5; k++) quad(-0.4, 0.36 - k * 0.15, 0.06, 0.08, [0xe8c65a, 0xe07a5a, 0xf0f0ea, 0x7fc07a, 0xc8a0d8][k]!, 0.001);
  }
  return p;
}

/** 칸막이 책상 한 자리: 1.4(z)×0.7(x) 흰 상판, 앞(-x)과 한쪽 옆(-z)에 칸막이(바닥에서 1.2m, 아래 밝은 회색 판 + 위 청회색 천 두 띠 + 흰 틀).
 *  앉는 사람은 +x 쪽에서 -x 를 본다. 섬에서는 마주 보는 두 자리의 앞 칸막이가 등을 맞댄다. bare = 책상 위 살림을 따로 놓을 때 */
export function deskUnit(chair = true, v = 0, bare = false): P.Part[] {
  const top = DESK_TOP;
  const p: P.Part[] = [
    bx(0.68, 0.03, 1.38, PAL.deskWhite, 0.02, top - 0.015, 0),
    bx(0.6, 0.71, 0.03, 0xd5d7da, 0.03, 0.355, 0.67),                                          // 옆 다리판
    bx(0.42, 0.58, 0.42, 0xe4e5e5, -0.02, 0.29, -0.43, 0xb9bcbf),                              // 이동 서랍
    bx(0.006, 0.006, 0.36, 0x9a9ea4, 0.193, 0.4, -0.43), bx(0.006, 0.006, 0.36, 0x9a9ea4, 0.193, 0.22, -0.43),
    // 앞 칸막이
    bx(0.026, 0.62, 1.34, PANEL, -0.335, 0.41, 0, 0x9fa09e),
    bx(0.03, 0.2, 1.34, FAB, -0.335, 0.845, 0, FAB_D), bx(0.03, 0.21, 1.34, FAB, -0.335, 1.06, 0, FAB_D),
    bx(0.045, 0.03, 1.42, TRIM, -0.335, 1.185, 0), bx(0.045, 1.2, 0.03, TRIM, -0.335, 0.6, 0.695), bx(0.045, 1.2, 0.03, TRIM, -0.335, 0.6, -0.695),
    // 옆 칸막이(상판 위, 앉는 쪽 끝에 흰 기둥)
    bx(0.64, 0.2, 0.026, FAB, 0.0, 0.845, -0.7, FAB_D), bx(0.64, 0.21, 0.026, FAB, 0.0, 1.06, -0.7, FAB_D),
    bx(0.68, 0.03, 0.042, TRIM, 0.01, 1.185, -0.7), bx(0.035, 1.2, 0.042, TRIM, 0.345, 0.6, -0.7),
    // 칸막이에 붙은 것: 시간표 · 자석 메모 · 콘센트 박스
    bx(0.006, 0.2, 0.15, 0xf4f2ec, -0.317, 1.05, 0.02), bx(0.006, 0.03, 0.15, 0x6aa84f, -0.315, 1.13, 0.02),
    bx(0.006, 0.07, 0.07, 0xf2d86a, -0.316, 1.08, -0.2), bx(0.006, 0.07, 0.07, 0xf0a8bc, -0.316, 0.99, -0.13),
    bx(0.03, 0.06, 0.2, 0xf2f2f0, -0.31, top + 0.05, 0.56),
    // 유선 전화
    bx(0.17, 0.05, 0.19, 0xe1e2e2, 0.06, top + 0.025, -0.56, 0xa8adb2), bx(0.05, 0.04, 0.19, 0x2f3237, 0.02, top + 0.07, -0.56), bx(0.07, 0.006, 0.09, 0x4a5058, 0.1, top + 0.052, -0.55),
    // 키보드 · 마우스
    bx(0.14, 0.016, 0.42, 0x2a2e35, 0.12, top + 0.008, 0), bx(0.1, 0.004, 0.38, 0x4a4f57, 0.12, top + 0.018, 0),
    pp(at(rbox(0.1, 0.03, 0.06, 0.012), 0.12, top + 0.015, 0.31), 0x33373e),
  ];
  if (!bare) p.push(...deskKit(0));
  for (const [w, h, z, ry] of MON[v ? 'b' : 'a']) p.push(...monitor(w, h, z, ry));
  if (chair) p.push(...shift(officeChair(), 0.72, 0, 0.15));
  return p;
}

/** 봉제 인형(원점 = 바닥): 둥근 몸 + 귀·배 */
export function plush(kind: number): P.Part[] {
  const [c, d, b] = [[0x8f7cc0, 0x6d5c9c, 0xd8cdea], [0xd98a48, 0xa8632c, 0xf3dfc0], [0xf0ece2, 0xcfc8b8, 0xe8b0b0], [0x6fa86a, 0x4c7f4c, 0xe8eccc]][kind % 4]!;
  const p: P.Part[] = [
    pp(at(sphere(0.085, 9, 7).scale(1, 0.9, 1.1), 0, 0.075, 0), c!, d), pp(at(sphere(0.068, 9, 7), 0.01, 0.185, 0), c!),
    pp(at(sphere(0.045, 7, 5).scale(0.5, 1, 1), 0.062, 0.075, 0), b!), pp(at(sphere(0.008, 5, 4), 0.074, 0.2, 0.025), 0x1c1e22), pp(at(sphere(0.008, 5, 4), 0.074, 0.2, -0.025), 0x1c1e22),
  ];
  for (const s of [-1, 1]) p.push(pp(at(kind % 2 ? sphere(0.026, 6, 5) : new THREE.ConeGeometry(0.024, 0.07, 6), 0, 0.245, s * 0.045), d!), pp(at(sphere(0.028, 6, 5), 0.05, 0.03, s * 0.07), d!));
  return p;
}
/** 꽂아 둔 책·바인더 한 무리(원점 = 바닥 가운데, 책등 = +x, 길이 z): 두께·높이가 제각각이고 끝 한 권은 기댄다 */
export function bookRow(len: number, seed: number, hMax = 0.3): P.Part[] {
  const C = [0xe9e4d6, 0x4c6f9c, 0xc6584a, 0xe2b64a, 0x6b9a68, 0x30343c, 0xd9d4c8, 0x8a6fa8, 0xd98a5a, 0xf2efe8];
  const p: P.Part[] = [];
  let z = -len / 2, k = seed;
  const r = () => { k = (k * 73 + 41) % 997; return k / 997; };
  while (z < len / 2 - 0.05) {
    const t = 0.018 + r() * 0.036, h = hMax * (0.72 + r() * 0.28), d = 0.17 + r() * 0.05, c = C[Math.floor(r() * C.length)]!;
    p.push(bx(d, h, t - 0.002, c, -0.11 + d / 2, h / 2, z + t / 2));
    if (t > 0.034) p.push(bx(0.002, h * 0.26, t * 0.62, 0xf6f3ea, d - 0.109, h * 0.66, z + t / 2));   // 책등 이름표
    z += t;
  }
  p.push(bxr(0.18, hMax * 0.8, 0.024, C[seed % C.length]!, -0.02, hMax * 0.385, z + 0.05, 0, -0.28));
  return p;
}
/** 책상 위 살림 여섯 벌(책상 부품 좌표). 모니터·키보드·전화를 피한 자리(z 0.45~0.65, 앞 가장자리) */
export function deskKit(n: number): P.Part[] {
  const top = DESK_TOP, p: P.Part[] = [];
  const mug = (c: number, x: number, z: number) => p.push(pp(at(cyl(0.038, 0.034, 0.09, 9), x, top + 0.045, z), c), pp(at(cyl(0.031, 0.031, 0.004, 9), x, top + 0.0905, z), 0x4a3426));
  const cal = (x: number, z: number) => p.push(bxr(0.006, 0.13, 0.17, 0xfaf8f2, x, top + 0.065, z, 0, 0, 0.3), bxr(0.008, 0.028, 0.17, 0xd9843a, x - 0.017, top + 0.118, z, 0, 0, 0.3), bxr(0.006, 0.13, 0.17, 0xe8e4da, x - 0.06, top + 0.065, z, 0, 0, -0.3));
  const sheets = (m: number, x: number, z: number) => { for (let k = 0; k < m; k++) p.push(bxr(0.21, 0.012, 0.3, k % 2 ? 0xf6f4ee : 0xe6e1d4, x + (k % 3) * 0.006, top + 0.006 + k * 0.012, z, (k % 3 - 1) * 0.05)); };
  switch (n % 6) {
    case 0: p.push(...shift(bookRow(0.2, 7 + n, 0.29), -0.2, top, 0.56)); cal(0.1, 0.58); break;
    case 1: {                                                                               // 흰 바구니 + 노란 티슈 + 로션
      const W = 0xf2f1ec;
      p.push(bx(0.3, 0.006, 0.2, W, 0.14, top + 0.006, 0.53));
      for (const s of [-1, 1]) p.push(bx(0.3, 0.075, 0.008, W, 0.14, top + 0.04, 0.53 + s * 0.1, 0xd4d2ca), bx(0.008, 0.075, 0.2, W, 0.14 + s * 0.15, top + 0.04, 0.53, 0xd4d2ca));
      p.push(bx(0.1, 0.012, 0.03, 0xd98a3a, 0.14, top + 0.082, 0.43));
      p.push(bx(0.12, 0.1, 0.12, 0xf0c83a, -0.14, top + 0.05, 0.6, 0xd0a020), bx(0.06, 0.03, 0.04, 0xfaf8f2, -0.14, top + 0.112, 0.6));
      p.push(pp(at(cyl(0.028, 0.034, 0.15, 8), -0.03, top + 0.075, 0.64), 0xf2d24a), pp(at(cyl(0.01, 0.016, 0.045, 6), -0.03, top + 0.172, 0.64), 0x2f4f9c));
      break;
    }
    case 2: p.push(...shift(plush(n % 4), -0.2, top, 0.6)); mug([0xf1e6d2, 0x7f9fd0, 0xd9776c][n % 3]!, 0.22, 0.45); sheets(4, 0.18, -0.36); break;
    case 3: for (let k = 0; k < 5; k++) p.push(bx(0.13, 0.1, 0.13, k % 2 ? 0xf6f5f1 : 0xe9e7e0, -0.16 + (k > 2 ? 0.02 : (k % 2) * 0.0), top + 0.05 + (k > 2 ? 0.1 : 0), 0.38 + (k > 2 ? k - 3 + 0.5 : k) * 0.135)); sheets(7, 0.18, 0.52); break;
    case 4: {                                                                               // 화분 + 3단 파란 서랍
      p.push(bx(0.24, 0.18, 0.2, 0x8fb6d8, -0.17, top + 0.09, 0.58, 0x6a94bc));
      for (let k = 0; k < 3; k++) p.push(bx(0.006, 0.045, 0.17, 0xc8def0, -0.047, top + 0.035 + k * 0.057, 0.58), bx(0.012, 0.01, 0.04, 0xf2f6fa, -0.042, top + 0.035 + k * 0.057, 0.58));
      p.push(pp(at(cyl(0.05, 0.04, 0.08, 8), 0.2, top + 0.04, 0.6), 0xc98a5a));
      for (let k = 0; k < 6; k++) { const a = k * 1.05; p.push(bxr(0.012, 0.17, 0.03, k % 2 ? 0x5f9a58 : 0x4a7f48, 0.2 + Math.cos(a) * 0.035, top + 0.15, 0.6 + Math.sin(a) * 0.035, -a, 0, -0.35)); }
      break;
    }
    default: p.push(...shift(bookRow(0.26, 31 + n, 0.31), -0.2, top, 0.5)); mug(0x6fa0a0, 0.24, 0.56); p.push(...pencils(0.02, 0.62)); sheets(3, 0.2, -0.36);
  }
  return p;
}
function pencils(x: number, z: number): P.Part[] {
  const p: P.Part[] = [pp(at(cyl(0.032, 0.03, 0.09, 8), x, DESK_TOP + 0.045, z), 0x3a3f47)];
  [0xd9503a, 0x2f5fae, 0xe8c04a, 0x3f8a52].forEach((c, k) => p.push(bxr(0.007, 0.15, 0.007, c, x + (k % 2 - 0.5) * 0.026, DESK_TOP + 0.115, z + (k > 1 ? 0.012 : -0.012), 0, (k % 2 - 0.5) * 0.3, (k - 1.5) * 0.12)));
  return p;
}

/** 섬 끝을 막는 칸막이 한 짝(원점 = 바닥 가운데, 면 = ±z, 폭 w, 높이 1.32): 아래 밝은 회색 판 · 위 청회색 두 띠 · 흰 틀과 걸레받이 */
export function endPanel(w = 0.74): P.Part[] {
  const H = 1.32, iw = w - 0.035;
  return [
    bx(0.035, H, 0.05, TRIM, -w / 2, H / 2, 0), bx(0.035, H, 0.05, TRIM, w / 2, H / 2, 0), bx(w, 0.035, 0.05, TRIM, 0, H - 0.0175, 0),
    bx(iw, 0.12, 0.044, TRIM, 0, 0.06, 0), bx(iw, 0.56, 0.03, PANEL, 0, 0.405, 0, 0xa5a6a3),
    bx(iw, 0.02, 0.036, TRIM, 0, 0.697, 0),
    bx(iw, 0.285, 0.03, FAB, 0, 0.855, 0, FAB_D), bx(iw, 0.275, 0.03, FAB, 0, 1.142, 0, FAB_D),
  ];
}

/** 원목(고무나무 집성) 큰 작업대: w(x)×len(z), 상판 0.72m, 두 장을 붙여 놓은 모양 + 흰 철제 다리 */
export function workTable(w: number, len: number): P.Part[] {
  const p: P.Part[] = [], T = [0xd6b27e, 0xcfa870, 0xdfc092, 0xc79e66, 0xdab888, 0xd2ac78], h = 0.72;
  const n = Math.round(w / 0.2), pw = w / n;
  for (const s of [-1, 1]) {
    const L = len / 2 - 0.004, zc = s * (len / 4);
    for (let i = 0; i < n; i++) {
      const cut = 0.34 + ((i * 37 + (s > 0 ? 5 : 0)) % 7) * 0.05;                               // 판재 이음 자리(줄마다 다르게)
      const segs: [number, number][] = [[0, cut], [cut, 1]];
      segs.forEach(([a, b], k) => p.push(bx(pw - 0.002, 0.045, (b - a) * L - 0.002, T[(i * 5 + k * 3 + (s > 0 ? 1 : 0)) % T.length]!, -w / 2 + pw * (i + 0.5), h - 0.0225, zc - L / 2 + ((a + b) / 2) * L)));
    }
    p.push(bx(w - 0.12, 0.05, 0.03, 0xe2e3e2, 0, h - 0.07, zc - L / 2 + 0.1), bx(w - 0.12, 0.05, 0.03, 0xe2e3e2, 0, h - 0.07, zc + L / 2 - 0.1));
    for (const a of [-1, 1]) for (const b of [-1, 1]) p.push(bx(0.05, h - 0.045, 0.05, 0xe2e3e2, a * (w / 2 - 0.08), (h - 0.045) / 2, zc + b * (L / 2 - 0.1), 0xb8babb));
  }
  return p;
}
/** 작업대 둘레 흰 의자(앞 = -x): 흰 플라스틱 껍데기(등판에 타원 구멍) + 회색 철제 다리 */
export function shellChair(): P.Part[] {
  const W = 0xf1f1ee, S = 0xd3d4d1, L = 0xa9adb2, t = -0.16;
  return [
    pp(at(rbox(0.44, 0.04, 0.44, 0.018), 0, 0.42, 0), W, S), bxr(0.05, 0.12, 0.4, W, 0.215, 0.49, 0, 0, 0, t, S),
    bxr(0.03, 0.09, 0.42, W, 0.245, 0.6, 0, 0, 0, t), bxr(0.03, 0.08, 0.42, W, 0.275, 0.77, 0, 0, 0, t),
    bxr(0.03, 0.12, 0.13, W, 0.26, 0.685, -0.145, 0, 0, t), bxr(0.03, 0.12, 0.13, W, 0.26, 0.685, 0.145, 0, 0, t),   // 가운데 손잡이 구멍을 남긴 등판
    ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].flatMap(([a, b]) => [bxr(0.026, 0.42, 0.026, L, a! * 0.185, 0.205, b! * 0.185, 0, b! * -0.06, a! * 0.06)]),
    bx(0.36, 0.02, 0.02, L, 0, 0.3, -0.18), bx(0.36, 0.02, 0.02, L, 0, 0.3, 0.18),
  ];
}
/** 흰 의자 등받이에 걸친 담요: 앞은 짧게, 뒤는 길게 흘러내린다 */
export function chairBlanket(c: number): P.Part[] {
  const d = new THREE.Color(c).multiplyScalar(0.8).getHex(), t = -0.16;
  return [
    bxr(0.075, 0.035, 0.46, c, 0.28, 0.815, 0, 0, 0, t), bxr(0.022, 0.24, 0.45, c, 0.235, 0.7, 0.005, 0, 0, t, d), bxr(0.024, 0.42, 0.46, c, 0.305, 0.61, -0.005, 0, 0, t, d),
    ...[-2, -1, 0, 1, 2].map((k) => bxr(0.012, 0.035, 0.03, d, 0.34, 0.39, k * 0.095, 0, 0, t)),
  ];
}
/** 뚜껑 열린 골판지 상자(원점 = 바닥). pens = 볼펜·마커가 든 상자 */
export function openCarton(w: number, h: number, d: number, pens = false): P.Part[] {
  const C = 0xc79a66, D = 0xa67c4c, I = 0x8a6438, p: P.Part[] = [bx(w - 0.012, 0.01, d - 0.012, I, 0, 0.008, 0)];
  for (const s of [-1, 1]) {
    p.push(bx(w, h, 0.008, C, 0, h / 2, s * (d / 2), D), bx(0.008, h, d, C, s * (w / 2), h / 2, 0, D));
    p.push(bxr(0.008, w * 0.34, d - 0.02, C, s * (w / 2 + w * 0.13), h - w * 0.07, 0, 0, 0, s * 1.15));
  }
  p.push(bx(w * 0.4, h * 0.22, 0.004, 0xf2efe6, w * 0.12, h * 0.5, d / 2 + 0.005), bx(w * 0.3, h * 0.12, 0.004, 0x6a4a2a, -w * 0.22, h * 0.72, d / 2 + 0.005));
  if (pens) for (let k = 0; k < 16; k++) {
    const a = ((k * 47) % 17) / 17 * 2.4 - 1.2, x = (((k * 29) % 13) / 13 - 0.5) * (w - 0.1), z = (((k * 53) % 11) / 11 - 0.5) * (d - 0.1), y = h * 0.62 + (k % 4) * 0.012;
    p.push(bxr(0.014, 0.014, 0.12, 0xe9eaec, x, y, z, a), bxr(0.0155, 0.0155, 0.034, k % 5 ? 0x24272d : 0x2f5fae, x + Math.sin(a) * 0.046, y, z + Math.cos(a) * 0.046, a));
  }
  return p;
}
/** 초록 플라스틱 평판 손수레(원점 = 바닥 가운데, 손잡이 = -z) */
export function flatCart(): P.Part[] {
  const G = 0x2f8a52, W = 0xe8e9e5, p: P.Part[] = [pp(at(rbox(0.52, 0.06, 0.8, 0.02), 0, 0.17, 0), G, 0x22683c), bx(0.42, 0.012, 0.68, 0x379a5e, 0, 0.202, 0)];
  for (const a of [-1, 1]) {
    for (const b of [-1, 1]) p.push(pp(at(cyl(0.055, 0.055, 0.035, 10).rotateZ(Math.PI / 2), a * 0.19, 0.055, b * 0.3), 0x2a2d32), bx(0.05, 0.06, 0.07, 0x9aa0a6, a * 0.19, 0.115, b * 0.3));
    p.push(bxr(0.03, 0.72, 0.03, W, a * 0.23, 0.56, -0.41, 0, -0.06), pp(at(sphere(0.03, 6, 5), a * 0.215, 0.92, -0.43), W));
  }
  p.push(bx(0.42, 0.03, 0.03, W, 0, 0.93, -0.43), bx(0.44, 0.025, 0.025, W, 0, 0.6, -0.41));
  return p;
}
/** 검은 전자레인지(앞 = -x): 유리문 + 조작판(파란 점 숫자) */
export function blackMicrowave(): P.Part[] {
  return [
    pp(at(rbox(0.36, 0.27, 0.5, 0.012), 0, 0.135, 0), 0x202327, 0x141619), bx(0.008, 0.2, 0.34, 0x0c0d10, -0.182, 0.14, -0.06),
    bx(0.008, 0.21, 0.1, 0x2c3036, -0.182, 0.14, 0.185), bx(0.02, 0.18, 0.016, 0x6a7078, -0.195, 0.14, 0.12),
    { key: 'uiGlow', g: at(paint(box(0.003, 0.018, 0.05), 0x5aa8e8), -0.188, 0.215, 0.185) },
  ];
}
/** 흰 라미네이터 */
export const laminator = (): P.Part[] => [
  pp(at(rbox(0.2, 0.1, 0.42, 0.02), 0, 0.05, 0), 0xf0f1f1, 0xcfd2d4), bx(0.08, 0.01, 0.34, 0x2f3a4a, -0.02, 0.104, 0), bx(0.09, 0.006, 0.36, 0x9aa0a6, -0.13, 0.045, 0),
];
/** 문서 파쇄기(베이지 몸 + 청록 머리) */
export const shredder = (): P.Part[] => [
  pp(at(rbox(0.44, 0.6, 0.38, 0.02), 0, 0.3, 0), 0xd9d1ba, 0xc2b99f), pp(at(rbox(0.46, 0.16, 0.4, 0.03), 0, 0.68, 0), 0xe4dcc6), bx(0.3, 0.02, 0.12, 0x2f6f8a, 0, 0.765, 0.02), bx(0.28, 0.008, 0.012, 0x16181c, 0, 0.778, 0.02),
];
