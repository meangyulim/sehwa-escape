// 교무부장님 머리(T5-83): 원화처럼 "빗어서" 만든다. 길잡이 가닥 십여 개(가르마 → 끝)를 손으로 놓고 그 사이를 이어 머리 전체를 덮는다.
// 전에는 한 점에서 굵은 가닥이 사방으로 퍼져 호박처럼 보였다. 여기서는
//  ① 앞머리 아랫선이 잘린 끝이 아니라 옆으로 쓸려 넘어간 가닥 자체이고(이마가 트인다) ② 잔머리결은 그림(가는 줄)으로 ③ 끝이 뾰족한 겹가닥이 그 위에 얹힌다.
import * as THREE from 'three';

type AE = readonly [number, number];   // 방위각(0 = 앞, + = 본인 왼쪽), 높이각(도)
const D = Math.PI / 180, clamp = THREE.MathUtils.clamp, ss = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b), lerp = THREE.MathUtils.lerp;
const dirOf = ([a, e]: AE) => new THREE.Vector3(Math.sin(a * D) * Math.cos(e * D), Math.sin(e * D), Math.cos(a * D) * Math.cos(e * D));

/** 가르마: 앞 머리선(본인 왼쪽)에서 정수리 뒤 가마까지. 원화 비율 6:4(앞에서 볼 때), 정수리로 갈수록 6.5:3.5 */
const PART = new THREE.CatmullRomCurve3(([[16, 44.5], [20, 55], [29, 68], [72, 80], [165, 78]] as AE[]).map(dirOf));
/** 길잡이 가닥: s = 가르마 위 뿌리 자리(0 앞 ~ 1 가마), 나머지 = 지나는 점들(마지막이 끝). 앞 오른쪽 → 뒤 → 앞 왼쪽 순서 */
const GUIDES: readonly { s: number; via: readonly AE[] }[] = [
  { s: 0, via: [[5, 45.5], [-8, 43], [-20, 34.5], [-28, 22], [-35, 12], [-46, 5], [-59, 0]] },            // 앞머리 아랫선: 이마를 가로질러 눈썹 끝을 스치고 관자놀이로
  { s: 0.07, via: [[3, 51], [-14, 48], [-29, 38], [-39, 24.5], [-48, 11], [-58, 1], [-69, -6]] },
  { s: 0.2, via: [[2, 60], [-24, 55], [-42, 41], [-53, 25], [-62, 9], [-71, -3], [-79, -11]] },
  { s: 0.38, via: [[-6, 71], [-44, 62], [-62, 43], [-73, 24], [-81, 7], [-88, -5]] },
  { s: 0.6, via: [[-55, 80], [-82, 62], [-92, 40], [-98, 19], [-104, 0], [-109, -17]] },
  { s: 0.82, via: [[-130, 77], [-122, 57], [-121, 34], [-122, 11], [-125, -12], [-129, -31]] },
  { s: 1, via: [[-160, 68], [-152, 48], [-150, 26], [-150, 4], [-151, -18], [-153, -40]] },
  { s: 1, via: [[178, 65], [180, 45], [180, 24], [180, 2], [180, -20], [180, -43]] },
  { s: 1, via: [[150, 66], [150, 47], [150, 26], [150, 4], [151, -18], [153, -40]] },
  { s: 0.86, via: [[122, 70], [122, 52], [122, 32], [123, 10], [125, -12], [129, -31]] },
  { s: 0.62, via: [[92, 69], [99, 53], [102, 35], [104, 16], [107, -1], [110, -17]] },
  { s: 0.4, via: [[58, 66], [77, 52], [86, 35], [90, 18], [92, 4], [91, -8]] },
  { s: 0.22, via: [[38, 57], [55, 46], [67, 31], [74, 16], [78, 2], [77, -10]] },
  { s: 0.08, via: [[26, 49], [40, 40], [51, 27], [59.5, 13], [65, 0], [66, -12]] },
  { s: 0, via: [[24, 42.5], [33, 33], [42, 21], [49.5, 9], [54.5, -2], [58, -12]] },                 // 왼쪽 앞선: 이마 옆을 감싸고 귀 앞으로
];

