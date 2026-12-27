// 숨은 선생님 인형(T5-130, T5-140): 받침은 여기서 짓고, 사람은 블렌더로 빚은 파일(public/models/teachers/{id}.glb, 하나 0.5~0.7MB)을 그 층에 갔을 때 불러와 세운다.
// 빚는 스크립트와 차례는 tools/figurine/README.md. 생김새의 기준은 눌렀을 때 뜨는 그림(img/teachers/). 실명·사진은 어디에도 없다.
// 단위: 키 약 1.3 으로 만들고 DOLL_SCALE 로 줄여 놓는다. 앞 = +z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PAL } from './palette';
import { at, cyl, paint } from './geo';
import { characterMaterial } from './materials';

export type DollId = 'chem' | 'pe' | 'geo';
/** 놓았을 때의 크기 ÷ 만든 크기, 받침 두께와 반지름(만든 크기) */
const DOLL_SCALE = 0.25, BASE = 0.075, W = 0.35;
/** 머리끝 높이(놓은 크기 m, 받침 밑면부터): 별과 꼬리표가 이 위에 선다 */
export const DOLL_TOP: Record<DollId, number> = { chem: 0.34, pe: 0.343, geo: 0.351 };

type Prof = readonly (readonly [number, number])[];
type V3 = readonly [number, number, number];
type Draw = (g: CanvasRenderingContext2D) => void;
/** 받침: 이름, 옆면 위아래 색, 윗면 = 한 가지 색이거나 그린 무늬 */
const STANDS: Record<DollId, { name: string; side: readonly [number, number]; top: number | Draw }> = {
  chem: { name: '화학 선생님', side: [0x8b8590, 0x625d69], top: 0x9d97a2 },
  pe: { name: '체육 선생님', side: [0xb97c4a, 0x8f5b34], top: court },
  geo: { name: '지리 선생님', side: [0x6d8fae, 0x4c6c8a], top: chart },
};

