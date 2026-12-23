// 저폴리 모델 제작 도구: 베벨 상자, 칠하기, 배치, 재질별 병합.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** 형상 복사(T5-76). three 의 clone()/copy() 는 속성마다 배열을 두 번 복사하고 상자·그룹까지 옮긴다. 층 하나에 수만 번 불리므로 필요한 것만 한 번 */
export function cloneGeo(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  for (const k in g.attributes) { const a = g.attributes[k] as THREE.BufferAttribute; out.setAttribute(k, new THREE.BufferAttribute((a.array as Float32Array).slice(), a.itemSize, a.normalized)); }
  if (g.index) out.setIndex(new THREE.BufferAttribute((g.index.array as Uint16Array).slice(), 1));
  return out;
}
/** 옮기기만: 법선은 그대로라 자리만 더한다 */
function shift(g: THREE.BufferGeometry, x: number, y: number, z: number): THREE.BufferGeometry {
  const a = (g.getAttribute('position') as THREE.BufferAttribute).array;
  for (let i = 0; i < a.length; i += 3) { a[i]! += x; a[i + 1]! += y; a[i + 2]! += z; }
  g.boundingBox = null; g.boundingSphere = null;
  return g;
}
/** Y 회전 + 옮기기(가구 놓기의 거의 전부). 원본을 바꾼다 */
export function moveGeo(g: THREE.BufferGeometry, x: number, y: number, z: number, ry: number): THREE.BufferGeometry {
  if (ry) {
    const c = Math.cos(ry), s = Math.sin(ry);
    for (const k of ['position', 'normal']) {
      const a = (g.getAttribute(k) as THREE.BufferAttribute | undefined)?.array;
      if (a) for (let i = 0; i < a.length; i += 3) { const px = a[i]!, pz = a[i + 2]!; a[i] = c * px + s * pz; a[i + 2] = c * pz - s * px; }
    }
  }
  return shift(g, x, y, z);
}

/** 같은 치수 상자는 한 번만 만들고 복사해 준다(T5-33 층 짓기 시간의 절반이 RoundedBoxGeometry 생성이었다).
 *  돌려주는 것은 평범한 BufferGeometry: three 의 clone() 은 new this.constructor() 로 기본 상자를 한 번 더 만들기 때문이다 */
