// 학생 얼굴 한 장(T5-114): 눈·눈썹·코·입·볼을 그림으로 그려 머리에 입힌다. 모든 학생이 나눠 쓴다.
// 전에는 작은 도형 조각을 얼굴 위에 붙였다. 눈의 흰 반짝임은 13mm 라 서너 걸음만 떨어져도 화면의 한 점보다 작아져, 점에 걸린 눈만 반짝였다(12/25 선생님: "가끔 한쪽만 초롱거릴 때가 있고").
// 그림이면 멀어질수록 두 눈이 똑같이 작아진다. 멀리서 쓰는 작은 그림(밉맵)도 줄이지 않고 크기마다 따로 그린다: 줄이면 살색과 섞여 눈이 흐려진다.
import * as THREE from 'three';

/** 학생 살색 */
export const SKIN = 0xf3d3b8;
/** 학생 머리 반지름(머리 그룹 기준 m, characters.ts buildRig 의 hr) */
export const HEAD_R = 0.279;
/** 그림이 덮는 네모: 가운데 x 0, 아래 끝 y, 한 변(m). 바깥은 살색 */
const LOW = 0.03, SIDE = 0.44, SIZE = 1024;
/** 눈이 이보다 큰 칸(m)으로 그려지는 작은 그림에는 둥근 눈만: 획과 반짝임은 한두 칸이라 두 눈의 모양이 달라진다 */
const DOT = 0.01;

type Pt = [number, number];
const css = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

/** 머리 겉면의 uv: 얼굴 그림을 앞에서 비추듯. 뒤쪽 반은 그림 바깥(살색)으로 보낸다 */
export function faceUv(head: THREE.BufferGeometry, cy: number): void {
  const p = head.getAttribute('position') as THREE.BufferAttribute, t = head.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) t.setXY(i, p.getX(i) / SIDE + 0.5, p.getZ(i) > 0 ? (p.getY(i) - LOW) / SIDE : p.getY(i) < cy ? -3 : 3);
}

let tex: THREE.CanvasTexture | null = null;
export function studentFaceTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;      // 노드에서 도는 시험
  if (tex) return tex;
  const all: HTMLCanvasElement[] = [];
  for (let n = SIZE; n >= 1; n >>= 1) all.push(paint(n));
  tex = new THREE.CanvasTexture(all[0]!);
  tex.mipmaps = all as unknown as THREE.CanvasTexture['mipmaps']; tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}
/** 한 단계 또렷한 그림을 고른다. 작은 그림도 직접 그린 것이라 거칠어지지 않는다 */
export function faceMaterial(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const map = studentFaceTexture(), base = m.onBeforeCompile;
  if (!map) return m;
  m.map = map;
  m.onBeforeCompile = (sh, r) => { base.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, vMapUv, -0.4);'); };
  m.customProgramCacheKey = () => 'surf:none:face';
  return m;
}

