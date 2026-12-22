// 음악실 악기·의자(T5-84): 그랜드피아노·업라이트·드럼·장구·북·징·통기타·바이올린 케이스·실로폰, 받침판 의자·보면대·스피커.
// 규칙은 kit.ts 와 같다: 원점 = 바닥 가운데(벽걸이는 벽 면), 앞 = -x.
import * as THREE from 'three';
import { box, rbox, cyl, sphere, paint, at } from '../art/geo';
import * as P from '../art/props';
import { bxr, cy, metal, pp, rod } from './roomKit';

const lac = (g: THREE.BufferGeometry, c: number, bottom?: number): P.Part => ({ key: 'lacquer', g: paint(g, c, bottom) });
const BLACK = 0x2a2d35, BLACK_D = 0x14161a, BRASS = 0xd8b45a, IVORY = 0xf7f3e8;
type XZ = readonly [number, number];
/** 위에서 본 윤곽(x, z)을 높이 h 로 세운다. 아래 = y0 */
function slab(pts: readonly XZ[], y0: number, h: number, bevel = 0): THREE.BufferGeometry {
  const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 10 }).rotateX(-Math.PI / 2).translate(0, y0, 0);
}
export const lathe = (pts: readonly XZ[], seg = 24): THREE.BufferGeometry => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

// ───────────── 피아노 ─────────────
/** 옆판이 휘어 들어간 그랜드피아노 윤곽(건반 뒤쪽). 건반 = −x, 저음(뚜껑 경첩) 쪽 = −z */
const RIM: readonly XZ[] = (() => {
  const c = new THREE.CatmullRomCurve3([[-0.32, 0.755], [-0.02, 0.74], [0.24, 0.6], [0.42, 0.36], [0.56, 0.12], [0.76, -0.06], [0.93, -0.22], [0.99, -0.42], [0.93, -0.62], [0.74, -0.735]].map(([x, z]) => new THREE.Vector3(x!, 0, z!)));
  return [[-0.6, -0.755], [-0.6, 0.755], ...c.getPoints(30).map((p) => [p.x, p.z] as const), [0.5, -0.755]];
})();
const inset = (k: number, kz: number, cx = 0.02): XZ[] => RIM.map(([x, z]) => [cx + (x - cx) * k, z * kz] as const);

