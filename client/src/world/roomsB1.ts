// 지하층(B1) 방별 꾸밈(T3-46c, docs/ROOM_BRIEFS.md B1 표 + 선생님 답 12/13). special.ts 의 ROOM_BUILDERS 가 펼쳐서 쓴다.
// 형상은 kit.ts 부품(박스·원기둥 조합), 반복 가구는 InstancedMesh. 따뜻한 빛 금지(SPACES B1): 쓰는 빛은 차가운 흰(wcGlow·moonGlow)·초록 유도등(exitGlow)·붉은 점(ledRed)뿐.
// 문 앞 1.5m 와 문 폭은 비우고(남쪽 줄 방 = z0 쪽 벽에 문, 북쪽 줄 방 = z1 쪽 벽에 문), 가구에는 충돌 상자를 함께 둔다(앉는 자리·낮은 소품은 막지 않는다).
import * as THREE from 'three';
import { box, cyl, sphere, paint, at } from '../art/geo';
import * as P from '../art/props';
import { CEIL_CLASS } from './dims';
import { blk, sq, solid, blob, inst, face, lights, glowSpot, type Rm, type Xf } from './furn';
import { mergeAll } from './util';
import {
  anatomyModel, ballBasket, ballCart, banner, barre, bigGlobe, chestFreezer, checkoutCounter, coneTower, costumeRail, docCameraCart, examSchedule, groupTable, gymBag,
  hazardSign, hurdle, inkPainting, lockerRow, longBench, matPile, miniFridge, mirrorWall, mobileRack, paperBundle, plainDesk, recycleBin, rollMaps, ropeBoard, rolledMats,
  sack, shoePairs, shoeRack, simpleChair, speakerCart, steelShelf, studyCarrel, styroStack, trackSuit, trophyShelf, vaultBox, waterPurifier, wallTV, whiteboard,
} from './kit';

const put = (rm: Rm, parts: P.Part[], x: number, z: number, ry = 0, h0 = 0): void => P.place(rm.b, parts, x, rm.base + h0, z, ry);
const partOf = (key: string, g: THREE.BufferGeometry): P.Part => ({ key, g });
const pp = (g: THREE.BufferGeometry, c: number, bottom?: number): P.Part => partOf('props', paint(g, c, bottom));
const bxp = (w: number, h: number, d: number, c: number, x: number, y: number, z: number): P.Part => pp(at(box(w, h, d), x, y, z), c);
/** 벽에 거는 kit 부품(앞 = -x, 벽이 +x)의 방향 */
const WALL = { w: Math.PI, e: 0, n: face(0, 1), s: face(0, -1) } as const;
/** 이 방 문 x 좌표들 */
const doorXs = (rm: Rm): number[] => rm.r.doors.map((d) => d.pos.x).sort((a, b) => a - b);

