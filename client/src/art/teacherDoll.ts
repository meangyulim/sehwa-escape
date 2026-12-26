// 숨은 선생님 인형(T5-130, 12/26 선생님: "다른 선생님들의 이스터에그도 넣어볼까"). 손바닥만 한 두 등신 인형이 자기 방에 숨어 있다.
// 허락하신 선생님의 특징(머리·옷·좋아하는 것)만 캐릭터로 옮긴다. 생김새의 기준은 눌렀을 때 뜨는 그림(img/teachers/). 실명·사진은 어디에도 없다.
import * as THREE from 'three';
import { at, capsule, cyl, rbox, sphere } from './geo';
import type { Part } from './props';
import { hairShell, hairTail, type HairShell } from './hair';
import { AREA, BASE, C, CY, DOLL_SCALE, R, assemble, ball, disc, fingers, flip, label, lathe, limb, lining, move, on, patch, picture, skull, stand, type Prof, type V3 } from './dollKit';

export type DollId = 'chem' | 'pe';
type Hem = [number, number][];
const ramp = THREE.MathUtils.smoothstep;
const put = (x: number, y: number, z: number, e: readonly [number, number, number], k: number): THREE.Matrix4 => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...e)), new THREE.Vector3(k, k, k));

// ---- 함께 있는 것들 ----
/** 설인 인형 */
function snowman(big: Part[], fine: Part[]): void {
  const W = 0xfbfdff, W2 = 0xd5e3ef, B = 0xa9cbee, B2 = 0x86aeda;
  big.push(C(ball(0, 0, 0, 0.12, 1, 1.12, 0.86, 16), W, W2));
  for (let i = 0; i < 96; i++) {      // 털: 아래로 누운 작은 뿔들
    const u = 1 - 2 * ((i + 0.5) / 96), a = i * 2.39996, q = Math.sqrt(1 - u * u), d = new THREE.Vector3(Math.sin(a) * q, u, Math.cos(a) * q);
    if (d.z > 0.45 && d.y > -0.22 && Math.abs(d.x) < 0.74 && d.y < 0.74) continue;
    const g = new THREE.ConeGeometry(0.024, 0.062, 5, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().add(new THREE.Vector3(0, -1.05, 0)).normalize()));
    g.translate(d.x * 0.11, d.y * 0.124, d.z * 0.096); fine.push(C(g, i % 4 ? W : 0xe6f1f9, i % 3 ? W2 : W));
  }
  fine.push(C(ball(0, 0.032, 0.078, 0.078, 1.08, 0.92, 0.42, 14), B, B2), C(ball(0, 0.0095, 0.1125, 0.017, 1.15, 0.62, 0.25, 9), 0xb5505a));
  for (const s of [-1, 1]) {
    fine.push(C(limb([[s * 0.021, 0.04, 0.1105], [s * 0.034, 0.053, 0.1075], [s * 0.047, 0.041, 0.1035]], () => 0.0038, 5, 5), 0x1d2433));      // 웃는 눈
    fine.push(C(ball(s * 0.056, 0.019, 0.099, 0.013, 1.2, 0.75, 0.35, 7), 0xf4a9b6), C(at(new THREE.ConeGeometry(0.0062, 0.015, 4), s * 0.013, 0.0045, 0.1165, 0, Math.PI), 0xffffff));
    big.push(C(limb([[s * 0.055, 0.115, 0.01], [s * 0.083, 0.142, 0.012], [s * 0.084, 0.172, 0.014]], (t) => 0.017 * (1 - t * 0.8), 5, 7), B, B2),
      C(at(capsule(0.031, 0.05, 2, 7), s * 0.126, -0.012, 0.038, 0, -0.35, s * 0.62), W, W2), C(ball(s * 0.058, -0.125, 0.05, 0.041, 0.95, 0.72, 1.25, 9), W, W2));
  }
}
/** 하치와레(선생님이 좋아하는 캐릭터, 12/26 선생님이 그대로 써 달라고 하심). 공식 그림·모델을 쓰지 않고 직접 빚은 것. 빼려면 chem() 에서 이 함수를 부르는 줄만 지운다 */
function hachiware(big: Part[], fine: Part[]): void {
  const W = 0xffffff, W2 = 0xe6e6ee, B = 0x6fa6e2, B2 = 0x4f86cc, K = 0x231f2b, HX = 0.104, HY = 0.083, HZ = 0.086, CH = 0.152, D = Math.PI / 180;
  const face = (az: number, el: number, k = 1): V3 => [Math.sin(az * D) * Math.cos(el * D) * HX * k, CH + Math.sin(el * D) * HY * k, Math.cos(az * D) * Math.cos(el * D) * HZ * k];
  const head = sphere(1, 20, 14); head.scale(HX, HY, HZ); big.push(C(at(head, 0, CH, 0), W, W2), C(ball(0, 0.066, 0, 0.062, 1.02, 0.92, 0.9, 13), W, W2));
  // 머리 무늬: 이마 가운데에서 갈라져 양옆으로 내려오는 八자까지만 덮는 껍질
  const HEM: Prof = [[0, 80], [8, 66], [20, 47], [38, 30], [58, 17], [84, 5], [120, -6], [180, -12]];
  const hem = (az: number): number => { const x = Math.abs(az); for (let i = 1; i < HEM.length; i++) { const [a0, e0] = HEM[i - 1]!, [a1, e1] = HEM[i]!; if (x <= a1) return e0 + (e1 - e0) * (x - a0) / (a1 - a0); } return -12; };
  const n = 40, m = 5, pos: number[] = [], idx: number[] = [];
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const az = -180 + 360 * i / n, e = hem(az), q = j / m; pos.push(...face(az, e + (90 - e) * q, 1.012 + 0.018 * Math.min(1, q * 4))); }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, c = a + n + 1; idx.push(a, a + 1, c, c, a + 1, c + 1); }
  const cap = new THREE.BufferGeometry(); cap.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cap.setIndex(idx); cap.computeVertexNormals(); fine.push(C(cap, B, B2));
  for (const s of [-1, 1]) {
    big.push(C(at(lathe([[0.036, 0], [0.027, 0.022], [0.0135, 0.043], [0.0062, 0.05], [0, 0.0515]], 0, 0.6, 10), s * 0.06, CH + 0.056, 0.004, 0, 0, -s * 0.42), B, B2));
    const [ex, ey, ez] = face(s * 27, 2), [cx, cy, cz] = face(s * 45, -13);
    fine.push(C(ball(ex, ey, ez, 0.0135, 0.92, 1.08, 0.5, 8), K), C(ball(ex - 0.0035, ey + 0.005, ez + 0.0062, 0.0042, 1, 1, 1, 5), 0xffffff));
    fine.push(C(at(ball(0, 0, 0, 0.0145, 1.15, 0.72, 0.3, 8), cx, cy, cz, s * 0.75), 0xf8a9b0), C(limb([face(0, -9, 1.01), face(s * 4, -13.5, 1.012), face(s * 9.5, -10, 1.01)], () => 0.0021, 5, 5), K));
    big.push(C(at(capsule(0.0165, 0.024, 2, 7), s * 0.066, 0.078, 0.022, 0, -0.5, s * 0.85), W, W2), C(ball(s * 0.029, 0.018, 0.012, 0.0225, 1, 0.86, 1.15, 8), W, W2));
  }
  big.push(C(limb([[0.03, 0.04, -0.045], [0.076, 0.046, -0.066], [0.104, 0.085, -0.056], [0.1, 0.122, -0.05]], (t) => 0.0145 * (1 - 0.35 * t ** 3), 7, 7), B, B2));
}
/** 삼각 플라스크(높이 0.19): 아래는 물약, 위는 맑은 유리. 원점 = 바닥 가운데. 투명 재질을 쓰지 않고 색으로 나눈다 */
const FLASK = { r: (y: number): number => 0.07 - 0.05 * THREE.MathUtils.clamp((y - 0.014) / 0.106, 0, 1), fill: 0.066 };
function flask(x: number, y: number, z: number, fine: Part[]): void {
  const { r, fill } = FLASK, mv = (g: THREE.BufferGeometry): THREE.BufferGeometry => at(g, x, y, z);
  fine.push(C(mv(lathe([[0, 0], [0.062, 0], [0.07, 0.014], [r(fill), fill], [0, fill]], 0, 1, 18)), 0xff9fc0, 0xe0608f), C(mv(lathe([[r(fill), fill], [0.02, 0.12], [0.02, 0.158], [0.027, 0.163], [0.027, 0.171], [0.018, 0.172], [0, 0.166]], 0, 1, 18)), 0xeaf7fb, 0xbfdde8));
  fine.push(C(mv(limb([[-r(0.02) * 0.62, 0.02, r(0.02) * 0.8], [-r(0.06) * 0.62, 0.06, r(0.06) * 0.8], [-r(0.1) * 0.6, 0.1, r(0.1) * 0.82]], () => 0.0042, 5, 5)), 0xffffff));      // 유리에 비친 빛
  for (const h of [0.03, 0.048, 0.08]) fine.push(C(mv(at(rbox(0.02, 0.0036, 0.004, 0.001), 0.012, h, r(h) + 0.001)), 0xffffff));      // 눈금
  for (const [bx, by, bz, q] of [[-0.018, 0.034, 0.055, 0.0075], [0.026, 0.022, 0.056, 0.006], [0.004, 0.205, 0.006, 0.0125], [-0.016, 0.238, 0.004, 0.009], [0.014, 0.262, 0, 0.0065]] as const) fine.push(C(mv(ball(bx, by, bz, q, 1, 1, 1, 7)), 0xffd3e2, 0xffa9c6));      // 보글보글
}
/** 바닥에 핀 데이지 한 송이 */
function daisy(x: number, z: number, r: number, fine: Part[]): void {
  for (let i = 0; i < 9; i++) { const g = sphere(r * 0.42, 5, 4); g.scale(0.55, 0.3, 1.2); g.translate(0, 0, r * 0.62); g.rotateY((i / 9) * Math.PI * 2); g.rotateX(0.55); fine.push(C(at(g, x, r * 0.62, z), 0xffffff, 0xe6e3ec)); }
  const c = sphere(r * 0.36, 7, 5); c.rotateX(0.55); fine.push(C(at(c, x, r * 0.72, z + r * 0.05), 0xf4c542, 0xd99a26), C(ball(x + r * 0.8, r * 0.16, z - r * 0.35, r * 0.6, 1.2, 0.3, 0.6, 6), 0x6f9a5d));
}

