// 특별실 소품 2차(T5-80): 도서관 서가·책 수레, 보건실, 미술실, 방송실, 실험대 살림, 교실 책상 위 물건.
// 규칙은 kit.ts 와 같다: 원점 = 바닥 가운데(벽걸이는 벽 면), 앞 = -x. 재질은 버텍스 색 'props' 위주, 그림은 방마다 아틀라스 한 장(Pics).
import * as THREE from 'three';
import { box, rbox, cyl, sphere, paint, at } from '../art/geo';
import * as P from '../art/props';
import { BINDER_COLORS, BOOK_COLORS, BookBuf, NOVEL_COLORS } from '../art/books';
import { mergeAll } from './util';
import type { Rm } from './furn';

export const pp = (g: THREE.BufferGeometry, c: number, bottom?: number): P.Part => ({ key: 'props', g: paint(g, c, bottom) });
export const bx = (w: number, h: number, d: number, c: number, x: number, y: number, z: number, bottom?: number): P.Part => pp(at(box(w, h, d), x, y, z), c, bottom);
export const bxr = (w: number, h: number, d: number, c: number, x: number, y: number, z: number, ry: number, rx = 0, rz = 0, bottom?: number): P.Part => pp(at(box(w, h, d), x, y, z, ry, rx, rz), c, bottom);
export const cy = (rt: number, rb: number, h: number, c: number, x: number, y: number, z: number, seg = 12, bottom?: number): P.Part => pp(at(cyl(rt, rb, h, seg), x, y, z), c, bottom);
export const metal = (g: THREE.BufferGeometry): P.Part => ({ key: 'metal', g });
/** 두 점을 잇는 가는 막대 */
export function rod(a: readonly [number, number, number], b: readonly [number, number, number], r: number, c: number | null, seg = 6): P.Part {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
  return c === null ? metal(g) : pp(g, c);
}
export const partsOf = (b: BookBuf): P.Part => ({ key: 'props', g: b.geo() });

// ───────────── 벽 그림 아틀라스 ─────────────
type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;
/** 방 하나의 종이·포스터·그림을 캔버스 한 장(1024×512)에 모아 메시 하나로 붙인다. 글꼴이 늦게 오면 다시 그린다 */
export class Pics {
  private items: { draw: Draw; px: number; py: number; pw: number; ph: number }[] = []; private quads: THREE.BufferGeometry[] = [];
  private x = 0; private y = 0; private rowH = 0;
  constructor(private readonly W = 1024, private readonly H = 512) {}
  /** 그림 한 장을 그릴 칸을 얻는다(px 크기) */
  cell(pw: number, ph: number, draw: Draw): number {
    if (this.x + pw > this.W) { this.x = 0; this.y += this.rowH; this.rowH = 0; }
    if (this.y + ph > this.H) throw new Error('Pics atlas is full');
    this.items.push({ draw, px: this.x, py: this.y, pw, ph }); this.x += pw; this.rowH = Math.max(this.rowH, ph);
    return this.items.length - 1;
  }
  /** 칸 i 를 폭 w(m)로 붙인다. 앞 = ry 0 일 때 +z, rx = 뒤로 눕힘(−π/2 = 바닥에 눕힘) */
  put(i: number, w: number, x: number, y: number, z: number, ry: number, rx = 0, rz = 0): void {
    const q = this.items[i]!, g = new THREE.PlaneGeometry(w, (w * q.ph) / q.pw), uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (q.px + 1 + (q.pw - 2) * uv.getX(k)) / this.W, 1 - (q.py + 1 + (q.ph - 2) * (1 - uv.getY(k))) / this.H);
    this.quads.push(g.rotateZ(rz).rotateX(rx).rotateY(ry).translate(x, y, z));
  }
  build(rm: Rm, fonts = ''): void {
    if (!this.quads.length || typeof document === 'undefined') return;
    const cv = document.createElement('canvas'); cv.width = this.W; cv.height = this.H;
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    const paintAll = (): void => { const g = cv.getContext('2d') as CanvasRenderingContext2D; for (const q of this.items) { g.save(); g.beginPath(); g.rect(q.px, q.py, q.pw, q.ph); g.clip(); g.translate(q.px, q.py); q.draw(g, q.pw, q.ph); g.restore(); } map.needsUpdate = true; };
    paintAll();
    let dead = false; map.addEventListener('dispose', () => { dead = true; });
    if (fonts) void document.fonts?.load("700 40px 'Sehwa Sans'", fonts).then(() => { if (!dead) paintAll(); }, () => undefined);
    const m = new THREE.Mesh(mergeAll(this.quads)!, new THREE.MeshStandardMaterial({ map, roughness: 0.9, color: 0xe2ded4 }));
    m.receiveShadow = true; m.name = `${rm.r.id}-pics`; rm.ch.innerGroup.add(m);
  }
}
export const SANS = "'Sehwa Sans', 'Pretendard', 'Malgun Gothic', sans-serif";

// ───────────── 책 ─────────────
/** 도서관 양면 서가(높이 1.8, 폭 0.46, 길이 z): 흰 뼈대 + 원목 옆판·선반, 양쪽 4단에 책. 십진분류 묶음처럼 색 계열이 단마다 조금씩 다르다 */
export function libraryShelf(len: number, seed: number): P.Part[] {
  const OAK = 0xc79c66, OAKD = 0x9c7446, W = 0xefece4, p: P.Part[] = [bx(0.03, 1.72, len - 0.04, W, 0, 0.88, 0, 0xcfcabd)];
  for (const e of [-1, 1]) p.push(bx(0.46, 1.8, 0.035, OAK, 0, 0.9, e * (len / 2 - 0.0175), OAKD));
  p.push(bx(0.46, 0.035, len, OAK, 0, 1.8 - 0.0175, 0), bx(0.44, 0.07, len - 0.06, 0x6b5238, 0, 0.035, 0));
  const bays = Math.max(1, Math.round(len / 0.9)), bw = (len - 0.07) / bays;
  for (let t = 0; t < 4; t++) p.push(bx(0.45, 0.022, len - 0.07, OAK, 0, 0.08 + t * 0.425, 0, OAKD));
  for (let k = 1; k < bays; k++) p.push(bx(0.44, 1.7, 0.018, W, 0, 0.92, -len / 2 + 0.035 + bw * k, 0xd4cfc2));
  const b = new BookBuf(seed);
  for (const f of [-1, 1] as const) for (let t = 0; t < 4; t++) for (let k = 0; k < bays; k++) {
    const y = 0.093 + t * 0.425, z0 = -len / 2 + 0.035 + bw * k + 0.012, L = bw - 0.03, full = ((k * 7 + t * 5 + seed + (f > 0 ? 3 : 0)) % 6) !== 0;
    const row = { x: f * 0.205, y, z: f > 0 ? z0 + L : z0, fx: f, fz: 0, len: full ? L : L * 0.62 };
    b.row(row, { h: 0.36, d: 0.19, t: [0.014, 0.046], colors: (t + k + seed) % 3 ? BOOK_COLORS : NOVEL_COLORS, gap: 0.012, label: 0.85, band: 0.45 });
    if (!full) b.cover(f * 0.17, y, f > 0 ? z0 + 0.13 : z0 + L - 0.13, f, 0, 0.17, 0.24, BOOK_COLORS[(t * 3 + k + seed) % BOOK_COLORS.length]!);   // 빈 자리에 표지를 보이게 세운 책
  }
  p.push(partsOf(b));
  return p;
}
/** 책 수레(원점 = 바닥 가운데, 길이 z 0.8): 기울인 두 단에 반납 책 */
export function bookTruck(seed = 5): P.Part[] {
  const G = 0x5f8f7a, GD = 0x47705e, p: P.Part[] = [], b = new BookBuf(seed);
  for (const e of [-1, 1]) p.push(bx(0.4, 0.86, 0.025, G, 0, 0.55, e * 0.4, GD), bx(0.03, 0.03, 0.05, 0x2a2d32, 0, 1.0, e * 0.43));
  for (const y of [0.26, 0.66]) { p.push(bx(0.36, 0.02, 0.78, G, 0, y, 0, GD), bx(0.02, 0.1, 0.78, G, 0, y + 0.06, 0)); }
  for (const a of [-1, 1]) for (const e of [-1, 1]) p.push(pp(at(cyl(0.045, 0.045, 0.03, 10).rotateX(Math.PI / 2), a * 0.15, 0.045, e * 0.36), 0x24272c), bx(0.03, 0.08, 0.03, 0x9aa0a6, a * 0.15, 0.1, e * 0.36));
  for (const f of [-1, 1] as const) for (const y of [0.27, 0.67]) b.row({ x: f * 0.165, y, z: f > 0 ? 0.38 : -0.38, fx: f, fz: 0, len: y > 0.5 ? 0.6 : 0.74 }, { h: 0.3, d: 0.15, colors: BOOK_COLORS, label: 0.8 });
  p.push(partsOf(b));
  return p;
}
/** 둥근 발판 의자(서가용 킥스툴) */
export const kickStool = (c = 0x3f5f8c): P.Part[] => [cy(0.17, 0.2, 0.2, c, 0, 0.12, 0, 20, 0x2c4568), cy(0.2, 0.21, 0.05, 0x2a2d32, 0, 0.025, 0, 20), cy(0.15, 0.15, 0.03, 0x2f3338, 0, 0.235, 0, 20), cy(0.13, 0.13, 0.17, c, 0, 0.33, 0, 20), cy(0.145, 0.145, 0.025, 0x3a3f46, 0, 0.425, 0, 20)];
/** 둥근 바 의자(높이 h): 쿠션 + 발걸이 고리 + 원판 받침 */
export function barStool(h: number, c: number, cd: number): P.Part[] {
  return [
    pp(at(cyl(0.19, 0.17, 0.05, 20), 0, h - 0.03, 0), c, cd), pp(at(cyl(0.165, 0.19, 0.018, 20), 0, h + 0.004, 0), c), cy(0.15, 0.13, 0.02, 0x2f3338, 0, h - 0.065, 0, 16),
    metal(at(cyl(0.022, 0.022, h - 0.08, 8), 0, (h - 0.08) / 2 + 0.02, 0)), metal(at(new THREE.TorusGeometry(0.13, 0.009, 5, 18).rotateX(Math.PI / 2), 0, h * 0.38, 0)),
    metal(at(cyl(0.02, 0.19, 0.03, 20), 0, 0.02, 0)), rod([-0.12, h * 0.38, 0], [0.12, h * 0.38, 0], 0.006, null), rod([0, h * 0.38, -0.12], [0, h * 0.38, 0.12], 0.006, null),
  ];
}