// ───────────── 매점 ─────────────
// 서쪽 끝 막다른 방. 문은 동쪽 벽(복도 끝) z 0. 문 안 x 9.6~11.1 × z -1.4~1.7 은 비운다.
// 냉장고는 서쪽 벽(문 맞은편)에 둬서 문에서 보면 정면에 차가운 흰빛과 바닥의 푸른 사각형 둘이 보인다.
let productTex: THREE.CanvasTexture | null = null;
let productMat: THREE.MeshStandardMaterial | null = null;
/** 진열대 앞면 무늬: 원색 과자 상자·봉지 줄(글자 없음). 가로 2.4m 마다 반복 */
function productMaterial(): THREE.MeshStandardMaterial {
  if (productMat) return productMat;
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128;
  const g = cv.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = '#2a2d33'; g.fillRect(0, 0, 1024, 128);
  const cols = ['#e0463c', '#f2c94c', '#3fae5a', '#3a78d8', '#f08a2c', '#8a58c8', '#f4f1e8', '#e86a9a'];
  let s = 11, x = 3;
  const rnd = (): number => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  while (x < 1018) {
    const w = 34 + Math.floor(rnd() * 46), h = 64 + Math.floor(rnd() * 56), c = cols[Math.floor(rnd() * cols.length)]!;
    g.fillStyle = c; g.fillRect(x, 128 - h, w, h);
    g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(x, 128 - h, w, 6);
    g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(x, 122, w, 6);
    if (rnd() < 0.55) { g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillRect(x + 4, 128 - h * 0.62, w - 8, h * 0.2); }
    if (rnd() < 0.4) { g.fillStyle = 'rgba(0,0,0,0.26)'; g.fillRect(x + w * 0.28, 128 - h + 16, w * 0.44, 10); }
    x += w + 5;
  }
  productTex = new THREE.CanvasTexture(cv);
  productTex.colorSpace = THREE.SRGBColorSpace; productTex.wrapS = THREE.RepeatWrapping; productTex.anisotropy = 4;
  productMat = new THREE.MeshStandardMaterial({ map: productTex, roughness: 0.85, emissive: 0xffffff, emissiveMap: productTex, emissiveIntensity: 0.2 });
  return productMat;
}
let padTex: THREE.CanvasTexture | null = null;
let padMat: THREE.MeshBasicMaterial | null = null;
/** 냉장고 빛이 바닥에 그린 푸른 사각형: 냉장고 쪽(u 0)이 가장 밝고 멀어질수록 옅다 */
function spillPadMaterial(): THREE.MeshBasicMaterial {
  if (padMat) return padMat;
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
  const g = cv.getContext('2d') as CanvasRenderingContext2D;
  const im = g.createImageData(64, 64);
  for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) {
    const u = i / 63, v = Math.abs(j / 63 - 0.5) * 2;
    const a = Math.pow(1 - u, 1.4) * (1 - Math.pow(v, 4));
    const k = (j * 64 + i) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = 255; im.data[k + 3] = Math.round(255 * Math.max(0, a));
  }
  g.putImageData(im, 0, 0);
  padTex = new THREE.CanvasTexture(cv); padTex.colorSpace = THREE.SRGBColorSpace;
  padMat = new THREE.MeshBasicMaterial({ map: padTex, color: 0x6aa0d0, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  return padMat;
}

function buildStore(rm: Rm): void {
  const planes: THREE.BufferGeometry[] = [];
  /** 상품 띠 한 장(길이 z 방향 len). dir +1 = 동쪽(+x)을 본다, -1 = 서쪽을 본다 */
  const strip = (len: number, x: number, y: number, z: number, dir: 1 | -1, seed: number): void => {
    const g = new THREE.PlaneGeometry(len, 0.3), uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (len / 2.4) + seed * 0.37);
    g.rotateY(dir > 0 ? Math.PI / 2 : -Math.PI / 2); g.translate(x, rm.base + y, z);
    planes.push(g);
  };
  const TIERS = [0.18, 0.58, 0.98, 1.38];
  // 진열대 3줄(양면): 상품은 판 앞면 밖에 세운다
  const zA = 2.4, zB = 8.5, zc = (zA + zB) / 2, len = zB - zA;
  [2.9, 5.0, 7.1].forEach((x, r) => {
    sq(rm, 0.22, 1.72, len, x, 0, zc, 0x6b7078);
    sq(rm, 0.54, 0.05, len + 0.02, x, 1.72, zc, 0xc9a27a);
    sq(rm, 0.5, 1.72, 0.03, x, 0, zA - 0.015, 0xb9b4a6); sq(rm, 0.5, 1.72, 0.03, x, 0, zB + 0.015, 0xb9b4a6);
    TIERS.forEach((y, t) => {
      sq(rm, 0.5, 0.03, len, x, y, zc, 0xd9d4c8);
      for (const s of [-1, 1] as const) { sq(rm, 0.02, 0.05, len, x + s * 0.25, y + 0.03, zc, 0xeae6da); strip(len - 0.04, x + s * 0.238, y + 0.18, zc, s, r * 8 + t * 2 + (s > 0 ? 1 : 0)); }
    });
    solid(rm, x, zc, 0.55, len + 0.1, 1.75);
  });
  // 서쪽 벽 낮은 진열대(냉장고 남쪽)와 동쪽 벽(계산대 뒤) 상품 벽
  const wallShelf = (xw: number, dir: 1 | -1, ys: number[], z0: number, z1: number, seed: number): void => {
    const l = z1 - z0, zm = (z0 + z1) / 2;
    sq(rm, 0.03, ys[ys.length - 1]! + 0.4, l, xw + dir * 0.015, 0, zm, 0x6b7078);
    ys.forEach((y, t) => { sq(rm, 0.34, 0.03, l, xw + dir * 0.17, y, zm, 0xd9d4c8); sq(rm, 0.02, 0.05, l, xw + dir * 0.34, y + 0.03, zm, 0xeae6da); strip(l - 0.04, xw + dir * 0.32, y + 0.18, zm, dir, seed + t * 3); });
    solid(rm, xw + dir * 0.18, zm, 0.4, l, ys[ys.length - 1]! + 0.4);
  };
  wallShelf(rm.x0, 1, TIERS, 2.4, 8.4, 40);
  wallShelf(rm.x1, -1, [0.9, 1.3, 1.7], 2.6, 8.2, 60);
  const merged = mergeAll(planes);
  if (merged) { const m = new THREE.Mesh(merged, productMaterial()); m.name = 'store-products'; rm.ch.innerGroup.add(m); }
  // 음료 냉장고 둘(유리문, 안쪽 차가운 흰빛 — 밤에도 켜져 있다). 서쪽 벽, 문과 마주 보는 자리. 앞면이 동쪽(문 쪽)
  const fx = rm.x0 + 0.5, spill = spillPadMaterial();
  for (const z of [-0.64, 0.64]) {
    blk(rm, 0.08, 1.9, 1.2, fx - 0.31, 0, z, 0xe4e4e4, 0xc8c8c8);
    for (const e of [-1, 1]) blk(rm, 0.7, 1.9, 0.06, fx, 0, z + e * 0.57, 0xe4e4e4, 0xc8c8c8);
    blk(rm, 0.7, 0.18, 1.2, fx, 1.72, z, 0xe4e4e4, 0xc8c8c8); blk(rm, 0.7, 0.16, 1.2, fx, 0, z, 0xd4d4d4, 0xb8b8b8);
    solid(rm, fx, z, 0.7, 1.2, 1.9);
    rm.b.add('wcGlow', at(box(0.02, 1.5, 1.06), fx - 0.26, rm.base + 0.94, z));
    rm.b.add('glass', at(box(0.02, 1.56, 1.08), fx + 0.33, rm.base + 0.94, z));
    for (let t = 0; t < 4; t++) sq(rm, 0.5, 0.015, 1.06, fx + 0.02, 0.2 + t * 0.38, z, 0xc9ced4);
    for (let t = 0; t < 4; t++) for (let k = 0; k < 5; k++) rm.b.add('props', at(paint(cyl(0.035, 0.035, 0.2, 7), [0xe0463c, 0xf2c94c, 0x3fae5a, 0x3a78d8, 0xf08a2c, 0x8a58c8, 0xf4f1e8][(t + k) % 7]!), fx + 0.12, rm.base + 0.32 + t * 0.38, z - 0.4 + k * 0.2));
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.1).rotateX(-Math.PI / 2).translate(fx + 0.36 + 0.75, rm.base + 0.012, z), spill);
    pad.renderOrder = 1; rm.ch.innerGroup.add(pad);
    glowSpot(rm, fx + 0.9, 1.1, z);
  }
  // 아이스크림 냉동고 둘(북쪽 벽 아래) + 계산대(동쪽, 문에서 남쪽으로 멀리)
  for (const x of [4.3, 6.2]) { put(rm, chestFreezer(), x, rm.z0 + 0.4, face(0, 1)); solid(rm, x, rm.z0 + 0.4, 1.55, 0.75, 0.9); }
  put(rm, checkoutCounter(2.4), 9.0, 4.4); solid(rm, 9.0, 4.4, 0.8, 2.5, 1.1);
  blob(rm, 9.0, 4.4, 1.6, 3.0);
  snackRack(rm);
  lights(rm, 2, 2, CEIL_CLASS, 1);
}
/** 간식 자리(T5-75): '먹기' 손 버튼만 있고 물건이 없어 빈 벽 앞에서 먹었다 → 안쪽 벽 선반에 빵 봉지. 먹으면 그 봉지가 사라진다. 벽에 걸린 선반이라 발밑은 그대로 비어 있다 */
function snackRack(rm: Rm): void {
  const snacks = rm.ctx.floor.objects.filter((q) => q.roomId === rm.r.id && q.kind === 'snack');
  if (!snacks.length) return;
  const wall = snacks[0]!.pos.z > rm.cz ? rm.z1 : rm.z0, out = wall === rm.z1 ? -1 : 1, z = wall + out * 0.17;
  const xs = snacks.map((q) => q.pos.x), a = Math.min(...xs) - 0.4, b = Math.max(...xs) + 0.4, w = b - a, cx = (a + b) / 2;
  sq(rm, w, 0.03, 0.32, cx, 0.86, z, 0xc9a27a, 0xa88255);
  sq(rm, w, 0.06, 0.02, cx, 0.87, z + out * 0.16, 0xb58c62);                                      // 앞턱
  sq(rm, w, 0.62, 0.02, cx, 0.88, wall + out * 0.012, 0xe9dcc0, 0xcdbd9c);                          // 뒷판
  sq(rm, w, 0.03, 0.24, cx, 1.48, wall + out * 0.13, 0xc9a27a, 0xa88255);                           // 윗선반
  rm.b.add('wcGlow', at(box(w - 0.1, 0.014, 0.02), cx, rm.base + 1.47, wall + out * 0.22));          // 윗선반 밑 빛 띠
  for (const e of [a, b]) sq(rm, 0.03, 0.66, 0.24, e, 0.86, wall + out * 0.13, 0xc9a27a, 0xa88255);
  glowSpot(rm, cx, 1.4, wall + out * 0.6);
  const loaf = P.mergeColored([
    pp(at(sphere(0.1, 10, 7).scale(1.15, 0.62, 0.78), 0, 0.062, 0), 0xe0a659, 0xb9793a),
    pp(at(sphere(0.055, 8, 6).scale(1.1, 0.5, 0.9), 0, 0.105, 0), 0xeab96e, 0xd09a50),
    pp(at(box(0.25, 0.012, 0.17), 0, 0.006, 0), 0xf4efe0),
    pp(at(box(0.09, 0.05, 0.004), 0, 0.05, out * 0.081), 0xc4452f),
  ]);
  for (const q of snacks) {
    const m = new THREE.Mesh(loaf, rm.ctx.M.props);
    m.position.set(q.pos.x, rm.base + 0.89, z); m.receiveShadow = true;
    rm.ch.innerGroup.add(m);
    rm.ctx.setters.set(q.id, (s) => { m.visible = s === 'present'; });
    rm.ctx.puzzleSpots.set(`tag|${q.id}`, { x: q.pos.x, z, r: 0, at: { x: q.pos.x, h: 1.04, z } });
  }
}

