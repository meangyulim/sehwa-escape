// 숨은 선생님 인형(T5-130)을 짓는 도구: 부품, 얼굴 그림, 받침, 재질. 인형 두 개는 teacherDoll.ts.
// 단위: 키 약 1 로 만들고 DOLL_SCALE 로 줄여 놓는다. 앞 = +z. 인형 하나 = 메시 셋(정점색 · 그림 한 장 · 외곽선).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PAL } from './palette';
import { at, cyl, paint, sphere } from './geo';
import { mergeColored, type Part } from './props';
import { hairTail } from './hair';
import { characterMaterial } from './materials';

/** 놓았을 때의 크기 ÷ 만든 크기 */
export const DOLL_SCALE = 0.25;
/** 받침 두께(만든 크기) */
export const BASE = 0.075;
/** 머리 반지름과 가운데 높이 */
export const R = 0.27, CY = 0.715;
export type V3 = readonly [number, number, number];
export type Prof = readonly (readonly [number, number])[];

const css = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
export const C = (g: THREE.BufferGeometry, color: number, bottom?: number): Part => {
  if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
  return { key: 'c', g: paint(g, color, bottom) };
};
/** 굵기가 변하는 둥근 통(팔·끈) */
export function limb(pts: readonly V3[], r: (t: number) => number, rows = 8, seg = 8): THREE.BufferGeometry {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(c, rows, 1, seg, false), p = g.getAttribute('position') as THREE.BufferAttribute, v = new THREE.Vector3(), q = new THREE.Vector3();
  for (let j = 0; j <= rows; j++) {
    c.getPointAt(j / rows, q);
    for (let i = 0; i <= seg; i++) { const k = j * (seg + 1) + i; v.fromBufferAttribute(p, k).sub(q).multiplyScalar(r(j / rows)).add(q); p.setXYZ(k, v.x, v.y, v.z); }
  }
  g.computeVertexNormals(); return g;
}
/** 돌려 만든 겉면. 앞쪽을 open(rad) 만큼 비운다. sharp = 모서리를 살린다 */
export function lathe(prof: Prof, open = 0, zs = 0.86, seg = 22, sharp = false): THREE.BufferGeometry {
  const v = prof.map(([x, y]) => new THREE.Vector2(x, y)), g = new THREE.LatheGeometry(sharp ? v : new THREE.SplineCurve(v).getPoints(9), seg, open / 2, Math.PI * 2 - open);
  g.scale(1, 1, zs); g.computeVertexNormals(); return g;
}
/** 머리 겉면의 자리: 방위각·높이각(도), 살에서 뜬 높이 */
export const on = (az: number, el: number, lift = 0): V3 => {
  const a = az * Math.PI / 180, e = el * Math.PI / 180, r = R + lift;
  return [Math.sin(a) * Math.cos(e) * r * 1.01, CY + Math.sin(e) * r * 0.96, Math.cos(a) * Math.cos(e) * r];
};
/** 물결 가닥의 값: az = 둘레의 자리(도), end = 끝 높이, w = 굵기, k = 물결의 시작, back = 어깨에서 뒤로 넘어가는 각도(팔을 가리지 않는다), wide = 아래로 갈수록 벌어지는 폭(팔 바깥으로 긴 머리가 보인다), flick = 끝이 말리는 정도 */
export type Lock = [az: number, end: number, w: number, k: number, back?: number, wide?: number, flick?: number];
/** 귀 아래로 물결치며 내려오는 굵은 가닥(긴 머리). tone = 바탕·어두운·밝은 색 */
export function waveLock(tone: readonly [number, number, number], ...[az, end, w, k, back = 0, wide = 0, flick = 1]: Lock): Part {
  const sm = THREE.MathUtils.smoothstep, pts: V3[] = [on(az * 0.86, 30, 0.004), on(az * 0.96, 8, 0.016)], n = 9, y0 = CY - 0.045;
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = (az + Math.sign(az) * back * sm(t, 0.26, 0.68)) * Math.PI / 180, sx = Math.sin(a), cz = Math.cos(a), swing = 0.024 * Math.sin(k + t * 7.4) * sm(t, 0.08, 0.4), out = R * 1.045 + swing + 0.06 * flick * sm(t, 0.8, 1) + wide * sm(t, 0.35, 0.75) - 0.012 * t, side = 0.018 * Math.cos(k + t * 7.4) * sm(t, 0.15, 0.5);
    pts.push([sx * out + cz * side, y0 + (end - y0) * t + 0.03 * flick * sm(t, 0.9, 1), cz * out - sx * side - 0.008]);
  }
  return { key: 'c', g: hairTail(pts, (t) => w * (0.5 + 0.55 * sm(t, 0.05, 0.4)) * (1 - 0.86 * sm(t, 0.74, 1)), 2, 0.0065, ...tone, 13, 1) };
}
export const ball = (x: number, y: number, z: number, r: number, sx = 1, sy = 1, sz = 1, seg = 10): THREE.BufferGeometry => { const g = sphere(r, seg, Math.max(5, Math.round(seg * 0.7))); g.scale(sx, sy, sz); return at(g, x, y, z); };
export const move = (parts: Part[], m: THREE.Matrix4): Part[] => { for (const p of parts) p.g.applyMatrix4(m); return parts; };
export const fingers = (big: Part[], skin: number, roots: readonly (readonly V3[])[], r = 0.0135): void => { for (const f of roots) big.push(C(limb(f, () => r, 4, 6), skin), C(ball(...f[f.length - 1]!, r * 1.01, 1, 1, 1, 6), skin)); };
function turnOver(g: THREE.BufferGeometry): void { const ix = g.index!.array; for (let i = 0; i < ix.length; i += 3) { const k = ix[i + 1]!; ix[i + 1] = ix[i + 2]!; ix[i + 2] = k; } }
/** 안쪽 면(열린 옷의 속) */
export function lining(g: THREE.BufferGeometry): THREE.BufferGeometry { turnOver(g); g.computeVertexNormals(); return g; }
/** 좌우 뒤집기: 그림과 같은 쪽에 들게 */
export function flip(parts: Part[]): Part[] {
  for (const p of parts) {
    p.g.applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1));
    if (!p.g.index) p.g.setIndex(Array.from({ length: p.g.getAttribute('position').count }, (_, i) => i));
    turnOver(p.g);
  }
  return parts;
}