// ───────────── 보건실 ─────────────
/** 병상(길이 x 2.0, 폭 z 0.92, 머리 = +x): 흰 철제 틀 + 두툼한 매트리스 + 베개 + 접힌 이불 */
export function clinicBed(blanket = 0x9cc3d6): P.Part[] {
  const F = 0xe4e8ea, FD = 0xb4bcc2, d = new THREE.Color(blanket).multiplyScalar(0.8).getHex(), p: P.Part[] = [
    bx(1.94, 0.05, 0.86, F, 0, 0.4, 0, FD), pp(at(rbox(1.96, 0.17, 0.88, 0.045, 2), 0, 0.51, 0), 0xf6f6f2, 0xd8d9d4),
    pp(at(rbox(0.36, 0.11, 0.6, 0.05, 2), 0.74, 0.64, 0, 0, 0, 0.06), 0xffffff, 0xd9dde0),
    pp(at(rbox(0.86, 0.05, 0.93, 0.022, 2), -0.5, 0.615, 0), blanket, d), pp(at(rbox(0.2, 0.075, 0.93, 0.03, 2), -0.05, 0.63, 0), 0xf2f5f6, 0xcdd6da),   // 덮은 이불 + 접힌 깃
    pp(at(rbox(0.86, 0.26, 0.02, 0.008), -0.5, 0.49, 0.465), blanket, d), pp(at(rbox(0.86, 0.26, 0.02, 0.008), -0.5, 0.49, -0.465), blanket, d),
  ];
  for (const [x, h] of [[-0.97, 0.78], [0.97, 1.0]] as const) {
    for (const s of [-1, 1]) p.push(pp(at(cyl(0.02, 0.02, h, 8), x, h / 2, s * 0.42), F, FD), pp(at(cyl(0.032, 0.032, 0.02, 8), x, 0.012, s * 0.42), 0x2a2d32));
    p.push(rod([x, h, -0.42], [x, h, 0.42], 0.02, F, 8), rod([x, h - 0.2, -0.42], [x, h - 0.2, 0.42], 0.012, F));
    for (const k of [-0.21, 0, 0.21]) p.push(rod([x, h - 0.2, k], [x, h, k], 0.009, F));
  }
  return p;
}
/** 주름 커튼 한 폭(길이 L, x 방향, 원점 = 위 가운데): 물결 주름이 아래로 갈수록 조금 벌어진다 */
export function pleatCurtain(L: number, drop: number, c: number): P.Part[] {
  const n = Math.max(4, Math.round(L / 0.055)), pos: number[] = [], idx: number[] = [], rows = [0, 0.12, 0.6, 1];
  for (const v of rows) for (let i = 0; i <= n; i++) {
    const u = i / n, w = Math.sin(u * L * 26) * (0.022 + v * 0.018) + Math.sin(u * L * 9 + 1) * 0.012 * v;
    pos.push((u - 0.5) * L, -v * drop, w);
  }
  for (let r = 0; r + 1 < rows.length; r++) for (let i = 0; i < n; i++) { const a = r * (n + 1) + i, b = a + n + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const m = pos.length / 3, back = idx.map((q) => q + m); for (let i = 0; i < back.length; i += 3) { const t = back[i + 1]!; back[i + 1] = back[i + 2]!; back[i + 2] = t; }
  const front = new THREE.BufferGeometry(); front.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); front.setIndex(idx); front.computeVertexNormals();
  const nf = front.getAttribute('normal').array as Float32Array, all = new Float32Array(m * 6), nn = new Float32Array(m * 6);
  for (let i = 0; i < m * 3; i++) { all[i] = pos[i]!; all[i + m * 3] = pos[i]! - nf[i]! * 0.002; nn[i] = nf[i]!; nn[i + m * 3] = -nf[i]!; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(all, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(m * 4), 2)); g.setIndex([...idx, ...back]);
  const p: P.Part[] = [pp(g, c, new THREE.Color(c).multiplyScalar(0.82).getHex())];
  for (let k = 0; k <= Math.round(L / 0.22); k++) p.push(bx(0.012, 0.05, 0.012, 0xd8dcde, (k / Math.round(L / 0.22) - 0.5) * L, 0.025, 0));
  return p;
}
/** 약품장(앞 = -x, 폭 z 1.0, 높이 1.8): 흰 철제 틀 + 유리문 둘 안 4단에 약병·상자, 아래 서랍 */
export function medicineCabinet(): P.Part[] {
  const W = 0xf0f1ef, WD = 0xc9ccca, p: P.Part[] = [
    bx(0.02, 1.8, 1.0, 0xdfe5e6, 0.19, 0.9, 0), bx(0.4, 1.8, 0.03, W, 0, 0.9, -0.485, WD), bx(0.4, 1.8, 0.03, W, 0, 0.9, 0.485, WD), bx(0.4, 0.03, 1.0, W, 0, 1.785, 0), bx(0.4, 0.5, 0.96, W, 0, 0.27, 0, WD),
    { key: 'glass', g: at(box(0.006, 1.2, 0.94), -0.195, 1.15, 0) }, bx(0.02, 1.24, 0.03, W, -0.198, 1.15, 0), bx(0.02, 0.04, 0.96, W, -0.198, 0.54, 0), bx(0.02, 0.04, 0.96, W, -0.198, 1.755, 0),
  ];
  for (const s of [-1, 1]) p.push(bx(0.012, 0.2, 0.42, 0xe2e5e4, -0.205, 0.38, s * 0.23), bx(0.012, 0.2, 0.42, 0xe2e5e4, -0.205, 0.15, s * 0.23), bx(0.02, 0.014, 0.12, 0x9aa0a6, -0.216, 0.42, s * 0.23), bx(0.02, 0.014, 0.12, 0x9aa0a6, -0.216, 0.19, s * 0.23), bx(0.02, 0.12, 0.012, 0x9aa0a6, -0.212, 1.15, s * 0.04));
  const boxes = [0xf4f4f0, 0x8fc4d8, 0xe8b4a0, 0xf2dc8a, 0xb4d4a4, 0xd8c4e0];
  for (let r = 0; r < 4; r++) {
    const y = 0.56 + r * 0.29; p.push(bx(0.36, 0.012, 0.94, 0xdde3e4, 0, y, 0));
    for (let k = 0; k < 9; k++) {
      const z = -0.42 + k * 0.105, q = (k * 5 + r * 3) % 7, yy = y + 0.006;
      if (q < 2) p.push(cy(0.032, 0.032, 0.12, 0x8a5030, -0.04, yy + 0.06, z, 10, 0x6a3a22), cy(0.018, 0.018, 0.03, 0xf4f4f0, -0.04, yy + 0.135, z, 8), bx(0.002, 0.05, 0.045, 0xf6f4ea, -0.073, yy + 0.06, z));
      else if (q < 5) { const h = 0.09 + (q % 3) * 0.035; p.push(bx(0.09, h, 0.085, boxes[(k + r * 2) % 6]!, -0.06, yy + h / 2, z), bx(0.002, h * 0.25, 0.085, [0x2f6fae, 0xc4453a, 0x3f8a5a][(k + r) % 3]!, -0.106, yy + h * 0.68, z)); }
      else if (q === 5) p.push(cy(0.038, 0.038, 0.07, 0xf8f8f4, -0.05, yy + 0.035, z, 12), cy(0.014, 0.014, 0.072, 0xd4d0c4, -0.05, yy + 0.036, z, 8));   // 붕대
    }
  }
  return p;
}
/** 드레싱 카트(폭 z 0.6): 스테인리스 두 단 + 소독 병·솜통·붕대·트레이 */
export function dressingCart(): P.Part[] {
  const p: P.Part[] = [], S = 0xd0d5d9;
  for (const y of [0.35, 0.8]) { p.push(bx(0.42, 0.015, 0.62, S, 0, y, 0)); for (const s of [-1, 1]) p.push(bx(0.42, 0.04, 0.008, S, 0, y + 0.025, s * 0.31), bx(0.008, 0.04, 0.62, S, s * 0.21, y + 0.025, 0)); }
  for (const a of [-1, 1]) for (const b of [-1, 1]) p.push(metal(at(cyl(0.012, 0.012, 0.82, 6), a * 0.2, 0.45, b * 0.3)), pp(at(cyl(0.035, 0.035, 0.022, 10).rotateX(Math.PI / 2), a * 0.2, 0.035, b * 0.3), 0x2a2d32));
  for (const [z, c, h] of [[-0.24, 0x8a4a28, 0.13], [-0.16, 0xf2f2ee, 0.12], [-0.08, 0x5aa0b8, 0.13]] as const) p.push(cy(0.03, 0.03, h, c, -0.1, 0.81 + h / 2, z, 10), cy(0.012, 0.018, 0.04, 0x2f3338, -0.1, 0.81 + h + 0.02, z, 8));
  p.push(cy(0.055, 0.055, 0.1, 0xc4cace, 0.06, 0.858, -0.18, 14), cy(0.058, 0.058, 0.015, 0xaab0b6, 0.06, 0.915, -0.18, 14), cy(0.045, 0.045, 0.012, 0xffffff, 0.06, 0.925, -0.18, 14));   // 솜통
  p.push(pp(at(rbox(0.22, 0.03, 0.3, 0.012), 0, 0.825, 0.13), 0xdfe4e7, 0xb4bbc0), bxr(0.015, 0.008, 0.16, 0xa8aeb4, -0.03, 0.845, 0.13, 0.3), bxr(0.015, 0.008, 0.16, 0xa8aeb4, 0.03, 0.845, 0.12, 0.1), cy(0.03, 0.03, 0.05, 0xfaf9f4, 0.05, 0.868, 0.2, 12));
  p.push(bx(0.2, 0.09, 0.14, 0xf4f4f0, 0, 0.405, -0.18), bx(0.202, 0.03, 0.1, 0x3a86c8, 0, 0.41, -0.18), bx(0.22, 0.12, 0.24, 0xe8505a, 0, 0.42, 0.14, 0xb83a44), bx(0.004, 0.06, 0.02, 0xffffff, -0.112, 0.42, 0.14), bx(0.004, 0.02, 0.06, 0xffffff, -0.112, 0.42, 0.14));   // 구급상자
  return p;
}
/** 키·몸무게 자동 측정기(앞 = -x): 발판 + 기둥 눈금 + 내려오는 머리판 + 화면 */
export function heightScale(): P.Part[] {
  const p: P.Part[] = [pp(at(rbox(0.46, 0.07, 0.4, 0.015), 0, 0.035, 0), 0xe6e8e8, 0xb8bcbe), bx(0.36, 0.006, 0.32, 0x3a3f46, -0.02, 0.073, 0), bx(0.12, 0.005, 0.09, 0x8f959c, -0.02, 0.078, -0.09), bx(0.12, 0.005, 0.09, 0x8f959c, -0.02, 0.078, 0.09),
    pp(at(rbox(0.07, 2.0, 0.11, 0.01), 0.2, 1.05, 0), 0xf0f1f1, 0xc6cacb), bx(0.2, 0.025, 0.14, 0x3a86c8, 0.09, 1.72, 0), pp(at(rbox(0.05, 0.16, 0.2, 0.01), 0.16, 1.34, 0.17, 0.3), 0x2a2e35), { key: 'uiGlow', g: at(paint(box(0.003, 0.05, 0.13), 0x58b89a), 0.129, 1.36, 0.178, 0.3) }];
  for (let k = 0; k < 28; k++) p.push(bx(0.003, 0.004, k % 5 ? 0.035 : 0.065, k % 5 ? 0x5a6068 : 0xc4453a, 0.164, 0.6 + k * 0.05, -0.02));
  return p;
}
/** 접은 휠체어가 아니라 펼친 휠체어(앞 = -x) */
export function wheelchair(): P.Part[] {
  const p: P.Part[] = [bx(0.42, 0.04, 0.42, 0x2f4f7c, 0, 0.5, 0), bxr(0.035, 0.42, 0.4, 0x2f4f7c, 0.22, 0.74, 0, 0, 0, -0.1), bx(0.3, 0.03, 0.04, 0x2a2d32, 0, 0.72, -0.25), bx(0.3, 0.03, 0.04, 0x2a2d32, 0, 0.72, 0.25)];
  for (const s of [-1, 1]) {
    p.push(pp(at(new THREE.TorusGeometry(0.29, 0.016, 6, 26), 0.13, 0.305, s * 0.27), 0x24272c), metal(at(new THREE.TorusGeometry(0.25, 0.007, 5, 24), 0.13, 0.305, s * 0.295)), metal(at(cyl(0.03, 0.03, 0.05, 10).rotateX(Math.PI / 2), 0.13, 0.305, s * 0.27)));
    for (let k = 0; k < 6; k++) p.push(rod([0.13, 0.305, s * 0.27], [0.13 + Math.cos(k * 1.047) * 0.28, 0.305 + Math.sin(k * 1.047) * 0.28, s * 0.27], 0.004, null, 4));
    p.push(pp(at(cyl(0.08, 0.08, 0.03, 14).rotateX(Math.PI / 2), -0.27, 0.085, s * 0.2), 0x2a2d32), rod([-0.27, 0.1, s * 0.2], [-0.2, 0.5, s * 0.22], 0.013, null), rod([0.24, 0.5, s * 0.22], [0.3, 0.98, s * 0.22], 0.013, null), rod([0.3, 0.98, s * 0.22], [0.42, 0.97, s * 0.22], 0.016, 0x2a2d32), rod([-0.2, 0.5, s * 0.22], [-0.38, 0.14, s * 0.14], 0.011, null), bx(0.14, 0.015, 0.13, 0x3a3f46, -0.42, 0.13, s * 0.12), rod([-0.16, 0.5, s * 0.25], [-0.16, 0.72, s * 0.25], 0.011, null));
  }
  return p;
}
/** 혈압계(앞 = -x): 팔 넣는 둥근 통 + 화면 */
export const bpMonitor = (): P.Part[] => [pp(at(rbox(0.34, 0.12, 0.26, 0.03), 0, 0.06, 0), 0xf2f3f2, 0xcdd1d2), pp(at(new THREE.TorusGeometry(0.09, 0.035, 8, 20).rotateY(Math.PI / 2), -0.02, 0.2, -0.02), 0xe4e8e9), pp(at(cyl(0.09, 0.09, 0.16, 18, ).rotateZ(Math.PI / 2), 0.06, 0.2, -0.02), 0x3a6f98), bxr(0.008, 0.08, 0.1, 0x1f2a26, -0.172, 0.075, 0.06, 0), { key: 'uiGlow', g: at(paint(box(0.003, 0.018, 0.06), 0x70c890), -0.177, 0.085, 0.06) }];
/** 의료폐기물 통(노란 상자) */
export const wasteBox = (): P.Part[] => [pp(at(rbox(0.3, 0.42, 0.36, 0.015), 0, 0.21, 0), 0xf2c832, 0xc89c18), bx(0.31, 0.05, 0.37, 0x2a2d32, 0, 0.44, 0), bx(0.004, 0.14, 0.14, 0xf8f4e4, -0.152, 0.24, 0), pp(at(new THREE.TorusGeometry(0.035, 0.009, 5, 12).rotateY(Math.PI / 2), -0.156, 0.24, 0), 0xd2542a)];
/** 세 자리 대기 의자(앞 = -x, 길이 z 1.6): 하늘색 비닐 쿠션 + 철제 다리 */
export function clinicBench(L = 1.6, c = 0x7fb0c4): P.Part[] {
  const d = new THREE.Color(c).multiplyScalar(0.72).getHex(), n = Math.round(L / 0.53), w = L / n, p: P.Part[] = [bx(0.4, 0.03, L, 0x9aa0a6, 0, 0.38, 0)];
  for (let k = 0; k < n; k++) { const z = -L / 2 + w * (k + 0.5); p.push(pp(at(rbox(0.46, 0.09, w - 0.015, 0.03, 2), 0, 0.44, z), c, d), pp(at(rbox(0.08, 0.36, w - 0.015, 0.03, 2), 0.24, 0.68, z, 0, 0, -0.12), c, d)); }
  for (const s of [-1, 1]) { p.push(rod([-0.16, 0, s * (L / 2 - 0.12)], [-0.16, 0.38, s * (L / 2 - 0.12)], 0.016, null), rod([0.18, 0, s * (L / 2 - 0.12)], [0.18, 0.38, s * (L / 2 - 0.12)], 0.016, null)); }
  return p;
}
/** 세면대 장(앞 = -x, 폭 z w): 문 둘 + 돌 상판 + 개수대·수도꼭지·물비누 */
export function sinkCounter(w = 1.4, top = 0xe6e3da, body = 0xe9ebea): P.Part[] {
  const p: P.Part[] = [bx(0.5, 0.78, w, body, 0, 0.42, 0, 0xc2c6c6), bx(0.46, 0.06, w - 0.04, 0x55595e, 0.01, 0.03, 0), bx(0.54, 0.035, w + 0.02, top, 0, 0.828, 0), bx(0.34, 0.006, 0.46, 0xa8aeb4, 0.0, 0.848, 0), bx(0.29, 0.004, 0.41, 0x4e555c, 0.0, 0.852, 0), bx(0.02, 0.18, w, top, 0.25, 0.93, 0),
    metal(at(cyl(0.013, 0.016, 0.24, 8), 0.2, 0.96, 0)), rod([0.2, 1.08, 0], [0.04, 1.06, 0], 0.012, null), bx(0.02, 0.01, 0.09, 0xb8bec4, 0.2, 1.1, 0), cy(0.03, 0.03, 0.12, 0xe8f0ea, 0.18, 0.905, 0.32, 10), cy(0.008, 0.012, 0.05, 0x3a86c8, 0.18, 0.99, 0.32, 8)];
  for (const s of [-1, 1]) p.push(bx(0.008, 0.62, w / 2 - 0.03, 0xf2f3f2, -0.254, 0.45, s * w / 4), bx(0.018, 0.12, 0.014, 0x8f959c, -0.264, 0.62, s * 0.05));
  return p;
}
/** 시력검사표: 줄마다 작아지는 숫자와 고리 */
export const drawEyeChart: Draw = (g, w, h) => {
  g.fillStyle = '#fbfbf6'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8a9096'; g.lineWidth = 2; g.strokeRect(3, 3, w - 6, h - 6);
  g.fillStyle = '#17181b'; g.strokeStyle = '#17181b'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const rows = ['4  2', '7  5  3', '6  9  2', '5  4  7  2', '3  6  5  9', '2  7  4  6  5', '9  3  5  2  7'], size = [46, 36, 28, 22, 17, 13, 10];
  let y = 40;
  rows.forEach((t, k) => {
    g.font = `800 ${size[k]}px ${SANS}`; g.fillText(t, w * 0.62, y);
    const r = size[k]! * 0.36; g.lineWidth = r * 0.42; g.beginPath(); g.arc(w * 0.2, y, r, 0.4 + k * 1.57, 5.88 + k * 1.57); g.stroke();
    g.font = `600 9px ${SANS}`; g.fillText((0.1 + k * 0.15).toFixed(1), w * 0.93, y); y += size[k]! * 0.62 + (size[k + 1] ?? 8) * 0.62 + 10;
  });
};
/** 손 씻기 6단계 포스터(그림 칸 + 손 모양 둘) */
export const drawHandWash: Draw = (g, w, h) => {
  g.fillStyle = '#eef7f4'; g.fillRect(0, 0, w, h); g.fillStyle = '#2f8a72'; g.fillRect(0, 0, w, h * 0.17);
  g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${h * 0.09}px ${SANS}`; g.fillText('올바른 손 씻기', w / 2, h * 0.088);
  for (let k = 0; k < 6; k++) {
    const cx = w * (0.19 + (k % 3) * 0.31), cy2 = h * (0.4 + Math.floor(k / 3) * 0.38), r = w * 0.125;
    g.fillStyle = ['#cfe8e0', '#d6e6f2', '#f6e6c8'][k % 3]!; g.beginPath(); g.arc(cx, cy2, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#e8b896';
    for (const s of [-1, 1]) { g.save(); g.translate(cx + s * r * 0.24, cy2); g.rotate(s * (0.5 + (k % 4) * 0.25)); g.beginPath(); g.ellipse(0, 0, r * 0.2, r * 0.4, 0, 0, Math.PI * 2); g.fill(); for (let q = 0; q < 4; q++) g.fillRect(-r * 0.2 + q * r * 0.105, -r * 0.68, r * 0.08, r * 0.4); g.restore(); }
    g.fillStyle = 'rgba(255,255,255,.9)'; for (let q = 0; q < 5; q++) { g.beginPath(); g.arc(cx + Math.cos(q * 1.3 + k) * r * 0.5, cy2 + Math.sin(q * 2.1 + k) * r * 0.4, r * (0.07 + (q % 3) * 0.03), 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#2f8a72'; g.beginPath(); g.arc(cx - r * 0.85, cy2 - r * 0.85, r * 0.26, 0, Math.PI * 2); g.fill(); g.fillStyle = '#fff'; g.font = `800 ${r * 0.34}px ${SANS}`; g.fillText(String(k + 1), cx - r * 0.85, cy2 - r * 0.83);
  }
};
/** 초록 십자 + '보건실' 판 */
export const drawHealthSign: Draw = (g, w, h) => {
  g.fillStyle = '#f7f8f4'; g.fillRect(0, 0, w, h); g.fillStyle = '#3aa564'; const s = h * 0.62, t = s * 0.34, x = h * 0.5, y = h / 2;
  g.fillRect(x - t / 2, y - s / 2, t, s); g.fillRect(x - s / 2, y - t / 2, s, t);
  g.fillStyle = '#23282c'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = `800 ${h * 0.42}px ${SANS}`; g.fillText('보건실', h * 1.02, h * 0.53);
};

// ───────────── 미술실 ─────────────
/** 학생 그림 여섯 가지(풍경·정물·추상·얼굴·바다·꽃) */
export function drawPainting(k: number): Draw {
  return (g, w, h) => {
    const R = (i: number) => { const v = Math.sin(i * 91.7 + k * 17.3) * 43758.5; return v - Math.floor(v); };
    const blob = (x: number, y: number, r: number, c: string, a = 1) => { g.globalAlpha = a; g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, r * (0.6 + R(x) * 0.5), R(y) * 3, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; };
    if (k === 0 || k === 4) {
      const gr = g.createLinearGradient(0, 0, 0, h); if (k) { gr.addColorStop(0, '#f2b98a'); gr.addColorStop(0.5, '#e98f7a'); gr.addColorStop(0.51, '#3f6f98'); gr.addColorStop(1, '#234a72'); } else { gr.addColorStop(0, '#8fc4e4'); gr.addColorStop(0.55, '#e4eed8'); gr.addColorStop(0.56, '#8fb26a'); gr.addColorStop(1, '#557f42'); }
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      if (k) { blob(w * 0.62, h * 0.4, h * 0.1, '#fff0c4'); for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(255,226,180,${0.5 - i * 0.03})`; g.fillRect(w * 0.62 - 26 + R(i) * 20 - i, h * (0.53 + i * 0.032), 30 + i * 3, 2); } g.fillStyle = '#2a2430'; g.beginPath(); g.moveTo(w * 0.2, h * 0.56); g.lineTo(w * 0.34, h * 0.56); g.lineTo(w * 0.3, h * 0.61); g.lineTo(w * 0.23, h * 0.61); g.fill(); g.fillStyle = '#f4ead8'; g.beginPath(); g.moveTo(w * 0.27, h * 0.54); g.lineTo(w * 0.27, h * 0.36); g.lineTo(w * 0.33, h * 0.54); g.fill(); }
      else { g.fillStyle = '#6f9ab4'; g.beginPath(); g.moveTo(0, h * 0.56); g.lineTo(w * 0.25, h * 0.3); g.lineTo(w * 0.45, h * 0.52); g.lineTo(w * 0.7, h * 0.26); g.lineTo(w, h * 0.56); g.fill(); for (let i = 0; i < 26; i++) blob(R(i) * w, h * (0.62 + R(i + 50) * 0.36), 4 + R(i + 9) * 9, ['#3f6b34', '#7aa04a', '#a8bc5a', '#d8c45a'][i % 4]!, 0.8); g.fillStyle = '#5a3f2a'; g.fillRect(w * 0.76, h * 0.5, 5, h * 0.24); blob(w * 0.77, h * 0.46, 22, '#3f7a3a'); blob(w * 0.72, h * 0.5, 15, '#5a9448'); }
    } else if (k === 1) {
      g.fillStyle = '#c9b08a'; g.fillRect(0, 0, w, h); g.fillStyle = '#8a5f46'; g.fillRect(0, h * 0.64, w, h * 0.36);
      g.fillStyle = '#4f7f98'; g.beginPath(); g.ellipse(w * 0.34, h * 0.52, w * 0.1, h * 0.2, 0, 0, Math.PI * 2); g.fill(); g.fillRect(w * 0.3, h * 0.22, w * 0.08, h * 0.16); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(w * 0.29, h * 0.42, 5, h * 0.2);
      for (const [x, y, c] of [[0.55, 0.66, '#c43a2c'], [0.68, 0.7, '#d8702c'], [0.62, 0.62, '#b8c04a']] as const) { blob(w * x, h * y + 6, 21, 'rgba(50,30,20,.5)'); g.fillStyle = c; g.beginPath(); g.arc(w * x, h * y, 19, 0, Math.PI * 2); g.fill(); g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(w * x - 6, h * y - 7, 4, 0, Math.PI * 2); g.fill(); }
    } else if (k === 2) {
      g.fillStyle = '#f0e8d6'; g.fillRect(0, 0, w, h); const C = ['#c4452f', '#e2b13a', '#2f5f98', '#22262c', '#5a9a84'];
      for (let i = 0; i < 9; i++) { g.fillStyle = C[i % 5]!; g.globalAlpha = 0.9; if (i % 3 === 0) { g.beginPath(); g.arc(R(i) * w, R(i + 7) * h, 14 + R(i + 3) * 30, 0, Math.PI * 2); g.fill(); } else g.fillRect(R(i) * w * 0.8, R(i + 7) * h * 0.8, 16 + R(i + 1) * 60, 10 + R(i + 2) * 50); }
      g.globalAlpha = 1; g.strokeStyle = '#22262c'; g.lineWidth = 3; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(R(i + 20) * w, 0); g.lineTo(R(i + 30) * w, h); g.stroke(); }
    } else if (k === 3) {   // 옆얼굴 실루엣(누구도 아닌 얼굴)
      g.fillStyle = '#3f5876'; g.fillRect(0, 0, w, h); for (let i = 0; i < 30; i++) blob(R(i) * w, R(i + 40) * h, 8 + R(i) * 16, ['#4f6c8c', '#36506c', '#5f7f9a'][i % 3]!, 0.6);
      g.fillStyle = '#e6b48e'; g.beginPath(); g.ellipse(w * 0.5, h * 0.46, w * 0.17, h * 0.21, 0, 0, Math.PI * 2); g.fill(); g.fillRect(w * 0.44, h * 0.6, w * 0.12, h * 0.16); g.fillStyle = '#f2f0ea'; g.beginPath(); g.ellipse(w * 0.5, h * 0.98, w * 0.34, h * 0.25, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#2c2022'; g.beginPath(); g.ellipse(w * 0.5, h * 0.32, w * 0.2, h * 0.14, 0, 0, Math.PI * 2); g.fill(); g.fillRect(w * 0.3, h * 0.32, w * 0.08, h * 0.32); g.fillRect(w * 0.62, h * 0.32, w * 0.08, h * 0.32);
    } else {
      g.fillStyle = '#efe6d2'; g.fillRect(0, 0, w, h); g.strokeStyle = '#4f7f4a'; g.lineWidth = 4;
      for (let i = 0; i < 6; i++) { const x = w * (0.24 + i * 0.105), y = h * (0.24 + R(i) * 0.24); g.beginPath(); g.moveTo(w * 0.5, h * 0.72); g.quadraticCurveTo(w * 0.5, y + 40, x, y); g.stroke(); for (let q = 0; q < 6; q++) blob(x + Math.cos(q * 1.05) * 12, y + Math.sin(q * 1.05) * 12, 10, ['#d8566a', '#e8a03a', '#8a5fb0', '#e07a9a'][i % 4]!, 0.92); blob(x, y, 7, '#f6dc7a'); }
      g.fillStyle = '#5a86a8'; g.beginPath(); g.moveTo(w * 0.38, h * 0.68); g.lineTo(w * 0.62, h * 0.68); g.lineTo(w * 0.58, h * 0.95); g.lineTo(w * 0.42, h * 0.95); g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 60; i++) g.fillRect(R(i) * w, R(i + 100) * h, 18, 1.5);   // 붓결
  };
}
/** 이젤(앞 = -x): 세 다리 + 받침턱 + 캔버스(그림은 Pics 로 앞면에 붙인다). 캔버스 0.62×0.5, 가운데 높이 1.12, 뒤로 0.14 기움 */
export function easel(): P.Part[] {
  const W = 0xb98a58, p: P.Part[] = [rod([0.02, 0, -0.3], [0.13, 1.62, -0.05], 0.016, W, 5), rod([0.02, 0, 0.3], [0.13, 1.62, 0.05], 0.016, W, 5), rod([0.5, 0, 0], [0.13, 1.55, 0], 0.016, W, 5), bx(0.09, 0.03, 0.6, W, 0.02, 0.83, 0), bx(0.03, 0.035, 0.36, W, 0.055, 0.6, 0), bx(0.03, 0.05, 0.08, W, 0.1, 1.4, 0)];
  p.push(bxr(0.026, 0.52, 0.64, 0xf0ece0, 0.05, 1.12, 0, 0, 0, -0.14, 0xcfc8b6));
  return p;
}
/** 미술 책상 위 한 벌(책상 가운데 기준, 윗면 y = 0 에서 시작, 책상 0.9×2.0) */
export function artClutter(n: number): P.Part[] {
  const p: P.Part[] = [], C = [0xd9452f, 0xf0c23a, 0x2f6fb8, 0x3f9a5a, 0x8a4fa0, 0xf4f2ea, 0x24272c, 0xe88a3a];
  const sheet = (x: number, z: number, a: number): void => {   // 그리다 만 수채화: 종이 + 하늘·땅 두 색 + 물감 얼룩
    const c = Math.cos(a), q = Math.sin(a), k0 = Math.abs(Math.round(x * 50 + z * 70 + n * 3)), L = (u: number, v: number): [number, number] => [x + u * c + v * q, z - u * q + v * c];
    p.push(bxr(0.3, 0.003, 0.42, 0xf8f5ec, x, 0.002, z, a));
    const put = (w: number, d: number, col: number, u: number, v: number, y: number) => { const [X, Z] = L(u, v); p.push(bxr(w, 0.0008, d, col, X, y, Z, a)); };
    put(0.12, 0.34, [0xa8cbe0, 0xf0c9a4, 0xd8d4ea][k0 % 3]!, -0.055, 0, 0.0039); put(0.11, 0.34, [0x9ab87a, 0x6f98b4, 0xc8b088][k0 % 3]!, 0.06, 0, 0.0039);
    for (let k = 0; k < 5; k++) { const [X, Z] = L(((k * 37 + k0) % 9) * 0.022 - 0.09, ((k * 23 + k0) % 11) * 0.028 - 0.14); p.push(cy(0.012 + (k % 3) * 0.008, 0.012 + (k % 3) * 0.008, 0.0008, C[(k + k0) % 5]!, X, 0.0048, Z, 9)); }
  };
  const palette = (x: number, z: number, a: number) => { p.push(pp(at(cyl(0.15, 0.15, 0.01, 20).scale(1, 1, 0.72), x, 0.006, z, a), 0xe9dfca)); for (let k = 0; k < 7; k++) p.push(cy(0.018 + (k % 3) * 0.005, 0.02, 0.008, C[(k + n) % 8]!, x + Math.cos(k * 0.75 + a) * 0.1, 0.014, z + Math.sin(k * 0.75 + a) * 0.07, 8)); };
  const jar = (x: number, z: number, water: number) => { p.push({ key: 'glass', g: at(cyl(0.045, 0.042, 0.11, 14), x, 0.055, z) }, cy(0.041, 0.039, 0.07, water, x, 0.037, z, 14)); for (let k = 0; k < 4; k++) p.push(rod([x + (k - 1.5) * 0.012, 0.03, z], [x + (k - 1.5) * 0.034, 0.24 + (k % 2) * 0.03, z + (k % 3 - 1) * 0.03], 0.004, [0x2f5f98, 0xc9a24a, 0xb03a2a, 0x3a3f46][k]!, 5), pp(at(sphere(0.009, 6, 5).scale(0.8, 1.9, 0.8), x + (k - 1.5) * 0.035, 0.25 + (k % 2) * 0.03, z + (k % 3 - 1) * 0.031), C[(k * 3 + n) % 8]!)); };
  const tubes = (x: number, z: number) => { for (let k = 0; k < 6; k++) p.push(bxr(0.028, 0.016, 0.085, 0xe4e6e6, x + (k % 3) * 0.04, 0.009, z + Math.floor(k / 3) * 0.11, (k * 7 % 5 - 2) * 0.16), bxr(0.029, 0.017, 0.035, C[(k + n * 2) % 8]!, x + (k % 3) * 0.04, 0.009, z + Math.floor(k / 3) * 0.11 + 0.01, (k * 7 % 5 - 2) * 0.16)); };
  sheet(-0.18, -0.6, 0.12); sheet(0.2, 0.55, -0.2); palette(0.2, -0.45, 0.4 + n); jar(0.0, 0.05, [0x7fa8b8, 0xb08a78, 0x8a9a70][n % 3]!); tubes(-0.26, 0.3 - (n % 2) * 0.5);
  if (n % 2) { sheet(-0.2, 0.7, 0.5); p.push(bx(0.2, 0.03, 0.09, 0xd9452f, 0.25, 0.016, 0.1), ...[0, 1, 2, 3, 4, 5].map((k) => bx(0.17, 0.006, 0.008, C[k]!, 0.25, 0.034, 0.068 + k * 0.0125))); }   // 색연필 통
  else p.push(cy(0.05, 0.04, 0.09, 0xc4704a, -0.28, 0.045, 0.72, 14, 0x9a5234), cy(0.04, 0.04, 0.004, 0x7a4430, -0.28, 0.0905, 0.72, 14));
  return p;
}
/** 화구 선반장(앞 = -x, 폭 z 2.4, 높이 1.8): 물감 통·붓통·말아 놓은 종이·상자 */
export function artShelf(w = 2.4): P.Part[] {
  const O = 0xc9a27a, OD = 0xa07a4e, p: P.Part[] = [bx(0.02, 1.8, w, OD, 0.21, 0.9, 0), bx(0.44, 0.03, w, O, 0, 1.785, 0)], C = [0xd9452f, 0xf0c23a, 0x2f6fb8, 0x3f9a5a, 0x8a4fa0, 0xf4f2ea, 0x24272c, 0xe88a3a];
  for (const z of [-w / 2 + 0.015, 0, w / 2 - 0.015]) p.push(bx(0.44, 1.8, 0.03, O, 0, 0.9, z, OD));
  for (let r = 0; r < 4; r++) {
    const y = 0.05 + r * 0.43; p.push(bx(0.43, 0.025, w - 0.04, O, 0, y, 0, OD));
    for (const s of [-1, 1]) {
      const z0 = s < 0 ? -w / 2 + 0.05 : 0.04, L = w / 2 - 0.09, kind = (r * 2 + (s > 0 ? 1 : 0)) % 4;
      if (kind === 0) for (let k = 0; k < Math.floor(L / 0.13); k++) p.push(cy(0.05, 0.05, 0.17, C[(k * 3 + r) % 8]!, -0.06, y + 0.1, z0 + 0.065 + k * 0.13, 12), cy(0.052, 0.052, 0.025, 0xf4f4f0, -0.06, y + 0.195, z0 + 0.065 + k * 0.13, 12), bx(0.002, 0.07, 0.07, 0xf6f4ec, -0.112, y + 0.1, z0 + 0.065 + k * 0.13));   // 포스터 물감
      else if (kind === 1) for (let k = 0; k < 9; k++) p.push(pp(at(cyl(0.032, 0.032, 0.4, 10).rotateZ(Math.PI / 2), 0, y + 0.045 + Math.floor(k / 5) * 0.058, z0 + 0.06 + (k % 5) * 0.095 + Math.floor(k / 5) * 0.045), [0xf6f2e6, 0xeadfc8, 0xe2e8ea][k % 3]!), pp(at(cyl(0.02, 0.02, 0.402, 8).rotateZ(Math.PI / 2), 0, y + 0.045 + Math.floor(k / 5) * 0.058, z0 + 0.06 + (k % 5) * 0.095 + Math.floor(k / 5) * 0.045), 0x6a6058));   // 말아 둔 종이
      else if (kind === 2) for (let k = 0; k < 2; k++) p.push(bx(0.36, 0.26, L / 2 - 0.05, [0x8fb6d8, 0xd8c49a][k]!, 0, y + 0.145, z0 + L * (0.25 + k * 0.5), 0x7a8a98), bx(0.38, 0.03, L / 2 - 0.03, 0xf2f3f1, 0, y + 0.29, z0 + L * (0.25 + k * 0.5)), bx(0.003, 0.08, 0.16, 0xfaf8f0, -0.182, y + 0.15, z0 + L * (0.25 + k * 0.5)));
      else for (let k = 0; k < 5; k++) { const z = z0 + 0.1 + k * 0.2; p.push(cy(0.055, 0.045, 0.12, [0x9ab0b8, 0xb8704a, 0x7a8a5a][k % 3]!, -0.03, y + 0.075, z, 12)); for (let q = 0; q < 5; q++) p.push(rod([-0.03, y + 0.06, z], [-0.03 + Math.cos(q * 1.25) * 0.05, y + 0.27 + (q % 2) * 0.03, z + Math.sin(q * 1.25) * 0.05], 0.004, [0xc9a24a, 0x2f5f98, 0x3a3f46][q % 3]!, 5)); }
    }
  }
  return p;
}
/** 그림 말리는 선반(원점 = 바닥 가운데, 앞 = -x): 철망 12단 + 젖은 그림 몇 장 */
export function dryingRack(): P.Part[] {
  const p: P.Part[] = []; const C = [0x9ac0d8, 0xe8c08a, 0xb8d0a0, 0xe0a8a0];
  for (const a of [-1, 1]) for (const b of [-1, 1]) p.push(rod([a * 0.25, 0.06, b * 0.34], [a * 0.25, 1.5, b * 0.34], 0.012, 0x3a3f46), pp(at(cyl(0.035, 0.035, 0.025, 10).rotateX(Math.PI / 2), a * 0.25, 0.035, b * 0.34), 0x2a2d32));
  for (let k = 0; k < 12; k++) { const y = 0.2 + k * 0.11; for (const b of [-1, 0, 1]) p.push(rod([-0.25, y, b * 0.33], [0.25, y, b * 0.33], 0.004, 0x6b7078, 4)); for (const a of [-1, 1]) p.push(rod([a * 0.24, y, -0.34], [a * 0.24, y, 0.34], 0.004, 0x6b7078, 4)); if (k % 3 !== 1) p.push(bx(0.4, 0.004, 0.56, 0xf6f3ea, -0.03 + (k % 2) * 0.03, y + 0.007, 0), bx(0.3, 0.002, 0.42, C[k % 4]!, -0.03 + (k % 2) * 0.03, y + 0.01, 0.01)); }
  return p;
}
/** 정물대: 천 덮은 단 위에 꽃병·사과·주전자 */
export function stillLife(): P.Part[] {
  const p: P.Part[] = [pp(at(rbox(0.7, 0.72, 0.9, 0.03), 0, 0.36, 0), 0xb9c4d4, 0x7f8ba0)];
  for (let k = 0; k < 9; k++) p.push(pp(at(cyl(0.022, 0.032, 0.7, 6), -0.36, 0.35, -0.4 + k * 0.1), k % 2 ? 0xc6d0de : 0xa4b0c4, 0x7884a0));
  p.push(cy(0.05, 0.075, 0.12, 0x4f7f98, 0.06, 0.79, -0.2, 16), cy(0.075, 0.05, 0.12, 0x5a8ca6, 0.06, 0.91, -0.2, 16), cy(0.035, 0.05, 0.08, 0x4f7f98, 0.06, 1.0, -0.2, 14), cy(0.05, 0.035, 0.02, 0x5a8ca6, 0.06, 1.045, -0.2, 14));
  for (const [x, z, c] of [[-0.12, 0.08, 0xc43a2c], [-0.02, 0.17, 0xd86a2c], [-0.16, 0.2, 0xa8b83a]] as const) p.push(pp(at(sphere(0.042, 12, 9), x, 0.76, z), c, new THREE.Color(c).multiplyScalar(0.6).getHex()), cy(0.003, 0.003, 0.03, 0x4a3426, x, 0.81, z, 4));
  p.push(cy(0.07, 0.08, 0.13, 0xc9a24a, 0.1, 0.785, 0.24, 16, 0x8f6c24), cy(0.02, 0.07, 0.04, 0xc9a24a, 0.1, 0.87, 0.24, 14), rod([0.1, 0.8, 0.31], [0.08, 0.88, 0.39], 0.012, 0xc9a24a));
  return p;
}

