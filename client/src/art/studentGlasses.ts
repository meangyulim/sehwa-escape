// 학생의 둥근 안경(소품 2, T5-118)도 얼굴처럼 그림이다. 1cm 테를 도형으로 두르면 몇 걸음만 떨어져도 화면의 한 점보다 가늘어져, 저품질에서는 눈 위에 ✕ 표시처럼 끊기고 반짝였다.
// 얼굴에서 2cm 띄운 투명한 띠에 그린다: 가까이서는 얼굴과 어긋나 입체로 보이고, 멀어지면 고르게 옅어진다. 형상·그림·재질은 모두가 나눠 쓴다.
import * as THREE from 'three';
import { paint } from './geo';
import { characterMaterial } from './materials';
import { PAL } from './palette';

type OnHead = (x: number, y: number, lift: number) => { p: THREE.Vector3; n: THREE.Vector3 };

/** 얼굴에서 띄운 거리 · 띠 높이의 반 · 알 가운데의 x · 알 반지름 · 테 굵기 · 여기까지는 얼굴 겉면을 따라가고 그 뒤로는 귀까지 곧게 (m, 머리 그룹 기준) */
const LIFT = 0.022, HALF = 0.066, EYE = 0.093, RING = 0.053, LINE = 0.0108, EDGE = 0.225;
const W = 1024, H = 128, INK = 0x2a2630;

let made: { g: THREE.BufferGeometry; m: THREE.MeshStandardMaterial } | null = null;

/** ear = 본인 왼쪽(+x) 귀에 걸리는 자리. 학생의 머리 모양은 하나라 처음 쓰는 학생이 만든 것을 모두가 쓴다 */
export function studentGlasses(onHead: OnHead, y0: number, ear: THREE.Vector3): THREE.Mesh {
  made ??= build(onHead, y0, ear);
  const mesh = new THREE.Mesh(made.g, made.m);
  mesh.receiveShadow = true;
  return mesh;
}
/** 한 학생을 버릴 때 같이 버리면 안 되는 것 */
export const glassesShared = (): readonly unknown[] => (made ? [made.g, made.m] : []);

function build(onHead: OnHead, y0: number, ear: THREE.Vector3): { g: THREE.BufferGeometry; m: THREE.MeshStandardMaterial } {
  const ROWS = 6, side = (sx: number, t: number, dy: number): THREE.Vector3 => onHead(sx * EDGE, y0 + dy, LIFT).p.lerp(new THREE.Vector3(sx * ear.x, ear.y + dy, ear.z), t);
  const cols: ((dy: number) => THREE.Vector3)[] = [
    ...[1, 2 / 3, 1 / 3].map((t) => (dy: number) => side(-1, t, dy)),
    ...Array.from({ length: 29 }, (_, k) => (dy: number) => onHead(EDGE * (k / 14 - 1), y0 + dy, LIFT).p),
    ...[1 / 3, 2 / 3, 1].map((t) => (dy: number) => side(1, t, dy)),
  ];
  // 가운데 줄을 따라 잰 길이: 이것으로 그림을 펴야 둥근 알이 둥글게 감긴다
  const mid = cols.map((c) => c(0)), len = [0]; for (let i = 1; i < mid.length; i++) len.push(len[i - 1]! + mid[i]!.distanceTo(mid[i - 1]!));
  const S = len.at(-1)! / 2, sOf = (x: number): number => { let i = 1; while (i < mid.length - 1 && mid[i]!.x < x) i++; const a = mid[i - 1]!.x, b = mid[i]!.x; return len[i - 1]! + (len[i]! - len[i - 1]!) * ((x - a) / (b - a)) - S; };
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  cols.forEach((c, i) => { for (let j = 0; j <= ROWS; j++) { const dy = HALF * ((2 * j) / ROWS - 1), p = c(dy); pos.push(p.x, p.y, p.z); uv.push(len[i]! / (2 * S), j / ROWS); if (i && j) { const a = i * (ROWS + 1) + j, l = a - ROWS - 1; idx.push(l - 1, a - 1, a, l - 1, a, l); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); paint(g, INK);
  const m = characterMaterial(PAL.moon, 0.06, 3.5);
  m.transparent = true; m.depthWrite = false; m.alphaMap = picture(S, sOf(EYE), sOf(0.146), sOf(0.04)); m.visible = m.alphaMap !== null;
  return { g, m };
}

/** 흰 곳이 테. 가로는 띠를 편 길이, 세로는 높이(m) */
function picture(S: number, eye: number, arm: number, nose: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;      // 노드에서 도는 시험
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!; c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  c.setTransform(W / (2 * S), 0, 0, -H / (2 * HALF), W / 2, H / 2); c.strokeStyle = '#fff'; c.lineWidth = LINE; c.lineCap = 'round';
  for (const sx of [-1, 1]) {
    c.beginPath(); c.arc(sx * eye, 0, RING, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(sx * arm, 0.006); c.lineTo(sx * S, 0.008); c.stroke();
  }
  c.beginPath(); c.moveTo(-nose, 0.011); c.quadraticCurveTo(0, 0.025, nose, 0.011); c.stroke();
  const t = new THREE.CanvasTexture(cv); t.anisotropy = 4;
  return t;
}