/** 그랜드피아노: 폭(z) 1.51, 길이(x) 1.95. 열린 뚜껑 안에 향판·금빛 철판·현이 보인다 */
export function grandPiano(): P.Part[] {
  const p: P.Part[] = [], Y0 = 0.62, top = Y0 + 0.3;
  p.push(lac(slab(RIM, Y0, 0.19, 0.004), BLACK, BLACK_D));
  const wall = new THREE.Shape(RIM.map(([x, z]) => new THREE.Vector2(x, -z)));
  wall.holes.push(new THREE.Path(inset(0.945, 0.935).reverse().map(([x, z]) => new THREE.Vector2(x, -z))));
  p.push(lac(new THREE.ExtrudeGeometry(wall, { depth: 0.112, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, top - 0.112, 0), BLACK, 0x1d2026));   // 테두리
  p.push(pp(slab(inset(0.945, 0.935), top - 0.108, 0.01), 0xb9854c), pp(slab(inset(0.86, 0.83, 0.06), top - 0.096, 0.012), 0xc79a3e, 0xa67c2c));               // 향판 · 금빛 철판
  for (let k = 0; k < 4; k++) p.push(rod([-0.42, top - 0.074, -0.52 + k * 0.29], [0.7 - k * 0.24, top - 0.074, -0.56 + k * 0.24], 0.011, 0xb98a32));             // 철판 살
  for (let k = 0; k < 22; k++) { const f = k / 21, L = 1.14 - f * 0.74; p.push(metal(at(box(L, 0.0022, 0.0028), -0.36 + L / 2, top - 0.06, -0.58 + f * 1.14, 0.05 - f * 0.02))); }   // 현
  p.push(pp(at(box(0.06, 0.03, 1.3), -0.45, top - 0.07, 0), 0x7c1f24), pp(at(box(0.02, 0.012, 1.3), -0.39, top - 0.052, 0), 0xf1ece0));                           // 댐퍼 펠트
  for (let k = 0; k < 26; k++) p.push(metal(at(cyl(0.004, 0.004, 0.02, 6), -0.52, top - 0.07, -0.62 + k * 0.05)));                                                 // 조율 핀
  // 건반부: 양 끝 볼 · 받침 · 흰건반 36 · 검은건반 · 열린 덮개
  p.push(lac(at(rbox(0.38, 0.09, 1.51, 0.012), -0.77, Y0 + 0.045, 0), BLACK, BLACK_D), lac(at(rbox(0.03, 0.05, 1.3, 0.006), -0.945, Y0 + 0.1, 0), BLACK));
  for (const s of [-1, 1]) p.push(lac(at(rbox(0.37, 0.21, 0.1, 0.02), -0.77, Y0 + 0.185, s * 0.705), BLACK, BLACK_D));
  const NW = 36, kw = 1.3 / NW;
  for (let k = 0; k < NW; k++) {
    p.push(pp(at(rbox(0.15, 0.022, kw - 0.0024, 0.003), -0.85, Y0 + 0.118, -0.65 + kw * (k + 0.5)), IVORY, 0xd9d2c0));
    if (k < NW - 1 && ![2, 6].includes(k % 7)) p.push(pp(at(rbox(0.095, 0.02, kw * 0.52, 0.004), -0.822, Y0 + 0.139, -0.65 + kw * (k + 1)), 0x17181c));
  }
  p.push(pp(at(box(0.008, 0.006, 1.3), -0.772, Y0 + 0.132, 0), 0x8c2a30));
  p.push(lac(at(rbox(0.02, 0.17, 1.3, 0.006), -0.735, Y0 + 0.2, 0, 0, 0, -0.16), 0x32363f, BLACK_D), pp(at(box(0.002, 0.012, 0.2), -0.76, Y0 + 0.215, 0, 0, 0, -0.16), BRASS));
  p.push(lac(at(rbox(0.16, 0.02, 1.4, 0.006), -0.66, top, 0), BLACK));
  // 보면판 + 펼친 악보
  p.push(lac(at(rbox(0.014, 0.25, 0.72, 0.006), -0.52, top + 0.13, 0, 0, 0, -0.24), BLACK), lac(at(rbox(0.05, 0.014, 0.74, 0.004), -0.565, top + 0.018, 0), BLACK));
  for (const s of [-1, 1]) {
    p.push(pp(at(box(0.004, 0.23, 0.17), -0.541, top + 0.145, s * 0.087, 0, 0, -0.24), 0xfbf8ee, 0xe6e0d0));
    for (let r = 0; r < 5; r++) { const dy = 0.075 - r * 0.036; p.push(pp(at(box(0.002, 0.004, 0.14), -0.5444 + dy * 0.245, top + 0.145 + dy, s * 0.087, 0, 0, -0.24), 0x6a6258)); }
  }
  // 뚜껑: 저음 쪽 긴 변 경첩에서 들린다. 앞 덮개는 뒤로 접혀 위에 얹힌다
  const A = -0.66, tilt = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.translate(0, -(top + 0.012), 0.765).rotateX(A).translate(0, top + 0.014, -0.765);
  p.push(lac(tilt(slab(inset(1.015, 1.02), top + 0.012, 0.022, 0.003)), 0x343944, 0x1c1f25), lac(tilt(at(rbox(0.36, 0.018, 1.5, 0.006), -0.4, top + 0.047, 0)), 0x3b404b, 0x20242a));
  for (const [z, len, w, x] of [[-0.42, 0.92, 0.075, 0.28], [-0.1, 0.56, 0.035, 0.12], [0.3, 0.36, 0.02, 0.0]] as const) p.push({ key: 'moonGlow', g: tilt(at(box(len, 0.002, w), x, top + 0.0385, z)) });   // 뚜껑 위 긴 빛(한 가지)
  p.push(rod([0.0, top - 0.02, 0.66], [0.02, top + 0.88, 0.42], 0.011, BLACK), pp(at(cyl(0.018, 0.018, 0.02, 10), 0.0, top - 0.01, 0.66), BRASS));
  // 다리 셋(각진 다리 + 놋쇠 바퀴) · 페달
  for (const [x, z] of [[-0.68, -0.62], [-0.68, 0.62], [0.66, -0.42]] as const) p.push(
    lac(at(new THREE.CylinderGeometry(0.075, 0.042, 0.5, 4, 1).rotateY(Math.PI / 4), x, 0.36, z), BLACK, BLACK_D), lac(at(rbox(0.15, 0.05, 0.15, 0.01), x, 0.6, z), BLACK),
    metal(at(cyl(0.02, 0.02, 0.05, 8), x, 0.085, z)), pp(at(new THREE.CylinderGeometry(0.045, 0.045, 0.024, 16).rotateX(Math.PI / 2), x, 0.045, z), BRASS, 0x8a6a2a));
  for (const s of [-0.09, 0.09]) p.push(lac(at(cyl(0.013, 0.016, 0.46, 10), -0.42, 0.39, s), BLACK));
  p.push(lac(at(rbox(0.1, 0.06, 0.32, 0.015), -0.43, 0.14, 0), BLACK, BLACK_D), rod([-0.36, 0.16, 0], [-0.1, 0.6, 0], 0.007, 0x9a7a38));
  for (const s of [-1, 0, 1]) p.push(pp(at(rbox(0.15, 0.014, 0.036, 0.006), -0.54, 0.1, s * 0.075, 0, 0, -0.08), BRASS, 0x9a7a38));
  return p;
}
/** 피아노 의자: 단추 누빔 가죽 + 높이 조절 손잡이 */
export function pianoBench(w = 0.76): P.Part[] {
  const p: P.Part[] = [lac(at(rbox(0.34, 0.06, w, 0.012), 0, 0.41, 0), BLACK, BLACK_D), pp(at(rbox(0.35, 0.07, w + 0.01, 0.028, 2), 0, 0.465, 0), 0x3b3a40, 0x232227)];
  for (const x of [-0.08, 0.08]) for (let k = 0; k < 4; k++) p.push(pp(at(sphere(0.009, 8, 6), x, 0.5, -w * 0.36 + k * w * 0.24), 0x1b1a1e));
  for (const x of [-0.13, 0.13]) for (const s of [-1, 1]) p.push(lac(at(rbox(0.045, 0.38, 0.045, 0.006), x, 0.19, s * (w / 2 - 0.05)), BLACK, BLACK_D));
  for (const s of [-1, 1]) p.push(pp(at(new THREE.CylinderGeometry(0.028, 0.028, 0.03, 14).rotateX(Math.PI / 2), 0, 0.41, s * (w / 2 + 0.018)), 0x1b1a1e));
  return p;
}
/** 업라이트 피아노(등 = +x, 폭 1.5): 나무결 몸통, 건반 뚜껑 닫힘, 위에 덮개 천·메트로놈·악보집 */
export function uprightPiano(): P.Part[] {
  const W = 0x7a4a2e, D = 0x4c2b19, p: P.Part[] = [];
  p.push(lac(at(rbox(0.3, 1.18, 1.48, 0.015), 0.16, 0.61, 0), W, D), lac(at(rbox(0.4, 0.045, 1.54, 0.012), 0.14, 1.215, 0), 0x8a5636));
  p.push(lac(at(rbox(0.32, 0.12, 1.48, 0.02), -0.13, 0.68, 0), W, D), lac(at(rbox(0.24, 0.05, 1.3, 0.02), -0.15, 0.765, 0), 0x8a5636));   // 건반 받침 + 닫힌 뚜껑
  for (const s of [-1, 1]) p.push(lac(at(rbox(0.3, 0.2, 0.09, 0.02), -0.12, 0.76, s * 0.7), W, D), lac(at(new THREE.CylinderGeometry(0.05, 0.035, 0.6, 10), -0.22, 0.31, s * 0.66), W, D), lac(at(rbox(0.36, 0.05, 0.1, 0.012), -0.1, 0.045, s * 0.66), D));
  p.push(pp(at(box(0.006, 0.3, 0.9), 0.006, 1.0, 0), 0x643a22), pp(at(box(0.006, 0.34, 1.1), 0.006, 0.36, 0), 0x643a22), pp(at(new THREE.CylinderGeometry(0.011, 0.011, 0.06, 10).rotateZ(Math.PI / 2), -0.27, 0.76, 0), BRASS));
  for (const s of [-1, 0, 1]) p.push(pp(at(rbox(0.13, 0.014, 0.04, 0.006), -0.05, 0.06, s * 0.09), BRASS, 0x9a7a38));
  p.push(pp(at(box(0.34, 0.006, 0.9), 0.14, 1.241, 0.1), 0xf3eee0), pp(at(box(0.004, 0.1, 0.9), -0.066, 1.194, 0.1), 0xf3eee0, 0xdcd4c0));
  p.push(pp(at(new THREE.CylinderGeometry(0.022, 0.06, 0.2, 4).rotateY(Math.PI / 4), 0.12, 1.345, -0.25), 0x8a5a34, 0x5c381e), pp(at(box(0.003, 0.13, 0.006), 0.072, 1.35, -0.25, 0, 0, -0.2), BRASS));   // 메트로놈
  for (const [k, c] of [0x2f5c8a, 0xb0463c, 0xd8c08a, 0x3f7a5a].entries()) p.push(bxr(0.22, 0.016, 0.3, c, 0.13, 1.253 + k * 0.017, 0.33, k * 0.14 - 0.2));
  return p;
}

// ───────────── 드럼 세트 ─────────────
/** 앞 = −x(베이스 드럼 앞면), 치는 사람은 +x 에 앉는다. 차지하는 자리 약 1.5 × 1.7 */
export function drumKit(): P.Part[] {
  const RED = 0xb23a34, RED_D = 0x7a2220, HEAD = 0xf2efe6, p: P.Part[] = [];
  const drum = (r: number, h: number, x: number, y: number, z: number, rx = 0, rz = 0): void => {   // 통 + 크롬 테 둘 + 가죽 + 조임쇠
    const M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)).setPosition(x, y, z), add = (q: P.Part): void => { q.g.applyMatrix4(M); p.push(q); };
    add(pp(new THREE.CylinderGeometry(r, r, h, 32), RED, RED_D));
    for (const s of [-1, 1]) { add(metal(new THREE.TorusGeometry(r + 0.004, 0.008, 6, 32).rotateX(Math.PI / 2).translate(0, s * (h / 2 - 0.004), 0))); add(pp(new THREE.CylinderGeometry(r - 0.006, r - 0.006, 0.006, 32).translate(0, s * (h / 2 + 0.002), 0), HEAD)); }
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, c = Math.cos(a), n = Math.sin(a); add(metal(new THREE.CylinderGeometry(0.005, 0.005, h * 0.86, 5).translate(c * (r + 0.012), 0, n * (r + 0.012)))); add(metal(new THREE.BoxGeometry(0.016, 0.04, 0.016).translate(c * (r + 0.008), 0, n * (r + 0.008)))); }
  };
  const stand = (x: number, z: number, h: number, spread = 0.2): void => { p.push(rod([x, 0.2, z], [x, h, z], 0.01, null)); for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + 0.5; p.push(rod([x, 0.26, z], [x + Math.cos(a) * spread, 0.012, z + Math.sin(a) * spread], 0.008, null)); } };
  const cymbal = (r: number, x: number, y: number, z: number, rz: number): void => { p.push(pp(at(lathe([[0.001, 0.004], [r * 0.6, -0.002], [r, -0.008], [r * 0.6, 0.002], [0.045, 0.008], [0.03, 0.022], [0.001, 0.028]], 32), x, y, z, 0, 0.06, rz), 0xe2bd5c, 0xb48a34), pp(at(cyl(0.012, 0.012, 0.03, 8), x, y + 0.03, z), 0x2a2d33)); };
  drum(0.29, 0.38, -0.18, 0.31, 0, 0, Math.PI / 2);   // 베이스
  p.push(pp(at(new THREE.CylinderGeometry(0.13, 0.13, 0.004, 28).rotateZ(Math.PI / 2), -0.378, 0.31, 0), 0x24262c), pp(at(new THREE.TorusGeometry(0.2, 0.005, 5, 28).rotateY(Math.PI / 2), -0.376, 0.31, 0), 0x24262c));
  for (const s of [-1, 1]) p.push(rod([-0.24, 0.18, s * 0.27], [-0.36, 0.01, s * 0.36], 0.009, null));
  drum(0.15, 0.2, -0.1, 0.8, -0.19, 0.1, 0.28); drum(0.165, 0.22, -0.1, 0.79, 0.2, -0.1, 0.28);   // 탐 둘
  p.push(rod([-0.14, 0.58, 0], [-0.12, 0.84, 0], 0.013, null), rod([-0.12, 0.76, -0.12], [-0.12, 0.76, 0.12], 0.01, null));
  drum(0.2, 0.36, 0.34, 0.42, 0.54); for (let k = 0; k < 3; k++) { const a = k * 2.1 + 0.4, c = Math.cos(a), n = Math.sin(a); p.push(rod([0.34 + c * 0.215, 0.5, 0.54 + n * 0.215], [0.34 + c * 0.23, 0.01, 0.54 + n * 0.23], 0.008, null)); }   // 플로어 탐
  drum(0.175, 0.13, 0.32, 0.6, -0.36, 0.04, -0.05); stand(0.32, -0.36, 0.54);                     // 스네어
  stand(0.2, -0.78, 0.98); cymbal(0.18, 0.2, 0.93, -0.78, 0); cymbal(0.18, 0.2, 0.955, -0.78, 0.03);   // 하이햇
  stand(-0.36, -0.62, 1.22, 0.26); cymbal(0.21, -0.34, 1.22, -0.61, 0.24); stand(-0.34, 0.72, 1.16, 0.26); cymbal(0.26, -0.32, 1.16, 0.7, 0.2);   // 크래시 · 라이드
  p.push(cy(0.17, 0.16, 0.08, 0x2a2d33, 0.82, 0.5, 0, 24, 0x17191d)); stand(0.82, 0, 0.47, 0.22);
  p.push(rod([0.2, 0.678, -0.44], [0.46, 0.684, -0.28], 0.007, 0xd8b98a), rod([0.22, 0.678, -0.28], [0.46, 0.684, -0.42], 0.007, 0xd8b98a));   // 스틱
  return p;
}

