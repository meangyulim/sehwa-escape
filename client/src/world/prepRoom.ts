// 화학준비실(1f-sci-prep, T5-97): 선생님 사진 그대로 — 키 큰 흰 약품장이 양쪽으로 늘어선 통로(docs/SPACES.md 1층).
// 두 실험실과 옆문으로 이어진다: 화학실 쪽 = 큰 둥근 창 문, 생물실 쪽 = '관계자 외 출입 제한' 종이가 붙은 흰 문(building.json link).
import * as THREE from 'three';
import { at, box, cyl, paint, rbox } from '../art/geo';
import * as P from '../art/props';
import { CEIL_CLASS } from './dims';
import { blob, face, lights, solid, sq, type Rm } from './furn';
import * as K from './lifeKit';
import { Wall } from './posters';
import { bx, labGlass, pp } from './roomKit';

const W = 0xf1f1ed, WD = 0xd9dad6, ALU = 0xb3b9bf, ALD = 0x8d949b;
const DW = 0.98, DH = 2.05, DT = 0.04;
const props = (g: THREE.BufferGeometry, c: number, d?: number): P.Part => ({ key: 'props', g: paint(g, c, d) });
const handle = (): P.Part => props(at(box(0.022, 0.2, 0.07), -DW / 2 + 0.08, 1.0, 0), 0xaab0b6);