const TS = 24;
interface Groom { dir(p: number, t: number, out: THREE.Vector3): THREE.Vector3; root(p: number): number }
let groom: Groom | null = null;
function getGroom(): Groom {
  if (groom) return groom;
  const G = GUIDES.map((g) => { const c = new THREE.CatmullRomCurve3([PART.getPoint(g.s), ...g.via.map(dirOf)], false, 'centripetal'); return Array.from({ length: TS + 1 }, (_, k) => c.getPoint(k / TS).normalize()); });
  // 길잡이 사이 간격(가운데·끝 평균)을 p 로: 결 무늬가 어디서나 같은 굵기로 보인다
  const P = [0]; for (let i = 1; i < G.length; i++) P.push(P[i - 1]! + G[i]![12]!.angleTo(G[i - 1]![12]!) + 0.5 * G[i]![TS]!.angleTo(G[i - 1]![TS]!)); const tot = P[P.length - 1]!; for (let i = 0; i < P.length; i++) P[i]! /= tot;
  const at = (i: number, t: number, out: THREE.Vector3) => { const g = G[clamp(i, 0, G.length - 1)]!, x = t * TS, k = clamp(Math.floor(x), 0, TS - 1); return out.copy(g[k]!).lerp(g[k + 1]!, x - k); };   // 0 앞·1 뒤로는 곧게 이어 간다
  const seg = (p: number) => { let i = 0; while (i < P.length - 2 && p > P[i + 1]!) i++; return i; };
  const v = [0, 1, 2, 3].map(() => new THREE.Vector3());
  groom = {
    dir(p, t, out) {
      const i = seg(p), f = (p - P[i]!) / (P[i + 1]! - P[i]!), f2 = f * f, f3 = f2 * f; for (let k = 0; k < 4; k++) at(i - 1 + k, t, v[k]!);
      const w = [-0.5 * f3 + f2 - 0.5 * f, 1.5 * f3 - 2.5 * f2 + 1, -1.5 * f3 + 2 * f2 + 0.5 * f, 0.5 * f3 - 0.5 * f2];
      return out.set(0, 0, 0).addScaledVector(v[0]!, w[0]!).addScaledVector(v[1]!, w[1]!).addScaledVector(v[2]!, w[2]!).addScaledVector(v[3]!, w[3]!).normalize();
    },
    root(p) { const i = seg(p), f = (p - P[i]!) / (P[i + 1]! - P[i]!); return lerp(GUIDES[i]!.s, GUIDES[i + 1]!.s, clamp(f, 0, 1)); },
  };
  return groom;
}

/** 머리결 그림: 가로 = 가닥 방향에 수직(반복), 세로 = 뿌리(위) → 끝 */
let strandTex: THREE.CanvasTexture | null = null;
export function strandTexture(): THREE.CanvasTexture {
  if (strandTex) return strandTex;
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
  let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  g.fillStyle = '#a99c92'; g.fillRect(0, 0, W, H); g.lineCap = 'round';
  // 가는 줄: 양 끝이 가늘어지고 조금씩 휜다. 가로로 이어지게 넘친 만큼 반대쪽에도 그린다
  const line = (x: number, y0: number, y1: number, w: number, col: string, bend: number) => {
    g.fillStyle = col;
    for (const o of [-W, 0, W]) { const X = x + o; if (X < -60 || X > W + 60) continue; const m = (y0 + y1) / 2; g.beginPath(); g.moveTo(X, y0); g.quadraticCurveTo(X + bend + w, m, X + bend * 0.4, y1); g.quadraticCurveTo(X + bend - w, m, X, y0); g.fill(); }
  };
  for (let i = 0; i < 70; i++) { const y = r() * H * 0.5 - 60; line(r() * W, y, y + H * (0.5 + r() * 0.7), 8 + r() * 14, `rgba(38,24,18,${(0.12 + r() * 0.16).toFixed(2)})`, (r() - 0.5) * 26); }      // 넓은 그늘
  for (let i = 0; i < 46; i++) { const y = H * (0.08 + r() * 0.34); line(r() * W, y, y + H * (0.3 + r() * 0.4), 5 + r() * 9, `rgba(214,178,146,${(0.14 + r() * 0.2).toFixed(2)})`, (r() - 0.5) * 24); }    // 밝은 갈색 가닥(정수리 아래 윤기 자리)
  for (let i = 0; i < 330; i++) { const y = r() * H * 0.6 - 80; line(r() * W, y, y + H * (0.35 + r() * 0.75), 1.1 + r() * 2.1, `rgba(22,13,10,${(0.4 + r() * 0.4).toFixed(2)})`, (r() - 0.5) * 30); }        // 짙은 잔결
  for (let i = 0; i < 120; i++) { const y = r() * H * 0.45; line(r() * W, y, y + H * (0.22 + r() * 0.5), 0.9 + r() * 1.5, `rgba(255,226,196,${(0.3 + r() * 0.4).toFixed(2)})`, (r() - 0.5) * 34); }          // 밝은 잔결
  strandTex = new THREE.CanvasTexture(c); strandTex.colorSpace = THREE.SRGBColorSpace; strandTex.wrapS = THREE.RepeatWrapping; strandTex.wrapT = THREE.ClampToEdgeWrapping; strandTex.anisotropy = 8;
  return strandTex;
}