// ───────────── 소나무방(옛 자습실) ─────────────
function buildPine(rm: Rm): void {
  const aisle = 1.0, pitch = 0.97, rows = [4.8, 6.1, 7.4];
  const xs = [...[0, 1, 2, 3].map((k) => rm.x0 + 1.0 + 0.485 + k * pitch), ...[0, 1, 2, 3].map((k) => rm.x0 + 1.0 + 4 * pitch + aisle + 0.485 + k * pitch)];
  const desks: Xf[] = [], chairs: Xf[] = [];
  const gone = new Set(['0-1', '2-5', '1-6']);   // 빠진 책상: 쓰다 남은 자리
  rows.forEach((z, r) => xs.forEach((x, c) => {
    if (gone.has(`${r}-${c}`)) { if (r === 1 && c === 6) chairs.push({ x: x + 0.3, y: rm.base, z: z + 0.2, ry: face(0.5, 1) }); return; }
    desks.push({ x, y: rm.base, z, ry: face(0, 1) }); solid(rm, x, z, 0.97, 0.56, 0.8);
    chairs.push({ x: x + ((r * 7 + c * 3) % 5 - 2) * 0.03, y: rm.base, z: z - 0.62 + ((r + c) % 3) * 0.08, ry: face(0, 1) + ((r + c) % 4 - 1.5) * 0.08 });
  }));
  inst(rm, studyCarrel(), desks); inst(rm, simpleChair(0x3a5a7a), chairs);
  blob(rm, rm.cx - 2.4, 6.1, 4.4, 3.4); blob(rm, rm.cx + 2.4, 6.1, 4.4, 3.4);
  // 책상 위 쓰다 남은 흔적
  put(rm, P.workbook(), xs[1]!, rows[0]! - 0.02, face(0, 1), 0.74); put(rm, P.workbook(), xs[5]!, rows[2]!, face(0, 1) + 0.3, 0.74);
  put(rm, P.bottle(), xs[2]! + 0.3, rows[1]! - 0.1, 0, 0.74);
  // 먼(남쪽) 벽: 벽시계 + 지난 시험 일정표(한 가지). 서쪽 벽: 소나무 산수 액자, 동쪽: 정수기
  // 벽 덧칠 층 안에 묻히지 않게 벽 면에서 3cm 띄운다(ROOM_BRIEFS 넘김 ①): 시계에는 짙은 회색 테 4cm 를 둘러 흰 벽과 가른다
  put(rm, examSchedule(1.9, 1.1), rm.cx - 1.0, rm.z1 - 0.03, WALL.s);
  put(rm, [...P.clock(10, 10), pp(at(cyl(0.2, 0.2, 0.03, 20), 0.015, 0, 0, 0, 0, Math.PI / 2), 0x2a2d33)], rm.cx + 1.3, rm.z1 - 0.03, Math.PI / 2, 2.2);
  put(rm, inkPainting(1.3, 0.75), rm.x0, rm.cz, WALL.w, 1.7);
  put(rm, waterPurifier(), rm.x1 - 0.22, 2.4, 0); solid(rm, rm.x1 - 0.22, 2.4, 0.4, 0.36, 1.0);
  rm.b.add('exitGlow', at(box(0.4, 0.14, 0.03), (doorXs(rm)[1] ?? rm.cx), rm.base + 2.35, rm.z0 + 0.02));
  lights(rm, 3, 2, CEIL_CLASS, 1);
}