// ---- 받침 그림 한 장: 이름표와 바닥 무늬 ----
const N = 640, AREA = { label: [0, 0, 640, 96], floor: [0, 104, 256, 256] } as const;
/** 겉면에 감기는 무늬 자리: (u, v) 0~1 → 자리 */
function patch(area: keyof typeof AREA, nu: number, f: (u: number, v: number) => V3): THREE.BufferGeometry {
  const [ax, ay, aw, ah] = AREA[area], pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= 1; j++) for (let i = 0; i <= nu; i++) { const u = i / nu; pos.push(...f(u, j)); uv.push((ax + 2 + u * (aw - 4)) / N, 1 - (ay + 2 + (1 - j) * (ah - 4)) / N); }
  for (let i = 0; i < nu; i++) { const b = i + nu + 1; idx.push(i, i + 1, b, b, i + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** 둥근 바닥에 까는 무늬 */
function disc(r: number): THREE.BufferGeometry {
  const g = patch('floor', 24, (u, v) => { const a = u * Math.PI * 2, q = r * (1 - v); return [Math.sin(a) * q, 0.0025, Math.cos(a) * q * 0.9]; });
  const p = g.getAttribute('position') as THREE.BufferAttribute, uv = g.getAttribute('uv') as THREE.BufferAttribute, [ax, ay, aw, ah] = AREA.floor;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (ax + aw * (0.5 + p.getX(i) / (r * 2.06))) / N, 1 - (ay + ah * (0.5 + p.getZ(i) / (r * 1.88))) / N);
  return g;
}
/** 이름표: 크림색 판에 먹색 글씨 */
function label(g: CanvasRenderingContext2D, text: string): void {
  const [x, y, w, h] = AREA.label;
  g.fillStyle = '#4a3f3a'; g.fillRect(x, y, w, h); g.fillStyle = '#f6ecd6'; g.fillRect(x + 8, y + 8, w - 16, h - 16);
  g.fillStyle = '#3a3038'; g.font = "700 60px 'Sehwa Sans','Malgun Gothic',sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x + w / 2, y + h / 2 + 2);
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
// 지도 무늬(경도·위도, 어림)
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
/** 바닥: 펼친 여행 지도 + 점선 길 + 나침반 */
function chart(g: CanvasRenderingContext2D): void {
  const [x, y, w, h] = AREA.floor; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = '#f1dfb8'; g.fillRect(x, y, w, h);
  g.strokeStyle = 'rgba(150,110,60,.22)'; g.lineWidth = 1.5; for (let i = 1; i < 8; i++) { g.beginPath(); g.moveTo(x + i * w / 8, y); g.lineTo(x + i * w / 8, y + h); g.moveTo(x, y + i * h / 8); g.lineTo(x + w, y + i * h / 8); g.stroke(); }
  lands(g, (lon) => x + w * (0.5 + (lon - 60) / 300), (lat) => y + h * (0.56 - (lat - 10) / 150), '#cfd6a0', '#a99a62', 2);
  g.strokeStyle = '#cf5a4a'; g.lineWidth = 5; g.setLineDash([9, 9]); g.lineCap = 'round'; g.beginPath(); g.moveTo(x + w * 0.2, y + h * 0.7); g.bezierCurveTo(x + w * 0.36, y + h * 0.98, x + w * 0.62, y + h * 0.72, x + w * 0.76, y + h * 0.88); g.stroke(); g.restore();
}

// ---- 재질: 받침은 모든 인형이 나눠 쓴다 ----
let lit: THREE.MeshStandardMaterial | null = null, edge: THREE.MeshBasicMaterial | null = null;
/** 인형은 작다: 캐릭터보다 가는 외곽선을 받침에만 */
function outline(): THREE.MeshBasicMaterial {
  if (edge) return edge;
  edge = new THREE.MeshBasicMaterial({ color: 0x2a1d20, side: THREE.BackSide, fog: true });
  edge.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += normalize(normal) * 0.0038;'); };
  edge.customProgramCacheKey = () => 'outline-doll'; return edge;
}
/** 그림을 입힌 재질. 학생 얼굴과 같은 셰이더라(studentFace.ts) 새로 컴파일하지 않는다 */
function picture(draw: Draw): THREE.MeshStandardMaterial {
  const cv = document.createElement('canvas'); cv.width = cv.height = N; draw(cv.getContext('2d')!);
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const m = characterMaterial(PAL.moon, 0.12, 2.6), base = m.onBeforeCompile; m.map = map;
  m.onBeforeCompile = (sh, r) => { base.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, vMapUv, -0.4);'); };
  m.customProgramCacheKey = () => 'surf:none:face'; return m;
}

/** 받침 하나를 짓는다(밑면이 y 0, 옆면 앞쪽에 이름). 사람은 나중에 loadFigure 가 데려온다 */
export function teacherDoll(id: DollId): THREE.Group {
  const s = STANDS[id], prof: Prof = [[0, -BASE], [W - 0.014, -BASE], [W, -BASE + 0.012], [W, -0.016], [W - 0.02, 0], [0, 0]], root = new THREE.Group(); root.name = `doll-${id}`;
  const body = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 34); body.scale(1, 1, 0.9); body.computeVertexNormals(); paint(body, ...s.side);
  const solid = [body], drawn = [patch('label', 14, (u, v) => { const a = -0.5 + u; return [Math.sin(a) * (W + 0.0015), -0.065 + 0.051 * v, Math.cos(a) * (W + 0.0015) * 0.9]; })];
  if (typeof s.top === 'number') { const t = cyl(W - 0.034, W - 0.034, 0.004, 30); t.scale(1, 1, 0.9); solid.push(paint(at(t, 0, 0.001, 0), s.top) as THREE.LatheGeometry); } else drawn.push(disc(0.33));
  const add = (g: THREE.BufferGeometry, m: THREE.Material, shade = true): void => { const e = new THREE.Mesh(g, m); e.castShadow = e.receiveShadow = shade; if (!shade) e.name = 'outline'; e.scale.setScalar(DOLL_SCALE); e.position.y = BASE * DOLL_SCALE; root.add(e); };
  add(mergeGeometries(solid.map((g) => (g.index ? g.toNonIndexed() : g)), false)!, lit ??= characterMaterial(PAL.moon, 0.12, 2.6));
  add(mergeGeometries(drawn.map((g) => paint(g, 0xffffff)), false)!, picture((g) => { label(g, s.name); if (typeof s.top === 'function') s.top(g); })); add(body, outline(), false);
  return root;
}

/** 사람을 불러온다: 메시 하나, 색과 요철 그림 두 장. 처음 화면이 무거워지지 않게 읽는 코드도 이때 받는다. 못 받으면 던진다(부르는 쪽이 나중에 다시) */
export async function loadFigure(id: DollId): Promise<THREE.Mesh> {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const file = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/teachers/${id}.glb`); let src: THREE.Mesh | null = null; file.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) src = o as THREE.Mesh; });
  const { geometry, material, scale } = src! as THREE.Mesh, raw = material as THREE.MeshStandardMaterial, m = characterMaterial(PAL.moon, 0.015, 2.6);
  // 달빛 테두리는 거의 끈다: 가는 머리결마다 걸려 푸른 점이 자글자글했다. 어두운 색(머리)은 손전등 아래서도 갈색으로 보이게 조금 밝힌다
  const base = m.onBeforeCompile; m.customProgramCacheKey = () => 'surf:none:figure';
  m.onBeforeCompile = (sh, r) => { base.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'vec3 tc = texture2D(map, vMapUv, -0.4).rgb; diffuseColor.rgb *= tc * (1.0 + 0.9 * (1.0 - smoothstep(0.01, 0.14, max(tc.r, max(tc.g, tc.b)))));'); };
  m.vertexColors = false; m.map = raw.map; m.map!.anisotropy = 4; m.normalMap = raw.normalMap; m.normalScale.set(0.9, 0.9); raw.dispose();
  const e = new THREE.Mesh(geometry, m); e.name = 'figure'; e.scale.copy(scale).multiplyScalar(DOLL_SCALE); e.position.y = BASE * DOLL_SCALE; e.castShadow = e.receiveShadow = true; return e;
}
export function dropFigure(e: THREE.Mesh): void { const m = e.material as THREE.MeshStandardMaterial; e.removeFromParent(); e.geometry.dispose(); m.map?.dispose(); m.normalMap?.dispose(); m.dispose(); }
