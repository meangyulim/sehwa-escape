// 교무부장님 머리(T5-83): 원화처럼 "빗어서" 만든다. 길잡이 가닥 십여 개(가르마 → 끝)를 손으로 놓고 그 사이를 이어 머리 전체를 덮는다.
// 전에는 한 점에서 굵은 가닥이 사방으로 퍼져 호박처럼 보였다. 여기서는
//  ① 앞머리 아랫선이 잘린 끝이 아니라 옆으로 쓸려 넘어간 가닥 자체이고(이마가 트인다) ② 잔머리결은 그림(가는 줄)으로 ③ 끝이 뾰족한 겹가닥이 그 위에 얹힌다.
import * as THREE from 'three';

/** 일러스트의 머리색: 붉은 기가 적은 짙은 갈색에 밝은 재갈색 윤기. 결 그림(strandTexture)과 곱해져 보이는 값 */
export const HAIR = { base: 0x7a6b61, dark: 0x2a211d, gloss: 0xd8c0ac } as const;

type AE = readonly [number, number];   // 방위각(0 = 앞, + = 본인 왼쪽), 높이각(도)
const D = Math.PI / 180, clamp = THREE.MathUtils.clamp, ss = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b), lerp = THREE.MathUtils.lerp;
const dirOf = ([a, e]: AE) => new THREE.Vector3(Math.sin(a * D) * Math.cos(e * D), Math.sin(e * D), Math.cos(a * D) * Math.cos(e * D));