// ───────────── 멀티룸(다목적실): 6인 모둠 책상 + 맨 앞에 아주 큰 지구본 ─────────────
function buildUlti(rm: Rm): void {
  const accents = [0xe0463c, 0x3a78d8, 0x4ac26a, 0xf2d24a];
  const chairs: Xf[] = [], islands: [number, number][] = [[rm.cx - 2.8, 4.4], [rm.cx + 2.8, 4.4], [rm.cx - 2.8, 7.0], [rm.cx + 2.8, 7.0]];
  islands.forEach(([x, z], k) => {
    put(rm, groupTable(accents[k]!), x, z, Math.PI / 2); solid(rm, x, z, 1.9, 1.1, 0.8); blob(rm, x, z, 2.6, 2.6);
    for (const dx of [-0.6, 0, 0.6]) {
      chairs.push({ x: x + dx, y: rm.base, z: z - 0.85, ry: face(0, 1) }); chairs.push({ x: x + dx, y: rm.base, z: z + 0.85, ry: face(0, -1) });
    }
    put(rm, P.workbook(), x - 0.4, z + 0.2, 0.4, 0.74);
  });
  inst(rm, simpleChair(0x4a78b8), chairs);
  // 맨 앞(남쪽 벽 가운데)의 큰 지구본
  const gz = rm.z1 - 1.15;
  put(rm, bigGlobe(0.8), rm.cx, gz); solid(rm, rm.cx, gz, 1.1, 1.1, 2.2); blob(rm, rm.cx, gz, 2.4, 2.4);
  // 벽: 서쪽 TV(대기 붉은 점), 동쪽 모둠 일정판, 북쪽 문 사이 교구 선반
  put(rm, wallTV(1.6), rm.x0, 4.6, WALL.w);
  put(rm, whiteboard(2.4, 1.0, 'plan', 0x3a8a5a), rm.x1, 5.6, WALL.e);
  const sx = rm.cx, sz = rm.z0 + 0.25;
  put(rm, steelShelf(2.8, 1.5, 3), sx, sz, WALL.n); solid(rm, sx, sz, 2.9, 0.5, 1.5);
  [0x3a78d8, 0xe0463c, 0xf2d24a, 0x4ac26a, 0xe8e6e0, 0xf08a2c].forEach((c, k) => { for (let t = 0; t < 2; t++) put(rm, [bxp(0.34, 0.2, 0.28, c, 0, 0.1, 0)], sx - 1.15 + k * 0.46, sz + 0.02, 0, 0.215 + t * 0.6); });
  lights(rm, 3, 2, CEIL_CLASS, 1);
}

