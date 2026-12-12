// 창밖 풍경 (SPACES '외부', 선생님 확인 12/12). 안개 영향 없음, 조명 없이 밤 색을 미리 칠한 MeshBasic.
// - 교실 창(남쪽) 밖: 학교 인조잔디 운동장(흰 라인, 가장자리 펜스), 녹색 계단식 스탠드, 소나무, 벽돌 별동.
// - 복도 창(북쪽) 밖: 도로(가로등) 건너편 반포중학교(4~5층 크림색, 큰 유리창, 펜스)와
//   재건축 고층 아파트 단지(30층 넘는 가는 타워, 짙은 회색·검정 외벽 + 구리·청동색 가로 발코니 띠, 평평한 옥상, 높이 들쭉날쭉).
//   단지명·브랜드 로고·학교 간판 글자는 넣지 않는다.
// 드로콜: 하늘 1 + 정적 묶음 1 + 타워 몸통 1 + 발코니 띠 1 + 불 켜진 창 1 + 가로등 머리 1 + 가로등 번짐 1
import * as THREE from 'three';
import { PAL } from '../palette';
import { Batch, box, rbox, cyl, sphere, paint, at } from '../geo';

export function exterior(FY: number, moonDir: THREE.Vector3): THREE.Group {
  const g = new THREE.Group(); g.name = 'exterior';
  g.add(sky(FY, moonDir));
  let s = 11;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const b = new Batch();
  const add = (geo: THREE.BufferGeometry, c: number, bottom?: number) => b.add('x', paint(geo, c, bottom));

  // ---- 바닥 ----
  add(at(new THREE.PlaneGeometry(900, 760).rotateX(-Math.PI / 2), 35, -0.02, 40), 0x0a0f19);

  // ==================== 남쪽: 인조잔디 운동장 ====================
  const F = { x0: -8, x1: 84, z0: 22, z1: 76 };
  const fw = F.x1 - F.x0, fd = F.z1 - F.z0, fcx = (F.x0 + F.x1) / 2, fcz = (F.z0 + F.z1) / 2;
  // 잔디: 깎은 줄무늬(인조잔디 특유의 두 톤 띠)
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    add(at(new THREE.PlaneGeometry(fw / stripes, fd).rotateX(-Math.PI / 2), F.x0 + (i + 0.5) * (fw / stripes), 0.01, fcz), i % 2 ? 0x173322 : 0x1a3a26);
  }
  // 흰 라인 (달빛 아래 옅은 회청색): 바깥 선, 중앙선, 센터 서클, 페널티 박스
  const LINE = 0x6c7a84, lw = 0.15;
  const lineX = (x0: number, x1: number, z: number) => add(at(box(x1 - x0, 0.02, lw), (x0 + x1) / 2, 0.03, z), LINE);
  const lineZ = (z0: number, z1: number, x: number) => add(at(box(lw, 0.02, z1 - z0), x, 0.03, (z0 + z1) / 2), LINE);
  const m = 2;
  lineX(F.x0 + m, F.x1 - m, F.z0 + m); lineX(F.x0 + m, F.x1 - m, F.z1 - m);
  lineZ(F.z0 + m, F.z1 - m, F.x0 + m); lineZ(F.z0 + m, F.z1 - m, F.x1 - m);
  lineZ(F.z0 + m, F.z1 - m, fcx);
  const ring = new THREE.RingGeometry(9.0, 9.0 + lw, 48).rotateX(-Math.PI / 2);
  add(at(ring, fcx, 0.03, fcz), LINE);
  for (const sx of [-1, 1]) {
    const gx = sx < 0 ? F.x0 + m : F.x1 - m, px = gx - sx * 16.5;
    lineZ(fcz - 20, fcz + 20, px); lineX(Math.min(gx, px), Math.max(gx, px), fcz - 20); lineX(Math.min(gx, px), Math.max(gx, px), fcz + 20);
    // 골대 (흰 틀)
    add(at(box(0.12, 2.44, 0.12), gx, 1.22, fcz - 3.66), 0x8a96a0); add(at(box(0.12, 2.44, 0.12), gx, 1.22, fcz + 3.66), 0x8a96a0);
    add(at(box(0.12, 0.12, 7.44), gx, 2.44, fcz), 0x8a96a0);
  }
  // 가장자리 펜스: 기둥 + 가로대
  const fence = (x0: number, z0: number, x1: number, z1: number, h: number) => {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 3));
    const ang = Math.atan2(z1 - z0, x1 - x0);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      add(at(box(0.1, h, 0.1), x0 + (x1 - x0) * t, h / 2, z0 + (z1 - z0) * t), 0x1e262c);
    }
    // 철망은 판으로 막지 않고 가는 가로줄로만: 너머의 스탠드·나무가 비쳐 보여야 펜스로 읽힌다
    for (let k = 0; k <= 6; k++) add(at(box(L, k % 3 === 0 ? 0.06 : 0.025, k % 3 === 0 ? 0.06 : 0.025), (x0 + x1) / 2, 0.1 + (h - 0.1) * k / 6, (z0 + z1) / 2, -ang), 0x242c33);
  };
  fence(F.x0 - 2, F.z1 + 2, F.x1 + 2, F.z1 + 2, 4.5);
  fence(F.x0 - 2, F.z0 - 1, F.x0 - 2, F.z1 + 2, 4.5);
  fence(F.x1 + 2, F.z0 - 1, F.x1 + 2, F.z1 + 2, 4.5);
  // 녹색 계단식 스탠드 (운동장 건너편): 가운데 40m만, 위에 얇은 차양 지붕(기둥 + 기울어진 판)
  for (let i = 0; i < 4; i++) add(at(box(40, 0.5, 1.2), fcx, 0.25 + i * 0.5, F.z1 + 4 + i * 1.2), new THREE.Color(0x1c3a30).multiplyScalar(1 - i * 0.12).getHex());
  for (let i = 0; i <= 5; i++) add(at(box(0.15, 4.4, 0.15), fcx - 20 + i * 8, 2.2, F.z1 + 9.2), 0x1a2226);
  add(at(box(41, 0.08, 5.4), fcx, 4.25, F.z1 + 6.6, -0.12, 0, 0), 0x202a30);
  // 운동장 너머 층(r2: 윗변이 칼같이 잘린 납작한 띠) → 높낮이가 들쭉날쭉한 나무 실루엣 두 겹 + 먼 저층 주택가(불 켜진 창 몇 개)
  for (let i = 0; i < 34; i++) {
    const x = -50 + i * 4.6 + rnd() * 2.5, z = F.z1 + 12 + rnd() * 5, tall = rnd();
    const col = new THREE.Color(0x0b1712).lerp(new THREE.Color(0x101c24), rnd() * 0.6).getHex();
    if (tall > 0.55) {   // 키 큰 침엽수: 원뿔 두세 개
      const H = 8 + rnd() * 7;
      add(at(cyl(0.2, 0.25, H * 0.4, 5), x, H * 0.2, z), 0x0e0b0a);
      for (let k = 0; k < 3; k++) add(at(cyl(0.01, 2.4 - k * 0.6, H * 0.38, 7), x, H * (0.38 + k * 0.2), z), col);
    } else {             // 둥근 활엽수
      const R = 2.6 + rnd() * 2.2; const bl = sphere(R, 9, 7); bl.scale(1.1, 0.95 + rnd() * 0.3, 1.0);
      add(at(cyl(0.2, 0.25, 3, 5), x, 1.5, z), 0x0e0b0a);
      add(at(bl, x, 3 + R * 0.8, z), col);
    }
  }
  // 동남쪽(운동장 동쪽 너머)도 비워 두면 빈 땅이 지평선까지 납작한 띠로 보인다 → 같은 저층 주택가를 부채꼴로 이어 붙인다
  const town: [number, number][] = [];
  for (let i = 0; i < 16; i++) town.push([-70 + i * 12 + rnd() * 5, 112 + rnd() * 18]);
  for (let i = 0; i < 22; i++) { const a = -0.05 + i * 0.065, R = 150 + rnd() * 70; town.push([60 + Math.cos(a) * R, 40 + Math.sin(a) * R * 0.9]); }
  for (let i = 0; i < 10; i++) {   // 동쪽 가까운 나무 줄
    const x = 92 + rnd() * 10, z = 10 + i * 7 + rnd() * 3, R = 2.4 + rnd() * 2; const bl = sphere(R, 9, 7); bl.scale(1.1, 1.0 + rnd() * 0.4, 1.0);
    add(at(cyl(0.2, 0.25, 3, 5), x, 1.5, z), 0x0e0b0a); add(at(bl, x, 3 + R * 0.8, z), 0x0b1713);
  }
  for (const [x, z] of town) {
    const w = 8 + rnd() * 8, h = 7 + rnd() * 9, d = 8 + rnd() * 4;
    add(at(box(w, h, d), x, h / 2, z), new THREE.Color(0x141a26).multiplyScalar(0.8 + rnd() * 0.3).getHex());
    add(at(box(w + 0.6, 0.4, d + 0.6), x, h + 0.2, z), 0x10151e);
    for (let k = 0; k < 4; k++) if (rnd() < 0.45) add(at(box(1.1, 0.9, 0.1), x - w / 2 + 1 + rnd() * (w - 2), 1.6 + Math.floor(rnd() * (h / 2.8)) * 2.8, z - d / 2 - 0.05), rnd() < 0.7 ? 0x8a6a3c : 0x5c6a80);
  }
  // 소나무 (학교 앞 화단, 둥글게 다듬은)
  for (let i = 0; i < 9; i++) {
    const x = 6 + i * 7.5 + (i % 2) * 2, z = 13 + (i % 3) * 1.5;
    add(at(cyl(0.15, 0.2, 2.5, 6), x, 1.25, z), 0x120e0c);
    for (let k = 0; k < 3; k++) { const bl = sphere(1.4 - k * 0.3, 8, 6); bl.scale(1.3, 0.55, 1.3); add(at(bl, x + (k - 1) * 0.3, 2.4 + k * 0.9, z), 0x0a1612); }
  }
  // 운동장 너머: 낮은 나무 줄 (먼 남쪽은 고층 없이 어둡게)
  for (let i = 0; i < 26; i++) { const bl = sphere(5 + rnd() * 3, 8, 6); bl.scale(1.4, 0.6 + rnd() * 0.7, 1); add(at(bl, -60 + i * 8 + rnd() * 4, 2 + rnd() * 4, 96 + rnd() * 8), 0x0c1518); }
  // 건너편 붉은 벽돌 별동
  add(at(box(12, 16, 40), -14, 8, 28), new THREE.Color(PAL.brick).multiplyScalar(0.12).getHex());

  // ==================== 북쪽: 주차장 + 도로 + 반포중학교 + 아파트 ====================
  // 건물 바로 앞 주차장(PLANNING P-10): 아스팔트 + 흰 주차선 + 세워 둔 차 몇 대(어두운 실루엣) + 가장자리 둥근 소나무(가까운 층)
  add(at(new THREE.PlaneGeometry(160, 6).rotateX(-Math.PI / 2), 30, 0.005, -11), 0x10141b);
  for (let x = -40; x <= 100; x += 2.5) add(at(box(0.1, 0.02, 4.6), x, 0.02, -11.2), 0x4a5260);
  const carCols = [0x1c2028, 0x2a2f38, 0x3a3e46, 0x23262c, 0x41464f];
  for (let i = 0; i < 16; i++) {
    if (rnd() < 0.35) continue;
    const x = -38.75 + i * 2.5 * 3.2 + rnd() * 0.3, c = carCols[Math.floor(rnd() * carCols.length)]!;
    add(at(rbox(1.85, 0.75, 4.4, 0.25, 2), x, 0.5, -11.2), c, 0x0e1014);
    add(at(rbox(1.6, 0.5, 2.3, 0.2, 2), x, 1.08, -11.0), new THREE.Color(c).multiplyScalar(0.7).getHex());
  }
  for (let i = 0; i < 14; i++) {
    const x = -44 + i * 11 + rnd() * 3, z = -14.2;
    add(at(cyl(0.14, 0.18, 2.4, 6), x, 1.2, z), 0x120e0c);
    for (let k = 0; k < 3; k++) { const bl = sphere(1.5 - k * 0.32, 8, 6); bl.scale(1.35, 0.55, 1.35); add(at(bl, x + (k - 1) * 0.25, 2.3 + k * 0.95, z), 0x0b1713); }
  }

  const RZ = { s: -14, n: -30 };
  add(at(new THREE.PlaneGeometry(500, RZ.s - RZ.n).rotateX(-Math.PI / 2), 35, 0.0, (RZ.s + RZ.n) / 2), 0x0c1016);
  add(at(new THREE.PlaneGeometry(500, 4).rotateX(-Math.PI / 2), 35, 0.08, RZ.s + 2), 0x161b23);          // 보도
  add(at(new THREE.PlaneGeometry(500, 4).rotateX(-Math.PI / 2), 35, 0.08, RZ.n - 2), 0x161b23);
  for (let x = -200; x < 270; x += 9) add(at(box(4, 0.02, 0.18), x, 0.02, (RZ.s + RZ.n) / 2), 0x5a5440);   // 중앙선 점선 (바랜 노랑)
  // 가로등: 기둥 + 머리(차가운 흰빛, 호박색은 사람·안전에만 쓰므로 쓰지 않는다) + 도로 위 옅은 빛 웅덩이
  const lampHeads: THREE.Vector3[] = [];
  for (let x = -60; x <= 140; x += 25) {
    add(at(cyl(0.09, 0.12, 8, 6), x, 4, RZ.s + 0.6), 0x1a1f26);
    add(at(box(1.6, 0.1, 0.1), x, 8, RZ.s - 0.2), 0x1a1f26);
    lampHeads.push(new THREE.Vector3(x, 7.9, RZ.s - 0.9));
    add(at(new THREE.CircleGeometry(6, 16).rotateX(-Math.PI / 2), x, 0.015, RZ.s - 3), 0x1b222c, 0x1b222c);
  }
  // 반포중학교: 4~5층 낮은 크림색 건물, 층마다 큰 유리창 띠, 앞 펜스. 밤이라 크림색이 회청색으로 가라앉는다
  const MS = { x0: -46, x1: 22, z: -60, d: 16, floors: 5, fh: 3.4 };
  const msH = MS.floors * MS.fh;
  const msCx = (MS.x0 + MS.x1) / 2, msW = MS.x1 - MS.x0;
  add(at(box(msW, msH, MS.d), msCx, msH / 2, MS.z - MS.d / 2), 0x4d4a43, 0x34322e);
  add(at(box(msW + 0.4, 0.5, MS.d + 0.4), msCx, msH + 0.25, MS.z - MS.d / 2), 0x433f39);                  // 평평한 옥상 난간
  add(at(box(18, 4, 10), msCx + 12, 2, MS.z - MS.d - 5), 0x2a2c34);                                        // 뒤쪽 낮은 동(체육관 느낌)
  const litMS: THREE.Matrix4[] = [];
  for (let f = 0; f < MS.floors; f++) {
    const y = f * MS.fh + 1.0 + 1.0;
    add(at(box(msW - 2, 2.0, 0.08), msCx, y, MS.z + 0.05), 0x0e1522);                                     // 유리 띠
    for (let x = MS.x0 + 1; x <= MS.x1 - 1; x += 1.8) add(at(box(0.12, 2.0, 0.12), x, y, MS.z + 0.1), 0x4a4740);   // 창살
    for (let x = MS.x0 + 1.9; x < MS.x1 - 2.8; x += 1.8) if (rnd() < 0.07) litMS.push(new THREE.Matrix4().makeScale(1.62, 1.8, 1).setPosition(x, y, MS.z + 0.12));   // 창살 칸 안에만(r2: 끝 칸이 기둥과 어긋났다)
  }
  fence(MS.x0 - 4, MS.z + 6, MS.x1 + 4, MS.z + 6, 2.2);
  // 학교 사이 나무 몇 그루
  //   r2: 검은 구 덩어리 → 줄기 + 크기·명도가 다른 잎 덩어리 세 겹(위가 달빛에 조금 밝다)
  for (let i = 0; i < 8; i++) {
    const x = MS.x0 + i * 10 + rnd() * 3, z = MS.z + 9;
    add(at(cyl(0.16, 0.22, 3, 6), x, 1.5, z), 0x14100d);
    for (let k = 0; k < 3; k++) { const bl = sphere(2.0 - k * 0.45 + rnd() * 0.3, 9, 7); bl.scale(1.15, 0.75, 1.1); add(at(bl, x + (rnd() - 0.5) * 0.8, 3.0 + k * 1.25, z + (rnd() - 0.5) * 0.6), new THREE.Color(0x0c1814).lerp(new THREE.Color(0x1e2e34), k * 0.3).getHex(), 0x08100d); }
  }

  const stat = b.build({ x: new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }) });
  for (const c of stat.children) { c.frustumCulled = false; c.castShadow = false; c.receiveShadow = false; }
  g.add(stat);

  // ---- 재건축 고층 아파트 (도로 건너편, 중학교 뒤와 옆) ----
  interface Tw { x: number; z: number; w: number; d: number; h: number; k: number }
  const towers: Tw[] = [];
  const rows = [{ z: -88, n: 9, x0: -150, x1: 230 }, { z: -150, n: 11, x0: -190, x1: 270 }, { z: -215, n: 12, x0: -230, x1: 300 },
    { z: -96, n: 5, x0: 235, x1: 345 }, { z: -150, n: 4, x0: 280, x1: 370 }];   // 동쪽으로 이어지는 단지(복도 창 시선 방향)
  rows.forEach((r) => {
    for (let i = 0; i < r.n; i++) {
      const w = 15 + rnd() * 6, d = 15 + rnd() * 5;
      const floors = 30 + Math.floor(rnd() * 9) + (rnd() < 0.25 ? 6 : 0);          // 30~44층, 들쭉날쭉
      towers.push({ x: r.x0 + (i + 0.5 + (rnd() - 0.5) * 0.5) * ((r.x1 - r.x0) / r.n), z: r.z - rnd() * 22, w, d, h: floors * 2.9, k: 0.1 + Math.max(0, (-r.z - 88) / 127) * 0.5 + rnd() * 0.06 });
    }
  });
  // 중학교 동쪽(도로 건너 바로 앞)에 가까운 동 몇 개
  for (let i = 0; i < 3; i++) towers.push({ x: 92 + i * 30, z: -60 - rnd() * 10, w: 16 + rnd() * 4, d: 16, h: (32 + Math.floor(rnd() * 6)) * 2.9, k: 0.05 });
  const hor = new THREE.Color(0x1c2748);
  const body = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ fog: false }), towers.length);
  const M = new THREE.Matrix4(), C = new THREE.Color();
  towers.forEach((t, i) => {
    body.setMatrixAt(i, M.makeScale(t.w, t.h, t.d).setPosition(t.x, 0, t.z));
    body.setColorAt(i, C.set(rnd() < 0.5 ? 0x0d1016 : 0x12151c).lerp(hor, t.k));
  });
  // 발코니 띠: 층마다 몸통보다 조금 튀어나온 구리·청동색 가로 띠 (달빛을 받은 쪽만 살짝)
  const bandN = towers.reduce((a, t) => a + Math.floor(t.h / 2.9 / 2), 0);
  const bands = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ fog: false }), bandN);
  let bi = 0;
  for (const t of towers) {
    const col = C.set(0x3d2b1d).lerp(hor, t.k * 0.8).clone();
    for (let f = 2; f < Math.floor(t.h / 2.9); f += 2) {
      if (bi >= bandN) break;
      bands.setMatrixAt(bi, M.makeScale(t.w + 0.5, 0.32, t.d + 0.5).setPosition(t.x, f * 2.9, t.z)); bands.setColorAt(bi, col); bi++;
    }
  }
  bands.count = bi;
  // 불 켜진 창: 학교 쪽(남쪽) 면에 점점이. 전구색과 흰 LED가 섞인다. 중학교 창은 대부분 꺼져 있고 몇 칸만
  const winM: THREE.Matrix4[] = [], winC: THREE.Color[] = [];
  const warm = new THREE.Color(PAL.warm), cool = new THREE.Color(0xd8e4ff);
  for (const t of towers) {
    const fade = 1 - t.k * 0.7, cols = Math.floor((t.w - 2) / 3.0);
    for (let f = 1; f < Math.floor(t.h / 2.9) - 1; f++) for (let c = 0; c < cols; c++) {
      if (rnd() > 0.08) continue;
      winM.push(new THREE.Matrix4().makeScale(1.7, 1.2, 1).setPosition(t.x - (cols - 1) * 1.5 + c * 3.0, f * 2.9 + 1.5, t.z + t.d / 2 + 0.05));
      winC.push((rnd() < 0.7 ? warm.clone().multiplyScalar(0.5 + rnd() * 0.25) : cool.clone().multiplyScalar(0.38)).multiplyScalar(fade));
    }
  }
  for (const mm of litMS) { winM.push(mm); winC.push(rnd() < 0.4 ? warm.clone().multiplyScalar(0.28 + rnd() * 0.12) : cool.clone().multiplyScalar(0.18 + rnd() * 0.16)); }   // 당직실 전구색 + 복도 LED, 밝기 제각각
  const wins = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ fog: false }), winM.length);
  winM.forEach((mm, i) => { wins.setMatrixAt(i, mm); wins.setColorAt(i, winC[i]!); });
  // 가로등 머리
  const heads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.8, 0.16, 0.4), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xdfe8ff).multiplyScalar(1.3), fog: false }), lampHeads.length);
  lampHeads.forEach((p, i) => heads.setMatrixAt(i, M.makeTranslation(p.x, p.y, p.z)));
  // 가로등 둘레 번짐(가산, 차가운 흰빛): 머리만으로는 3층에서 안 보였다(r2)
  const hv = document.createElement('canvas'); hv.width = hv.height = 64;
  const hx = hv.getContext('2d')!; const hg = hx.createRadialGradient(32, 32, 0, 32, 32, 32);
  hg.addColorStop(0, 'rgba(255,255,255,1)'); hg.addColorStop(0.2, 'rgba(255,255,255,0.35)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
  hx.fillStyle = hg; hx.fillRect(0, 0, 64, 64);
  const halos = new THREE.InstancedMesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(hv), color: new THREE.Color(0xc8d6ff).multiplyScalar(0.55), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), lampHeads.length);
  lampHeads.forEach((p, i) => halos.setMatrixAt(i, M.makeTranslation(p.x, p.y - 0.15, p.z + 0.3)));
  for (const im of [body, bands, wins, heads, halos]) { im.computeBoundingSphere(); im.frustumCulled = false; g.add(im); }
  return g;
}