// ───────────── 국악기 · 작은 악기 ─────────────
/** 장구: 잘록한 통 + 양쪽 가죽 + 붉은 조임줄. 눕힌 축 = z */
export function janggu(): P.Part[] {
  const p: P.Part[] = [], g = (h: THREE.BufferGeometry): THREE.BufferGeometry => h.rotateX(Math.PI / 2).translate(0, 0.21, 0);
  p.push(pp(g(lathe([[0.165, -0.3], [0.14, -0.2], [0.07, -0.08], [0.052, 0], [0.07, 0.08], [0.14, 0.2], [0.165, 0.3]], 28)), 0xb0452f, 0x7a2a1e));
  for (const s of [-1, 1]) p.push(pp(g(new THREE.CylinderGeometry(0.2, 0.2, 0.012, 30).translate(0, s * 0.305, 0)), 0xf1e6cc), pp(g(new THREE.TorusGeometry(0.2, 0.008, 6, 30).rotateX(Math.PI / 2).translate(0, s * 0.305, 0)), 0x3a2a1c));
  for (let k = 0; k < 8; k++) for (const s of [-1, 1]) { const a = (k / 8) * Math.PI * 2, b = a + (s * Math.PI) / 8; p.push(rod([Math.cos(a) * 0.2, 0.21 + Math.sin(a) * 0.2, -0.305], [Math.cos(b) * 0.2, 0.21 + Math.sin(b) * 0.2, 0.305], 0.0045, 0xe0563f, 4)); }
  return p;
}
/** 북: 나무 통 + 소가죽 + 놋 못. 높이 0.33 */
export function buk(): P.Part[] {
  const p: P.Part[] = [pp(at(lathe([[0.2, -0.15], [0.225, 0], [0.2, 0.15]], 30), 0, 0.17, 0), 0x9a5a32, 0x6b3c20)];
  for (const s of [-1, 1]) p.push(cy(0.2, 0.2, 0.01, 0xeedfc0, 0, 0.17 + s * 0.152, 0, 30));
  for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; for (const s of [-1, 1]) p.push(pp(at(sphere(0.008, 6, 5), Math.cos(a) * 0.206, 0.17 + s * 0.13, Math.sin(a) * 0.206), BRASS)); }
  return p;
}
/** 징: 나무 틀에 매단 놋쇠 원반(폭 z 0.86, 높이 1.06) */
export function jing(): P.Part[] {
  const p: P.Part[] = [];
  for (const s of [-1, 1]) p.push(pp(at(rbox(0.05, 1.02, 0.05, 0.01), 0, 0.51, s * 0.36), 0x8a4a2c, 0x5e3018), pp(at(rbox(0.4, 0.05, 0.06, 0.01), 0, 0.03, s * 0.36), 0x5e3018));
  p.push(pp(at(rbox(0.06, 0.06, 0.86, 0.015), 0, 1.03, 0), 0x8a4a2c), pp(at(lathe([[0.001, 0], [0.2, -0.01], [0.215, -0.06], [0.225, -0.06], [0.225, -0.02], [0.19, 0.004], [0.09, 0.012], [0.001, 0.012]], 34).rotateZ(Math.PI / 2), -0.02, 0.68, 0), 0xdcb458, 0xa87c30));
  for (const s of [-1, 1]) p.push(rod([0.01, 0.89, s * 0.08], [0.01, 1.01, s * 0.12], 0.005, 0xc4452f));
  return p;
}
/** 통기타(벽걸이: 벽 = x 0, 앞 = −x, 목이 위). 원점 = 울림통 가운데 */
export function guitar(c: number, cd: number): P.Part[] {
  const half: XZ[] = [[0, -0.2], [0.12, -0.19], [0.19, -0.1], [0.17, 0.0], [0.115, 0.07], [0.135, 0.15], [0.12, 0.22], [0.05, 0.255], [0, 0.26]];
  const loop = [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y] as const), half[0]!].map(([x, y]) => new THREE.Vector2(x, y));
  const sh = new THREE.Shape(new THREE.SplineCurve(loop).getPoints(60));
  const body = (d: number, x: number): THREE.BufferGeometry => new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(x, 0, 0);
  const p: P.Part[] = [pp(body(0.085, -0.02), cd), pp(body(0.006, -0.105), c), pp(at(new THREE.CylinderGeometry(0.045, 0.045, 0.004, 22).rotateZ(Math.PI / 2), -0.113, 0.08, 0), 0x1c1410), pp(at(new THREE.TorusGeometry(0.05, 0.004, 5, 22).rotateY(Math.PI / 2), -0.112, 0.08, 0), 0xe8dcc0)];
  p.push(pp(at(rbox(0.028, 0.5, 0.052, 0.006), -0.112, 0.42, 0), 0x3a2418), pp(at(rbox(0.02, 0.14, 0.07, 0.008), -0.102, 0.73, 0), cd), pp(at(box(0.012, 0.018, 0.1), -0.115, -0.08, 0), 0x2a1a10));
  for (let k = 0; k < 6; k++) p.push(metal(at(box(0.0016, 0.78, 0.0016), -0.128, 0.31, -0.018 + k * 0.0072)), metal(at(new THREE.CylinderGeometry(0.006, 0.006, 0.02, 6).rotateX(Math.PI / 2), -0.1, 0.69 + (k % 3) * 0.035, k < 3 ? -0.045 : 0.045)));
  for (let k = 0; k < 7; k++) p.push(metal(at(box(0.002, 0.003, 0.05), -0.127, 0.3 + k * 0.05, 0)));
  p.push(pp(at(rbox(0.09, 0.03, 0.12, 0.01), -0.05, 0.655, 0), 0x2a2d33));   // 걸이
  return p;
}
/** 바이올린 케이스(세움, 높이 0.62) */
export const violinCase = (c: number): P.Part[] => [
  pp(at(new THREE.CapsuleGeometry(0.1, 0.42, 4, 12).scale(1.25, 1, 0.62), 0, 0.31, 0), c, new THREE.Color(c).multiplyScalar(0.6).getHex()), pp(at(rbox(0.02, 0.06, 0.1, 0.008), -0.125, 0.3, 0), 0x1a1b1f),
  metal(at(box(0.008, 0.02, 0.02), -0.12, 0.44, 0)), metal(at(box(0.008, 0.02, 0.02), -0.12, 0.18, 0))];