// ───────────── 예능실: 신발 벗고 들어가는 거울 벽 연습실 ─────────────
function buildArt2(rm: Rm): void {
  const ds = doorXs(rm), mid = (ds[0]! + ds[1]!) / 2;
  // 먼(남쪽) 벽 전면 거울 + 발레 바 + 마루 + 신발 벗는 선
  put(rm, mirrorWall(rm.w - 0.3, 2.1), rm.cx, rm.z1, WALL.s);
  put(rm, barre(rm.w - 1.4), rm.cx, rm.z1 - 0.42, -Math.PI / 2); blob(rm, rm.cx, rm.z1 - 0.7, 7, 1.2);
  sq(rm, rm.w - 0.9, 0.012, rm.d - 3.3, rm.cx, 0, rm.z1 - (rm.d - 3.3) / 2 - 0.1, 0xb48a58, 0x9c7648);
  sq(rm, rm.w - 0.3, 0.014, 0.05, rm.cx, 0, 3.25, 0xe8e0c8);
  // 문 안쪽 신발장(문과 문 사이)과 줄 맞춘 신발 몇 켤레
  put(rm, shoeRack(2.4), mid, rm.z0, WALL.n); solid(rm, mid, rm.z0 + 0.2, 2.5, 0.4, 0.85);
  put(rm, shoePairs(4, 1), mid, rm.z0 + 0.85, Math.PI / 2);
  // 서쪽 벽 옷걸이, 동쪽 구석 음향 카트와 말아 둔 매트
  put(rm, costumeRail(4), rm.x0, 5.0, WALL.w);
  put(rm, speakerCart(), rm.x1 - 0.45, 4.6, face(-1, 0)); solid(rm, rm.x1 - 0.45, 4.6, 0.55, 0.75, 1.0);
  put(rm, rolledMats(), rm.x1 - 0.3, 7.2); solid(rm, rm.x1 - 0.3, 7.2, 0.5, 1.0, 1.1);
  rm.b.add('exitGlow', at(box(0.4, 0.14, 0.03), ds[1]!, rm.base + 2.35, rm.z0 + 0.02));
  lights(rm, 2, 2, CEIL_CLASS, 1);
}