// ---- 그림 한 장: 얼굴 · 받침 글씨 · 바닥과 옷의 무늬 ----
const N = 1024, SIDE = 0.44, LOW = CY - 0.225, FACE = 640;
/** blush = 볼, brow = 눈썹 굵기, big = 눈 크기, lash = 끝이 올라간 속눈썹, open = 입을 조금 벌린 미소 */
export interface Face { skin: number; blush: number; brow: number; big: number; lash: boolean; open: boolean }
/** 그림 안의 자리(왼쪽 위 px, 크기 px) */
export const AREA = { label: [0, 660, 640, 96], floor: [0, 768, 256, 256], shirt: [660, 0, 256, 224] } as const;
export type Area = keyof typeof AREA;
function drawFace(g: CanvasRenderingContext2D, o: Face): void {
  const X = (x: number) => (x / SIDE + 0.5) * FACE, Y = (y: number) => (1 - (y - LOW) / SIDE) * FACE, L = (v: number) => (v / SIDE) * FACE;
  const oval = (x: number, y: number, rx: number, ry: number, c: number) => { g.fillStyle = css(c); g.beginPath(); g.ellipse(X(x), Y(y), L(rx), L(ry), 0, 0, 7); g.fill(); };
  const line = (pts: Prof, w: number, c: number) => {      // 양 끝이 가는 획
    const cu = new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))); g.fillStyle = css(c);
    for (let i = 0; i <= 70; i++) { const t = i / 70, p = cu.getPoint(t); g.beginPath(); g.arc(X(p.x), Y(p.y), L(w * (0.35 + 0.65 * Math.sin(Math.PI * t) ** 0.6)), 0, 7); g.fill(); }
  };
  g.save(); g.beginPath(); g.rect(0, 0, FACE, FACE); g.clip(); g.fillStyle = css(o.skin); g.fillRect(0, 0, FACE, FACE);
  const E = 0.0885, y0 = CY - 0.026, B = o.big;
  for (const s of [-1, 1]) {
    const rr = L(0.062), b = g.createRadialGradient(0, 0, 0, 0, 0, rr);
    for (const [t, a] of [[0, 0.75], [0.35, 0.58], [0.7, 0.2], [1, 0]] as const) b.addColorStop(t, `rgba(244,150,140,${a * o.blush})`);
    g.save(); g.translate(X(s * 0.137), Y(y0 - 0.058)); g.scale(1.1, 0.72); g.fillStyle = b; g.fillRect(-rr, -rr, 2 * rr, 2 * rr); g.restore();
    const x = s * E, up = o.lash ? 0 : -0.009;
    oval(x, y0, 0.0285 * B, 0.0345 * B, 0x2b1c19); oval(x, y0 - 0.013 * B, 0.0205 * B, 0.017 * B, 0x5e3c30); oval(x, y0 - 0.001, 0.0125 * B, 0.0165 * B, 0x150c0b);
    oval(x - 0.008, y0 + 0.0135, 0.0088, 0.0098, 0xffffff); oval(x + 0.0095, y0 - 0.0145, 0.0042, 0.0046, 0xffeadb);
    if (o.lash) {
      line([[x - s * 0.031, y0 + 0.012], [x - s * 0.018, y0 + 0.0315], [x + s * 0.006, y0 + 0.0365], [x + s * 0.026, y0 + 0.024], [x + s * 0.0385, y0 + 0.0105]], 0.0045, 0x21140f);
      line([[x - s * 0.021, y0 + 0.0435], [x + s * 0.004, y0 + 0.0485], [x + s * 0.028, y0 + 0.0385]], 0.0016, 0xc08a74);
    } else line([[x - s * 0.031, y0 + 0.0165], [x - s * 0.012, y0 + 0.03], [x + s * 0.012, y0 + 0.03], [x + s * 0.034, y0 + 0.0145]], 0.0046, 0x21140f);
    line([[x - s * 0.029, y0 + 0.067 + up], [x + s * 0.004, y0 + 0.0755 + up], [x + s * 0.034, y0 + 0.0655 + up]], o.brow, o.lash ? 0x5b4740 : 0x2c2422);
  }
  oval(0, y0 - 0.049, 0.0056, 0.0036, 0xd99a82);
  const m = y0 - 0.092;
  if (o.open) {
    const lip = () => { g.beginPath(); g.moveTo(X(-0.031), Y(m + 0.009)); g.quadraticCurveTo(X(0), Y(m + 0.001), X(0.031), Y(m + 0.009)); g.quadraticCurveTo(X(0.02), Y(m - 0.017), X(0), Y(m - 0.017)); g.quadraticCurveTo(X(-0.02), Y(m - 0.017), X(-0.031), Y(m + 0.009)); g.closePath(); };
    lip(); g.fillStyle = css(0xb5453f); g.fill(); g.save(); lip(); g.clip(); oval(0, m - 0.019, 0.017, 0.0095, 0xf08d86); g.restore();
    lip(); g.strokeStyle = css(0x6d2f2a); g.lineWidth = L(0.0034); g.lineJoin = 'round'; g.stroke();
  } else line([[-0.037, m + 0.0085], [-0.02, m - 0.001], [0, m - 0.0045], [0.02, m - 0.001], [0.037, m + 0.0085]], 0.0032, 0xa9473f);
  g.restore();
}
/** 얼굴을 입힌 머리. jaw = 턱이 갸름해지는 정도. 뒤통수는 그림 구석(살색)을 본다. mirror = 나중에 좌우로 뒤집힐 머리(그림은 바로 서게) */
export function skull(jaw: number, mirror = false): THREE.BufferGeometry {
  const g = sphere(R, 30, 22), p = g.getAttribute('position') as THREE.BufferAttribute, uv = g.getAttribute('uv') as THREE.BufferAttribute, f = FACE / N, cl = (v: number) => Math.min(0.985, Math.max(0.015, v));
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i) / R, z = p.getZ(i), low = Math.max(0, -y), k = 1.0 + 0.035 * Math.exp(-(((y + 0.22) / 0.3) ** 2)) - jaw * low ** 2.4;
    p.setXYZ(i, x * k, CY + y * R * 0.96, z * (1 - 0.05 * low ** 2));
    if (z > 0) uv.setXY(i, cl((mirror ? -1 : 1) * p.getX(i) / SIDE + 0.5) * f, 1 - (1 - cl((p.getY(i) - LOW) / SIDE)) * f); else uv.setXY(i, 0.012, 0.988);
  }
  g.computeVertexNormals(); return g;
}
/** 겉면에 감기는 무늬 자리: (u, v) 0~1 → 자리 */
export function patch(area: Area, nu: number, nv: number, f: (u: number, v: number) => V3): THREE.BufferGeometry {
  const [ax, ay, aw, ah] = AREA[area], pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv; pos.push(...f(u, v)); uv.push((ax + 2 + u * (aw - 4)) / N, 1 - (ay + 2 + (1 - v) * (ah - 4)) / N); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** 둥근 바닥에 까는 무늬 */
export function disc(r: number): THREE.BufferGeometry {
  const g = patch('floor', 24, 1, (u, v) => { const a = u * Math.PI * 2, q = r * (1 - v); return [Math.sin(a) * q, 0.0025, Math.cos(a) * q * 0.9]; });
  const p = g.getAttribute('position') as THREE.BufferAttribute, uv = g.getAttribute('uv') as THREE.BufferAttribute, [ax, ay, aw, ah] = AREA.floor;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (ax + aw * (0.5 + p.getX(i) / (r * 2.06))) / N, 1 - (ay + ah * (0.5 + p.getZ(i) / (r * 1.88))) / N);
  return g;
}