// T5-87(12/23 선생님: "그냥 기존 일러스트대로"): 고개를 바로 세운 일러스트에서 가르마·이마 선·결·윤곽의 자리를 재서 방향으로 바꾼 값이다. 앞머리는 없다(이마를 드러내고 쓸어 넘긴다)
/** 가르마: 앞 머리선(본인 왼쪽)에서 정수리 뒤 가마까지. 6:4(앞에서 볼 때), 정수리로 갈수록 바깥으로 간다 */
const PART = new THREE.CatmullRomCurve3(([[17.2, 28.2], [18, 38], [21.5, 51], [32, 66], [78, 79], [165, 78]] as AE[]).map(dirOf));
/** 길잡이 가닥: s = 가르마 위 뿌리 자리(0 앞 ~ 1 가마), 나머지 = 지나는 점들(마지막이 끝). 앞 오른쪽 → 뒤 → 앞 왼쪽 순서 */
const GUIDES: readonly { s: number; via: readonly AE[] }[] = [
  { s: 0, via: [[8.9, 27.4], [0, 25.4], [-8.5, 22.2], [-16.5, 17.8], [-23.5, 12], [-29.4, 5.1], [-34.8, -2.3], [-41.4, -9], [-50, -14], [-61, -17], [-72, -18.4]] },      // 이마 선: 가르마에서 길게 가로질러 관자놀이로 내려와 귀 앞에서 감긴다
  { s: 0.09, via: [[8, 33.6], [-1.5, 32], [-11.6, 28.6], [-21, 23.4], [-28.8, 16.8], [-35, 9.4], [-41, 1.6], [-48, -6], [-58, -12.4], [-69, -17], [-79, -20.4]] },
  { s: 0.2, via: [[6, 42.6], [-6, 40.6], [-18, 36], [-28.6, 29.6], [-37, 21.6], [-44, 13], [-51, 4], [-59, -4.6], [-69, -12.4], [-80, -19], [-86, -23]] },
  { s: 0.36, via: [[4, 54], [-11, 52], [-26, 46.8], [-38.6, 39.4], [-48.6, 30], [-57, 19.6], [-65, 8.6], [-73, -2], [-81, -12], [-89, -21]] },
  { s: 0.54, via: [[-4, 66], [-24, 63], [-42, 56], [-56, 46.4], [-66.6, 34.6], [-75, 22], [-82, 9], [-88, -4], [-93, -15], [-97, -25]] },
  { s: 0.7, via: [[-52, 76], [-77, 64], [-89, 48], [-96, 30], [-101, 12], [-105, -6], [-109, -22], [-111, -32]] },
  { s: 0.85, via: [[-130, 77], [-122, 57], [-121, 34], [-122, 10], [-125, -14], [-128, -32], [-130, -42]] },
  { s: 1, via: [[-160, 68], [-152, 48], [-150, 26], [-150, 3], [-151, -20], [-153, -40], [-154, -49]] },
  { s: 1, via: [[178, 65], [180, 45], [180, 24], [180, 1], [180, -22], [180, -43], [180, -52]] },
  { s: 1, via: [[150, 66], [150, 47], [150, 26], [150, 3], [151, -20], [153, -40], [154, -49]] },
  { s: 0.86, via: [[122, 70], [122, 52], [122, 32], [123, 9], [125, -14], [128, -32], [130, -42]] },
  { s: 0.64, via: [[92, 69], [99, 53], [103, 35], [105, 15], [107, -5], [110, -21], [111, -32]] },
  { s: 0.46, via: [[56, 65], [74, 54], [84, 40], [90, 25], [93, 9], [95, -6], [97, -18], [97, -26]] },
  { s: 0.3, via: [[35, 56], [50, 47.6], [61, 36.6], [69, 24], [75, 11], [80, -2], [85, -13], [88, -22]] },
  { s: 0.17, via: [[27, 45.5], [38, 36.6], [47, 26], [54, 14.6], [60, 3.4], [67, -7], [75, -15], [81, -20]] },
  { s: 0.07, via: [[24, 33.4], [31.4, 24.6], [38, 14.8], [43.6, 5], [49.6, -4.2], [57.4, -12], [66, -17.2], [75, -20.6]] },
  { s: 0, via: [[22.3, 24], [26.8, 18], [30.7, 11.1], [34.6, 4], [39.3, -3], [45.9, -9.2], [54, -14], [63, -17.2], [71, -18.8]] },                 // 왼쪽 앞선: 가르마에서 내려와 눈썹 바깥을 지나 귀 앞으로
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
  g.fillStyle = '#a49a93'; g.fillRect(0, 0, W, H); g.lineCap = 'round';
  // 가는 줄: 양 끝이 가늘어지고 조금씩 휜다. 가로로 이어지게 넘친 만큼 반대쪽에도 그린다
  const line = (x: number, y0: number, y1: number, w: number, col: string, bend: number) => {
    g.fillStyle = col;
    for (const o of [-W, 0, W]) { const X = x + o; if (X < -60 || X > W + 60) continue; const m = (y0 + y1) / 2; g.beginPath(); g.moveTo(X, y0); g.quadraticCurveTo(X + bend + w, m, X + bend * 0.4, y1); g.quadraticCurveTo(X + bend - w, m, X, y0); g.fill(); }
  };
  for (let i = 0; i < 70; i++) { const y = r() * H * 0.5 - 60; line(r() * W, y, y + H * (0.5 + r() * 0.7), 8 + r() * 14, `rgba(30,22,19,${(0.12 + r() * 0.16).toFixed(2)})`, (r() - 0.5) * 26); }      // 넓은 그늘
  for (let i = 0; i < 46; i++) { const y = H * (0.08 + r() * 0.34); line(r() * W, y, y + H * (0.3 + r() * 0.4), 5 + r() * 9, `rgba(212,186,164,${(0.12 + r() * 0.18).toFixed(2)})`, (r() - 0.5) * 24); }    // 밝은 갈색 가닥(정수리 아래 윤기 자리)
  for (let i = 0; i < 330; i++) { const y = r() * H * 0.6 - 80; line(r() * W, y, y + H * (0.35 + r() * 0.75), 1.1 + r() * 2.1, `rgba(20,14,12,${(0.32 + r() * 0.36).toFixed(2)})`, (r() - 0.5) * 30); }        // 짙은 잔결
  for (let i = 0; i < 120; i++) { const y = r() * H * 0.45; line(r() * W, y, y + H * (0.22 + r() * 0.5), 0.9 + r() * 1.5, `rgba(250,228,206,${(0.26 + r() * 0.36).toFixed(2)})`, (r() - 0.5) * 34); }          // 밝은 잔결
  strandTex = new THREE.CanvasTexture(c); strandTex.colorSpace = THREE.SRGBColorSpace; strandTex.wrapS = THREE.RepeatWrapping; strandTex.wrapT = THREE.ClampToEdgeWrapping; strandTex.anisotropy = 8;
  return strandTex;
}