/** 흰 문 + 큰 둥근 창(포트홀). 원점 = 문짝 가운데 바닥, 길이 x */
export function portholeDoorParts(): P.Part[] {
  const s = new THREE.Shape(); s.moveTo(-DW / 2, 0); s.lineTo(DW / 2, 0); s.lineTo(DW / 2, DH); s.lineTo(-DW / 2, DH); s.closePath();
  const h = new THREE.Path(); h.absarc(0, 1.48, 0.25, 0, Math.PI * 2, true); s.holes.push(h);
  return [
    props(new THREE.ExtrudeGeometry(s, { depth: DT, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, -DT / 2), W, WD),
    props(at(new THREE.TorusGeometry(0.262, 0.026, 8, 32), 0, 1.48, 0), ALU, ALD), handle(),
    { key: 'glass', g: at(cyl(0.25, 0.25, 0.008, 28).rotateX(Math.PI / 2), 0, 1.48, 0) },
  ];
}
/** 흰 민문 + 앞뒤 종이('관계자 외 출입 제한' — 글자는 옆 벽 안내판에도 있다) */
export function staffDoorParts(): P.Part[] {
  const p: P.Part[] = [props(at(box(DW, DH, DT), 0, DH / 2, 0), W, WD), handle()];
  for (const s of [-1, 1]) {
    p.push(props(at(box(0.3, 0.21, 0.003), 0.04, 1.52, s * (DT / 2 + 0.002)), 0xfbfaf4), props(at(box(0.3, 0.05, 0.004), 0.04, 1.6, s * (DT / 2 + 0.002)), 0xc23a30));
    for (let k = 0; k < 2; k++) p.push(props(at(box(0.2 - k * 0.06, 0.016, 0.004), 0.04, 1.535 - k * 0.04, s * (DT / 2 + 0.002)), 0x3a3631));
  }
  return p;
}

const LIQ = [0x5a3418, 0x6b4020, 0x4a2a14, 0xe9ecec, 0xdfe3e2, 0x8a5a2a];
const CAP = [0x1c1e22, 0x2f6fae, 0xc23a30, 0xf4f4f0, 0x2f8a56];
/** 키 큰 흰 약품장(앞 = −x, 폭 z = w, 높이 2.15): 아래 막힌 문 두 짝, 위 알루미늄 틀 유리문 두 짝 안에 시약병 네 단, 열쇠 꽂힌 자물쇠 */
export function chemCabinet(w: number, seed: number): P.Part[] {
  const H = 2.15, D = 0.46, F = -D / 2, y0 = 0.9;
  const p: P.Part[] = [
    bx(0.02, H - 0.02, w - 0.02, WD, D / 2 - 0.012, H / 2, 0), bx(D, H, 0.028, W, 0, H / 2, -w / 2 + 0.014, WD), bx(D, H, 0.028, W, 0, H / 2, w / 2 - 0.014, WD),
    bx(D + 0.01, 0.04, w + 0.006, W, 0, H - 0.01, 0), bx(D - 0.05, 0.08, w - 0.03, 0x5a6168, 0.01, 0.04, 0), bx(D - 0.02, 0.03, w - 0.04, W, 0, y0 - 0.02, 0),
  ];
  for (const s of [-1, 1]) {
    const c = s * w / 4, dw = w / 2 - 0.012;
    p.push(pp(at(rbox(0.02, y0 - 0.13, dw, 0.005), F - 0.002, 0.085 + (y0 - 0.13) / 2, c), W, WD), bx(0.016, 0.11, 0.014, ALD, F - 0.018, 0.68, s * 0.05));   // 아래 문·손잡이
    for (const e of [-1, 1]) p.push(bx(0.022, H - y0 - 0.06, 0.034, ALU, F, y0 + (H - y0 - 0.06) / 2, c + e * (dw / 2 - 0.017), ALD));                             // 유리문 틀
    p.push(bx(0.022, 0.04, dw, ALU, F, y0 + 0.02, c), bx(0.022, 0.04, dw, ALU, F, H - 0.08, c), { key: 'glass', g: at(box(0.006, H - y0 - 0.14, dw - 0.06), F, y0 + (H - y0 - 0.06) / 2, c) });
  }
  p.push(pp(at(cyl(0.013, 0.013, 0.02, 10).rotateZ(Math.PI / 2), F - 0.016, y0 + 0.36, 0.03), 0xc9ced3), pp(at(cyl(0.013, 0.013, 0.02, 10).rotateZ(Math.PI / 2), F - 0.016, 0.56, 0.05), 0xc9ced3));
  if (seed % 2 === 0) p.push(bx(0.03, 0.02, 0.006, 0xd9b45a, F - 0.036, y0 + 0.36, 0.03), pp(at(new THREE.TorusGeometry(0.016, 0.003, 5, 14).rotateY(Math.PI / 2), F - 0.05, y0 + 0.34, 0.03), 0xd9b45a), bx(0.003, 0.05, 0.028, 0xf0d23a, F - 0.05, y0 + 0.3, 0.03));   // 꽂아 둔 열쇠와 노란 꼬리표
  for (let t = 0; t < 4; t++) {
    const y = y0 + 0.02 + t * 0.29;
    if (t) p.push(bx(D - 0.06, 0.014, w - 0.06, WD, 0.01, y, 0));
    const n = Math.floor((w - 0.16) / 0.125);
    for (let k = 0; k < n; k++) {
      const r = (k * 7 + t * 5 + seed * 3) % 11; if (r === 4) continue;                                                                                     // 빠진 자리
      const z = -((n - 1) * 0.125) / 2 + k * 0.125, h = 0.13 + (r % 4) * 0.022, c = LIQ[(r + seed + (t > 1 ? 3 : 0)) % 6]!, x = -0.08 + (r % 3) * 0.02;
      p.push(pp(at(cyl(0.041, 0.041, h, 9), x, y + 0.008 + h / 2, z), c), pp(at(cyl(0.022, 0.022, 0.03, 7), x, y + 0.02 + h, z), CAP[(r + t) % 5]!), bx(0.002, h * 0.42, 0.058, 0xf4f1e6, x - 0.0415, y + 0.008 + h * 0.46, z));
    }
  }
  return p;
}

/** 사진의 준비실: 서·동 벽에 약품장, 끝 창 아래 유리기구 대, 옆문 두 개 앞은 비운다 */
export function buildSciPrep(rm: Rm): void {
  const put = (parts: P.Part[], x: number, z: number, ry = 0, h = 0): void => P.place(rm.b, parts, x, rm.base + h, z, ry);
  const wall = new Wall(rm), D = 0.46, L = 1.5;
  for (const [x, ry] of [[rm.x0 + D / 2 + 0.01, Math.PI], [rm.x1 - D / 2 - 0.01, 0]] as const) {
    const west = ry !== 0, front = west ? x + D / 2 : x - D / 2;
    for (let k = 0; k < 3; k++) {
      const z = rm.z0 + 0.98 + k * (L + 0.03);
      put(chemCabinet(L, k * 2 + (west ? 0 : 3)), x, z, ry); solid(rm, x, z, D + 0.02, L, 2.15); blob(rm, x, z, 0.8, L + 0.2);
      if ((k + (west ? 0 : 1)) % 2 === 0) wall.put('caution', 0.2, front + (west ? 0.016 : -0.016), 1.0 - 0.26, z - 0.36, west ? Math.PI / 2 : -Math.PI / 2);
    }
  }
  // 생물실 문 옆 안내판
  wall.put('staffonly', 0.46, rm.x0 + 0.013, 1.58, rm.z0 + 6.78, Math.PI / 2);
  // 끝 창 아래 낮은 대: 유리기구·저울·건조대
  const cx = rm.cx, cz = rm.z1 - 0.32, w = 1.9;
  put([bx(w, 0.84, 0.46, W, 0, 0.44, 0, WD), bx(w - 0.06, 0.06, 0.4, 0x5a6168, 0, 0.03, 0), bx(w + 0.04, 0.035, 0.52, 0x4a5058, 0, 0.875, 0), ...[-1, 0, 1].map((k) => bx(0.1, 0.014, 0.016, ALD, k * 0.62, 0.72, -0.24)), ...[-0.31, 0.31].map((k) => bx(0.006, 0.76, 0.004, 0xb9bcb8, k, 0.45, -0.232))], cx, cz);
  solid(rm, cx, cz, w, 0.52, 0.9); blob(rm, cx, cz, w + 0.4, 0.9);
  put(labGlass(2), cx - 0.5, cz, Math.PI / 2, 0.895); put(K.scaleBox(), cx + 0.62, cz + 0.02, face(0, -1), 0.895);
  // 빨간 바구니(사진: 실험실 바구니)와 물병, 접어 둔 발판
  put([bx(0.34, 0.16, 0.24, 0xc23a30, 0, 0.08, 0, 0x9a2c24), ...[0, 1, 2].map((k) => pp(at(cyl(0.03, 0.03, 0.2, 9), -0.09 + k * 0.09, 0.16, 0), k % 2 ? 0xf4f4f0 : 0xdfe8ee))], cx + 0.1, cz - 0.02, 0, 0.895);
  put(K.stepLadder(), rm.x1 - 0.4, rm.z1 - 0.62, Math.PI / 2);
  sq(rm, 0.9, 0.012, 0.55, rm.cx, 0, rm.z0 + 0.55, 0x4a5a52);   // 문 앞 매트
  wall.done();
  lights(rm, 1, 3, CEIL_CLASS, 1);
}