/** 머리 전체 형상(정점색·UV 포함). hr = 머리 반지름, cy = 머리 중심 높이, kx = 얼굴 가로 비율(갸름한 얼굴) */
export function chaserHair(hr: number, cy: number, kx: number): THREE.BufferGeometry[] {
  const G = getGroom(), oy = 0.012, oz = -0.016;
  let s = 11; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const BASE = new THREE.Color(0x8a7468), DK = new THREE.Color(0x3a2c26), HI = new THREE.Color(0xd2ab8c), SCALP = new THREE.Color(0xf0cdb4);
  /** 머리 중심에서 피부까지 */
  const skinAt = (d: THREE.Vector3) => { const A = (d.x / kx) ** 2 + d.y ** 2 + d.z ** 2, b = oy * d.y + oz * d.z; return (-b + Math.sqrt(Math.max(0, b * b - A * (oy * oy + oz * oz - hr * hr)))) / A; };
  /** 다 부푼 겉면: 옆이 곧게 서고 위가 둥근 볼륨 커트(원화 윤곽). 귀 아래로는 목덜미에 붙는다 */
  const full = (d: THREE.Vector3) => {
    const up = d.y > 0, n = 2.5, a = hr * (d.x > 0 ? 1.06 + 0.075 * ss(-0.1, 0.35, d.y) : 1.05), b = up ? hr * 1.4 : hr * 1.1, c = d.z > 0 ? hr * 1.12 : hr * 1.17;
    const e = (Math.abs(d.x / a) ** n + Math.abs(d.y / b) ** n + Math.abs(d.z / c) ** n) ** (-1 / n);
    return lerp(e, skinAt(d) + 0.016, 1 - ss(-0.6, 0.12, d.y));
  };
  /** (p, t) 의 겉면 거리: 가르마에서 낮고 금세 부풀며, 앞선 두 가닥은 이마 가까이, 끝은 피부로 눕는다 */
  const surf = (p: number, t: number, d: THREE.Vector3) => {
    const sk = skinAt(d), f = full(d), rs = G.root(p), g0 = lerp(0.34, 0.86, rs), rise = g0 + (1 - g0) * ss(-0.05, 0.2, t) ** 0.7;
    const edge = Math.min(p, 1 - p) / 0.13, e = edge < 1 ? Math.sqrt(1 - (1 - edge) ** 2) : 1, k = rise * lerp(0.2, 1, e);
    const r = sk + (f - sk) * k; return lerp(r, sk + 0.012, ss(0.7, 1.03, t) ** 1.25 * 0.95) + 0.011 * Math.exp(-(((t - 0.76) / 0.13) ** 2)) * ss(0.02, 0.1, Math.min(p, 1 - p));   // 끝은 도톰하게 말린 뒤 안으로 감긴다
  };
  const O = new THREE.Vector3(0, cy + oy, oz), d = new THREE.Vector3(), c = new THREE.Color(), out: THREE.BufferGeometry[] = [];
  const TILE = 5.5, vOf = (t: number) => 1 - clamp(t, 0, 1.1) * 0.86;

  /** 결의 완만한 물결(끝으로 갈수록 크다). 앞선 두 곳은 그대로 */
  const wave = (p: number, t: number) => 0.0062 * Math.sin(t * 8.5 + p * 26) * ss(0.25, 0.8, t) * ss(0.02, 0.1, Math.min(p, 1 - p));

  // ---- 1. 바탕 한 장 ----
  const CL = 46, edges = [0]; for (let k = 0; k < CL; k++) edges.push(edges[k]! + 0.6 + rnd() * 0.8); const tot = edges[CL]!; for (let k = 0; k <= CL; k++) edges[k]! /= tot;
  const tip = Array.from({ length: CL }, () => rnd()), shade = Array.from({ length: CL }, () => 0.88 + rnd() * 0.24);
  const cols: { p: number; k: number; w: number }[] = [];
  for (let k = 0; k < CL; k++) for (let j = 0; j < 4; j++) { const f = j / 4; cols.push({ p: lerp(edges[k]!, edges[k + 1]!, f), k, w: Math.abs(2 * f - 1) }); }
  cols.push({ p: 1, k: CL - 1, w: 1 }); cols.unshift({ p: 0, k: 0, w: 1 }); cols.push({ p: 1, k: CL - 1, w: 1 });   // 앞선 두 곳은 안으로 접는 칸 하나씩
  const T = [-0.035, 0, 0.018, 0.045, 0.085, 0.135, 0.19, 0.25, 0.32, 0.39, 0.46, 0.53, 0.6, 0.67, 0.74, 0.8, 0.86, 0.92, 0.965, 1], N = cols.length, R = T.length + 2;
  const pos = new Float32Array(N * R * 3), col = new Float32Array(N * R * 3), uv = new Float32Array(N * R * 2), idx: number[] = [];
  cols.forEach(({ p, k, w }, i) => {
    const fold = i === 0 || i === N - 1, len = 0.965 + (0.5 - tip[k]!) * 0.05 + (0.5 - w * w) * 0.045;
    for (let j = 0; j < R; j++) {
      const inner = j - T.length + 1, t = inner > 0 ? len - inner * 0.03 : T[j]! < 0.5 ? T[j]! : 0.5 + (T[j]! - 0.5) * (1 + (len - 1) * 2);
      G.dir(fold ? (i === 0 ? 0.012 : 0.988) : clamp(p + wave(p, t), 0, 1), t, d);
      const rise = ss(0.05, 0.3, t), groove = (0.004 + 0.005 * ss(0.5, 0.85, t)) * (0.5 - w ** 2) * rise;
      let r = surf(p, t, d) + groove - (j === 0 ? 0.012 : 0); if (fold) r = Math.min(r, skinAt(d) + 0.002); if (inner > 0) r = lerp(r, skinAt(d) - 0.004, inner === 1 ? 0.55 : 1);
      const q = j * N + i; pos.set([O.x + d.x * r, O.y + d.y * r, O.z + d.z * r], q * 3); uv.set([p * TILE, vOf(Math.max(0, t))], q * 2);
      c.copy(BASE).multiplyScalar(shade[k]!).lerp(DK, clamp(w ** 3 * 0.35 * rise + ss(0.62, 1, t) * 0.35 + (1 - ss(0, 0.14, t)) * 0.45 + (inner > 0 || fold ? 0.6 : 0), 0, 1));
      if (j >= 1 && j <= 2) c.lerp(SCALP, (j === 1 ? 0.75 : 0.18) * (1 - ss(0.3, 0.6, G.root(p))));   // 가르마 사이로 비치는 두피
      col.set([c.r, c.g, c.b], q * 3);
      if (j + 1 < R && i + 1 < N) idx.push(q, q + 1, q + N, q + 1, q + N + 1, q + N);
    }
  });
  out.push(build(pos, col, uv, idx));

  // ---- 2. 겹가닥: 끝이 뾰족한 납작한 가닥을 결대로 얹는다 ----
  const p3 = (p: number, t: number, lift: number, v: THREE.Vector3) => { G.dir(clamp(p + wave(p, t), 0, 1), t, v); const r = surf(clamp(p, 0, 1), Math.min(t, 1.0), v) + lift; return v.set(O.x + v.x * r, O.y + v.y * r, O.z + v.z * r); };
  /** hook = 끝이 옆으로 말리는 정도(+ = 뒤쪽·왼쪽), tuck = 끝이 안으로 감기는 깊이(m) */
  const lock = (p0: number, p1: number, t0: number, t1: number, wid: number, high: number, tone: number, hook = 0, tuck = 0.008) => {
    const n = 14, m = 6, lp = new Float32Array((n + 1) * m * 3), lc = new Float32Array((n + 1) * m * 3), lu = new Float32Array((n + 1) * m * 2), li: number[] = [];
    const A = new THREE.Vector3(), B = new THREE.Vector3(), Z = new THREE.Vector3(), S = new THREE.Vector3(), Nn = new THREE.Vector3(), u0 = rnd();
    for (let j = 0; j <= n; j++) {
      const x = j / n, h1 = ss(0.62, 1, x), tAt = (y: number) => lerp(t0, t1, y - 0.1 * ss(0.62, 1, y) ** 2), pAt = (y: number) => lerp(p0, p1, y * y) + hook * ss(0.55, 1, y) ** 1.7, t = tAt(x), p = pAt(x), w = wid * Math.min(1, Math.sin(Math.PI * Math.min(0.5, x * 1.5)) * 0.85 + 0.15) * Math.sqrt(Math.max(0, 1 - ss(0.5, 1.02, x))) + 0.0005;
      const up = high * ss(0, 0.3, x) * (1 - 0.4 * ss(0.7, 1, x)) - tuck * h1 - 0.006 * (1 - ss(0, 0.18, x));
      p3(p, t, up, Z); p3(pAt(x - 0.03), tAt(x - 0.03), up, A); p3(pAt(x + 0.03), tAt(x + 0.03), up, B); B.sub(A); Nn.copy(Z).sub(O).normalize(); S.crossVectors(Nn, B).normalize(); Nn.crossVectors(B, S).normalize();
      for (let i = 0; i < m; i++) {
        const a = (i / m) * Math.PI * 2, sx = Math.cos(a), sy = Math.sin(a), q = j * m + i, h = (sy > 0 ? 0.3 : 0.16) * w;
        lp.set([Z.x + S.x * sx * w + Nn.x * sy * h, Z.y + S.y * sx * w + Nn.y * sy * h, Z.z + S.z * sx * w + Nn.z * sy * h], q * 3); lu.set([u0 + (sx * w) / 0.36, vOf(t)], q * 2);
        c.copy(BASE).multiplyScalar(tone).lerp(DK, clamp(ss(0.6, 1, x) * 0.4 + (sy < -0.1 ? 0.7 : 0) + (1 - ss(0, 0.2, x)) * 0.3, 0, 1)); if (sy > 0) c.lerp(HI, 0.42 * sy * Math.exp(-(((x - 0.62) / 0.16) ** 2))); lc.set([c.r, c.g, c.b], q * 3);
        if (j < n) { const i2 = (i + 1) % m, e = j * m + i2; li.push(q, e, q + m, e, e + m, q + m); }
      }
    }
    out.push(build(lp, lc, lu, li));
  };
  // 앞머리: 크게 쓸어 넘긴 겹 다섯. 끝은 관자놀이에서 뒤로 감긴다
  lock(0.014, 0.006, 0.05, 1.0, 0.021, 0.004, 1.02, 0.006, 0.004); lock(0.042, 0.03, 0.05, 1.0, 0.027, 0.006, 1.14, 0.012); lock(0.078, 0.062, 0.07, 0.98, 0.029, 0.006, 0.96, 0.016); lock(0.118, 0.098, 0.06, 1.0, 0.03, 0.007, 1.1, 0.018); lock(0.16, 0.138, 0.08, 0.98, 0.03, 0.006, 0.98, -0.014);
  // 왼쪽 앞선과 귀 앞: 끝이 얼굴 쪽으로 감긴다
  lock(0.986, 0.992, 0.06, 1.0, 0.021, 0.004, 1.05, 0.004, 0.004); lock(0.96, 0.968, 0.05, 1.02, 0.027, 0.006, 0.98, 0.014); lock(0.924, 0.934, 0.08, 1.0, 0.029, 0.006, 1.12, 0.018); lock(0.886, 0.898, 0.06, 1.02, 0.029, 0.006, 1, 0.02);
  // 옆·뒤 두 층: 위층은 귀 높이에서 동그랗게 말리고, 아래층은 귀와 목덜미를 감싸며 안으로 감긴다. 옆은 얼굴 쪽으로, 뒤는 번갈아
  const hookAt = (p: number, k: number) => (p < 0.42 ? -1 : p > 0.64 ? 1 : k % 2 ? 0.7 : -0.7) * (0.022 + rnd() * 0.016);
  for (let k = 0; k < 19; k++) { const p = 0.2 + (k / 18) * 0.65 + (rnd() - 0.5) * 0.012; lock(p, p, 0.06 + rnd() * 0.16, 0.97 + rnd() * 0.07, 0.026 + rnd() * 0.008, 0.003 + rnd() * 0.002, 0.92 + rnd() * 0.2, hookAt(p, k), 0.01); }
  for (let k = 0; k < 15; k++) { const p = 0.19 + (k / 14) * 0.67 + (rnd() - 0.5) * 0.016; lock(p, p, 0.05 + rnd() * 0.12, 0.74 + rnd() * 0.14, 0.031 + rnd() * 0.009, 0.009 + rnd() * 0.004, 1 + rnd() * 0.24, hookAt(p, k + 1) * 1.25, 0.004); }
  return out;
}

function build(pos: Float32Array, col: Float32Array, uv: Float32Array, idx: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