// ───────────── 체육교과실 ─────────────
function buildPeOffice(rm: Rm): void {
  const xs = [0, 1, 2, 3].map((k) => rm.x0 + 0.95 + k * 1.25), dz = rm.z1 - 0.38;
  inst(rm, plainDesk(1.2), xs.map((x) => ({ x, y: rm.base, z: dz, ry: -Math.PI / 2 })));
  for (const x of xs) solid(rm, x, dz, 1.2, 0.65, 0.8);
  inst(rm, simpleChair(0x3a4048), xs.map((x, k) => ({ x, y: rm.base, z: rm.z1 - 1.12 + (k % 2) * 0.1, ry: face(0, 1) })));
  xs.forEach((x, k) => { put(rm, [bxp(0.24, 0.015, 0.32, k % 2 ? 0xf3f2ee : 0xe0d8c0, 0, 0.007, 0)], x, dz, 0, 0.77); });
  // 문 옆 공 바구니(한 가지) + 바닥에 굴러 나온 공
  const bkx = rm.cx - 0.75;
  put(rm, ballBasket(), bkx, 3.9); solid(rm, bkx, 3.9, 0.7, 0.7, 0.6); blob(rm, bkx, 3.9, 1.2, 1.2);
  put(rm, [pp(sphere(0.12, 8, 6), 0xd9742a)], bkx - 0.7, 4.7, 0, 0.12);
  put(rm, trophyShelf(1.6), rm.x1 - 0.22, 5.0, 0); solid(rm, rm.x1 - 0.22, 5.0, 0.46, 1.6, 1.8);
  put(rm, costumeRail(3), rm.x0, 4.6, WALL.w);
  put(rm, miniFridge(), rm.x1 - 0.5, rm.z1 - 0.4, face(0, -1)); solid(rm, rm.x1 - 0.5, rm.z1 - 0.4, 0.55, 0.55, 0.9);
  put(rm, P.clock(10, 10), rm.cx, rm.z1 - 0.06, Math.PI / 2, 2.3);
  lights(rm, 2, 1, CEIL_CLASS, 1);
}

// ───────────── 운동부실(탈의실) ─────────────
function buildSports(rm: Rm): void {
  const nS = Math.floor((rm.w - 0.2) / 0.42), nW = 12;
  put(rm, lockerRow(nS, [3, 4, 11, 17], 1), rm.cx, rm.z1 - 0.27, face(0, -1)); solid(rm, rm.cx, rm.z1 - 0.5, nS * 0.42, 0.98, 1.9);
  const wz = rm.z1 - 0.75 - (nW * 0.42) / 2;
  put(rm, lockerRow(nW, [2, 7], 2), rm.x0 + 0.27, wz, face(1, 0)); solid(rm, rm.x0 + 0.5, wz, 0.98, nW * 0.42, 1.9);
  // 가운데 긴 벤치 + 걸쳐 둔 운동복·가방(이야기)
  const bx0 = rm.cx + 0.6, bz = 5.9;
  put(rm, longBench(4.4), bx0, bz, Math.PI / 2); solid(rm, bx0, bz, 4.4, 0.4, 0.5); blob(rm, bx0, bz, 5, 1.4);
  put(rm, trackSuit(0x2f6aa8), bx0 - 0.8, bz, Math.PI / 2 + 0.0, 0.0);
  put(rm, gymBag(0xc4452f), bx0 + 0.6, bz, Math.PI / 2, 0.46); put(rm, gymBag(0x2a2e35), bx0 + 1.4, bz + 0.9, 0.5); put(rm, gymBag(0x3a78d8), bx0 - 1.6, bz - 0.85, 0.2);
  put(rm, shoePairs(3, 2), bx0 + 0.2, bz + 0.55, Math.PI / 2);
  put(rm, P.bottle(), bx0 + 1.0, bz, 0, 0.47);
  // 동쪽 벽: 전술 화이트보드(점·화살표) + 우승기
  put(rm, whiteboard(1.9, 0.95, 'erased'), rm.x1, 4.4, WALL.e);
  [0xc4302b, 0x2f6aa8, 0xe3b94a].forEach((c, k) => put(rm, banner(c), rm.x1, 6.3 + k * 0.75, WALL.e));
  lights(rm, 3, 2, CEIL_CLASS, 1);
}

