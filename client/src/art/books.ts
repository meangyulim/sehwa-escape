// 책·바인더 줄(T5-80): 두께·높이·색이 제각각인 책을 한 형상으로 바로 쓴다. 상자를 하나씩 합치면 도서관 한 방에 수천 개라 느리다.
// 책 한 권 = 책등 + 윗면(종이색) + 양옆 = 삼각형 8개, 청구기호 딱지·제목 띠가 붙으면 +2씩.
import * as THREE from 'three';

type V3 = readonly [number, number, number];
const rgb = new Map<number, V3>(), tmp = new THREE.Color();
const lin = (hex: number): V3 => { let c = rgb.get(hex); if (!c) { tmp.setHex(hex); c = [tmp.r, tmp.g, tmp.b]; rgb.set(hex, c); } return c; };
const mul = (c: V3, k: number): V3 => [c[0] * k, c[1] * k, c[2] * k];

/** 어디에 꽂힌 줄인가: 원점(x, y, z) = 줄이 시작하는 앞 아래 모서리, (fx, fz) = 책등이 보는 쪽. 책은 책등을 볼 때 왼쪽 → 오른쪽으로 놓인다 */
export interface Row { x: number; y: number; z: number; fx: number; fz: number; len: number }
export interface RowStyle {
  /** 칸 안 높이(책은 0.62~0.97배), 책 깊이 */
  h: number; d?: number;
  /** 책 두께 최소~최대 */
  t?: readonly [number, number];
  colors: readonly number[];
  /** 빈틈이 생길 확률(책 한 권마다), 청구기호 딱지 확률, 제목 띠 확률 */
  gap?: number; label?: number; band?: number;
  /** 바인더 모양: 모두 같은 높이, 위쪽 큰 흰 이름표 + 아래 손가락 구멍 */
  binder?: boolean;
}

export const BOOK_COLORS = [0xe6dcc6, 0x6f8fb4, 0xb8604e, 0x8fa870, 0x46587c, 0xd8c49a, 0x9c6b42, 0x5f8274, 0xd9d4c8, 0x7a4a5a, 0xc99a3c, 0x3a4048, 0xa7b9c8, 0xc7808a] as const;
export const NOVEL_COLORS = [0xf0e8d6, 0xe3b8ac, 0xb5c9a4, 0xa9c2d8, 0xe8d08c, 0x7d95b0, 0xc4705c, 0xd8d2e2, 0x59646e, 0xf6f2ea] as const;
export const BINDER_COLORS = [0x2f5a9c, 0x3d7a5c, 0xb0493e, 0xd8a83a, 0x5a5f68, 0xe4e2da] as const;

export class BookBuf {
  // 늘어나는 고정 배열에 바로 쓴다(서가 여섯이면 사각형 수만 장이라 number[] push 는 느리다)
  private pos = new Float32Array(12 * 512); private nor = new Float32Array(12 * 512); private col = new Float32Array(12 * 512); private n = 0;
  private s: number;
  constructor(seed = 1) { this.s = Math.abs(seed * 7919 + 13) % 233280; }
  private r(): number { this.s = (this.s * 9301 + 49297) % 233280; return this.s / 233280; }

  private quad(c: V3, e1: V3, e2: V3, n: V3, lo: V3, hi: V3): void {
    let k = this.n * 3;
    if (k + 12 > this.pos.length) { const grow = (a: Float32Array<ArrayBuffer>) => { const b = new Float32Array(a.length * 2); b.set(a); return b; }; this.pos = grow(this.pos); this.nor = grow(this.nor); this.col = grow(this.col); }
    const { pos, nor, col } = this;
    for (let i = 0; i < 4; i++) {
      const u = i === 1 || i === 2 ? 1 : 0, v = i > 1 ? 1 : 0, q = v ? hi : lo;
      for (let a = 0; a < 3; a++, k++) { pos[k] = c[a]! + e1[a]! * u + e2[a]! * v; nor[k] = n[a]!; col[k] = q[a]!; }
    }
    this.n += 4;
  }

