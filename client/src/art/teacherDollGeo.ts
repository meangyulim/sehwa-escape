// 지리 선생님 인형(T5-138): 긴 물결 머리에 꽈배기 털모자, 헐렁한 줄무늬 니트. 작은 지구본을 두 손으로 들고, 발 앞에는 갓 구운 빵과 여행 가방이 있다.
// 여행과 빵을 좋아하신다(선생님이 알려 주신 것). 부품·재질은 dollKit.ts, 다른 두 분은 teacherDoll.ts.
import * as THREE from 'three';
import { at, capsule, cyl, rbox } from './geo';
import type { Part } from './props';
import { hairShell, hairTail } from './hair';
import { AREA, C, CY, R, assemble, ball, disc, fingers, label, lathe, limb, move, on, patch, picture, skull, stand, waveLock, type Lock, type Prof, type V3 } from './dollKit';

const ramp = THREE.MathUtils.smoothstep, PI = Math.PI;
const CREAM = 0xfff3dc, PINK = 0xf08fa6;
/** 가로 줄무늬 니트: rowOf(세모 번호) = 몇째 줄인가. 줄마다 색이 바뀌고 아래로 갈수록 조금 짙다 */
function striped(src: THREE.BufferGeometry, rowOf: (tri: number) => number, every: number, shift = 0): Part {
  const g = C(src, 0xffffff).g.toNonIndexed(), p = g.getAttribute('position') as THREE.BufferAttribute, col = g.getAttribute('color') as THREE.BufferAttribute, tone = [new THREE.Color(PINK), new THREE.Color(CREAM)], c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { c.copy(tone[(Math.floor(rowOf(Math.floor(i / 3)) / every) + shift) % 2]!).multiplyScalar(0.84 + 0.16 * ramp(p.getY(i), 0.17, 0.4)); col.setXYZ(i, c.r, c.g, c.b); }
  return { key: 'c', g };
}
/** 골지: 둘레를 따라 n 개의 골 */
function ribbed(prof: Prof, n: number, amp: number, zs: number, seg: number): THREE.BufferGeometry {
  const g = lathe(prof, 0, zs, seg, true), p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const k = 1 + amp * Math.cos(n * Math.atan2(p.getX(i), p.getZ(i) / zs)); p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k); }
  g.computeVertexNormals(); return g;
}
const curve = (prof: Prof, n: number): Prof => new THREE.SplineCurve(prof.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(n).map((v) => [v.x, v.y] as const);

/** 꽈배기 털모자: 접어 올린 골지 단, 몸통의 꽈배기, 방울. 원점 = 머리 가운데 */
function beanie(big: Part[], fine: Part[]): void {
  const W = 0xfff8ea, W2 = 0xe2d2ba, ZS = 1.03, DOME: Prof = [[0.306, 0.11], [0.305, 0.17], [0.278, 0.245], [0.192, 0.306], [0.06, 0.33], [0, 0.332]], cv = new THREE.SplineCurve(DOME.slice(0, 5).map(([r, y]) => new THREE.Vector2(r, y)));
  big.push(C(lathe(DOME, 0, ZS, 26), W, W2), C(ribbed(curve([[0.29, 0.044], [0.318, 0.05], [0.328, 0.09], [0.324, 0.13], [0.298, 0.143]], 5), 26, 0.0125, ZS, 78), W, W2));
  for (let k = 0; k < 9; k++) for (const s of [0, PI]) {      // 두 올이 서로 감기는 꽈배기
    const a0 = (k + 0.5) * PI * 2 / 9, pts: V3[] = [];
    for (let i = 0; i <= 13; i++) { const t = i / 13, q = cv.getPoint(0.06 + t * 0.86), ph = t * 13 + s, w = 0.024 * (0.35 + 0.65 * Math.min(1, q.x / 0.28)), r = q.x + 0.004 + 0.007 * Math.cos(ph), a = a0 + Math.sin(ph) * w / Math.max(0.06, q.x); pts.push([Math.sin(a) * r, q.y + 0.004, Math.cos(a) * r * ZS]); }
    fine.push(C(limb(pts, (t) => 0.0165 * (1 - 0.45 * t), 13, 5), W, W2));
  }
  big.push(C(ball(0, 0.374, 0, 0.058, 1.08, 0.98, 1.08, 12), W, W2));
  for (let i = 0; i < 38; i++) {      // 방울의 보풀: 작은 털 뭉치들
    const u = 1 - 2 * ((i + 0.5) / 38), a = i * 2.39996, q = Math.sqrt(1 - u * u), n: V3 = [Math.sin(a) * q, u, Math.cos(a) * q];
    fine.push(C(ball(n[0] * 0.054, 0.374 + n[1] * 0.05, n[2] * 0.054, 0.0175 + (i % 3) * 0.0022, 1, 1, 1, 5), i % 3 ? W : 0xffffff, W2));
  }
  fine.push(C(at(rbox(0.058, 0.04, 0.01, 0.004), Math.sin(0.62) * 0.332, 0.092, Math.cos(0.62) * 0.332 * ZS, 0.62), 0xb97a4c, 0x9c6238));      // 가죽 표
}

// ---- 발 앞에 있는 것들 ----
/** 빵 봉투: 바게트 둘과 둥근 빵이 고개를 내민다. 원점 = 바닥 */
function breadBag(x: number, z: number, ry: number, big: Part[], fine: Part[]): void {
  const K = 0xdcb27c, K2 = 0xb98c58, B = 0xe2a35c, B2 = 0xb87436, m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z), a: Part[] = [], f: Part[] = [], bag = rbox(0.112, 0.125, 0.07, 0.006), p = bag.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const k = 1 + 0.1 * (p.getY(i) / 0.0625); p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k); }
  bag.computeVertexNormals(); a.push(C(at(bag, 0, 0.0625, 0), K, K2)); f.push(C(at(rbox(0.108, 0.004, 0.062, 0.001), 0, 0.1245, 0), 0x7c5a36));
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const t = new THREE.ConeGeometry(0.0105, 0.014, 4); t.scale(1, 1, 0.25); f.push(C(at(t, -0.0525 + i * 0.0175, 0.13, s * 0.0375), K, K2)); }      // 톱니 입구
  for (const [bx, len, tilt, bz] of [[-0.024, 0.15, 0.2, -0.008], [0.012, 0.165, -0.1, -0.014]] as const) {
    const e = (h: number, o = 0): V3 => [bx - Math.sin(tilt) * h, 0.075 + Math.cos(tilt) * h, bz + o];
    a.push(C(limb([e(0), e(len * 0.5), e(len)], (t) => 0.0215 * Math.min(1, 0.35 + 2.6 * (1 - t)), 6, 7), B, B2), C(ball(...e(len), 0.0088, 1, 1, 1, 7), B));
    for (const h of [0.45, 0.63, 0.81]) f.push(C(limb([[e(len * h)[0] - 0.013, e(len * h)[1] - 0.006, bz + 0.0165], [e(len * h)[0], e(len * h)[1], bz + 0.0215], [e(len * h)[0] + 0.013, e(len * h)[1] + 0.006, bz + 0.0165]], () => 0.0042, 4, 5), 0xfdebc6));      // 칼집
  }
  a.push(C(ball(0.034, 0.136, 0.012, 0.029, 1.1, 0.85, 1, 11), 0xd98f45, B2)); for (const [sx, sz] of [[0.026, 0.03], [0.04, 0.034], [0.034, 0.024]] as const) f.push(C(ball(sx, 0.152 - Math.abs(sx - 0.034) * 0.5, sz, 0.0032, 1, 0.7, 1, 5), 0xfff6df));      // 깨 뿌린 둥근 빵
  big.push(...move(a, m)); fine.push(...move(f, m));
}
/** 크루아상: 가운데가 통통한 초승달 */
function croissant(x: number, z: number, ry: number, big: Part[]): void {
  const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z), a: Part[] = [];
  for (let i = -3; i <= 3; i++) { const q = i * 0.42, r = 0.031 - Math.abs(i) * 0.0056; a.push(C(at(ball(0, 0, 0, r, 0.74, 0.92, 1.12, 10), Math.sin(q) * 0.05, r * 0.86, Math.cos(q) * 0.05 - 0.05, q), i % 2 ? 0xe6a85e : 0xd8914a, 0xb06c30)); }
  big.push(...move(a, m));
}
/** 여행 가방: 손잡이·바퀴·붙임딱지 */
function suitcase(x: number, z: number, ry: number, big: Part[], fine: Part[]): void {
  const M = 0x7fc8b8, M2 = 0x57a293, G = 0x6b7078, m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z), a: Part[] = [C(at(rbox(0.128, 0.16, 0.066, 0.018, 2), 0, 0.099, 0), M, M2)], f: Part[] = [];
  for (const s of [-1, 1]) { a.push(C(ball(s * 0.043, 0.0115, 0, 0.0125, 0.8, 1, 1, 8), 0x3a3f47)); f.push(C(at(cyl(0.0035, 0.0035, 0.055, 6), s * 0.024, 0.203, -0.012), G)); for (const k of [0.036, 0.0535]) f.push(C(at(capsule(0.0028, 0.108, 2, 5), s * k, 0.099, 0.0325), M2)); }
  a.push(C(at(rbox(0.062, 0.013, 0.015, 0.005), 0, 0.234, -0.012), 0x4a5058)); f.push(C(at(rbox(0.13, 0.0045, 0.068, 0.001), 0, 0.099, 0), M2));
  const dot = (dx: number, dy: number, r: number, c: number, n = 14, rot = 0): void => { const g = new THREE.CylinderGeometry(r, r, 0.003, n); g.rotateX(PI / 2); g.rotateZ(rot); f.push(C(at(g, dx, dy, 0.0345), c)); };
  dot(-0.014, 0.138, 0.0165, 0xffffff); dot(-0.014, 0.138, 0.0125, 0x6db1dc); for (const [dx, dy, r] of [[-0.018, 0.141, 0.0055], [-0.0095, 0.135, 0.0045]] as const) { const g = new THREE.CylinderGeometry(r, r, 0.004, 7); g.rotateX(PI / 2); f.push(C(at(g, dx, dy, 0.0352), 0x86bb62)); }      // 지구
  dot(0.015, 0.071, 0.0145, 0xffd35e, 5, 0.3); dot(-0.018, 0.058, 0.0085, 0xf27d92, 12); dot(-0.0075, 0.058, 0.0085, 0xf27d92, 12); dot(-0.0128, 0.0495, 0.0098, 0xf27d92, 4, 0);      // 별 · 하트
  big.push(...move(a, m)); fine.push(...move(f, m));
}