// ───────────── 체육기재실 ─────────────
function buildPeStore(rm: Rm): void {
  put(rm, matPile(12, 1.9, 0.95), rm.cx - 0.9, rm.z1 - 0.55, Math.PI / 2); put(rm, matPile(15, 1.9, 0.95), rm.cx + 1.4, rm.z1 - 0.55, Math.PI / 2 + 0.03);
  solid(rm, rm.cx - 0.9, rm.z1 - 0.55, 1.95, 1.0, 0.8); solid(rm, rm.cx + 1.4, rm.z1 - 0.55, 1.95, 1.0, 0.95);
  put(rm, coneTower(10), rm.cx + 0.1, 6.3); solid(rm, rm.cx + 0.1, 6.3, 0.4, 0.4, 1.0);
  put(rm, ballCart(), rm.x0 + 0.65, 4.4); solid(rm, rm.x0 + 0.65, 4.4, 0.75, 0.75, 1.0);
  put(rm, vaultBox(), rm.x0 + 0.75, 7.6); solid(rm, rm.x0 + 0.75, 7.6, 0.85, 1.25, 0.8);
  [3.5, 4.6, 5.7, 6.8].forEach((z, k) => { put(rm, hurdle(), rm.x1 - 0.55, z, 0.04 * (k - 1.5)); });
  solid(rm, rm.x1 - 0.55, 5.15, 0.5, 4.3, 0.8);
  put(rm, ropeBoard(), rm.x0, 6.1, WALL.w); 
  lights(rm, 2, 2, CEIL_CLASS, 1);
}

// ───────────── 재활용품 보관실(북쪽 줄: 문은 z1 쪽 벽) ─────────────
function buildRecycle(rm: Rm): void {
  const cols = [0x2f6fc0, 0xe3b52a, 0x3a9a5a, 0x7a828a];
  const nz = rm.z0 + 0.46;
  cols.forEach((c, k) => { const x = rm.cx - 1.43 + k * 0.95; put(rm, recycleBin(c), x, nz, face(0, 1)); solid(rm, x, nz, 0.85, 0.65, 1.0); });
  [0x7a828a, 0x2f6fc0, 0xe3b52a].forEach((c, k) => { const z = rm.z0 + 1.9 + k * 0.95; put(rm, recycleBin(c), rm.x0 + 0.4, z, face(1, 0)); solid(rm, rm.x0 + 0.4, z, 0.65, 0.85, 1.0); });
  put(rm, paperBundle(4), rm.x1 - 0.45, rm.z0 + 0.5); put(rm, paperBundle(3), rm.x1 - 0.45, rm.z0 + 1.1, 0.1); solid(rm, rm.x1 - 0.45, rm.z0 + 0.8, 0.55, 1.3, 0.95);
  [[rm.x1 - 0.5, rm.z0 + 2.2], [rm.x1 - 0.9, rm.z0 + 2.5], [rm.x1 - 0.5, rm.z0 + 2.85]].forEach(([x, z], k) => { put(rm, sack(k % 2 ? 0xc4d8e4 : 0xd4e4ee), x!, z!, k); });
  solid(rm, rm.x1 - 0.65, rm.z0 + 2.5, 1.0, 1.1, 0.8);
  put(rm, styroStack(3), rm.x0 + 0.6, rm.z0 + 4.55, 0.3); solid(rm, rm.x0 + 0.6, rm.z0 + 4.55, 0.65, 0.5, 1.0);
  lights(rm, 1, 1, CEIL_CLASS, 1);
}

// ───────────── 변전실(잠김): 안은 비우고 문 옆에 노란 위험 표지 ─────────────
function buildPower(rm: Rm): void {
  const d = rm.r.doors[0];
  if (d) {
    P.place(rm.ch.batch, hazardSign(), d.pos.x - 0.7, rm.ctx.FY, rm.r.rect.z1 + 0.09, face(0, 1));
    rm.ch.batch.add('moonGlow', at(box(0.6, 0.006, 0.012), d.pos.x, rm.ctx.FY + 0.02, rm.r.rect.z1 + 0.1));   // 문틈 아래 기계 표시등 새어 나온 줄
  }
  lights(rm, 1, 1, CEIL_CLASS, 1);
}

// ───────────── 자료보관실: 이동식 서가(손잡이 바퀴 줄) ─────────────
function buildArchive(rm: Rm): void {
  const zEnd = rm.z1 - 1.65, len = 4.1, zc = zEnd - len / 2;   // 끝 판(바퀴 쪽)이 문에서 1.65m
  const gapW = 1.35, uw = 0.95, g = 0.03;
  const xW = (k: number): number => rm.x0 + 0.06 + uw / 2 + k * (uw + g);
  const xE0 = rm.x0 + 0.06 + 3 * (uw + g) + gapW;
  const units = [xW(0), xW(1), xW(2), xE0 + uw / 2, xE0 + uw / 2 + uw + g];
  for (const x of units) { put(rm, mobileRack(len), x, zc, face(0, 1)); solid(rm, x, zc, uw, len, 2.05); }
  // 열린 통로 쪽(동쪽 틀의 서쪽 면): 칸마다 같은 규격 흰·하늘색 보존 상자 + 연도 라벨 띠
  const fx = xE0 - 0.02;
  for (let t = 0; t < 3; t++) {
    const y = 0.35 + t * 0.55;
    put(rm, [bxp(0.4, 0.03, len - 0.2, 0x9aa0a6, -0.2, 0, 0)], fx, zc, 0, y);
    for (let k = 0; k < 7; k++) {
      const z = zc - len / 2 + 0.42 + k * 0.52;
      put(rm, [bxp(0.34, 0.3, 0.44, (k + t) % 2 ? 0xf1f3f4 : 0xbcd8ea, -0.2, 0.16, 0), bxp(0.006, 0.05, 0.28, [0xe0463c, 0x3a78d8, 0xf2d24a][(k + t) % 3]!, -0.373, 0.2, 0)], fx, z, 0, y);
    }
  }
  solid(rm, fx - 0.2, zc, 0.4, len, 1.7);
  lights(rm, 1, 2, CEIL_CLASS, 1);
}