// ---- 재질: 모든 인형이 나눠 쓴다 ----
let lit: THREE.MeshStandardMaterial | null = null, edge: THREE.MeshBasicMaterial | null = null;
/** 인형은 작고 부품이 잘다: 캐릭터보다 가는 외곽선을 큰 덩어리에만 */
function outline(): THREE.MeshBasicMaterial {
  if (edge) return edge;
  edge = new THREE.MeshBasicMaterial({ color: 0x2a1d20, side: THREE.BackSide, fog: true });
  edge.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += normalize(normal) * 0.0038;'); };
  edge.customProgramCacheKey = () => 'outline-doll'; return edge;
}
/** 얼굴 + 무늬를 그린 재질. 학생 얼굴과 같은 셰이더라(studentFace.ts) 새로 컴파일하지 않는다 */
export function picture(o: Face, extra: (g: CanvasRenderingContext2D) => void): THREE.MeshStandardMaterial {
  const cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d')!; g.fillStyle = css(o.skin); g.fillRect(0, 0, N, N); drawFace(g, o); extra(g);
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const m = characterMaterial(PAL.moon, 0.12, 2.6), base = m.onBeforeCompile; m.map = map;
  m.onBeforeCompile = (sh, r) => { base.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, vMapUv, -0.4);'); };
  m.customProgramCacheKey = () => 'surf:none:face'; return m;
}
/** 큰 덩어리(big, 외곽선 있음) · 잔 부품(fine) · 그림을 입는 면(pic, 첫째 = 머리만 외곽선) */
export function assemble(big: Part[], fine: Part[], pic: THREE.BufferGeometry[], mat: THREE.MeshStandardMaterial): THREE.Group {
  const root = new THREE.Group(), a = mergeColored(big), flat = pic.map((q) => { const g = q.index ? q.toNonIndexed() : q; paint(g, 0xffffff); return g; });
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, shade: boolean) => { const e = new THREE.Mesh(g, m); e.castShadow = e.receiveShadow = shade; if (!shade) e.name = 'outline'; root.add(e); };
  const shell = mergeGeometries([a, flat[0]!].map((g) => { const e = new THREE.BufferGeometry(); e.setAttribute('position', g.getAttribute('position')); e.setAttribute('normal', g.getAttribute('normal')); return e; }), false)!;
  mesh(mergeGeometries([a, mergeColored(fine)], false)!, lit ??= characterMaterial(PAL.moon, 0.12, 2.6), true);
  mesh(mergeGeometries(flat, false)!, mat, true); mesh(shell, outline(), false);
  root.scale.setScalar(DOLL_SCALE); return root;
}
/** 둥근 받침: 옆면 앞쪽에 이름 */
export function stand(big: Part[], pic: THREE.BufferGeometry[], side: number, side2: number, top: number | null): void {
  const w = 0.35, prof: Prof = [[0, -BASE], [w - 0.014, -BASE], [w, -BASE + 0.012], [w, -0.016], [w - 0.02, 0], [0, 0]];
  big.push(C(lathe(prof, 0, 0.9, 34, true), side, side2));
  if (top !== null) { const t = cyl(w - 0.034, w - 0.034, 0.004, 30); t.scale(1, 1, 0.9); big.push(C(at(t, 0, 0.001, 0), top)); }
  pic.push(patch('label', 14, 1, (u, v) => { const a = -0.5 + u; return [Math.sin(a) * (w + 0.0015), -0.065 + 0.051 * v, Math.cos(a) * (w + 0.0015) * 0.9]; }));
}
/** 이름표: 크림색 판에 먹색 글씨 */
export function label(g: CanvasRenderingContext2D, text: string): void {
  const [x, y, w, h] = AREA.label;
  g.fillStyle = '#4a3f3a'; g.fillRect(x, y, w, h); g.fillStyle = '#f6ecd6'; g.fillRect(x + 8, y + 8, w - 16, h - 16);
  g.fillStyle = '#3a3038'; g.font = "700 60px 'Sehwa Sans','Malgun Gothic',sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x + w / 2, y + h / 2 + 2);
}
