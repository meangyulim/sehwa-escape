// 창밖 풍경: 기준 장면의 exterior()를 그대로 쓰고(지도 기준 북·남 풍경, T1-0g ④), 기준 장면이 덮지 못한
// 건물 동쪽 끝(x 84~150)의 운동장·주차장·가로수와 세하여중(T3-26)을 같은 색으로 이어 붙인다. 새 화풍 없음.
// 동쪽 이음도 기준 장면처럼 밤 색·낮 색을 함께 칠해 uDay로 섞는다(dayNightBasic). 드로콜 +1, 그림자 없음.
import * as THREE from 'three';
import { Batch, box, rbox, cyl, sphere, paint, at } from '../art/geo';
import { dayNightBasic } from '../art/materials';
import { exteriorSteps } from '../art/lookdev/exterior';
import { WORLD } from '@sehwa/shared/constants';

const HAZE = new THREE.Color(0xc9d3dc);
/** 낮 색: 먼 정도 k(0~1)만큼 하늘 안개색으로 (exterior.ts 와 같은 규칙) */
const hz = (c: number, k: number) => new THREE.Color(c).lerp(HAZE, k).getHex();

/** 나눠 짓는다(T5-85): 대기 화면이 멈추지 않게 구역마다 yield */
export function* worldExterior(FY: number, moonDir: THREE.Vector3, extent: number, groundHoles: { x0: number; x1: number; z0: number; z1: number }[] = []): Generator<void, THREE.Group, void> {
  const g = yield* exteriorSteps(FY, moonDir, { keepOut: { x1: extent + 0.5, z: WORLD.CORRIDOR_HALF + WORLD.SOUTH_DEPTH + 0.6 }, holes: groundHoles });
  yield;
  // 하늘 구는 건물 가운데에 둔다(기준 장면은 x=35)
  const sky = g.children[0];
  if (sky) sky.position.set(extent / 2, FY, 5);

  // 기준 장면의 붉은 벽돌 별동(x -20~-8, z 8~48)은 교실 남쪽 창에서 비스듬히 보이면 채도 높은 붉은 벽이 운동장을 가린다(H-7).
  // 월드에서는 같은 덩어리를 어두운 회청색(밤)·바랜 회갈색(낮)으로 눌러 먼 건물 실루엣으로만 읽히게 한다.
  const nightC = new THREE.Color(0x0e131c), dayC = new THREE.Color(0x8c8680);
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    const geo = m.geometry as THREE.BufferGeometry | undefined;
    if (!m.isMesh || !geo || geo.getAttribute('position')?.count < 24 || !geo.getAttribute('color')) return;
    const pos = geo.getAttribute('position'), col = geo.getAttribute('color'), colD = geo.getAttribute('colorDay');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (x < -20.1 || x > -7.9 || z < 7.9 || z > 48.1 || y < -0.1 || y > 16.1) continue;
      col.setXYZ(i, nightC.r, nightC.g, nightC.b);
      colD?.setXYZ(i, dayC.r, dayC.g, dayC.b);
    }
    col.needsUpdate = true; if (colD) colD.needsUpdate = true;
  });

  yield;
  // 본관 북쪽 별도 건물(급식실·강당, x 0~31 · z -27.5~-7.5)과 세하여중 체육관(동쪽 북측) 자리: 기준 장면의 주차장 차·가로수·가로등이
  // 건물 안에 비쳐 보이므로 치운다. 작은 물체(꼭짓점이 모두 이 구역 안)는 땅 밑으로 내리고, 가로로 긴 바닥판(도로·보도)은 그대로 둔다.
  const GYM = { x0: extent + 4, x1: extent + 42, z0: -27, z1: -7 };
  const inBox = (x: number, y: number, z: number) => y > -1 && ((x > -0.3 && x < 31.5 && z > -28 && z < -7.3) || (x > GYM.x0 - 2 && x < GYM.x1 + 2 && z > GYM.z0 - 2 && z < GYM.z1 + 1.5));
  const hide = new THREE.Matrix4().makeScale(0, 0, 0);
  // 도로 건너 바로 앞 고층 세 동(x 92~152, z -60~-70)은 3~5층 복도 창을 회색 벽처럼 꽉 채워 주차장 너머가 안 읽혔다(T3-26).
  // 월드에서는 빼서 도로 → 나무 → 뒤 단지 줄(z -88~) 아파트 실루엣 → 하늘 순으로 보이게 한다. 몸통·발코니 띠·불 켜진 창 인스턴스를 함께 숨긴다.
  const NEAR = { x0: 70, x1: 175, z0: -74, z1: -48 };
  g.traverse((o) => {
    const im = o as THREE.InstancedMesh;
    if (im.isInstancedMesh) {
      const m4 = new THREE.Matrix4(), v = new THREE.Vector3();
      let moved = false;
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, m4); v.setFromMatrixPosition(m4);
        if (inBox(v.x, 1, v.z) || (v.x > NEAR.x0 && v.x < NEAR.x1 && v.z > NEAR.z0 && v.z < NEAR.z1)) { im.setMatrixAt(i, hide); moved = true; }
      }
      if (moved) im.instanceMatrix.needsUpdate = true;
      return;
    }
    const m = o as THREE.Mesh, geo = m.geometry as THREE.BufferGeometry | undefined;
    if (!m.isMesh || !geo) return;
    const pos = geo.getAttribute('position'), idx = geo.index;
    if (!pos) return;
    const tri = idx ? idx.count / 3 : pos.count / 3, vi = (t: number, k: number) => (idx ? idx.getX(t * 3 + k) : t * 3 + k);
    const inside = new Uint8Array(pos.count);
    for (let t = 0; t < tri; t++) {
      const a = vi(t, 0), b2 = vi(t, 1), c = vi(t, 2);
      if ([a, b2, c].every((q) => inBox(pos.getX(q), pos.getY(q), pos.getZ(q)))) inside[a] = inside[b2] = inside[c] = 1;
    }
    let any = false;
    for (let i = 0; i < pos.count; i++) if (inside[i]) { pos.setY(i, -50); any = true; }
    if (any) pos.needsUpdate = true;
  });

  yield;
  let s = 29;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const b = new Batch(), bd = new Batch();
  /** 밤 색(c, bottom) + 낮 색(d, dBottom). 낮 색을 안 주면 밤 색 그대로 */
  const add = (geo: THREE.BufferGeometry, c: number, bottom?: number, d?: number, dBottom?: number) => {
    const day = geo.clone();
    b.add('x', paint(geo, c, bottom));
    bd.add('x', paint(day, d ?? c, dBottom ?? (d === undefined ? bottom : d)));
  };
  const X0 = 84, X1 = extent + 6;   // 운동장 동쪽 끝 = 세하여중 건물 앞(T3-26)

  // ---- 남쪽: 운동장 동쪽 이음(줄무늬 잔디 + 바깥 선 + 펜스) ----
  const F = { z0: 22, z1: 76 };
  const fw = X1 - X0, fcz = (F.z0 + F.z1) / 2;
  const stripes = Math.ceil(fw / 7.6);
  for (let i = 0; i < stripes; i++) add(at(new THREE.PlaneGeometry(fw / stripes, F.z1 - F.z0).rotateX(-Math.PI / 2), X0 + (i + 0.5) * (fw / stripes), 0.011, fcz), i % 2 ? 0x173322 : 0x1a3a26, undefined, i % 2 ? 0x4c8a4a : 0x55964f);
  const LINE = 0x6c7a84, LINE_D = 0xe6ece4;
  add(at(box(fw, 0.02, 0.15), (X0 + X1) / 2, 0.03, F.z0 + 2), LINE, undefined, LINE_D);
  add(at(box(fw, 0.02, 0.15), (X0 + X1) / 2, 0.03, F.z1 - 2), LINE, undefined, LINE_D);
  add(at(box(0.15, 0.02, F.z1 - F.z0 - 4), X1 - 2, 0.03, fcz), LINE, undefined, LINE_D);
  const fenceTo = (x0: number, z0: number, x1: number, z1: number, h: number) => {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 3)), ang = Math.atan2(z1 - z0, x1 - x0);
    for (let i = 0; i <= n; i++) { const t = i / n; add(at(box(0.1, h, 0.1), x0 + (x1 - x0) * t, h / 2, z0 + (z1 - z0) * t), 0x1e262c, undefined, 0x3f6a52); }
    for (let k = 0; k <= 6; k++) add(at(box(L, k % 3 === 0 ? 0.06 : 0.025, k % 3 === 0 ? 0.06 : 0.025), (x0 + x1) / 2, 0.1 + (h - 0.1) * k / 6, (z0 + z1) / 2, -ang), 0x242c33, undefined, 0x4a7058);
  };
  fenceTo(X0 - 2, F.z1 + 2, X1 + 2, F.z1 + 2, 4.5);
  fenceTo(X1 + 2, F.z0 - 1, X1 + 2, F.z1 + 2, 4.5);
  // 학교 앞 소나무 화단, 운동장 너머 나무 줄
  for (let x = 6 + 9 * 7.5; x < extent + 6; x += 7.5) {
    const z = 13 + (Math.round(x / 7.5) % 3) * 1.5;
    add(at(cyl(0.15, 0.2, 2.5, 6), x, 1.25, z), 0x120e0c, undefined, 0x5a4434);
    for (let k = 0; k < 3; k++) { const bl = sphere(1.4 - k * 0.3, 8, 6); bl.scale(1.3, 0.55, 1.3); add(at(bl, x + (k - 1) * 0.3, 2.4 + k * 0.9, z), 0x0a1612, undefined, 0x2f5a36); }
  }
  for (let x = 90; x < X1 + 40; x += 8) { const bl = sphere(5 + rnd() * 3, 8, 6); bl.scale(1.4, 0.6 + rnd() * 0.7, 1); add(at(bl, x + rnd() * 4, 2 + rnd() * 4, 96 + rnd() * 8), 0x0c1518, undefined, hz(0x46703e, 0.35)); }
  const TOWN_D = [0xd8cdb8, 0xc9bca6, 0xe0d8c8, 0xb8a890, 0xcfc6b6];
  for (let i = 0; i < 8; i++) {   // 먼 저층 주택가
    const x = 100 + i * 14 + rnd() * 5, z = 112 + rnd() * 16, w = 8 + rnd() * 8, h = 7 + rnd() * 9, d = 8 + rnd() * 4;
    const f = 0.8 + rnd() * 0.3;
    add(at(box(w, h, d), x, h / 2, z), new THREE.Color(0x141a26).multiplyScalar(f).getHex(), undefined, hz(TOWN_D[i % TOWN_D.length]!, 0.35));
    add(at(box(w + 0.6, 0.4, d + 0.6), x, h + 0.2, z), 0x10151e, undefined, hz(0x8a8070, 0.35));
  }

  yield;
  // ---- 북쪽: 주차장 동쪽 이음(주차선·차·가로수). 체육관 자리(GYM)는 비운다 ----
  const PX1 = GYM.x0 - 3;
  add(at(new THREE.PlaneGeometry(PX1 - 100, 6).rotateX(-Math.PI / 2), (100 + PX1) / 2, 0.005, -11), 0x10141b, undefined, 0x55585c);
  for (let x = 100; x <= PX1; x += 2.5) add(at(box(0.1, 0.02, 4.6), x, 0.02, -11.2), 0x4a5260, undefined, 0xd8d8d0);
  const carCols = [0x1c2028, 0x2a2f38, 0x3a3e46, 0x23262c, 0x41464f];
  const carColsD = [0x2a2e36, 0xc8ccd0, 0x8a9098, 0x3a3f48, 0xe8e8e4];
  for (let x = 102; x < PX1 - 2; x += 8 + rnd() * 6) {
    const ci = Math.floor(rnd() * carCols.length), c = carCols[ci]!;
    add(at(rbox(1.85, 0.75, 4.4, 0.25, 2), x, 0.5, -11.2), c, 0x0e1014, carColsD[ci]!, 0x2a2c30);
    add(at(rbox(1.6, 0.5, 2.3, 0.2, 2), x, 1.08, -11.0), new THREE.Color(c).multiplyScalar(0.7).getHex(), undefined, 0x3a4450);
  }
  for (let x = 100; x < X1 + 20; x += 11) {
    const z = -14.2, tx = x + rnd() * 3;
    if (tx > GYM.x0 - 2 && tx < GYM.x1 + 2) continue;
    add(at(cyl(0.14, 0.18, 2.4, 6), tx, 1.2, z), 0x120e0c, undefined, 0x5a4434);
    for (let k = 0; k < 3; k++) { const bl = sphere(1.5 - k * 0.32, 8, 6); bl.scale(1.35, 0.55, 1.35); add(at(bl, tx + (k - 1) * 0.25, 2.3 + k * 0.95, z), 0x0b1713, undefined, 0x2f5a36); }
  }

  // 도로 건너편 보도 가로수 줄(T3-26): 주차장 너머가 '회색 바닥 → 바로 아파트 벽'으로 끊기지 않게 도로와 단지 사이를 나무로 나눈다
  for (let x = 34; x < X1 + 60; x += 8.5) {
    const tx = x + rnd() * 3, z = -32.5 - rnd() * 1.2, R = 2.3 + rnd() * 1.0, H = 3.2 + rnd() * 0.8;
    add(at(cyl(0.16, 0.22, H, 6), tx, H / 2, z), 0x120e0c, undefined, 0x5a4434);
    for (let k = 0; k < 2; k++) { const bl = sphere(R - k * 0.6, 8, 6); bl.scale(1.15, 0.9, 1.1); add(at(bl, tx + (k - 0.5) * 0.4, H + R * 0.5 + k * 1.3, z), new THREE.Color(0x0b1713).lerp(new THREE.Color(0x1a2a2c), k * 0.4).getHex(), 0x08100d, hz(new THREE.Color(0x3c6c3a).lerp(new THREE.Color(0x5a8a4a), k * 0.4).getHex(), 0.12), 0x2c4a2a); }
  }

  yield;
  // ==================== 세하여중 (T3-26, SPACES 대지·외부): 본관 동쪽 끝 너머 ====================
  // 덩어리 + 층 창 띠 + 창살 + 밤에 몇 칸 불빛만. 간판 글자·로고 없음. 본관(붉은 벽돌)과 구별되게 바랜 크림색 콘크리트 + 회색 지붕 체육관.
  const LIT_W = 0x9a7440, LIT_C = 0x6a7890;                 // 당직실 전구색 / 복도 LED (exterior.ts 아파트 창과 같은 결)
  const GLASS_N = 0x0e1522, GLASS_D = 0x6e8296;
  /** 한 면의 층별 창 띠. 면은 axis 방향으로 길이 len, 바깥 법선 n(±1). 불 켜진 칸은 띠 위에 조금 앞으로 */
  const windowRows = (axis: 'x' | 'z', c0: number, len: number, face: number, n: number, floors: number, fh: number, base: number) => {
    for (let f = 0; f < floors; f++) {
      const y = base + f * fh + 1.55, wh = 1.6;
      const along = (u: number, w: number, h: number, dz: number) => axis === 'x' ? box(w, h, 0.08).translate(c0 + u, y, face + n * dz) : box(0.08, h, w).translate(face + n * dz, y, c0 + u);
      add(along(0, len - 2.4, wh, 0.04), GLASS_N, undefined, GLASS_D, hz(0x5a6c80, 0.1));
      for (let u = -len / 2 + 1.2; u <= len / 2 - 1.2 + 1e-6; u += 2.4) add(along(u, 0.14, wh, 0.09), 0x3a3832, undefined, 0xd8d0be);
      for (let u = -len / 2 + 2.4; u < len / 2 - 1.2; u += 2.4) if (rnd() < 0.07) add(along(u - 1.2, 2.1, wh - 0.25, 0.11), rnd() < 0.5 ? LIT_W : LIT_C, undefined, GLASS_D);
      add(along(0, len, 0.18, 0.06), 0x3e3b35, undefined, 0xcfc6b2);                // 층 사이 띠(창턱)
    }
  };
  // 학교 건물: 4층, 본관 동쪽 끝 너머 남북으로 길게(운동장 동쪽 변을 막는다). 교실 남쪽 창에서 왼쪽으로 서면(창 줄)이 보인다
  const SB = { x0: extent + 12, x1: extent + 28, z0: 2, z1: 56, floors: 4, fh: 3.5 };
  const sbH = SB.floors * SB.fh + 0.6, sbCx = (SB.x0 + SB.x1) / 2, sbCz = (SB.z0 + SB.z1) / 2;
  add(at(box(SB.x1 - SB.x0, sbH, SB.z1 - SB.z0), sbCx, sbH / 2, sbCz), 0x2a2d34, 0x1c1e23, 0xd9d0bd, 0xc2b8a2);
  add(at(box(SB.x1 - SB.x0 + 0.4, 0.5, SB.z1 - SB.z0 + 0.4), sbCx, sbH + 0.25, sbCz), 0x23252b, undefined, 0xc8beaa);   // 옥상 난간
  add(at(box(6, 3.2, 6), sbCx, sbH + 1.6, SB.z0 + 9), 0x25272d, undefined, 0xcfc6b2);                                       // 계단탑
  add(at(box(0.1, 0.9, SB.z1 - SB.z0), SB.x0 - 0.05, 0.45, sbCz), 0x1a1c20, undefined, 0x9a8f80);                           // 바닥 띠
  windowRows('z', sbCz, SB.z1 - SB.z0, SB.x0, -1, SB.floors, SB.fh, 0);      // 서면(운동장·본관 쪽)
  windowRows('z', sbCz, SB.z1 - SB.z0, SB.x1, 1, SB.floors, SB.fh, 0);       // 동면
  windowRows('x', sbCx, SB.x1 - SB.x0, SB.z1, 1, SB.floors, SB.fh, 0);       // 남면
  windowRows('x', sbCx, SB.x1 - SB.x0, SB.z0, -1, SB.floors, SB.fh, 0);      // 북면
  // 학교 앞(운동장과 사이) 나무 몇 그루: 덩어리가 맨땅에 놓인 느낌을 줄인다
  for (let i = 0; i < 6; i++) {
    const z = SB.z0 + 5 + i * 9 + rnd() * 3, x = SB.x0 - 2.5 - rnd() * 1.2, R = 1.8 + rnd() * 0.8;
    add(at(cyl(0.16, 0.22, 2.6, 6), x, 1.3, z), 0x120e0c, undefined, 0x5a4434);
    const bl = sphere(R, 8, 6); bl.scale(1.1, 1.05, 1.0); add(at(bl, x, 2.4 + R * 0.7, z), 0x0b1713, undefined, hz(0x3e6a38, 0.1));
  }
  // 체육관: 본관 동쪽 끝 북측(약 38×20, 회색 지붕). 벽 9m + 낮은 박공 지붕, 긴 면에 높은 창 띠
  const gw = GYM.x1 - GYM.x0, gd = GYM.z1 - GYM.z0, gcx = (GYM.x0 + GYM.x1) / 2, gcz = (GYM.z0 + GYM.z1) / 2, GH = 9;
  add(at(box(gw, GH, gd), gcx, GH / 2, gcz), 0x262a31, 0x1a1c21, 0xcac5ba, 0xb2ac9e);
  const rise = 2.2, slope = Math.atan2(rise, gd / 2), sl = Math.hypot(rise, gd / 2) + 0.6;
  for (const sz of [-1, 1]) add(at(box(gw + 0.8, 0.35, sl), gcx, GH + rise / 2, gcz + sz * gd / 4, 0, sz * slope), 0x1c2026, undefined, 0x8c9198);
  // 박공 벽: 삼각 기둥(원기둥 3면) 하나를 길이 방향으로 눕혀 지붕 밑 삼각형을 채운다
  add(new THREE.CylinderGeometry(1, 1, 1, 3).rotateX(-Math.PI / 2).rotateY(Math.PI / 2).scale(gw - 0.1, rise / 1.5, gd / Math.sqrt(3)).translate(gcx, GH + rise / 3, gcz), 0x262a31, undefined, 0xcac5ba);
  for (const [face, n] of [[GYM.z1, 1], [GYM.z0, -1]] as const) {
    add(box(gw - 3, 1.5, 0.08).translate(gcx, GH - 2.0, face + n * 0.05), GLASS_N, undefined, GLASS_D);
    for (let x = GYM.x0 + 1.5; x <= GYM.x1 - 1.5 + 1e-6; x += 3.5) add(box(0.4, GH, 0.3).translate(x, GH / 2, face + n * 0.15), 0x22252b, undefined, 0xbab4a8);   // 벽기둥
    for (let x = GYM.x0 + 3.25; x < GYM.x1 - 2; x += 3.5) if (rnd() < 0.12) add(box(3.0, 1.2, 0.08).translate(x, GH - 2.0, face + n * 0.1), LIT_C, undefined, GLASS_D);
  }
  add(box(4, 3, 0.1).translate(GYM.x0 + 7, 1.5, GYM.z1 + 0.06), 0x15171b, undefined, 0x7a7c80);   // 출입 셔터

  yield;
  const stat = b.build({ x: dayNightBasic('vc') });
  yield;
  const statDay = bd.build({ x: new THREE.MeshBasicMaterial({ vertexColors: true }) });
  {   // 같은 순서로 합쳤으므로 정점이 1:1로 맞는다: 낮 색만 떼어 colorDay로 붙인다
    const gN = (stat.children[0] as THREE.Mesh).geometry, gD = (statDay.children[0] as THREE.Mesh).geometry;
    gN.setAttribute('colorDay', gD.getAttribute('color'));
    gD.dispose();
  }
  for (const c of stat.children) { c.frustumCulled = false; c.castShadow = false; c.receiveShadow = false; }
  stat.name = 'exterior-east';
  g.add(stat);
  return g;
}