// ---- 화학 선생님: 긴 생머리와 비치는 앞머리, 실험복. 한 손은 실험복 주머니에 넣고 한 손은 삼각 플라스크를 들고 편하게 섰다(12/26 선생님: "일반적인 포즈로"). 설인 인형과 하치와레는 발 앞에 있다 ----
function chem(): THREE.Group {
  const SKIN = 0xffdcc6, SKIN2 = 0xf6bda2, KNIT = 0x8fa37c, KNIT2 = 0x6c8160, COAT = 0xfbf6ec, COAT2 = 0xdedad6, PANTS = 0x575058, PANTS2 = 0x413c44, GOLD = 0xefc65f, SHOE = 0xf6ead6, SHOE2 = 0xd6c4a8;
  const big: Part[] = [], fine: Part[] = [];
  for (const s of [-1, 1]) {
    big.push(C(at(cyl(0.068, 0.062, 0.16, 12), s * 0.068, 0.12, 0), PANTS, PANTS2), C(ball(s * 0.072, 0.036, 0.024, 0.066, 0.88, 0.58, 1.3, 12), SHOE, SHOE2));
    const so = cyl(0.062, 0.062, 0.014, 16); so.scale(0.94, 1, 1.34); big.push(C(at(so, s * 0.072, 0.008, 0.024), 0x6b4a3c));
    fine.push(C(at(rbox(0.05, 0.008, 0.012, 0.003), s * 0.072, 0.071, 0.05, 0, 0.5), GOLD));
  }
  // 초록 골지 니트 · 허리띠 · 리본 목걸이
  big.push(C(lathe([[0, 0.17], [0.15, 0.172], [0.166, 0.22], [0.158, 0.3], [0.13, 0.4], [0.08, 0.455], [0, 0.465]]), KNIT, KNIT2));
  const nk = new THREE.TorusGeometry(0.08, 0.02, 7, 20); nk.scale(1.04, 1, 0.9); nk.rotateX(Math.PI / 2 - 0.1); big.push(C(at(nk, 0, 0.447, 0), KNIT, KNIT2));
  for (let i = -3; i <= 3; i++) fine.push(C(limb([[i * 0.017, 0.4, 0.118 - Math.abs(i) * 0.0032], [i * 0.0185, 0.33, 0.139 - Math.abs(i) * 0.0036], [i * 0.0195, 0.225, 0.1445 - Math.abs(i) * 0.0038]], () => 0.0036, 4, 4), KNIT2));
  const belt = cyl(0.167, 0.167, 0.024, 22); belt.scale(1, 1, 0.87); big.push(C(at(belt, 0, 0.192, 0), 0x3a2f33)); fine.push(C(at(rbox(0.036, 0.03, 0.01, 0.004), 0, 0.192, 0.146), GOLD));
  for (const s of [-1, 1]) {
    const w = new THREE.TorusGeometry(0.0125, 0.0036, 5, 10); w.scale(1.25, 0.8, 1);
    fine.push(C(at(w, s * 0.0145, 0.408, 0.135, 0, -0.35, s * 0.35), GOLD), C(limb([[0, 0.407, 0.136], [s * 0.008, 0.391, 0.142]], () => 0.003, 2, 4), GOLD));
  }
  // 실험복: 앞이 열린 겉옷 + 앞단 + 깃 + 주머니의 펜
  const PROF: Prof = [[0.2, 0.112], [0.196, 0.2], [0.181, 0.3], [0.15, 0.395], [0.1, 0.45]], OPEN = 0.9;
  big.push(C(lathe(PROF, OPEN), COAT, COAT2), C(lining(lathe(PROF.map(([r, y]) => [r - 0.009, y] as const), OPEN)), COAT2));
  for (const s of [-1, 1]) {
    const a = s * OPEN / 2, e = (r: number, y: number, o = 0): V3 => [Math.sin(a) * (r + o), y, Math.cos(a) * (r + o) * 0.86];
    big.push(C(limb([e(0.2, 0.112), e(0.196, 0.2), e(0.181, 0.3), e(0.15, 0.395, 0.004)], () => 0.0095, 8, 6), COAT, COAT2));
    fine.push(C(limb([e(0.177, 0.312, 0.008), e(0.166, 0.36, 0.014), e(0.12, 0.44, 0.016)], (t) => 0.01 + 0.015 * Math.sin(Math.PI * Math.min(1, t * 1.05)), 7, 6), 0xffffff, 0xe6e1da));
  }
  const px = Math.sin(0.86) * 0.203, pz = Math.cos(0.86) * 0.203 * 0.86;
  fine.push(C(at(rbox(0.074, 0.068, 0.014, 0.006), px, 0.2, pz, 0.94), 0xffffff, COAT2));
  for (const [o, col] of [[-0.012, 0x4d5f8c], [0.012, 0xb99ad0]] as const) fine.push(C(at(capsule(0.0075, 0.04, 2, 6), px + o * 0.6, 0.243, pz - o * 0.8), col));
  // 팔: 어깨에서 몸을 따라 내려온다(12/26 선생님: "팔이 너무 이상"). 한 손은 주머니에, 다른 손은 팔꿈치를 굽혀 플라스크를 든다. 걷어 올린 소매
  const SL = (t: number) => 0.05 - 0.007 * t, CUFF = 0.0465, WR = 0.0265;
  const sleeve = (pts: readonly V3[], c0: V3, c1: V3): void => {      // 소매 + 접어 올린 단 + 단 속을 채우는 마개(비어 있으면 외곽선의 검은 안면이 보인다)
    big.push(C(ball(pts[0]![0], pts[0]![1], pts[0]![2], 0.051, 1, 1, 1, 12), COAT), C(limb(pts, SL, 12, 12), COAT, COAT2), C(limb([c0, c1], () => CUFF, 1, 14), 0xffffff, COAT2));
    fine.push(C(ball((c0[0] + c1[0]) / 2, (c0[1] + c1[1]) / 2, (c0[2] + c1[2]) / 2, CUFF - 0.004, 1, 1, 1, 12), COAT2));
  };
  sleeve([[-0.136, 0.395, 0], [-0.196, 0.345, -0.004], [-0.234, 0.277, 0.002], [-0.228, 0.226, 0.05]], [-0.2315, 0.244, 0.033], [-0.2265, 0.221, 0.056]);
  big.push(C(limb([[-0.229, 0.232, 0.045], [-0.212, 0.205, 0.078], [-0.193, 0.178, 0.09]], (t) => WR - 0.008 * t, 4, 10), SKIN, SKIN2));
  // 주머니: 손이 들어가 불룩하다. 입구 솔기
  big.push(C(at(rbox(0.112, 0.096, 0.052, 0.02), -0.182, 0.156, 0.088, -1.06), 0xffffff, COAT2)); fine.push(C(at(rbox(0.114, 0.011, 0.055, 0.005), -0.182, 0.198, 0.088, -1.06), COAT2));
  const [qx, qy, qz] = [0.168, 0.25, 0.214];      // 플라스크 바닥 가운데
  sleeve([[0.136, 0.395, 0], [0.2, 0.342, 0], [0.244, 0.274, 0.028], [0.232, 0.302, 0.112]], [0.2395, 0.287, 0.086], [0.23, 0.306, 0.119]);
  big.push(C(limb([[0.234, 0.298, 0.105], [0.226, 0.328, 0.158], [0.214, 0.35, 0.196]], () => WR, 4, 10), SKIN, SKIN2), C(at(ball(0, 0, 0, 0.034, 0.78, 1.12, 0.95, 12), 0.2105, 0.357, 0.209, 0.35), SKIN, SKIN2));
  fingers(big, SKIN, [0, 1, 2, 3].map((i): V3[] => { const y = 0.386 - i * 0.0185, r = FLASK.r(y - qy) + 0.0095, p = (d: number, k = 1): V3 => [qx + Math.sin(d) * r * k, y - (k - 1) * 0.02, qz + Math.cos(d) * r * k]; return [p(1.5, 1.2), p(0.8, 1.04), p(-0.1 - (i % 3 === 0 ? 0 : 0.2))]; }), 0.0118);
  flask(qx, qy, qz, fine);
  const yb: Part[] = [], yf: Part[] = [], ym = put(0.075, 0.113, 0.262, [0, -0.06, 0], 0.73); snowman(yb, yf); big.push(...move(yb, ym)); fine.push(...move(yf, ym));
  // 머리: 가운데에서 갈라져 양쪽 모두 귀를 덮고 어깨까지 한 면으로 이어진다. (12/26 선생님: "왜 옆이 자꾸 비지" — 앞머리 끝과 옆머리 사이에 살이 드러나지 않게 볼을 감싼다. 끝은 어깨에서 바깥으로 말린다)
  const hb: Part[] = [], hf: Part[] = [], [b, d, h] = [0x3d302e, 0x1a1312, 0x87695c];
  // 정수리에서 귀까지는 한 겹, 그 아래는 물결치는 굵은 가닥(12/26 선생님: "이런 느낌이면 좋겠는데 귀엽고", "웨이브 표현이 안되나"). 가닥은 한 번 들어갔다 나오고 끝이 바깥으로 말린다
  hb.push({ key: 'c', g: hairShell({
    c: [0, CY + 0.004, -0.008], r: [R * 1.09, R * 1.08, R * 1.1], skin: { c: [0, CY, 0], r: R }, groove: 0.0075, tip: 0.04, hang: 0.55, thick: 0.03, base: b, dark: d, hi: h, streak: [0.24, 0.3], sheen: [42, 0.42], pole: [6, 76], locks: 25, seg: 4, rows: 9, seed: 9,
    hem: [[-180, -40], [-100, -38], [-76, -34], [-64, -26], [-54, -10], [-45, 6], [-36, 19], [-22, 31], [0, 36], [22, 30], [36, 18], [44, 4], [52, -12], [62, -26], [76, -34], [100, -38], [180, -40]],
    lift: (v) => 0.02 * ramp(v.y, 0.35, 0.9),
  }) });
  /** 물결 가닥: az = 둘레의 자리(도), end = 끝 높이, w = 굵기, k = 물결의 시작, back = 어깨에서 뒤로 넘어가는 각도(팔을 가리지 않는다), wide = 아래로 갈수록 벌어지는 폭(팔 바깥으로 긴 머리가 보인다), flick = 끝이 말리는 정도 */
  const curl = (az: number, end: number, w: number, k: number, back = 0, wide = 0, flick = 1): void => {
    const pts: V3[] = [on(az * 0.86, 30, 0.004), on(az * 0.96, 8, 0.016)], n = 9, y0 = CY - 0.045;
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = (az + Math.sign(az) * back * ramp(t, 0.26, 0.68)) * Math.PI / 180, sx = Math.sin(a), cz = Math.cos(a), swing = 0.024 * Math.sin(k + t * 7.4) * ramp(t, 0.08, 0.4), out = R * 1.045 + swing + 0.06 * flick * ramp(t, 0.8, 1) + wide * ramp(t, 0.35, 0.75) - 0.012 * t, side = 0.018 * Math.cos(k + t * 7.4) * ramp(t, 0.15, 0.5);
      pts.push([sx * out + cz * side, y0 + (end - y0) * t + 0.03 * flick * ramp(t, 0.9, 1), cz * out - sx * side - 0.008]);
    }
    hb.push({ key: 'c', g: hairTail(pts, (t) => w * (0.5 + 0.55 * ramp(t, 0.05, 0.4)) * (1 - 0.86 * ramp(t, 0.74, 1)), 2, 0.0065, b, d, h, 13, 1) });
  };
  for (const [az, end, w, k, back, wide, flick] of [[50, 0.37, 0.037, 0.9, 9, -0.004, 0.25], [66, 0.235, 0.045, 1.7, 35, 0.036, 1], [84, 0.225, 0.045, 0.2, 31, 0.04, 1], [103, 0.225, 0.044, 1.4, 25, 0.024, 1], [123, 0.22, 0.044, 0.1, 18, 0.01, 1], [143, 0.22, 0.044, 1.6, 11, 0, 1], [162, 0.215, 0.044, 0.5, 5, 0, 1]] as const) for (const s of [1, -1]) curl(az * s, end, w, k + (s < 0 ? 0.3 : 0), back, wide, flick);
  curl(180, 0.22, 0.044, 1.9);
  const strand = (pts: readonly V3[], w: number): void => { hf.push({ key: 'c', g: hairTail(pts, (t) => w * (0.55 + 0.6 * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.08))) * (1 - 0.97 * ramp(t, 0.5, 1)), 1, 0.0016, b, d, h, 7, 0.5) }); };
  // 비치는 앞머리: [뿌리 방위각, 끝 방위각, 끝 높이각, 굵기]
  for (const [a0, a1, e1, w] of [[-2, -5, 8, 0.0098], [-1, -1.5, 12, 0.0076], [5, 8.5, 9, 0.0098], [8, 12.5, 12, 0.0076], [-9, -14.5, 8, 0.0098], [-11, -18, 11.5, 0.0076], [13, 21, 7, 0.0102], [16, 24.5, 10.5, 0.0076], [-17, -27, 5, 0.0105], [-20, -31, 9, 0.0078], [21, 32, 3, 0.0108], [25, 36.5, 7, 0.008], [-25, -38.5, -1, 0.012], [30, 41, -3, 0.012], [-30, -45, -20, 0.0145], [34, 46, -22, 0.0145]] as const) {
    const m = (t: number): number => a0 + (a1 - a0) * t ** 1.15, el = (t: number): number => 60 + (e1 - 60) * t;
    strand([on(m(0), el(0), 0.012), on(m(0.33), el(0.33), 0.0265), on(m(0.68), el(0.68), 0.0225), on(m(1), el(1), 0.0085)], w * 1.12);
  }
  const tilt = new THREE.Matrix4().makeTranslation(0, 0.46, 0).multiply(new THREE.Matrix4().makeRotationZ(0.035)).multiply(new THREE.Matrix4().makeTranslation(0, -0.46, 0)), sk = skull(0.17, true);
  sk.applyMatrix4(tilt); big.push(...move(hb, tilt)); fine.push(...move(hf, tilt));
  // 발치: 하치와레와 데이지
  const cb: Part[] = [], cf: Part[] = [], cm = put(-0.125, 0, 0.255, [0, 0.08, 0], 0.84); hachiware(cb, cf); big.push(...move(cb, cm)); fine.push(...move(cf, cm));
  daisy(0.235, 0.205, 0.034, fine); daisy(0.285, 0.12, 0.028, fine); daisy(0.165, 0.272, 0.026, fine);
  flip(big); flip(fine); const pic = [flip([{ key: 'c', g: sk }])[0]!.g];
  stand(big, pic, 0x8b8590, 0x625d69, 0x9d97a2);
  return assemble(big, fine, pic, picture({ skin: SKIN, blush: 1, brow: 0.0042, big: 1, lash: true, open: false }, (g) => label(g, '화학 선생님')));
}