/** 머리 전체 형상(정점색·UV 포함). cy = 머리 중심 높이, skin = 머리 중심 기준 점이 살 밖이면 + 인 식(얼굴형과 같은 식) */
export function chaserHair(cy: number, skin: (x: number, y: number, z: number) => number): THREE.BufferGeometry[] {
  const G = getGroom(), oy = 0.012, oz = -0.016;
  let s = 11; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const BASE = new THREE.Color(HAIR.base), DK = new THREE.Color(HAIR.dark), HI = new THREE.Color(HAIR.gloss), SCALP = new THREE.Color(0xe8c6ae);
  /** 방향마다의 거리를 표로 미리 풀어 둔다(4도 칸, 이어 읽기): 꼭짓점마다 식을 풀면 느린 태블릿에서 0.4초가 걸린다 */
  const table = (inside: (x: number, y: number, z: number) => number, lo: number, hi: number) => {
    const NA = 90, NE = 45, T = new Float32Array((NA + 1) * (NE + 1));
    for (let j = 0; j <= NE; j++) for (let i = 0; i <= NA; i++) {
      const az = (i / NA) * Math.PI * 2, el = (j / NE - 0.5) * Math.PI, x = Math.sin(az) * Math.cos(el), y = Math.sin(el), z = Math.cos(az) * Math.cos(el);
      let a = lo, b = hi; for (let k = 0; k < 13; k++) { const m = (a + b) / 2; if (inside(x * m, y * m, z * m) > 0) b = m; else a = m; } T[j * (NA + 1) + i] = (a + b) / 2;
    }
    return (d: THREE.Vector3) => {
      const u = ((Math.atan2(d.x, d.z) / (Math.PI * 2) + 1) % 1) * NA, v = (Math.asin(clamp(d.y, -1, 1)) / Math.PI + 0.5) * NE, i = Math.min(NA - 1, Math.floor(u)), j = Math.min(NE - 1, Math.floor(v)), fu = u - i, fv = v - j, q = j * (NA + 1) + i;
      return lerp(lerp(T[q]!, T[q + 1]!, fu), lerp(T[q + NA + 1]!, T[q + NA + 2]!, fu), fv);
    };
  };
  /** 머리 중심에서 피부까지 */
  const skinAt = table((x, y, z) => skin(x, oy + y, oz + z), 0.12, 0.46);
  /** 다 부푼 겉면: 가장 넓은 곳이 눈썹 높이인 둥근 단발 볼륨. 귀 아래로는 목덜미에 붙는다 */
  const egg = table((x, y, z) => { const n = 2.25, Y = y - 0.06; return Math.abs(x / 0.349) ** n + Math.abs(Y / (Y > 0 ? 0.385 : 0.35)) ** n + Math.abs(z / (z > 0 ? 0.342 : 0.362)) ** n - 1; }, 0.16, 0.56);
  const full = (d: THREE.Vector3, sk: number) => lerp(egg(d), sk + 0.016, 1 - ss(-0.62, 0.02, d.y));
  /** (p, t) 의 겉면 거리: 가르마에서 낮고 금세 부풀며, 앞선 두 가닥은 이마 가까이, 끝은 피부로 눕는다 */
  const surf = (p: number, t: number, d: THREE.Vector3) => {
    const sk = skinAt(d), f = full(d, sk), rs = G.root(p), g0 = lerp(0.34, 0.86, rs), rise = g0 + (1 - g0) * ss(-0.05, 0.2, t) ** 0.7;
    const edge = Math.min(p, 1 - p) / 0.13, e = edge < 1 ? Math.sqrt(1 - (1 - edge) ** 2) : 1, k = rise * lerp(0.2, 1, e);
    const r = sk + Math.max((f - sk) * k, 0.012 * ss(0.01, 0.05, t));      // 이마 선은 살에서 1.2cm 띄운다: 바로 붙이면 외곽선이 살과 겹쳐 점점이 깨진다
    return lerp(r, sk + 0.013, ss(0.76, 1.04, t) ** 1.3 * lerp(0.95, 0.5, ss(-0.62, 0.05, d.z))) + 0.011 * Math.exp(-(((t - 0.76) / 0.13) ** 2)) * ss(0.02, 0.1, Math.min(p, 1 - p));   // 끝은 도톰하게 말린 뒤 안으로 감긴다. 목덜미는 살에 눕고, 귀 위는 볼륨을 지닌 채 말린다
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
      let r = surf(p, t, d) + groove - (j === 0 ? 0.012 : 0); if (fold) r = Math.min(r, skinAt(d) - 0.014);      // 이마 선의 안쪽 면은 살 속으로: 살에 붙이면 외곽선과 겹쳐 톱니가 진다
      if (inner > 0) r = lerp(r, skinAt(d) - 0.004, inner === 1 ? 0.55 : 1);
      const q = j * N + i; pos.set([O.x + d.x * r, O.y + d.y * r, O.z + d.z * r], q * 3); uv.set([p * TILE, vOf(Math.max(0, t))], q * 2);
      c.copy(BASE).multiplyScalar(shade[k]!).lerp(DK, clamp(w ** 3 * 0.35 * rise + ss(0.62, 1, t) * 0.35 + (1 - ss(0, 0.14, t)) * 0.45 + (inner > 0 || fold ? 0.6 : 0), 0, 1));
      if (inner <= 0 && !fold) c.lerp(HI, 0.46 * Math.exp(-(((t - 0.36) / 0.16) ** 2)) * (0.35 + 0.65 * Math.sin(k * 2.4 + 0.6) ** 2) * (1 - w * 0.5));      // 정수리 아래로 흐르는 밝은 윤기
      if (j >= 1 && j <= 2) c.lerp(SCALP, (j === 1 ? 0.55 : 0.12) * (1 - ss(0.3, 0.6, G.root(p))));   // 가르마 사이로 비치는 두피
      col.set([c.r, c.g, c.b], q * 3);
      if (j + 1 < R && i + 1 < N) idx.push(q, q + 1, q + N, q + 1, q + N + 1, q + N);
    }
  });
  { // 앞선 두 곳의 법선은 바깥(위)만 보게: 이마 쪽으로 기울면 외곽선 껍질이 이마 위로 내려와 점선처럼 보인다
    const sheet = build(pos, col, uv, idx), nr = sheet.getAttribute('normal') as THREE.BufferAttribute;
    for (let j = 0; j < R; j++) for (const i of [0, 1, N - 2, N - 1]) { const q = j * N + i; d.set(pos[q * 3]! - O.x, pos[q * 3 + 1]! - O.y, pos[q * 3 + 2]! - O.z).normalize(); nr.setXYZ(q, d.x, d.y, d.z); }
    out.push(sheet);
  }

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
  lock(0.024, 0.014, 0.05, 1.0, 0.021, 0.004, 1.02, 0.006, 0.004); lock(0.042, 0.03, 0.05, 1.0, 0.027, 0.006, 1.14, 0.012); lock(0.078, 0.062, 0.07, 0.98, 0.029, 0.006, 0.96, 0.016); lock(0.118, 0.098, 0.06, 1.0, 0.03, 0.007, 1.1, 0.018); lock(0.16, 0.138, 0.08, 0.98, 0.03, 0.006, 0.98, -0.014);
  // 왼쪽 앞선과 귀 앞: 끝이 얼굴 쪽으로 감긴다
  lock(0.976, 0.984, 0.06, 1.0, 0.021, 0.004, 1.05, 0.004, 0.004); lock(0.96, 0.968, 0.05, 1.02, 0.027, 0.006, 0.98, 0.014); lock(0.924, 0.934, 0.08, 1.0, 0.029, 0.006, 1.12, 0.018); lock(0.886, 0.898, 0.06, 1.02, 0.029, 0.006, 1, 0.02);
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