// ---- 지구본과 지도 무늬(경도·위도, 어림) ----
const LAND: Prof[] = [
  [[-165, 65], [-140, 70], [-95, 73], [-80, 62], [-58, 50], [-75, 40], [-81, 27], [-97, 21], [-84, 10], [-106, 21], [-122, 38], [-132, 56]], [[-55, 82], [-24, 82], [-22, 70], [-45, 60]],
  [[-79, 8], [-50, 2], [-35, -8], [-48, -27], [-64, -44], [-70, -54], [-74, -35], [-81, -5]], [[-10, 34], [10, 37], [32, 31], [43, 11], [51, 11], [39, -10], [33, -28], [19, -35], [12, -12], [8, 4], [-8, 5], [-17, 15]],
  [[-9, 42], [0, 50], [10, 60], [25, 71], [70, 73], [110, 77], [170, 69], [178, 63], [160, 57], [140, 52], [131, 43], [128, 35], [123, 39], [121, 27], [108, 20], [104, 2], [98, 11], [88, 22], [78, 8], [70, 22], [57, 25], [45, 13], [35, 31], [28, 38], [15, 40]],
  [[130, 32], [141, 36], [143, 44], [136, 37]], [[114, -22], [130, -12], [142, -11], [153, -27], [146, -39], [130, -32], [115, -34]], [[97, 5], [106, -6], [100, 0]], [[109, 1], [118, 5], [116, -4]], [[132, -2], [147, -6], [140, -8]],
];
/** 땅 모양을 (경도, 위도) → 자리로 옮겨 둥글게 칠한다 */
function lands(g: CanvasRenderingContext2D, X: (lon: number) => number, Y: (lat: number) => number, fill: string, edge: string, w: number): void {
  g.fillStyle = fill; g.strokeStyle = edge; g.lineWidth = w; g.lineJoin = 'round';
  for (const k of LAND) {
    const q = k.map(([a, b]) => [X(a), Y(b)] as const), mid = (i: number) => { const a = q[i % q.length]!, b = q[(i + 1) % q.length]!; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const; };
    g.beginPath(); g.moveTo(...mid(0)); for (let i = 1; i <= q.length; i++) g.quadraticCurveTo(...q[i % q.length]!, ...mid(i)); g.closePath(); g.fill(); g.stroke();
  }
}
function world(g: CanvasRenderingContext2D): void {
  const [x, y, w, h] = AREA.shirt; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = '#69b2de'; g.fillRect(x, y, w, h);
  g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1.2; for (let i = 0; i <= 12; i++) { g.beginPath(); g.moveTo(x + i * w / 12, y); g.lineTo(x + i * w / 12, y + h); g.stroke(); } for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(x, y + i * h / 6); g.lineTo(x + w, y + i * h / 6); g.stroke(); }
  g.fillStyle = '#f4f8fa'; g.fillRect(x, y, w, h * 0.035); g.fillRect(x, y + h * 0.91, w, h * 0.09);
  lands(g, (lon) => x + (lon + 180) / 360 * w, (lat) => y + (90 - lat) / 180 * h, '#8cc06a', '#5d9347', 1.5); g.restore();
}
/** 바닥: 펼친 여행 지도 + 점선 길 + 나침반 */
function chart(g: CanvasRenderingContext2D): void {
  const [x, y, w, h] = AREA.floor; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = '#f1dfb8'; g.fillRect(x, y, w, h);
  g.strokeStyle = 'rgba(150,110,60,.22)'; g.lineWidth = 1.5; for (let i = 1; i < 8; i++) { g.beginPath(); g.moveTo(x + i * w / 8, y); g.lineTo(x + i * w / 8, y + h); g.moveTo(x, y + i * h / 8); g.lineTo(x + w, y + i * h / 8); g.stroke(); }
  lands(g, (lon) => x + w * (0.5 + (lon - 60) / 300), (lat) => y + h * (0.56 - (lat - 10) / 150), '#cfd6a0', '#a99a62', 2);
  g.strokeStyle = '#cf5a4a'; g.lineWidth = 5; g.setLineDash([9, 9]); g.lineCap = 'round'; g.beginPath(); g.moveTo(x + w * 0.2, y + h * 0.7); g.bezierCurveTo(x + w * 0.36, y + h * 0.98, x + w * 0.62, y + h * 0.72, x + w * 0.76, y + h * 0.88); g.stroke(); g.restore();
}