/** 실로폰(길이 z 0.72) */
export function xylophone(): P.Part[] {
  const C = [0xd8483a, 0xe8873a, 0xeac04a, 0x5aa85a, 0x3f8fb8, 0x3a5fa8, 0x7a4fa0], p: P.Part[] = [];
  for (const s of [-1, 1]) p.push(pp(at(rbox(0.03, 0.04, 0.72, 0.006), s * 0.085, 0.025, 0, s * -0.05), 0x9a6a40));
  for (let k = 0; k < 14; k++) p.push(pp(at(rbox(0.3 - k * 0.01, 0.016, 0.04, 0.004), 0, 0.056, -0.32 + k * 0.049), C[k % 7]!));
  p.push(rod([-0.1, 0.075, -0.1], [0.16, 0.075, 0.12], 0.005, 0xd8b98a), pp(at(sphere(0.016, 10, 8), -0.1, 0.075, -0.1), 0x3a3f47));
  return p;
}
/** 탬버린(높이 0.052) */
export function tambourine(): P.Part[] {
  const p: P.Part[] = [cy(0.13, 0.13, 0.05, 0xb06a3a, 0, 0.026, 0, 28), cy(0.122, 0.122, 0.004, 0xf1e8d2, 0, 0.052, 0, 28)];
  for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; p.push(pp(at(cyl(0.017, 0.017, 0.012, 10), Math.cos(a) * 0.135, 0.026, Math.sin(a) * 0.135), 0xe6c878)); }
  return p;
}
/** 기타 앰프(앞 = −x) */
export const guitarAmp = (): P.Part[] => [
  pp(at(rbox(0.26, 0.46, 0.5, 0.02), 0, 0.25, 0), 0x2f3238, 0x1c1e22), pp(at(box(0.004, 0.3, 0.44), -0.132, 0.2, 0), 0x6a6258), pp(at(box(0.006, 0.06, 0.46), -0.132, 0.42, 0), 0xc9b48a),
  ...[0, 1, 2, 3, 4].map((k) => pp(at(new THREE.CylinderGeometry(0.012, 0.012, 0.014, 10).rotateZ(Math.PI / 2), -0.14, 0.42, -0.16 + k * 0.08), 0xe8e4da)), pp(at(rbox(0.03, 0.02, 0.16, 0.008), 0, 0.49, 0), 0x17181c)];