  /** 한 권. (x, y, z) = 앞 아래 왼쪽 모서리, lean = 윗변이 오른쪽으로 밀린 거리(기댄 책) */
  book(x: number, y: number, z: number, fx: number, fz: number, t: number, h: number, d: number, color: number, o: { label?: boolean; band?: boolean; binder?: boolean; lean?: number } = {}): void {
    const a: V3 = [fz, 0, -fx], f: V3 = [fx, 0, fz], c = lin(color), lo = mul(c, 0.5), L = o.lean ?? 0;
    const up: V3 = [a[0] * L, h, a[2] * L], w = t - 0.0015;
    const at = (u: number, v: number, q: number): V3 => [x + a[0] * u + f[0] * q, y + v, z + a[2] * u + f[2] * q];
    this.quad(at(0, 0, 0), [a[0] * w, 0, a[2] * w], up, f, lo, c);                                                        // 책등
    this.quad(at(L, h, 0), [a[0] * w, 0, a[2] * w], [-f[0] * d, 0, -f[2] * d], [0, 1, 0], o.binder ? c : lin(0xeadfc6), o.binder ? lo : lin(0xc9bda2));   // 윗면
    this.quad(at(w, 0, 0), [-f[0] * d, 0, -f[2] * d], up, a, mul(c, 0.4), mul(c, 0.85));
    this.quad(at(0, 0, -d), [f[0] * d, 0, f[2] * d], up, [-a[0], 0, -a[2]], mul(c, 0.4), mul(c, 0.85));
    const strip = (v0: number, v1: number, hex: number, inset = 0): void => {
      const k0 = L * (v0 / h), e = v1 - v0;
      this.quad(at(k0 + inset, v0, 0.0012), [a[0] * (w - 2 * inset), 0, a[2] * (w - 2 * inset)], [a[0] * L * (e / h), e, a[2] * L * (e / h)], f, mul(lin(hex), 0.92), lin(hex));
    };
    if (o.binder) { strip(h * 0.5, h * 0.9, 0xf4f1e8, t * 0.14); strip(h * 0.14, h * 0.14 + 0.024, 0x1c1f24, t * 0.3); return; }
    if (o.label) strip(0.018, 0.052, 0xf6f4ec);                                                                            // 청구기호 딱지(도서관 책은 모두 같은 높이)
    if (o.band) strip(h * 0.62, h * 0.8, tmpInk(c), Math.min(0.006, t * 0.18));
  }