// ---- 체육 선생님: 파란 농구 유니폼, 한 손은 브이, 옆구리에 공 ----
function pe(): THREE.Group {
  const U = 0.06, BLUE = 0x3565e0, BLUE2 = 0x274fbd, BLACK = 0x3a3640, BLACK2 = 0x27242c, WHITE = 0xfdfcf8, SK = 0xffd9bd, SK2 = 0xefb592, RED = 0xd2423f, SKY = 0x86bdf0;      // U = 다리가 긴 만큼
  const big: Part[] = [], fine: Part[] = [];
  for (const s of [-1, 1]) {
    const x = s * 0.074, sleeve = s < 0;      // 보는 쪽 왼다리에만 검은 토시
    big.push(C(at(cyl(0.056, 0.05, 0.145, 12), x, 0.165, 0), sleeve ? BLACK : SK, sleeve ? BLACK2 : SK2), C(at(cyl(0.054, 0.056, 0.06, 12), x, 0.095, 0), WHITE, 0xdfe2ea), C(ball(x * 1.05, 0.046, 0.024, 0.068, 0.94, 0.7, 1.32, 12), 0xffffff, 0xcfd2da));
    const so = cyl(0.066, 0.066, 0.02, 18); so.scale(0.97, 1, 1.36); big.push(C(at(so, x * 1.05, 0.01, 0.024), RED, 0xa92c2c));
    for (let i = 0; i < 3; i++) fine.push(C(limb([[x * 1.05 - 0.022, 0.083 - i * 0.008, 0.056 + i * 0.016], [x * 1.05, 0.0925 - i * 0.009, 0.058 + i * 0.016], [x * 1.05 + 0.022, 0.083 - i * 0.008, 0.056 + i * 0.016]], () => 0.0034, 3, 4), 0xb9bcc8));
    const leg = cyl(0.083, 0.097, 0.15, 16); leg.scale(1, 1, 0.95); big.push(C(at(leg, s * 0.076, 0.262, 0), BLACK, BLACK2));
    const st = new THREE.CylinderGeometry(0.0845, 0.0985, 0.15, 4, 1, true, s * 1.12 - 0.26, 0.52); st.scale(1, 1, 0.95); fine.push(C(at(st, s * 0.0765, 0.262, 0), SKY));
  }
  const PROF: Prof = [[0, 0.268], [0.172, 0.27], [0.176, 0.305], [0.168, 0.365], [0.146, 0.455], [0.088, 0.517], [0, 0.527]], cv = new THREE.SplineCurve(PROF.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(160);
  const rad = (y: number): number => { for (let i = 1; i < cv.length; i++) { const a = cv[i - 1]!, b = cv[i]!; if (b.y >= y && a.y <= y && b.y > 0.276) return a.x + (b.x - a.x) * (y - a.y) / Math.max(1e-6, b.y - a.y); } return 0.172; };
  const chest = (a: number, y: number, o = 0): V3 => [Math.sin(a) * (rad(y) + o), y, Math.cos(a) * (rad(y) + o) * 0.84];
  big.push(C(lathe(PROF, 0, 0.84, 26), BLUE, BLUE2));
  { // 브이넥 안의 검은 티 + 흰 테두리
    const n = 7, pos: number[] = [], idx: number[] = [];
    for (let j = 0; j <= n; j++) { const y = 0.43 + 0.085 * j / n, w = 0.78 * (j / n) ** 0.85; for (let i = 0; i <= 6; i++) pos.push(...chest(-w + 2 * w * i / 6, y, 0.0045)); }
    for (let j = 0; j < n; j++) for (let i = 0; i < 6; i++) { const a = j * 7 + i; idx.push(a, a + 1, a + 7, a + 7, a + 1, a + 8); }
    const v = new THREE.BufferGeometry(); v.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); v.setIndex(idx); v.computeVertexNormals(); fine.push(C(v, BLACK));
    for (const s of [-1, 1]) fine.push(C(limb(Array.from({ length: 6 }, (_, k): V3 => { const t = k / 5; return chest(s * 0.78 * t ** 0.85, 0.428 + 0.085 * t, 0.005); }), () => 0.0088, 8, 6), WHITE));
    fine.push(C(ball(...chest(0, 0.4285, 0.005), 0.0098, 1, 1, 1, 6), WHITE));
    const nk = new THREE.TorusGeometry(0.083, 0.015, 7, 20); nk.scale(1, 0.88, 1); nk.rotateX(Math.PI / 2); big.push(C(at(nk, 0, 0.517, 0), BLACK, BLACK2));
  }
  // 팔: 보는 쪽 왼손은 브이, 오른팔은 공을 옆구리에. 검은 반소매 + 흰 어깨선
  const B0: V3 = [0.24, 0.33, 0.1], BR = 0.098, S0: V3 = [-0.142, 0.404 + U, 0], S1: V3 = [0.142, 0.404 + U, 0], E0: V3 = [-0.25, 0.4, 0.035], E1: V3 = [0.264, 0.385, -0.022];
  for (const [sh, el, s] of [[S0, E0, -1], [S1, E1, 1]] as const) {
    big.push(C(ball(...sh, 0.063), BLACK), C(limb([sh, [(sh[0] + el[0]) / 2, (sh[1] + el[1]) / 2 + 0.012, (sh[2] + el[2]) / 2], el], (t) => 0.061 + 0.003 * t, 5, 10), BLACK, BLACK2), C(ball(...el, 0.063, 1, 0.55, 1), BLACK2));
    const ring = new THREE.TorusGeometry(0.069, 0.0092, 6, 18); ring.rotateY(Math.PI / 2); ring.rotateZ(-s * 0.55); fine.push(C(at(ring, s * 0.131, 0.408 + U, 0), WHITE));
  }
  big.push(C(limb([E0, [-0.305, 0.43, 0.085], [-0.312, 0.52, 0.12]], () => 0.037, 6, 9), SK, SK2), C(ball(-0.312, 0.55, 0.128, 0.042, 1, 1.05, 0.72), SK, SK2));
  fingers(big, SK, [[[-0.324, 0.575, 0.13], [-0.336, 0.612, 0.133], [-0.347, 0.648, 0.134]], [[-0.302, 0.578, 0.13], [-0.296, 0.615, 0.134], [-0.288, 0.652, 0.135]], [[-0.333, 0.556, 0.148], [-0.32, 0.548, 0.163], [-0.309, 0.54, 0.162]], [[-0.29, 0.545, 0.146], [-0.303, 0.54, 0.166], [-0.319, 0.549, 0.169]]]);      // 두 손가락은 세우고 나머지는 접는다
  const H1: V3 = [0.322, 0.31, 0.166];
  big.push(C(limb([E1, [0.342, 0.352, 0.03], [0.349, 0.326, 0.115], H1], () => 0.037, 8, 9), SK, SK2), C(at(ball(0, 0, 0, 0.04, 1.05, 0.85, 0.7), H1[0] - 0.012, H1[1] - 0.006, H1[2] + 0.018, 0.7), SK, SK2));
  fingers(big, SK, [0, 1, 2, 3].map((i) => { const e = -0.05 - i * 0.2, o = (a: number): V3 => [B0[0] + Math.sin(a) * Math.cos(e) * (BR + 0.01), B0[1] + Math.sin(e) * (BR + 0.01), B0[2] + Math.cos(a) * Math.cos(e) * (BR + 0.01)]; return [o(0.72), o(0.4), o(0.1 + i * 0.03)]; }));
  { // 공: 붉은 조각과 크림색 조각이 번갈아
    const g = C(sphere(BR, 24, 14), 0xffffff).g.toNonIndexed(), p = g.getAttribute('position') as THREE.BufferAttribute, col = g.getAttribute('color') as THREE.BufferAttribute, red = new THREE.Color(0xd4543e), cream = new THREE.Color(0xf4dfbf);
    for (let i = 0; i < p.count; i += 3) {
      const x = p.getX(i) + p.getX(i + 1) + p.getX(i + 2), z = p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2), c = Math.floor((Math.atan2(z, x) + Math.PI) / (Math.PI / 4) + 1e-6) % 2 ? red : cream;
      for (let k = 0; k < 3; k++) col.setXYZ(i + k, c.r, c.g, c.b);
    }
    g.rotateZ(0.7); g.rotateX(0.5); big.push({ key: 'c', g: at(g, ...B0) });
    for (let k = 0; k < 4; k++) { const r = new THREE.TorusGeometry(BR + 0.0005, 0.0024, 4, 26); r.rotateY(k * Math.PI / 4); r.rotateZ(0.7); r.rotateX(0.5); fine.push(C(at(r, ...B0), 0x4a2a26)); }
  }
  // 머리: 눈썹까지 가지런히 내려오는 숱 많은 앞머리, 귀가 드러난 옆머리
  const hb: Part[] = [], mirror = (k: Hem): Hem => [...k, ...k.filter(([a]) => a !== 0 && a !== 180).map(([a, e]): [number, number] => [-a, e]), [-180, k.find(([a]) => a === 180)![1]]];
  for (const s of [-1, 1]) { const [x, y, z] = on(s * 86, -9, -0.002); hb.push(C(at(ball(0, 0, 0, 0.05, 0.42, 1.1, 0.8), x, y, z, 0, 0, s * 0.12), SK, SK2)); }
  const cut: HairShell = {
    c: [0, CY + 0.008, -0.01], r: [R * 1.1, R * 1.08, R * 1.09], skin: { c: [0, CY, 0], r: R }, groove: 0.0088, tip: 0.19, hang: 0, thick: 0.03, base: 0x342925, dark: 0x140f0e, hi: 0x7a6054, streak: [0.3, 0.26], sheen: [44, 0.3], pole: [16, 74], locks: 31, seg: 4, rows: 9, seed: 7,
    hem: mirror([[0, 13], [18, 12.5], [36, 11], [52, 8], [62, 2], [72, -8], [82, -5], [96, 0], [110, -12], [132, -27], [180, -34]]),
    lift: (v, u) => 0.036 * ramp(v.y, 0.25, 0.9) + 0.016 * ramp(u, 0.3, 0.8) * ramp(v.z, 0.1, 0.7) + 0.018 * ramp(Math.abs(v.x), 0.5, 0.95) * ramp(v.y, 0, 0.4),
  };
  hb.push({ key: 'c', g: hairShell(cut) });
  const up = new THREE.Matrix4().makeTranslation(0, U, 0), sk = skull(0.13); sk.applyMatrix4(up); big.push(...move(hb, up));
  const pic = [sk, patch('shirt', 10, 5, (u, v) => chest(-0.62 + 1.24 * u, 0.302 + 0.124 * v, 0.0018))];
  stand(big, pic, 0xb97c4a, 0x8f5b34, null); pic.push(disc(0.33));
  return assemble(big, fine, pic, picture({ skin: SK, blush: 0.5, brow: 0.006, big: 0.92, lash: false, open: true }, (g) => { label(g, '체육 선생님'); shirt(g, BLUE, BLUE2); court(g); }));
}
/** 유니폼 앞면: 옷과 같은 색 바탕(정점색의 위아래 변화와 이어지게)에 글씨 */
function shirt(g: CanvasRenderingContext2D, top: number, low: number): void {
  const [x, y, w, h] = AREA.shirt, f = g.createLinearGradient(0, y, 0, y + h), mix = (t: number): string => `#${new THREE.Color(low).lerp(new THREE.Color(top), t).getHexString()}`;
  f.addColorStop(0, mix(0.61)); f.addColorStop(1, mix(0.13)); g.fillStyle = f; g.fillRect(x, y, w, h);
  g.fillStyle = '#fdfcf8'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = "900 62px 'Arial Black','Sehwa Sans',sans-serif"; g.fillText('SEHA', x + w / 2, y + 62); g.font = "900 104px 'Arial Black','Sehwa Sans',sans-serif"; g.fillText('14', x + w / 2, y + 146);
}
/** 농구장 바닥 */
function court(g: CanvasRenderingContext2D): void {
  const [x, y, w, h] = AREA.floor, cx = x + w / 2, cy = y + h / 2;
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = '#dba269'; g.fillRect(x, y, w, h);
  g.strokeStyle = 'rgba(122,79,34,.28)'; g.lineWidth = 2; for (let i = 1; i < 9; i++) { g.beginPath(); g.moveTo(x + i * w / 9, y); g.lineTo(x + i * w / 9, y + h); g.stroke(); }
  g.strokeStyle = '#fff3e0'; g.lineWidth = 6;
  for (const k of [0.4, 0.17]) { g.beginPath(); g.ellipse(cx, cy, w * k, h * k, 0, 0, 7); g.stroke(); }
  g.beginPath(); g.moveTo(x, cy); g.lineTo(x + w, cy); g.stroke(); g.restore();
}

/** 인형 하나를 짓는다(받침 밑면이 y 0). 부를 때마다 새로 만드니 한 번만 부르고 들고 있는다 */
export function teacherDoll(id: DollId): THREE.Group {
  const g = id === 'chem' ? chem() : pe(), root = new THREE.Group();
  g.position.y = BASE * DOLL_SCALE; root.add(g); root.name = `doll-${id}`; return root;
}