function paint(n: number): HTMLCanvasElement {
  const cv = document.createElement('canvas'); cv.width = cv.height = n;
  const g = cv.getContext('2d')!, r = HEAD_R, cell = SIDE / n, dot = cell > DOT;
  const X = (x: number): number => (x / SIDE + 0.5) * n, Y = (y: number): number => (1 - (y - LOW) / SIDE) * n, L = (v: number): number => (v / SIDE) * n;
  const oval = (x: number, y: number, rx: number, ry: number, col: number): void => {
    g.fillStyle = css(col); g.beginPath(); g.ellipse(X(x), Y(y), L(Math.max(rx, cell * 0.72)), L(Math.max(ry, cell * 0.72)), 0, 0, Math.PI * 2); g.fill();
  };
  /** 위 선과 아래 선 사이를 채운 획. wide = 테두리 굵기(작은 그림에서 가는 획이 사라지지 않게) */
  const stroke = (top: Pt[], bot: Pt[], col: number, wide = 0.0008): void => {
    g.fillStyle = g.strokeStyle = css(col); g.lineWidth = L(wide); g.lineJoin = 'round'; g.beginPath();
    top.forEach(([x, y], i) => { if (i) g.lineTo(X(x), Y(y)); else g.moveTo(X(x), Y(y)); });
    for (let i = bot.length - 1; i >= 0; i--) g.lineTo(X(bot[i]![0]), Y(bot[i]![1]));
    g.closePath(); g.fill(); g.stroke();
  };
  const thin = (most: number): number => Math.min(most, Math.max(0.0008, cell * 0.35));
  g.fillStyle = css(SKIN); g.fillRect(0, 0, n, n);
  for (const sx of [-1, 1]) {      // 볼: 스며드는 홍조
    const R = L(0.064), rg = g.createRadialGradient(0, 0, 0, 0, 0, R);
    for (const [at, a] of [[0, 0.72], [0.24, 0.7], [0.6, 0.27], [1, 0]] as const) rg.addColorStop(at, `rgba(242,160,138,${a})`);
    g.save(); g.translate(X(sx * 0.145), Y(r * 0.7)); g.scale(1, 1 / 1.5); g.fillStyle = rg; g.fillRect(-R, -R, 2 * R, 2 * R); g.restore();
  }
  // 두 눈 사이(27/64 · SIDE)가 작은 그림의 칸에도 딱 떨어진다: 두 눈이 늘 같은 모양으로 그려진다
  const E = SIDE * 27 / 128, y0 = r * 0.9;
  for (const sx of [-1, 1]) {
    const x = sx * E;
    if (dot) { oval(x, y0 + 0.003, 0.0235, 0.034, 0x201413); continue; }
    // 세로로 긴 눈동자(짙은 바깥 + 아래쪽 갈색 빛 + 흰 반짝임 둘) + 끝이 올라간 속눈썹 획 + 가는 눈썹(T5-80)
    oval(x, y0, 0.0215, 0.0315, 0x2a1b18); oval(x, y0 - 0.0125, 0.0155, 0.0155, 0x7a4c34); oval(x, y0 - 0.002, 0.0095, 0.0135, 0x1a100e);
    oval(x - 0.0065, y0 + 0.0135, 0.0078, 0.0092, 0xffffff); oval(x + 0.0075, y0 - 0.0135, 0.0036, 0.004, 0xffe9d8);
    const M = 24, arc = (rx: number, ry: number): Pt[] => Array.from({ length: M + 1 }, (_, k) => { const a = Math.PI * (1 - k / M); return [x + Math.cos(a) * rx, y0 + Math.sin(a) * ry]; });
    const top = arc(0.0275, 0.0385), bot = arc(0.0235, 0.0305), out = (k: number): number => (sx > 0 ? M - k : k), tip: Pt = [x + sx * 0.0335, y0 + 0.0125], near = top[out(3)]!;
    top[out(0)] = tip; bot[out(0)] = [x + sx * 0.0245, y0 + 0.0035];
    for (const k of [1, 2]) { const t = k / 3; top[out(k)] = [tip[0] + (near[0] - tip[0]) * t, tip[1] + (near[1] - tip[1]) * t + 0.0012 * Math.sin(Math.PI * t)]; }
    stroke(top, bot, 0x1a1112);
    const brow = (o: number): Pt[] => Array.from({ length: 13 }, (_, k) => { const t = k / 6 - 1; return [x + t * 0.027, y0 + 0.0595 + (1 - t * t) * 0.006 - t * sx * 0.002 + o * (1 - 0.55 * Math.abs(t))]; });
    stroke(brow(0.0028), brow(-0.0028), 0x4a3a36, thin(0.0045));
  }
  oval(0, r * 0.735, 0.0055, 0.0038, 0xdc9a80);
  const lip = (o: number): Pt[] => Array.from({ length: 13 }, (_, k) => { const t = k / 6 - 1; return [t * 0.0225, r * 0.6 + t * t * 0.0075 + o * (1 - t * t * 0.8)]; });
  stroke(lip(0.0026), lip(-0.003), 0x8f3f38, thin(0.005));
  return cv;
}