  /** 한 줄을 채운다 */
  row(r: Row, st: RowStyle): this {
    const [t0, t1] = st.t ?? [0.016, 0.05], a = [r.fz, -r.fx] as const;
    let u = 0;
    while (u < r.len - t0) {
      if (st.gap && this.r() < st.gap) { u += 0.05 + this.r() * 0.14; continue; }
      const t = Math.min(st.binder ? t0 + this.r() * (t1 - t0) * 0.4 : t0 + this.r() ** 1.6 * (t1 - t0), r.len - u);
      if (t < t0 * 0.8) break;
      const h = st.h * (st.binder ? 0.92 : 0.64 + this.r() * 0.32), d = (st.d ?? 0.2) * (st.binder ? 1 : 0.78 + this.r() * 0.22);
      const c = st.colors[Math.floor(this.r() * st.colors.length)]!, back = st.binder ? 0 : this.r() * 0.02;
      const lean = !st.binder && t < 0.035 && this.r() < 0.045 && u + t + h * 0.16 < r.len ? h * 0.14 : 0;
      this.book(r.x + a[0] * u - r.fx * back, r.y, r.z + a[1] * u - r.fz * back, r.fx, r.fz, t, h * (lean ? 0.97 : 1), d, c, { label: this.r() < (st.label ?? 0), band: t > 0.022 && this.r() < (st.band ?? 0.4), binder: st.binder, lean });
      u += t + lean;
    }
    return this;
  }
  /** 눕혀 쌓은 책 n 권. (x, z) = 가운데, y = 바닥 */
  pile(x: number, y: number, z: number, n: number, colors: readonly number[], w = 0.16, d = 0.22): this {
    let h = y;
    for (let k = 0; k < n; k++) {
      const t = 0.016 + this.r() * 0.026, c = colors[Math.floor(this.r() * colors.length)]!, q = (this.r() - 0.5) * 0.5, s = Math.sin(q), o = Math.cos(q), W = w * (0.86 + this.r() * 0.2), D = d * (0.86 + this.r() * 0.2);
      const cl = lin(c), ed = lin(0xe6dcc4), P = (a: number, b: number, v: number): V3 => [x + a * o + b * s, h + v, z - a * s + b * o], ex: V3 = [o * W, 0, -s * W], ez: V3 = [s * D, 0, o * D], up: V3 = [0, t - 0.001, 0];
      this.quad(P(-W / 2, D / 2, t), ex, [-ez[0], 0, -ez[2]], [0, 1, 0], cl, cl);
      this.quad(P(-W / 2, D / 2, 0), ex, up, [s, 0, o], mul(ed, 0.7), ed);
      this.quad(P(W / 2, -D / 2, 0), [-ex[0], 0, -ex[2]], up, [-s, 0, -o], mul(ed, 0.7), ed);
      this.quad(P(W / 2, D / 2, 0), [-ez[0], 0, -ez[2]], up, [o, 0, -s], mul(ed, 0.7), ed);
      this.quad(P(-W / 2, -D / 2, 0), ez, up, [-o, 0, s], mul(cl, 0.6), cl);                                                  // 책등
      h += t;
    }
    return this;
  }
  /** 정면으로 세워 보여 주는 책(전시): 기울인 표지 한 장 */
  cover(x: number, y: number, z: number, fx: number, fz: number, w: number, h: number, color: number, tilt = 0.06): this {
    const a: V3 = [fz, 0, -fx], f: V3 = [fx, 0, fz], c = lin(color), up: V3 = [-f[0] * tilt, h, -f[2] * tilt], o = (u: number, v: number, q = 0.0015): V3 => [x + a[0] * u - f[0] * tilt * (v / h) + f[0] * q, y + v, z + a[2] * u - f[2] * tilt * (v / h) + f[2] * q];
    this.quad(o(-w / 2, 0, 0), [a[0] * w, 0, a[2] * w], up, f, mul(c, 0.85), c);
    this.quad(o(w / 2, 0, 0), [-f[0] * 0.025, 0, -f[2] * 0.025], up, a, mul(lin(0xe6dcc4), 0.7), lin(0xe6dcc4));
    this.quad(o(-w / 2, 0, -0.025), [f[0] * 0.025, 0, f[2] * 0.025], up, [-a[0], 0, -a[2]], mul(c, 0.5), mul(c, 0.7));
    const part = (u0: number, v0: number, pw: number, ph: number, hex: number): void => { const e: V3 = [-f[0] * tilt * (ph / h), ph, -f[2] * tilt * (ph / h)]; this.quad(o(u0, v0), [a[0] * pw, 0, a[2] * pw], e, f, lin(hex), lin(hex)); };
    part(-w * 0.36, h * 0.68, w * 0.72, h * 0.12, tmpInk(c)); part(-w * 0.36, h * 0.6, w * 0.4, h * 0.035, tmpInk(c)); part(-w * 0.3, h * 0.14, w * 0.6, h * 0.36, [0xf0e6c8, 0x9ab8c8, 0xe0a080, 0xa8c090][Math.floor(this.r() * 4)]!);
    return this;
  }
  geo(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), n = this.n, idx = new Uint32Array((n / 4) * 6);
    for (let b = 0, k = 0; b < n; b += 4) { idx[k++] = b; idx[k++] = b + 1; idx[k++] = b + 2; idx[k++] = b; idx[k++] = b + 2; idx[k++] = b + 3; }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor.slice(0, n * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('color', new THREE.BufferAttribute(this.col.slice(0, n * 3), 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    return g;
  }
}
/** 책등 색 위에 읽히는 제목 색: 어두우면 크림, 밝으면 먹색 */
function tmpInk(c: V3): number { return c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11 > 0.3 ? 0x4a4238 : 0xe9dcb8; }