// ───────────── 화분·학생회실 ─────────────
/** 키 큰 고무나무 화분(높이 약 1.8m): 줄기 셋 + 넓은 잎(가운데가 접힌 마름모, 앞뒤 두 면) */
export function leafyPlant(seed: number, pot = 0xe6e2d8): P.Part[] {
  let s = Math.abs(seed * 131 + 7) % 233280; const r = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const p: P.Part[] = [cy(0.2, 0.155, 0.38, pot, 0, 0.19, 0, 18, new THREE.Color(pot).multiplyScalar(0.7).getHex()), cy(0.212, 0.212, 0.035, pot, 0, 0.375, 0, 18), cy(0.18, 0.18, 0.012, 0x3a2c20, 0, 0.383, 0, 18), cy(0.21, 0.19, 0.03, 0xb8b2a4, 0, 0.015, 0, 18)];
  const pos: number[] = [], col: number[] = [], idx: number[] = [], C = new THREE.Color();
  const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3();
  const leaf = (x: number, y: number, z: number, yaw: number, pitch: number, L: number, hex: number): void => {
    q.setFromEuler(e.set(0, yaw, pitch, 'YXZ')); const b = pos.length / 3, w = L * 0.36;
    // 0 밑 · 1 끝 · 2~5 양쪽 가장자리(두 마디) · 6·7 잎맥
    const pts = [[0, 0, 0], [L, -L * 0.2, 0], [L * 0.3, -w * 0.12, w * 0.9], [L * 0.68, -L * 0.07 - w * 0.12, w * 0.8], [L * 0.3, -w * 0.12, -w * 0.9], [L * 0.68, -L * 0.07 - w * 0.12, -w * 0.8], [L * 0.3, w * 0.16, 0], [L * 0.68, -L * 0.05 + w * 0.12, 0]] as const;
    const tris = [[0, 2, 6], [2, 3, 6], [3, 7, 6], [3, 1, 7], [0, 6, 4], [4, 6, 5], [5, 6, 7], [5, 7, 1]] as const;
    for (const face of [0, 1]) for (const [i, [a, c, d]] of [[0, pts[0]], ...pts.slice(1).map((t, k) => [k + 1, t] as const)] as [number, readonly [number, number, number]][]) { v.set(a, c, d).applyQuaternion(q); pos.push(x + v.x, y + v.y, z + v.z); C.setHex(hex).multiplyScalar((face ? 0.62 : 1) * (i === 0 ? 0.6 : i > 5 ? 1.18 : 0.95)); col.push(C.r, C.g, C.b); }
    for (const [a, c, d] of tris) idx.push(b + a, b + c, b + d, b + 8 + a, b + 8 + d, b + 8 + c);
  };
  for (let k = 0; k < 3; k++) {
    const a = k * 2.1 + r(), H = 1.1 + r() * 0.35, tx = Math.cos(a) * 0.13, tz = Math.sin(a) * 0.13;
    p.push(rod([Math.cos(a) * 0.05, 0.36, Math.sin(a) * 0.05], [tx, 0.4 + H, tz], 0.012, 0x6a5238, 6));
    for (let j = 0; j < 11; j++) { const t = 0.28 + (j / 11) * 0.74, y = 0.4 + H * t, yaw = a + j * 2.4 + r() * 0.4; leaf(tx * t, y, tz * t, yaw, 0.55 - r() * 0.75 + (t > 0.95 ? 0.5 : 0), 0.28 + r() * 0.14, [0x3f7a45, 0x4c8a4c, 0x35683e, 0x5d9a52][Math.floor(r() * 4)]!); }
    leaf(tx, 0.4 + H, tz, a, 1.35, 0.2, 0x7ab060);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  p.push({ key: 'props', g });
  return p;
}
/** 벽을 가로지르는 삼각 깃발 줄(시작·끝 x, z 고정, 앞 = +z). 가운데가 늘어진다 */
export function pennants(x0: number, x1: number, y: number, z: number, sag = 0.22): P.Part[] {
  const n = Math.round((x1 - x0) / 0.34), C = [0xe86a7a, 0xf2c94c, 0x4a9ad0, 0x5ab87a, 0xf0ece0, 0xb07ad0], pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color(), p: P.Part[] = [];
  const Y = (t: number) => y - Math.sin(t * Math.PI) * sag;
  for (let k = 0; k < n; k++) {
    const t0 = k / n, t1 = (k + 1) / n, a = x0 + (x1 - x0) * t0, b = x0 + (x1 - x0) * t1, i = pos.length / 3, q = k % 2 ? 0.012 : 0.004;
    p.push(rod([a, Y(t0), z], [b, Y(t1), z], 0.004, 0xe8e2d2, 4));
    pos.push(a + 0.03, Y(t0), z + 0.002, (a + b) / 2, (Y(t0) + Y(t1)) / 2 - 0.27, z + q, b - 0.03, Y(t1), z + 0.002); c.setHex(C[k % 6]!); for (const m of [1, 0.8, 1]) col.push(c.r * m, c.g * m, c.b * m); idx.push(i, i + 1, i + 2);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  return [...p, { key: 'props', g }];
}
/** 간식이 가득 든 상자(원점 = 바닥 가운데): 골판지 상자 위로 알록달록한 과자 봉지가 솟는다 */
export function snackBox(seed: number, w = 0.42, h = 0.24, d = 0.34): P.Part[] {
  const C = [0xe8503a, 0xf2b83a, 0x3f8ad0, 0x5ab050, 0xd85a9a, 0xf0ece0, 0x8a4a2a], p: P.Part[] = [bx(w, h, 0.01, 0xc79a66, 0, h / 2, d / 2, 0x9c7444), bx(w, h, 0.01, 0xc79a66, 0, h / 2, -d / 2, 0x9c7444), bx(0.01, h, d, 0xbf9260, w / 2, h / 2, 0, 0x9c7444), bx(0.01, h, d, 0xbf9260, -w / 2, h / 2, 0, 0x9c7444), bx(w - 0.02, 0.01, d - 0.02, 0x7a5a34, 0, h * 0.5, 0)];
  for (let k = 0; k < 11; k++) { const c = C[(k * 3 + seed) % 7]!, x = ((k % 4) - 1.5) * w * 0.23, z = (Math.floor(k / 4) - 1) * d * 0.29, a = ((k * 37 + seed) % 7 - 3) * 0.12; p.push(pp(at(rbox(0.1, 0.16, 0.05, 0.02), x, h * 0.86 + (k % 3) * 0.02, z, a, a * 0.8, a * 0.6), c, new THREE.Color(c).multiplyScalar(0.72).getHex()), bxr(0.055, 0.04, 0.052, k % 2 ? 0xfaf6e8 : 0xf6dc7a, x, h * 0.9 + (k % 3) * 0.02, z, a, a * 0.8, a * 0.6)); }
  return p;
}
/** 확성기(옆으로 뉘어 둔 모양, 나팔 = -x) */
export const megaphone = (): P.Part[] => [pp(at(new THREE.CylinderGeometry(0.11, 0.035, 0.24, 18, 1, false).rotateZ(Math.PI / 2), -0.08, 0.115, 0), 0xf4f2ec, 0xd0ccc0), pp(at(new THREE.TorusGeometry(0.108, 0.01, 6, 20).rotateY(Math.PI / 2), -0.2, 0.115, 0), 0xd23a34), pp(at(cyl(0.04, 0.04, 0.1, 14).rotateZ(Math.PI / 2), 0.08, 0.115, 0), 0xd23a34), bxr(0.03, 0.11, 0.03, 0x2a2d32, 0.05, 0.055, 0, 0, 0, -0.2)];
/** 페인트 통(열린 채, 가장자리에 흘러내린 자국) */
export const paintCan = (c: number): P.Part[] => [cy(0.08, 0.08, 0.16, 0xc4c9cd, 0, 0.08, 0, 18, 0x9aa0a6), cy(0.075, 0.075, 0.004, c, 0, 0.1595, 0, 18), bx(0.004, 0.09, 0.03, c, -0.081, 0.115, 0.01), bx(0.004, 0.05, 0.02, c, -0.081, 0.13, -0.03), pp(at(new THREE.TorusGeometry(0.08, 0.005, 4, 20).rotateX(Math.PI / 2), 0, 0.16, 0), 0xdfe3e6), pp(at(new THREE.TorusGeometry(0.085, 0.003, 4, 14, Math.PI).rotateX(0.9), 0, 0.12, 0), 0x8a9096)];

// ───────────── 방송실 ─────────────
/** 삼각대 카메라(앞 = -x) */
export function tripodCamera(): P.Part[] {
  const p: P.Part[] = [];
  for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.5; p.push(rod([Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42], [Math.cos(a) * 0.04, 1.12, Math.sin(a) * 0.04], 0.016, 0x2a2d32), rod([Math.cos(a) * 0.23, 0.55, Math.sin(a) * 0.23], [0, 0.62, 0], 0.008, 0x6b7078)); }
  p.push(cy(0.03, 0.03, 0.2, 0x3a3f46, 0, 1.18, 0), bx(0.14, 0.05, 0.1, 0x24272c, 0, 1.29, 0), pp(at(rbox(0.34, 0.15, 0.13, 0.02), 0.02, 1.4, 0), 0x2c3036, 0x1a1c20), pp(at(cyl(0.05, 0.058, 0.14, 16).rotateZ(Math.PI / 2), -0.21, 1.4, 0), 0x1a1c20), pp(at(cyl(0.042, 0.042, 0.006, 16).rotateZ(Math.PI / 2), -0.282, 1.4, 0), 0x3a5a78),
    bx(0.16, 0.03, 0.035, 0x1f2226, 0.0, 1.52, 0), bx(0.02, 0.05, 0.03, 0x1f2226, -0.06, 1.49, 0), bx(0.02, 0.05, 0.03, 0x1f2226, 0.06, 1.49, 0), bxr(0.012, 0.08, 0.12, 0x1a1c20, 0.02, 1.41, 0.13, 0.5), { key: 'ledRed', g: at(box(0.006, 0.01, 0.01), -0.152, 1.45, 0.04) }, rod([0.1, 1.28, 0.04], [0.38, 1.1, 0.1], 0.01, 0x2a2d32));
  return p;
}
/** 소프트박스 조명(앞 = -x): 다리 + 네모 갓 */
export function softbox(): P.Part[] {
  const p: P.Part[] = [rod([0, 0.1, 0], [0, 1.75, 0], 0.014, 0x2a2d32)];
  for (let k = 0; k < 3; k++) { const a = k * 2.094; p.push(rod([Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36], [0, 0.36, 0], 0.012, 0x2a2d32)); }
  const g = new THREE.CylinderGeometry(0.41, 0.1, 0.26, 4, 1, true); g.rotateY(Math.PI / 4); g.rotateZ(Math.PI / 2);
  p.push(pp(at(g, -0.05, 1.85, 0, 0, 0, 0.18), 0x1c1e22), bxr(0.012, 0.58, 0.58, 0xeef0ee, -0.18, 1.83, 0, 0, 0, 0.18), bx(0.14, 0.12, 0.12, 0x24272c, 0.12, 1.88, 0));
  return p;
}
/** 말아 올리는 배경 천(앞 = -x, 폭 z w): 스탠드 둘 + 초록 천이 바닥까지 흘러내린다 */
export function backdrop(w = 2.6, c = 0x3f9a52): P.Part[] {
  const d = new THREE.Color(c).multiplyScalar(0.72).getHex(), p: P.Part[] = [pp(at(cyl(0.035, 0.035, w + 0.2, 10).rotateX(Math.PI / 2), 0.05, 2.3, 0), 0xc9ccd0), bx(0.012, 2.1, w, c, 0, 1.24, 0, d), bxr(0.012, 0.32, w, c, -0.1, 0.1, 0, 0, 0, 0.9, d), bx(1.0, 0.008, w, d, -0.7, 0.006, 0)];
  for (const s of [-1, 1]) p.push(rod([0.06, 0, s * (w / 2 + 0.08)], [0.06, 2.32, s * (w / 2 + 0.08)], 0.016, 0x2a2d32), rod([-0.25, 0.02, s * (w / 2 + 0.08)], [0.06, 0.35, s * (w / 2 + 0.08)], 0.011, 0x2a2d32), rod([0.36, 0.02, s * (w / 2 + 0.08)], [0.06, 0.35, s * (w / 2 + 0.08)], 0.011, 0x2a2d32));
  return p;
}
/** 앵커 책상(앞 = -x, 길이 z): 짙은 파랑 앞판 + 흰 상판, 마이크 둘·원고·머그 */
export function newsDesk(len = 1.9): P.Part[] {
  const p: P.Part[] = [bx(0.7, 0.04, len, 0xe9ebec, 0, 0.76, 0), bx(0.04, 0.72, len - 0.06, 0x274a78, -0.28, 0.37, 0, 0x1a3354), bx(0.045, 0.05, len - 0.06, 0x8fb4d8, -0.284, 0.58, 0), bx(0.6, 0.72, 0.04, 0x3a4658, 0, 0.37, -len / 2 + 0.06), bx(0.6, 0.72, 0.04, 0x3a4658, 0, 0.37, len / 2 - 0.06)];
  for (const s of [-1, 1]) p.push(cy(0.055, 0.06, 0.02, 0x24272c, -0.1, 0.79, s * 0.42, 14), rod([-0.1, 0.8, s * 0.42], [0.0, 1.02, s * 0.42], 0.006, 0x6b7078), pp(at(sphere(0.032, 10, 8).scale(1.3, 1, 1), 0.02, 1.04, s * 0.42), 0x17191c), bxr(0.21, 0.004, 0.3, 0xf8f6ee, 0.16, 0.784, s * 0.42, s * 0.08), bxr(0.21, 0.004, 0.3, 0xf2efe4, 0.17, 0.788, s * 0.42 + 0.02, s * 0.14));
  p.push(cy(0.038, 0.034, 0.09, 0xd9776c, 0.12, 0.825, 0.05, 12));
  return p;
}
/** 헤드폰(귀걸이 둘 + 머리띠), 눕혀 둔 모양이 아니라 걸이에 걸린 모양. 원점 = 머리띠 위 */
export const headphones = (c = 0x24272c): P.Part[] => [pp(at(new THREE.TorusGeometry(0.085, 0.009, 6, 18, Math.PI).rotateY(Math.PI / 2), 0, -0.09, 0), c), pp(at(cyl(0.036, 0.036, 0.03, 14).rotateX(Math.PI / 2), 0, -0.1, -0.085), c), pp(at(cyl(0.036, 0.036, 0.03, 14).rotateX(Math.PI / 2), 0, -0.1, 0.085), c)];
/** 바닥에 감아 둔 케이블 뭉치 */
export const cableCoil = (c: number): P.Part[] => [0, 1, 2].map((k) => pp(at(new THREE.TorusGeometry(0.15 - k * 0.014, 0.011, 5, 22).rotateX(Math.PI / 2), k * 0.008, 0.012 + k * 0.02, 0), c));
/** 바닥에 늘어뜨린 전선: 두 점 사이를 물결로 잇는다(방 좌표) */
export function floorCable(x0: number, z0: number, x1: number, z1: number, c = 0x1c1e22, wave = 0.14): P.Part[] {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(6, Math.round(L / 0.14)), nx = -(z1 - z0) / L, nz = (x1 - x0) / L, P3 = (k: number): [number, number, number] => { const t = k / n, w = Math.sin(t * L * 3.4) * wave * Math.sin(t * Math.PI); return [x0 + (x1 - x0) * t + nx * w, 0.009, z0 + (z1 - z0) * t + nz * w]; };
  return Array.from({ length: n }, (_, k) => rod(P3(k), P3(k + 1), 0.008, c, 5));
}
/** 음반·테이프 꽂이장(앞 = -x, 폭 z w, 높이 1.5): 얇은 CD 줄 + 아래 테이프 상자 */
export function discShelf(w = 1.2, seed = 3): P.Part[] {
  const K = 0x2f3338, p: P.Part[] = [bx(0.02, 1.5, w, K, 0.13, 0.75, 0), bx(0.28, 1.5, 0.025, K, 0, 0.75, -w / 2 + 0.012), bx(0.28, 1.5, 0.025, K, 0, 0.75, w / 2 - 0.012), bx(0.28, 0.025, w, K, 0, 1.488, 0)], b = new BookBuf(seed);
  for (let r = 0; r < 6; r++) {
    const y = 0.04 + r * 0.242; p.push(bx(0.27, 0.018, w - 0.04, 0x3a3f46, 0, y, 0));
    b.row({ x: -0.1, y: y + 0.009, z: -w / 2 + 0.03, fx: -1, fz: 0, len: w - 0.07 - (r % 3) * 0.16 }, r < 2 ? { h: 0.2, d: 0.2, t: [0.028, 0.04], colors: [0x24272c, 0x3a3f46, 0xd8d4c8], label: 0, band: 0.8 } : { h: 0.17, d: 0.13, t: [0.009, 0.014], colors: BOOK_COLORS, gap: 0.01, label: 0, band: 0.5 });
  }
  p.push(partsOf(b));
  return p;
}

// ───────────── 실험실 ─────────────
/** 실험대 위 유리기구 한 벌(실험대 윗면 가운데 기준) */
export function labGlass(n: number): P.Part[] {
  const p: P.Part[] = [], L = [0x7fb8d8, 0xd8a0b0, 0xa8d08a, 0xe8d07a, 0xb09ad0];
  const beaker = (x: number, z: number, r: number, h: number, c: number, f: number) => p.push({ key: 'glass', g: at(cyl(r, r, h, 14), x, h / 2, z) }, cy(r * 0.94, r * 0.94, h * f, c, x, (h * f) / 2 + 0.003, z, 14), metal(at(new THREE.TorusGeometry(r, 0.002, 4, 16).rotateX(Math.PI / 2), x, h, z)));
  // 시험관대
  const x0 = -0.2, z0 = -0.1; p.push(bx(0.09, 0.012, 0.28, 0xc9a27a, x0, 0.006, z0), bx(0.09, 0.012, 0.28, 0xc9a27a, x0, 0.1, z0), bx(0.09, 0.11, 0.012, 0xa88255, x0, 0.055, z0 - 0.134), bx(0.09, 0.11, 0.012, 0xa88255, x0, 0.055, z0 + 0.134));
  for (let k = 0; k < 6; k++) { const z = z0 - 0.1 + k * 0.04; p.push({ key: 'glass', g: at(cyl(0.011, 0.011, 0.15, 8), x0, 0.085, z) }, cy(0.0095, 0.0095, 0.05 + ((k + n) % 3) * 0.016, L[(k + n) % 5]!, x0, 0.045, z, 8)); }
  beaker(0.18, -0.16, 0.045, 0.11, L[n % 5]!, 0.45); beaker(0.26, -0.06, 0.032, 0.08, L[(n + 2) % 5]!, 0.6);
  p.push({ key: 'glass', g: at(new THREE.ConeGeometry(0.055, 0.12, 14), 0.14, 0.06, 0.05) }, { key: 'glass', g: at(cyl(0.014, 0.014, 0.05, 10), 0.14, 0.14, 0.05) }, pp(at(new THREE.CylinderGeometry(0.036, 0.053, 0.045, 14), 0.14, 0.026, 0.05), L[(n + 1) % 5]!));
  p.push(bxr(0.21, 0.004, 0.29, 0xf8f6ee, -0.3, 0.003, 0.24, 0.2 + n), bxr(0.15, 0.001, 0.004, 0x7a8088, -0.3, 0.006, 0.2, 0.2 + n), bxr(0.15, 0.001, 0.004, 0x7a8088, -0.3, 0.006, 0.26, 0.2 + n), rod([-0.22, 0.008, 0.18], [-0.16, 0.008, 0.3], 0.004, 0xd9503a));
  return p;
}

// ───────────── 교실 책상 위 ─────────────
/** 필통(지퍼 천): c = 색 */
export const pencilCase = (c: number): P.Part[] => { const d = new THREE.Color(c).multiplyScalar(0.7).getHex(); return [pp(at(rbox(0.075, 0.05, 0.2, 0.02, 2), 0, 0.026, 0), c, d), bx(0.006, 0.004, 0.17, 0xd8d4c4, 0, 0.0515, 0), bx(0.012, 0.004, 0.02, 0xb8b4a8, 0.008, 0.0525, 0.075), rod([-0.06, 0.008, 0.02], [-0.075, 0.008, 0.16], 0.0045, 0x2f5fae)]; };
/** 손잡이 달린 큰 텀블러 */
export const tumbler = (c: number): P.Part[] => [cy(0.04, 0.032, 0.17, c, 0, 0.085, 0, 16, new THREE.Color(c).multiplyScalar(0.72).getHex()), cy(0.042, 0.042, 0.02, 0xf2f0ea, 0, 0.18, 0, 16), rod([0.008, 0.18, 0], [0.022, 0.27, 0.01], 0.0045, 0xf4b8c0), pp(at(new THREE.TorusGeometry(0.035, 0.007, 5, 14, Math.PI).rotateZ(-Math.PI / 2), 0.036, 0.1, 0), c)];
/** 스프링 공책 두 권 + 샤프 */
export const notebooks = (c: number, c2: number): P.Part[] => [bxr(0.18, 0.01, 0.25, c, 0, 0.005, 0, 0.12), bxr(0.17, 0.01, 0.24, c2, 0.012, 0.016, 0.01, -0.16), bxr(0.09, 0.0008, 0.05, 0xf6f3ea, 0.012, 0.0215, -0.03, -0.16), rod([0.06, 0.026, -0.05], [0.1, 0.026, 0.08], 0.004, 0x3a3f46)];
/** 의자 방석(앞 = -x, 의자 좌석 위) */
export const seatCushion = (c: number): P.Part[] => [pp(at(rbox(0.36, 0.05, 0.36, 0.024, 2), 0, 0.025, 0), c, new THREE.Color(c).multiplyScalar(0.72).getHex()), pp(at(sphere(0.012, 6, 5), 0, 0.05, 0), 0xf4ead8)];
/** 책가방(책상 위에 세워 둔 모양, 원점 = 바닥 가운데, 앞주머니 = -x) */
export function backpack(c: number): P.Part[] {
  const d = new THREE.Color(c).multiplyScalar(0.68).getHex(), l = new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.12).getHex();
  return [
    pp(at(rbox(0.15, 0.36, 0.28, 0.055, 2), 0, 0.18, 0), c, d), pp(at(rbox(0.06, 0.17, 0.22, 0.03, 2), -0.085, 0.115, 0), l, d), bx(0.004, 0.006, 0.18, 0xb8b4a8, -0.116, 0.185, 0), bx(0.006, 0.03, 0.008, 0xd8d4c4, -0.118, 0.172, 0.07),
    pp(at(new THREE.TorusGeometry(0.036, 0.008, 5, 12, Math.PI).rotateY(Math.PI / 2), 0.02, 0.355, 0), d), bx(0.006, 0.05, 0.08, 0xe9e4d6, -0.076, 0.28, 0),
    bxr(0.02, 0.3, 0.05, d, 0.085, 0.18, -0.07, 0, 0, 0.06), bxr(0.02, 0.3, 0.05, d, 0.085, 0.18, 0.07, 0, 0, 0.06), pp(at(rbox(0.07, 0.13, 0.03, 0.012), 0, 0.09, 0.15), d), cy(0.026, 0.026, 0.14, 0x9fd0dc, 0, 0.15, 0.152, 10),
    pp(at(sphere(0.02, 8, 6), -0.12, 0.13, 0.1), 0xf4d8a0), rod([-0.12, 0.15, 0.1], [-0.116, 0.185, 0.09], 0.002, 0xb8b4a8),
  ];
}
/** 책상 서랍 속 교과서 더미(책상 놓인 좌표, 뒤 = +x 앉는 쪽에서 보인다) */
export function drawerBooks(b: BookBuf, x: number, y: number, z: number, n: number): void { b.pile(x, y, z, n, BOOK_COLORS, 0.24, 0.19); }

/** 바인더 줄이 든 철제 캐비닛용 줄(kit.binderCabinet) */
export function binderRow(b: BookBuf, x: number, y: number, z: number, len: number, h = 0.36, colors: readonly number[] = BINDER_COLORS): void {
  b.row({ x, y, z, fx: -1, fz: 0, len }, { h, d: 0.27, t: [0.05, 0.078], colors, gap: 0.03, binder: true });
}