export function geo(): THREE.Group {
  const SKIN = 0xffdfca, SKIN2 = 0xf7bfa5, DENIM = 0x6f8fbe, DENIM2 = 0x4f6d9b, BOOT = 0x9a6240, BOOT2 = 0x74462b, GOLD = 0xefc65f, WOOD = 0xb07a4a, WOOD2 = 0x8a5a34;
  const big: Part[] = [], fine: Part[] = [];
  // 다리: 크림색 양말과 갈색 단화 · 주름 데님 치마
  for (const s of [-1, 1]) {
    big.push(C(at(cyl(0.047, 0.045, 0.1, 12), s * 0.07, 0.09, 0), CREAM, 0xe4d3b8), C(ball(s * 0.074, 0.037, 0.026, 0.064, 0.88, 0.6, 1.32, 12), BOOT, BOOT2));
    const so = cyl(0.062, 0.062, 0.014, 16); so.scale(0.92, 1, 1.35); big.push(C(at(so, s * 0.074, 0.008, 0.026), 0x4f3022)); fine.push(C(limb([[s * 0.074 - 0.022, 0.0705, 0.052], [s * 0.074, 0.0755, 0.056], [s * 0.074 + 0.022, 0.0705, 0.052]], () => 0.0046, 4, 5), CREAM));
  }
  big.push(C(ribbed(curve([[0, 0.092], [0.2, 0.09], [0.206, 0.097], [0.181, 0.15], [0.15, 0.205], [0, 0.21]], 7), 16, 0.015, 0.88, 48), DENIM, DENIM2));
  // 헐렁한 줄무늬 니트: 몸통 · 골지 밑단 · 목둘레
  const BODY = curve([[0.186, 0.186], [0.2, 0.225], [0.192, 0.3], [0.158, 0.392], [0.1, 0.448], [0.03, 0.464]], 14), rows = BODY.length - 1;
  big.push(striped(lathe(BODY, 0, 0.88, 22, true), (k) => Math.floor(k / 2) % rows, 2, 1), C(ribbed(curve([[0.165, 0.166], [0.184, 0.168], [0.189, 0.182], [0.184, 0.198], [0.17, 0.2]], 3), 20, 0.013, 0.88, 60), PINK, 0xd2718a));
  const nk = new THREE.TorusGeometry(0.083, 0.021, 8, 22); nk.scale(1.04, 1, 0.92); nk.rotateX(PI / 2 - 0.08); big.push(C(at(nk, 0, 0.446, 0.002), PINK, 0xd2718a));
  // 팔: 어깨에서 내려와 팔꿈치를 굽히고 두 손을 앞에 모은다. 소매는 팔뚝에서 부풀고 단에서 모인다
  const [gx, gy, gz, gr] = [0, 0.268, 0.252, 0.086];      // 지구본의 가운데와 반지름
  for (const s of [-1, 1]) {
    const arm: V3[] = [[s * 0.132, 0.398, 0.002], [s * 0.202, 0.34, -0.002], [s * 0.238, 0.262, 0.05], [s * 0.2, 0.226, 0.142], [s * 0.15, 0.234, 0.197]], n = 14, seg = 11;
    big.push(C(ball(...arm[0]!, 0.053, 1, 1, 1, 12), CREAM), striped(limb(arm, (t) => 0.053 + 0.012 * Math.sin(PI * Math.min(1, t * 1.15)) - 0.012 * ramp(t, 0.86, 1), n, seg), (k) => Math.floor(k / (2 * seg)), 1.75, 0));
    big.push(C(limb([[s * 0.158, 0.2325, 0.19], [s * 0.128, 0.239, 0.212]], (t) => 0.0455 - 0.003 * t, 2, 14), PINK, 0xd2718a), C(ball(s * 0.146, 0.235, 0.2, 0.0415, 1, 1, 1, 10), PINK));
    big.push(C(at(ball(0, 0, 0, 0.037, 0.82, 1.06, 1.05, 11), s * 0.106, 0.25, 0.238, s * 0.6), SKIN, SKIN2));
    const o = (az: number, el: number, k = 1): V3 => [gx + s * Math.sin(az) * Math.cos(el) * (gr + 0.0095) * k, gy + Math.sin(el) * (gr + 0.0095) * k, gz + Math.cos(az) * Math.cos(el) * (gr + 0.0095) * k];
    fingers(big, SKIN, [0, 1, 2, 3].map((i): V3[] => { const el = 0.17 - i * 0.225; return [o(1.4, el * 0.85, 1.1), o(1.08, el, 1.04), o(0.8 + (i % 3 ? 0 : 0.07), el * 1.03)]; }), 0.0125);
  }
  // 지구본: 기울어진 축, 금빛 테, 나무 받침
  const tilt = new THREE.Matrix4().makeRotationZ(-0.36).setPosition(gx, gy, gz), pin = new THREE.TorusGeometry(gr + 0.0085, 0.0046, 6, 30, PI); pin.rotateZ(-PI / 2); pin.rotateY(-0.5);
  const earth = patch('shirt', 24, 12, (u, v) => { const a = (u - 0.5) * PI * 2 - 1.95, e = (v - 0.5) * PI; return [Math.sin(a) * Math.cos(e) * gr, Math.sin(e) * gr, Math.cos(a) * Math.cos(e) * gr]; }); earth.applyMatrix4(tilt);
  fine.push({ key: 'c', g: C(pin, GOLD, 0xc79a3a).g.applyMatrix4(tilt) }); for (const s of [-1, 1]) fine.push({ key: 'c', g: C(ball(0, s * (gr + 0.0085), 0, 0.0085, 1, 1, 1, 7), GOLD).g.applyMatrix4(tilt) });
  big.push(C(at(cyl(0.009, 0.012, 0.03, 8), gx, gy - gr - 0.018, gz), GOLD), C(at(lathe([[0, 0], [0.05, 0], [0.052, 0.008], [0.03, 0.018], [0, 0.02]], 0, 1, 18), gx, gy - gr - 0.047, gz), WOOD, WOOD2));
  // 머리: 귀를 덮고 어깨 앞뒤로 물결치며 내려오는 긴 머리
  const hb: Part[] = [], hf: Part[] = [], tone = [0x44322d, 0x1e1413, 0x8f6c5c] as const;
  hb.push({ key: 'c', g: hairShell({
    c: [0, CY + 0.004, -0.008], r: [R * 1.07, R * 1.05, R * 1.08], skin: { c: [0, CY, 0], r: R }, groove: 0.0075, tip: 0.04, hang: 0.55, thick: 0.03, base: tone[0], dark: tone[1], hi: tone[2], streak: [0.24, 0.3], pole: [0, 80], locks: 25, seg: 4, rows: 9, seed: 5,
    hem: [[-180, -40], [-100, -38], [-76, -34], [-64, -26], [-54, -10], [-45, 6], [-36, 19], [-22, 31], [0, 36], [22, 31], [36, 19], [45, 6], [54, -10], [64, -26], [76, -34], [100, -38], [180, -40]],
  }) });
  const wave = (...q: Lock): void => { hb.push(waveLock(tone, ...q)); };
  for (const [az, end, w, k, back, wide, flick] of [[84, 0.235, 0.044, 0.2, 31, 0.04, 1], [103, 0.215, 0.044, 1.4, 25, 0.026, 1], [123, 0.205, 0.044, 0.1, 18, 0.012, 1], [143, 0.2, 0.044, 1.6, 11, 0, 1], [162, 0.2, 0.044, 0.5, 5, 0, 1]] as const) for (const s of [1, -1]) wave(az * s, end, w, k + (s < 0 ? 0.3 : 0), back, wide, flick);
  wave(180, 0.205, 0.044, 1.9);
  for (const s of [-1, 1]) for (const [pts, w] of [      // 어깨 앞으로 넘어와 가슴에서 물결치는 두 가닥
    [[on(s * 47, 24, 0.008), on(s * 56, 4, 0.018), on(s * 60, -20, 0.022), [s * 0.215, 0.545, 0.128], [s * 0.176, 0.478, 0.142], [s * 0.196, 0.412, 0.158], [s * 0.158, 0.352, 0.182], [s * 0.176, 0.312, 0.186]], 0.041],
    [[on(s * 62, 24, 0.008), on(s * 71, 2, 0.02), on(s * 74, -20, 0.028), [s * 0.262, 0.528, 0.07], [s * 0.236, 0.46, 0.082], [s * 0.258, 0.396, 0.094], [s * 0.226, 0.338, 0.112], [s * 0.25, 0.292, 0.112]], 0.044],
  ] as const) hb.push({ key: 'c', g: hairTail(pts, (t) => w * (0.5 + 0.55 * ramp(t, 0.05, 0.4)) * (1 - 0.86 * ramp(t, 0.76, 1)), 2, 0.0065, ...tone, 18, 1) });
  // 옆으로 넘긴 앞머리: 가르마(보는 쪽 오른쪽)에서 갈라져 이마를 비스듬히 지나 옆머리로 이어진다. [뿌리 방위각, 끝 방위각, 끝 높이각, 굵기]
  for (const [a0, a1, e1, w] of [[13, -13, 15, 0.0125], [10, -22, 11, 0.0145], [6, -29, 7, 0.016], [1, -35, 2, 0.017], [-6, -39, -5, 0.018], [-14, -43, -13, 0.018], [-23, -46, -21, 0.018], [16, 29, 12, 0.0135], [20, 35, 5, 0.016], [25, 40, -4, 0.017], [31, 44, -13, 0.0175], [36, 47, -21, 0.0175]] as const) {
    const m = (t: number): number => a0 + (a1 - a0) * t ** 1.05, el = (t: number): number => 38 + (e1 - 38) * t ** 1.25;
    hf.push({ key: 'c', g: hairTail([on(m(0), el(0), 0.014), on(m(0.33), el(0.33), 0.024), on(m(0.68), el(0.68), 0.0215), on(m(1), el(1), 0.0085)], (t) => w * 1.15 * (0.8 + 0.45 * Math.sin(PI * Math.min(1, t * 0.95 + 0.08))) * (1 - 0.95 * ramp(t, 0.5, 1)), 1, 0.0016, ...tone, 9, 0.45) });
  }
  const cap: Part[] = [], knit: Part[] = [], sit = new THREE.Matrix4().makeRotationX(-0.2).setPosition(0, CY, -0.006); beanie(cap, knit); hb.push(...move(cap, sit)); hf.push(...move(knit, sit));
  const lean = new THREE.Matrix4().makeTranslation(0, 0.46, 0).multiply(new THREE.Matrix4().makeRotationZ(0.035)).multiply(new THREE.Matrix4().makeTranslation(0, -0.46, 0)), sk = skull(0.17);
  sk.applyMatrix4(lean); big.push(...move(hb, lean)); fine.push(...move(hf, lean));
  breadBag(-0.212, 0.182, 0.3, big, fine); croissant(-0.1, 0.262, 0.2, big); suitcase(0.222, 0.168, -0.32, big, fine);
  const pic = [sk, earth]; stand(big, pic, 0x6d8fae, 0x4c6c8a, null); pic.push(disc(0.33));
  return assemble(big, fine, pic, picture({ skin: SKIN, blush: 1, brow: 0.0044, big: 1, lash: true, open: true }, (g) => { label(g, '지리 선생님'); world(g); chart(g); }));
}