function sky(FY: number, moonDir: THREE.Vector3): THREE.Mesh {
  // 달은 구도를 위해 실제 빛 방향보다 낮게 둔다(교실 창으로 보이게)
  //   r2: 어느 시점에서도 달이 안 보였다 → 남동쪽 낮은 하늘(운동장 나무 띠 바로 위)로 돌려 시점 3의 교실 창에 들어오게. 빛 방향(남남동)과 30° 남짓 차이는 눈에 띄지 않는다
  void moonDir;
  const md = new THREE.Vector3(0.92, 0.08, 0.4).normalize();
  const m = new THREE.Mesh(new THREE.SphereGeometry(380, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uMoon: { value: md }, uTop: { value: new THREE.Color(0x070c18) }, uHor: { value: new THREE.Color(0x22335a) }, uMoonC: { value: new THREE.Color(PAL.moon) } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform vec3 uMoon, uTop, uHor, uMoonC;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
      void main(){
        float y = clamp(vD.y, -0.2, 1.0);
        vec3 c = mix(uHor, uTop, pow(smoothstep(-0.02, 0.6, y), 0.7));
        // 지평선 아래(땅 끝과 하늘 사이 틈)는 먼 땅의 어두운 안개색으로: 땅 판의 끝이 칼같은 선으로 보이지 않게
        c = mix(c, vec3(0.045, 0.06, 0.09), smoothstep(0.012, -0.03, y));
        float md = dot(normalize(vD), uMoon);
        c += uMoonC * (pow(max(md,0.0), 300.0)*0.25 + pow(max(md,0.0), 40.0)*0.12 + pow(max(md,0.0), 8.0)*0.06);
        // 달 원반(반지름 약 1.9°) + 옅은 바다 무늬: 완전한 흰 원이 아니라 '달'로 읽히게
        float disc = smoothstep(0.99935, 0.99950, md);
        vec3 q = normalize(vD) - uMoon; float mare = h(floor(q*260.0)) * 0.12 + 0.88 - 0.12*smoothstep(0.004, 0.0, length(q - vec3(0.008, 0.01, -0.006)));
        c = mix(c, vec3(1.0,0.97,0.9) * 1.25 * mare, disc);
        // 도시 불빛이 지평선 하늘을 옅게 데운다: 아파트 단지가 있는 북쪽(-z)이 더 밝다
        float north = smoothstep(0.3, -0.6, vD.z);
        c += vec3(0.11,0.075,0.07) * exp(-max(y,0.0)*12.0) * mix(0.45, 1.25, north);
        vec3 sp = floor(vD*420.0); float st = step(0.9965, h(sp)) * smoothstep(0.05, 0.4, y);
        c += vec3(0.8,0.85,1.0) * st * 0.7;
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  m.renderOrder = -10; m.frustumCulled = false;
  m.position.set(35, FY, 5);
  return m;
}