// ───────────── 교구보관실: 선반 위 지구본과 괘도 다발 ─────────────
function buildTools(rm: Rm): void {
  const sz = rm.z0 + 0.3, sx = rm.cx;
  put(rm, steelShelf(4.4, 2.0, 4), sx, sz, face(0, 1)); solid(rm, sx, sz, 4.5, 0.5, 2.0);
  const board = (t: number): number => 0.2 + t * (1.7 / 3) + 0.015;
  // 선반 위 지구본(받침 + 구 + 대륙 몇 조각)과 괘도 다발
  const gx = sx - 0.8, gy = board(2);
  put(rm, [bxp(0.18, 0.03, 0.18, 0x3a3f47, 0, 0.015, 0), pp(at(cyl(0.02, 0.03, 0.1, 6), 0, 0.08, 0), 0x3a3f47), pp(at(sphere(0.22, 16, 12), 0, 0.33, 0), 0x2f64a0, 0x1f4570),
    pp(at(new THREE.SphereGeometry(0.224, 7, 5, 0.3, 1.2, 0.7, 0.8), 0, 0.33, 0), 0x4f8a4a), pp(at(new THREE.SphereGeometry(0.224, 7, 5, 3.0, 1.4, 0.9, 0.9), 0, 0.33, 0), 0xb5a064)], gx, sz + 0.02, 0, gy);
  for (let k = 0; k < 5; k++) put(rm, [pp(at(cyl(0.05, 0.05, 1.2, 8).rotateZ(Math.PI / 2), 0, 0.05 + (k % 2) * 0.01, 0), [0xe8dcc0, 0xd8c89a, 0xa8c0d0, 0xe8dcc0, 0xd0b0a0][k]!)], sx + 0.9 + (k % 3) * 0.02, sz + 0.02 - 0.1 + (k % 3) * 0.1, 0, board(1));
  // 인체 모형 상자·교구 상자들
  [0xf2eee2, 0xc9a27a, 0x9ac0d8, 0xf2eee2, 0xe3b94a].forEach((c, k) => put(rm, [bxp(0.5, 0.3, 0.36, c, 0, 0.15, 0), bxp(0.52, 0.04, 0.02, 0x3a5a8a, 0, 0.22, -0.18)], sx - 1.6 + k * 0.58, sz + 0.02, 0, board(0)));
  [0xf2eee2, 0xc9a27a, 0x9ac0d8, 0xf2eee2].forEach((c, k) => put(rm, [bxp(0.44, 0.3, 0.34, c, 0, 0.15, 0)], sx - 1.55 + k * 0.62, sz + 0.02, 0, board(1)));
  put(rm, [bxp(0.02, 1.4, 0.07, 0xc9a27a, 0, 0.7, 0)], rm.x0 + 0.05, rm.cz - 0.2);   // 벽에 세워 둔 칠판용 큰 자
  put(rm, anatomyModel(), rm.x1 - 0.55, rm.z0 + 0.7, face(0, 1)); solid(rm, rm.x1 - 0.55, rm.z0 + 0.7, 0.6, 0.6, 1.9);
  put(rm, rollMaps(), rm.x0 + 0.5, rm.z0 + 0.75); solid(rm, rm.x0 + 0.5, rm.z0 + 0.75, 0.6, 0.6, 1.5);
  put(rm, docCameraCart(), rm.x0 + 0.6, rm.z0 + 2.7, face(1, 0)); solid(rm, rm.x0 + 0.6, rm.z0 + 2.7, 0.8, 0.9, 1.0);
  lights(rm, 1, 2, CEIL_CLASS, 1);
}

export const B1_BUILDERS: Record<string, (rm: Rm) => void> = {
  'b1-store': buildStore, 'b1-pine': buildPine, 'b1-ulti': buildUlti, 'b1-art2': buildArt2, 'b1-pe-office': buildPeOffice,
  'b1-sports': buildSports, 'b1-pe-store': buildPeStore, 'b1-recycle': buildRecycle, 'b1-power': buildPower, 'b1-archive': buildArchive, 'b1-tools': buildTools,
};