// ───────────── 의자 · 보면대 · 스피커 ─────────────
/** 받침판 달린 의자: 크롬 관 틀, 뒤로 살짝 누운 등판 */
export function tabletChair(): P.Part[] {
  const F = 0x9aa3ac, C = 0x4a7093, D = 0x2f4c66, p: P.Part[] = [pp(at(rbox(0.4, 0.03, 0.42, 0.014, 2), -0.02, 0.45, 0), C, D), pp(at(rbox(0.026, 0.26, 0.42, 0.012, 2), 0.2, 0.74, 0, 0, 0, -0.14), C, D)];
  for (const s of [-1, 1]) p.push(rod([-0.2, 0, s * 0.21], [-0.16, 0.44, s * 0.2], 0.011, F), rod([0.24, 0, s * 0.21], [0.17, 0.44, s * 0.2], 0.011, F), rod([0.17, 0.44, s * 0.2], [0.225, 0.86, s * 0.2], 0.011, F));
  p.push(rod([-0.19, 0.12, -0.21], [-0.19, 0.12, 0.21], 0.008, F), rod([0.22, 0.12, -0.21], [0.22, 0.12, 0.21], 0.008, F));
  p.push(rod([0.1, 0.46, 0.24], [0.02, 0.66, 0.25], 0.01, F), pp(at(rbox(0.34, 0.016, 0.24, 0.006), -0.14, 0.675, 0.17, 0.06), 0xd9b98a, 0xb18f5e));
  return p;
}
/** 보면대(판이 −x 쪽으로 눕고 악보는 −x 를 본다): 세 발 + 기둥 + 판. sheet = 악보가 펼쳐져 있음 */
export function musicStand(sheet: boolean): P.Part[] {
  const K = 0x343840, p: P.Part[] = [rod([0, 0.18, 0], [0, 1.04, 0], 0.01, K), cy(0.018, 0.018, 0.06, K, 0, 0.62, 0, 10)];
  for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; p.push(rod([0, 0.24, 0], [Math.cos(a) * 0.24, 0.01, Math.sin(a) * 0.24], 0.008, K)); }
  p.push(pp(at(rbox(0.012, 0.3, 0.48, 0.005), 0.02, 1.16, 0, 0, 0, -0.32), K), pp(at(box(0.05, 0.01, 0.48), -0.045, 1.02, 0), K));
  if (sheet) for (const s of [-1, 1]) {
    p.push(pp(at(box(0.003, 0.27, 0.195), 0.006, 1.166, s * 0.1, 0, 0, -0.32), 0xfbf8ee, 0xe4decd));
    for (let r = 0; r < 4; r++) { const dy = 0.09 - r * 0.06; p.push(pp(at(box(0.002, 0.006, 0.16), 0.0032 + dy * 0.331, 1.166 + dy, s * 0.1, 0, 0, -0.32), 0x857c70)); }
  }
  return p;
}
/** 스탠드 스피커(앞 = −x, 높이 1.85) */
export function speaker(): P.Part[] {
  const p: P.Part[] = [rod([0, 0.4, 0], [0, 1.25, 0], 0.018, 0x2c2f35)];
  for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; p.push(rod([0, 0.62, 0], [Math.cos(a) * 0.34, 0.015, Math.sin(a) * 0.34], 0.011, 0x2c2f35)); }
  p.push(pp(at(rbox(0.3, 0.6, 0.36, 0.03), 0, 1.55, 0), 0x34373e, 0x1f2126), pp(at(rbox(0.012, 0.54, 0.31, 0.005), -0.152, 1.55, 0), 0x464b54));
  for (const [y, r] of [[1.42, 0.12], [1.7, 0.06]] as const) p.push(pp(at(new THREE.TorusGeometry(r, 0.012, 6, 24).rotateY(Math.PI / 2), -0.16, y, 0), 0x25272c), pp(at(lathe([[0.001, 0.02], [r * 0.4, 0.03], [r, 0]], 24).rotateZ(Math.PI / 2), -0.158, y, 0), 0x5a606a));
  return p;
}