const shapeCache = new Map<string, THREE.BufferGeometry>();
function cachedShape(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = shapeCache.get(key);
  if (!g) {
    if (shapeCache.size > 4000) shapeCache.clear();
    const src = make();
    g = new THREE.BufferGeometry().copy(src);
    src.dispose();
    shapeCache.set(key, g);
  }
  return cloneGeo(g);
}
/** 모서리를 깎은 상자. r=베벨 반경(m). 아주 작은 상자는 r을 자동으로 줄인다. */
export function rbox(w: number, h: number, d: number, r = 0.015, seg = 1): THREE.BufferGeometry {
  // 얇은 판(25mm 미만)은 베벨이 안 보이므로 일반 상자로 (삼각형 절약)
  if (Math.min(w, h, d) < 0.025) return box(w, h, d);
  const rr = Math.min(r, w * 0.45, h * 0.45, d * 0.45);
  if (rr < 0.002) return box(w, h, d);
  return cachedShape(`r${w},${h},${d},${seg},${rr}`, () => new RoundedBoxGeometry(w, h, d, seg, rr));
}
export function box(w: number, h: number, d: number): THREE.BufferGeometry { return cachedShape(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)); }
export function cyl(rt: number, rb: number, h: number, seg = 10): THREE.BufferGeometry { return cachedShape(`c${rt},${rb},${h},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)); }
export function sphere(r: number, ws = 14, hs = 10): THREE.BufferGeometry { return cachedShape(`s${r},${ws},${hs}`, () => new THREE.SphereGeometry(r, ws, hs)); }
export function capsule(r: number, len: number, cs = 4, rs = 10): THREE.BufferGeometry { return cachedShape(`p${r},${len},${cs},${rs}`, () => new THREE.CapsuleGeometry(r, len, cs, rs)); }

/** 버텍스 컬러 칠하기(위→아래 그라디언트 가능: top 색에서 bottom 색으로). */
export function paint(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, bottom?: THREE.ColorRepresentation): THREE.BufferGeometry {
  const pos = g.getAttribute('position') as THREE.BufferAttribute, p = pos.array, count = pos.count;
  const c1 = PAINT_A.set(color), arr = new Float32Array(count * 3);
  if (bottom === undefined) for (let i = 0; i < arr.length; i += 3) { arr[i] = c1.r; arr[i + 1] = c1.g; arr[i + 2] = c1.b; }
  else {
    const c2 = PAINT_B.set(bottom);
    let lo = Infinity, hi = -Infinity;
    for (let i = 1; i < p.length; i += 3) { const y = p[i]!; if (y < lo) lo = y; if (y > hi) hi = y; }
    const h = Math.max(1e-6, hi - lo);
    for (let i = 0; i < arr.length; i += 3) {
      const t = (p[i + 1]! - lo) / h;
      arr[i] = c2.r + (c1.r - c2.r) * t; arr[i + 1] = c2.g + (c1.g - c2.g) * t; arr[i + 2] = c2.b + (c1.b - c2.b) * t;
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}
const PAINT_A = new THREE.Color(), PAINT_B = new THREE.Color();

/** 배치: 회전(y, x, z 라디안) 후 이동. 원본을 바꾼다. */
export function at(g: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0): THREE.BufferGeometry {
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  return moveGeo(g, x, y, z, ry);
}

function normalize(g: THREE.BufferGeometry, withColor: boolean): THREE.BufferGeometry {
  let out = g.index ? g : g;
  if (!out.getAttribute('normal')) out.computeVertexNormals();
  if (!out.getAttribute('uv')) {
    const n = out.getAttribute('position').count;
    out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  }
  if (withColor && !out.getAttribute('color')) paint(out, 0xffffff);
  if (!withColor && out.getAttribute('color')) out.deleteAttribute('color');
  for (const k of Object.keys(out.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) out.deleteAttribute(k);
  if (!out.index) {
    const n = out.getAttribute('position').count;
    out.setIndex(Array.from({ length: n }, (_, i) => i));
  }
  out = out.index ? out : out;
  return out;
}

/** 재질 키별로 모았다가 한 메시로 합친다(드로콜 절약). */
/** 나눠 짓는 함수(제너레이터)를 한 번에 끝까지 */
export function drain<T>(it: Generator<void, T, void>): T { for (;;) { const r = it.next(); if (r.done) return r.value; } }

export class Batch {
  private parts = new Map<string, THREE.BufferGeometry[]>();
  add(key: string, g: THREE.BufferGeometry): THREE.BufferGeometry { (this.parts.get(key) ?? this.parts.set(key, []).get(key)!).push(g); return g; }
  /** 같은 모양을 여러 행렬로 복제해 추가 */
  addMany(key: string, g: THREE.BufferGeometry, mats: THREE.Matrix4[]): void { for (const m of mats) this.add(key, cloneGeo(g).applyMatrix4(m)); }
  build(mats: Record<string, THREE.Material>, opts: { cast?: string[]; noReceive?: string[] } = {}): THREE.Group {
    return drain(this.buildSteps(mats, opts));
  }
  /** build 를 재질 하나씩 나눠서(층 미리 짓기: 한 프레임에 하나) */
  * buildSteps(mats: Record<string, THREE.Material>, opts: { cast?: string[]; noReceive?: string[] } = {}): Generator<void, THREE.Group, void> {
    const group = new THREE.Group();
    let first = true;
    for (const [key, list] of this.parts) {
      if (!first) yield;
      first = false;
      const mat = mats[key];
      if (!mat) throw new Error(`no material ${key}`);
      const withColor = (mat as THREE.MeshStandardMaterial).vertexColors === true;
      const merged = mergeGeometries(list.map((g) => normalize(g, withColor)), false);
      if (!merged) throw new Error(`merge failed ${key}`);
      const tile = (mat.userData as { tile?: number }).tile;
      if (tile) worldUV(merged, tile);
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, mat);
      mesh.name = key;
      mesh.castShadow = opts.cast ? opts.cast.includes(key) : true;
      mesh.receiveShadow = !(opts.noReceive ?? []).includes(key);
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
    return group;
  }
}

/** 구멍(문·창)이 있는 벽. 벽은 u축(길이) × y축(높이), 두께 t. 구멍은 [u0,u1,y0,y1] (벽 시작점 기준 m).
 *  axis 'x' = x방향으로 뻗은 벽(z 고정), 'z' = z방향. 결과 상자들을 돌려준다. */
export function holedWall(axis: 'x' | 'z', start: number, end: number, fixed: number, y0: number, y1: number, t: number,
  holes: [number, number, number, number][], r = 0.01): THREE.BufferGeometry[] {
  const L = end - start;
  const cuts = new Set<number>([0, L]);
  for (const h of holes) { cuts.add(Math.max(0, h[0])); cuts.add(Math.min(L, h[1])); }
  const us = [...cuts].sort((a, b) => a - b);
  const out: THREE.BufferGeometry[] = [];
  for (let i = 0; i < us.length - 1; i++) {
    const a = us[i]!, b = us[i + 1]!;
    if (b - a < 1e-4) continue;
    const mid = (a + b) / 2;
    // 이 띠에서 막힌 y 구간
    const blocks: [number, number][] = holes.filter((h) => h[0] <= mid && mid <= h[1]).map((h) => [h[2], h[3]]);
    blocks.sort((p, q) => p[0] - q[0]);
    let y = y0;
    const solid: [number, number][] = [];
    for (const [hb, ht] of blocks) { if (hb > y) solid.push([y, hb]); y = Math.max(y, ht); }
    if (y < y1) solid.push([y, y1]);
    for (const [sb, st] of solid) {
      if (st - sb < 1e-4) continue;
      const g = rbox(axis === 'x' ? b - a : t, st - sb, axis === 'x' ? t : b - a, r);
      const c = start + mid;
      if (axis === 'x') g.translate(c, (sb + st) / 2, fixed); else g.translate(fixed, (sb + st) / 2, c);
      out.push(g);
    }
  }
  return out;
}

/** 캔버스 글자 텍스처 (반 팻말·칠판 글씨 같은 '글자'만. 그림은 Codex로). */
export function textTexture(lines: { text: string; x: number; y: number; size: number; color: string; font?: string; rot?: number }[],
  w: number, h: number, bg?: string): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d') as CanvasRenderingContext2D;
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h); }
  for (const l of lines) {
    ctx.save();
    ctx.translate(l.x, l.y); if (l.rot) ctx.rotate(l.rot);
    ctx.fillStyle = l.color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `${l.size}px ${l.font ?? "'Pretendard', 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif"}`;
    ctx.fillText(l.text, 0, 0);
    ctx.restore();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** 월드 좌표로 UV 생성 (타일 텍스처가 크기와 무관하게 같은 밀도로 반복되게). tile = 텍스처 한 장이 덮는 m */
export function worldUV(g: THREE.BufferGeometry, tile: number): void {
  const p = g.getAttribute('position') as THREE.BufferAttribute, n = g.getAttribute('normal') as THREE.BufferAttribute;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u: number, v: number;
    if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); }
    else if (ax >= az) { u = p.getZ(i); v = p.getY(i); }
    else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u / tile; uv[i * 2 + 1] = v / tile;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
