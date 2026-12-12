// 월드 조립 보조 함수(기준 장면 scene.ts의 wainscot·mergeAll과 같은 방식).
import * as THREE from 'three';
import { Batch, box, rbox } from '../art/geo';
import { T } from './dims';

/** 지오메트리 여러 개를 한 형상으로(재질은 호출한 쪽이 붙인다). 비어 있으면 null */
export function mergeAll(gs: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (!gs.length) return null;
  const b = new Batch();
  for (const g of gs) b.add('x', g);
  const grp = b.build({ x: new THREE.MeshBasicMaterial() });
  return (grp.children[0] as THREE.Mesh).geometry;
}

/** 벽 하단 나무 패널(높이 h) + 위 몰딩. sides: 벽 중심선에서 어느 쪽(-1/+1)에 붙일지. gaps: 패널을 끊을 구간(벽 길이 방향 좌표) */
export function wainscot(b: Batch, axis: 'x' | 'z', start: number, end: number, fixed: number, sides: number[],
  gaps: [number, number][], FY: number, h = 1.0): void {
  const cuts: [number, number][] = [];
  let cur = start;
  for (const [g0, g1] of [...gaps].sort((a, c) => a[0] - c[0])) {
    if (g0 > cur) cuts.push([cur, Math.min(g0, end)]);
    cur = Math.max(cur, g1);
  }
  if (cur < end) cuts.push([cur, end]);
  for (const s of sides) for (const [a, c] of cuts) {
    const L = c - a;
    if (L < 0.05) continue;
    const mid = (a + c) / 2, off = fixed + s * (T / 2 + 0.012);
    const panel = axis === 'x' ? box(L, h, 0.024) : box(0.024, h, L);
    const rail = axis === 'x' ? rbox(L, 0.04, 0.05, 0.01) : rbox(0.05, 0.04, L, 0.01);
    if (axis === 'x') { panel.translate(mid, FY + h / 2, off); rail.translate(mid, FY + h + 0.01, off + s * 0.01); }
    else { panel.translate(off, FY + h / 2, mid); rail.translate(off + s * 0.01, FY + h + 0.01, mid); }
    b.add('wainscot', panel); b.add('wainscot', rail);
  }
}

/** 결정적 난수(방마다 같은 결과) */
export function rng(seed: number): () => number {
  let s = Math.abs(Math.floor(seed)) % 233280;
  return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
}

/** 글자열 → 숫자 씨앗 */
export function hashStr(s: string): number {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 233280;
  return h;
}

/** 구간 [a0,a1]과 [b0,b1]의 겹침(없으면 null) */
export function overlap(a0: number, a1: number, b0: number, b1: number): [number, number] | null {
  const l = Math.max(a0, b0), r = Math.min(a1, b1);
  return r - l > 1e-6 ? [l, r] : null;
}

/** 겹치거나 맞닿은 구간을 합친다 */
export function mergeIntervals(list: [number, number][]): [number, number][] {
  const s = [...list].sort((p, q) => p[0] - q[0]);
  const out: [number, number][] = [];
  for (const iv of s) {
    const last = out[out.length - 1];
    if (last && iv[0] <= last[1] + 1e-6) last[1] = Math.max(last[1], iv[1]);
    else out.push([iv[0], iv[1]]);
  }
  return out;
}
