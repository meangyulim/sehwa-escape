// 창밖 풍경: 기준 장면의 exterior()를 그대로 쓰고(지도 기준 북·남 풍경, T1-0g ④), 기준 장면이 덮지 못한
// 건물 동쪽 끝(x 84~150)의 운동장·주차장·가로수만 같은 색으로 이어 붙인다. 새 화풍 없음.
import * as THREE from 'three';
import { PAL } from '../art/palette';
import { Batch, box, rbox, cyl, sphere, paint, at } from '../art/geo';
import { exterior } from '../art/lookdev/exterior';

export function worldExterior(FY: number, moonDir: THREE.Vector3, extent: number): THREE.Group {
  const g = exterior(FY, moonDir);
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

  // 본관 북쪽 별도 건물(급식실·강당, x 0~31 · z -27.5~-7.5)이 선 자리: 기준 장면의 주차장 차·가로수·가로등이 건물 안에 비쳐 보이므로 치운다.
  // 작은 물체(꼭짓점이 모두 이 구역 안)는 땅 밑으로 내리고, 가로로 긴 바닥판(도로·보도)은 건물 바닥 아래라 그대로 둔다.
  const inBox = (x: number, y: number, z: number) => x > -0.3 && x < 31.5 && z > -28 && z < -7.3 && y > -1;
  const hide = new THREE.Matrix4().makeScale(0, 0, 0);
  g.traverse((o) => {
    const im = o as THREE.InstancedMesh;
    if (im.isInstancedMesh) {
      const m4 = new THREE.Matrix4(), v = new THREE.Vector3();
      for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, m4); v.setFromMatrixPosition(m4); if (inBox(v.x, 1, v.z)) { im.setMatrixAt(i, hide); } }
      im.instanceMatrix.needsUpdate = true; return;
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

  let s = 29;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const b = new Batch();
  const add = (geo: THREE.BufferGeometry, c: number, bottom?: number) => b.add('x', paint(geo, c, bottom));
  const X0 = 84, X1 = extent + 30;

  // ---- 남쪽: 운동장 동쪽 이음(줄무늬 잔디 + 바깥 선 + 펜스) ----
  const F = { z0: 22, z1: 76 };
  const fw = X1 - X0, fcz = (F.z0 + F.z1) / 2;
  const stripes = Math.ceil(fw / 7.6);
  for (let i = 0; i < stripes; i++) add(at(new THREE.PlaneGeometry(fw / stripes, F.z1 - F.z0).rotateX(-Math.PI / 2), X0 + (i + 0.5) * (fw / stripes), 0.011, fcz), i % 2 ? 0x173322 : 0x1a3a26);
  const LINE = 0x6c7a84;
  add(at(box(fw, 0.02, 0.15), (X0 + X1) / 2, 0.03, F.z0 + 2), LINE);
  add(at(box(fw, 0.02, 0.15), (X0 + X1) / 2, 0.03, F.z1 - 2), LINE);
  add(at(box(0.15, 0.02, F.z1 - F.z0 - 4), X1 - 2, 0.03, fcz), LINE);
  const fenceTo = (x0: number, z0: number, x1: number, z1: number, h: number) => {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 3)), ang = Math.atan2(z1 - z0, x1 - x0);
    for (let i = 0; i <= n; i++) { const t = i / n; add(at(box(0.1, h, 0.1), x0 + (x1 - x0) * t, h / 2, z0 + (z1 - z0) * t), 0x1e262c); }
    for (let k = 0; k <= 6; k++) add(at(box(L, k % 3 === 0 ? 0.06 : 0.025, k % 3 === 0 ? 0.06 : 0.025), (x0 + x1) / 2, 0.1 + (h - 0.1) * k / 6, (z0 + z1) / 2, -ang), 0x242c33);
  };
  fenceTo(X0 - 2, F.z1 + 2, X1 + 2, F.z1 + 2, 4.5);
  fenceTo(X1 + 2, F.z0 - 1, X1 + 2, F.z1 + 2, 4.5);
  // 학교 앞 소나무 화단, 운동장 너머 나무 줄
  for (let x = 6 + 9 * 7.5; x < extent + 6; x += 7.5) {
    const z = 13 + (Math.round(x / 7.5) % 3) * 1.5;
    add(at(cyl(0.15, 0.2, 2.5, 6), x, 1.25, z), 0x120e0c);
    for (let k = 0; k < 3; k++) { const bl = sphere(1.4 - k * 0.3, 8, 6); bl.scale(1.3, 0.55, 1.3); add(at(bl, x + (k - 1) * 0.3, 2.4 + k * 0.9, z), 0x0a1612); }
  }
  for (let x = 90; x < X1 + 40; x += 8) { const bl = sphere(5 + rnd() * 3, 8, 6); bl.scale(1.4, 0.6 + rnd() * 0.7, 1); add(at(bl, x + rnd() * 4, 2 + rnd() * 4, 96 + rnd() * 8), 0x0c1518); }
  for (let i = 0; i < 8; i++) {   // 먼 저층 주택가
    const x = 100 + i * 14 + rnd() * 5, z = 112 + rnd() * 16, w = 8 + rnd() * 8, h = 7 + rnd() * 9, d = 8 + rnd() * 4;
    add(at(box(w, h, d), x, h / 2, z), new THREE.Color(0x141a26).multiplyScalar(0.8 + rnd() * 0.3).getHex());
    add(at(box(w + 0.6, 0.4, d + 0.6), x, h + 0.2, z), 0x10151e);
  }

  // ---- 북쪽: 주차장 동쪽 이음(주차선·차·가로수) ----
  add(at(new THREE.PlaneGeometry(X1 - 100, 6).rotateX(-Math.PI / 2), (100 + X1) / 2, 0.005, -11), 0x10141b);
  for (let x = 100; x <= X1; x += 2.5) add(at(box(0.1, 0.02, 4.6), x, 0.02, -11.2), 0x4a5260);
  const carCols = [0x1c2028, 0x2a2f38, 0x3a3e46, 0x23262c, 0x41464f];
  for (let x = 102; x < X1 - 4; x += 8 + rnd() * 6) {
    const c = carCols[Math.floor(rnd() * carCols.length)]!;
    add(at(rbox(1.85, 0.75, 4.4, 0.25, 2), x, 0.5, -11.2), c, 0x0e1014);
    add(at(rbox(1.6, 0.5, 2.3, 0.2, 2), x, 1.08, -11.0), new THREE.Color(c).multiplyScalar(0.7).getHex());
  }
  for (let x = 100; x < X1 + 20; x += 11) {
    const z = -14.2;
    add(at(cyl(0.14, 0.18, 2.4, 6), x + rnd() * 3, 1.2, z), 0x120e0c);
    for (let k = 0; k < 3; k++) { const bl = sphere(1.5 - k * 0.32, 8, 6); bl.scale(1.35, 0.55, 1.35); add(at(bl, x + (k - 1) * 0.25, 2.3 + k * 0.95, z), 0x0b1713); }
  }
  void PAL;

  const stat = b.build({ x: new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }) });
  for (const c of stat.children) { c.frustumCulled = false; c.castShadow = false; c.receiveShadow = false; }
  stat.name = 'exterior-east';
  g.add(stat);
  return g;
}
