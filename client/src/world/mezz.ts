// 반층 방(P-10): 2.5층·3.5층 급식실, 4.5층 강당. 본관 북쪽에 붙은 별도 건물 안의 방으로, 바닥은 아래층 + 1.8m(계단 층참 높이).
// 방 안쪽 가구는 방 하나당 별도 묶음(group)으로 만들어 카메라가 계단실 쪽·방 안에 있을 때만 보인다(31×20m라 청크 가시성에 맡기면 비효율).
// 벽·창 없는 외벽은 층 공통 벽 생성기(floor.ts)가 layout.walls 대로 세운다. 여기서는 바닥·천장·가구·조명·문틀·문짝 자리, 그리고 건물 바깥 껍데기.
import * as THREE from 'three';
import type { Layout, RoomLayout } from '@sehwa/shared/types';
import { HALL_STAIR } from '@sehwa/shared/layout';
import type { Art } from '../art';
import { Batch, box, rbox, cyl, paint, at } from '../art/geo';
import * as P from '../art/props';
import type { Chunk, FloorCtx } from './ctx';
import { CEIL_MEZZ, DOOR_H, T } from './dims';
import { blk, sq, solid, blob, inst, lights, glowPlane, makeRm, spot, clueBoard, clueLamp, type Rm, type Xf } from './furn';
import { buildHallStage } from './hallStage';
import { PAL } from '../art/palette';
import { lightPatchMaterial, shaftMaterial } from '../art/materials';
import { mergeAll } from './util';
import { hallDoorLock, lobbyDiagonal } from './westDecor';

export interface MezzBuild { room: RoomLayout; group: THREE.Group }

const LIME = 0xa8c64a, LIME_D = 0x86a238;
const part = (key: string, g: THREE.BufferGeometry): P.Part => ({ key, g });
const pp = (g: THREE.BufferGeometry, c: number, bottom?: number): P.Part => part('props', paint(g, c, bottom));
const at0 = (p: P.Part, x: number, y: number, z: number): P.Part => ({ key: p.key, g: at(p.g, x, y, z) });

/** 방 안쪽 하단 띠(벽 안쪽 면에 얇게) */
function band(rm: Rm, h: number, color: number, key = 'props', bottom?: number): void {
  const t = h < 0.1 ? 0.042 : 0.03;   // 걸레받이는 허리띠보다 앞으로(같은 면에 겹쳐 깜박였다, T5-84)
  const add = (w: number, d: number, x: number, z: number) => rm.b.add(key, at(paint(box(w, h, d), color, bottom), x, rm.base + h / 2, z));
  add(rm.w, t, rm.cx, rm.z0 + t / 2);
  // 문 쪽 벽(z1): 문 구멍은 비운다. 전에는 띠가 문 앞을 가슴 높이까지 막아 문 안쪽 아래가 벽처럼 보였다(T3-56)
  const gaps = rm.r.doors.map((d) => d.pos.x).sort((a, b) => a - b);
  let cur = rm.x0;
  for (const gx of [...gaps, Infinity]) {
    const end = Math.min(rm.x1, gx - 0.55);
    if (end - cur > 0.02) add(end - cur, t, (cur + end) / 2, rm.z1 - t / 2);
    cur = Math.max(cur, gx + 0.55);
  }
  add(t, rm.d, rm.x0 + t / 2, rm.cz); add(t, rm.d, rm.x1 - t / 2, rm.cz);
}

// ── 빛 (T3-1d, art-director): 반층 방은 달빛 그림자 범위 밖이라 실제 달빛이 닿지 않는다. 교실과 같은 방식(STYLE 1절)으로
//    창틀 바닥 빛 데칼 + 빛줄기 + 유도등 초록 번짐을 놓아, 점광 없이 방마다 '빛이 드는 쪽'을 만든다.
const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
/** 바닥(또는 무대) 위 가산 번짐 한 장: 가운데가 밝고 타원으로 사라진다(유도등·스크린 빛). 점광 없음 */
function floorGlow(rm: Rm, x: number, y: number, z: number, w: number, d: number, color: number, k: number, pow = 2.2): { uK: { value: number } } {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: VERT,
    uniforms: { uColor: { value: new THREE.Color(color) }, uK: { value: k }, uP: { value: pow } },
    fragmentShader: 'varying vec2 vUv; uniform vec3 uColor; uniform float uK; uniform float uP; void main(){ float d = length(vUv-0.5)*2.0; gl_FragColor = vec4(uColor*uK*pow(max(0.0,1.0-d),uP), 1.0); }',
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z), mat);
  m.renderOrder = 2; m.frustumCulled = false;
  rm.ch.innerGroup.add(m);
  return mat.uniforms as unknown as { uK: { value: number } };
}
/** 문 위 유도등(방 안쪽, 남쪽 벽 z1) + 아래 바닥 초록 번짐 */
function exitSigns(rm: Rm): void {
  for (const d of rm.r.doors) {
    P.place(rm.b, P.exitSign(1), d.pos.x, rm.base + DOOR_H + 0.28, rm.z1 - 0.04, Math.PI / 2);
    floorGlow(rm, d.pos.x, rm.base + 0.007, rm.z1 - 1.0, 2.6, 2.6, PAL.exitGlow, 0.07);
  }
}
/** 동쪽 벽(x1) 높은 띠창에서 드는 달빛: 바닥 창틀 빛 + 빛줄기(달 방향으로 CPU 투영, decals.ts 와 같은 방식).
 *  zs = 창 [z0, z1] 목록, y0~y1 = 창 높이(방 바닥 기준). 투영이 방 밖으로 나가지 않는 창만 넘긴다 */
function eastMoon(rm: Rm, zs: [number, number][], y0: number, y1: number, cols: number): void {
  const { art } = rm.ctx;
  const d = art.rig.moonDir, fy = rm.base + 0.006, x = rm.x1 - 0.01;
  const proj = (y: number, z: number) => { const t = (fy - y) / d.y; return new THREE.Vector3(x + t * d.x, fy, z + t * d.z); };
  const quad = (vs: THREE.Vector3[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(vs.flatMap((v) => [v.x, v.y, v.z]), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    return g;
  };
  const patches: THREE.BufferGeometry[] = [], shafts: THREE.BufferGeometry[] = [];
  for (const [za, zb] of zs) {
    const Y0 = rm.base + y0, Y1 = rm.base + y1;
    const top = [new THREE.Vector3(x, Y0, za), new THREE.Vector3(x, Y0, zb), new THREE.Vector3(x, Y1, zb), new THREE.Vector3(x, Y1, za)];
    const c = [proj(Y0, za), proj(Y0, zb), proj(Y1, zb), proj(Y1, za)];
    patches.push(quad(c));
    for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0]] as const) shafts.push(quad([top[a]!, top[b]!, c[b]!, c[a]!]));
  }
  const pm = lightPatchMaterial(PAL.moon, 0.7, cols, 1, 0.05);
  pm.userData.base = 0.7; pm.userData.highScale = 1; art.rig.registerPatch(pm);
  const sm = shaftMaterial(PAL.moon, 0.12); sm.userData.base = 0.12; art.rig.registerShaft(sm);
  const pg = mergeAll(patches), sg = mergeAll(shafts);
  if (pg) { const m = new THREE.Mesh(pg, pm); m.renderOrder = 2; m.frustumCulled = false; rm.ch.innerGroup.add(m); }
  if (sg) { const m = new THREE.Mesh(sg, sm); m.renderOrder = 3; m.frustumCulled = false; rm.ch.innerGroup.add(m); }
}

/** 급식실 높은 띠창 높이(방 바닥 기준). 바깥 껍데기 창띠와 같게 */
const CAFE_WIN = [2.15, 2.85] as const;

/** 식판이 놓인 식탁(줄 × 4 + 칸): 문에서 들어서면 보이는 둘째 줄 */
const TRAY_TABLE = 1 * 4 + 1;
/** 김: 위로 흔들리며 옅어지는 판 한 장. 시계는 그릴 때마다 스스로 넣는다 */
function steam(rm: Rm, x: number, h: number, z: number): void {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: VERT, uniforms: { uT: { value: 0 }, uS: { value: x * 7 } },
    fragmentShader: 'varying vec2 vUv; uniform float uT; uniform float uS; void main(){ float y = vUv.y; float c = 0.5 + 0.16*sin(y*7.0 - uT*1.6 + uS)*y + 0.07*sin(y*15.0 - uT*2.7); float a = smoothstep(0.2, 0.0, abs(vUv.x - c)) * smoothstep(0.0, 0.16, y) * (1.0 - y); gl_FragColor = vec4(vec3(0.86, 0.9, 1.0), a*0.34); }',
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.6).translate(0, 0.3, 0), mat);
  m.position.set(x, rm.base + h, z); m.renderOrder = 4; m.userData.moves = true;
  m.onBeforeRender = (_r, _s, cam) => { mat.uniforms.uT!.value = performance.now() / 1000; m.rotation.y = Math.atan2(cam.position.x - x, cam.position.z - z); };
  rm.ch.innerGroup.add(m);
}

function buildCafeteria(rm: Rm): void {
  const H = CEIL_MEZZ.cafeteria!;
  band(rm, 1.2, LIME, 'props', LIME_D);
  band(rm, 0.05, 0xf4f1e8);
  // 높은 곳의 가로 띠창(북·동·서 벽). 북·서 = 하늘빛 판, 동 = 달이 드는 쪽(바닥 창틀 빛 + 빛줄기)
  const wy = rm.base + (CAFE_WIN[0] + CAFE_WIN[1]) / 2, wh = CAFE_WIN[1] - CAFE_WIN[0];
  for (let k = 0; k < 6; k++) rm.b.add('moonGlow', at(box(3.6, wh, 0.02), rm.x0 + 2.6 + k * 5.0, wy, rm.z0 + 0.03));
  const eastWins: [number, number][] = [-1, 0, 1].map((k) => [rm.cz + 1.8 + k * 5.6 - 1.8, rm.cz + 1.8 + k * 5.6 + 1.8]);
  for (const [za, zb] of eastWins) for (const sx of [rm.x0 + 0.03, rm.x1 - 0.03]) rm.b.add('moonGlow', at(box(0.02, wh, zb - za), sx, wy, (za + zb) / 2));
  eastMoon(rm, eastWins, CAFE_WIN[0], CAFE_WIN[1], 3);
  exitSigns(rm);
  // 식탁 5줄 × 4: 베이지 긴 식탁(5.4×0.8) + 양쪽 갈색 회전 의자 + 투명 아크릴 칸막이
  const tbl = (): P.Part[] => [
    at0(pp(rbox(5.4, 0.05, 0.8, 0.012), 0xe6d8bc, 0xcdbd9c), 0, 0.74, 0),
    at0(pp(box(0.06, 0.72, 0.6), 0x8a7a62), -2.5, 0.36, 0), at0(pp(box(0.06, 0.72, 0.6), 0x8a7a62), 2.5, 0.36, 0),
    at0(pp(box(0.06, 0.72, 0.6), 0x8a7a62), 0, 0.36, 0),
  ];
  const chr = (): P.Part[] => [
    at0(pp(cyl(0.2, 0.2, 0.05, 10), 0x6a4a32), 0, 0.46, 0), at0(pp(box(0.04, 0.3, 0.34), 0x6a4a32), 0.2, 0.68, 0),
    at0(pp(cyl(0.025, 0.025, 0.44, 6), 0x6b7078), 0, 0.22, 0), at0(pp(cyl(0.2, 0.2, 0.02, 8), 0x3a3f47), 0, 0.01, 0),
  ];
  const tx: Xf[] = [], cx: Xf[] = [];
  const rows = 5, cols = 4;
  const z1 = rm.z1 - 3.8, pitchZ = 2.7;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = rm.x0 + 3.3 + c * 7.0, z = z1 - r * pitchZ;
    tx.push({ x, y: rm.base, z });
    solid(rm, x, z, 5.5, 1.1, 0.8); blob(rm, x, z, 5.8, 1.6);
    for (let k = 0; k < 6; k++) for (const e of [-1, 1]) cx.push({ x: x - 2.25 + k * 0.9, y: rm.base, z: z + e * 0.72, ry: e > 0 ? -Math.PI / 2 : Math.PI / 2 });
    for (let k = 0; k < 4; k++) rm.b.add('glass', at(box(0.02, 0.5, 0.8), x - 2.0 + k * 1.35, rm.base + 1.0, z));
  }
  inst(rm, tbl(), tx); inst(rm, chr(), cx);
  // 식판(T5-102): 두 식당의 같은 자리. 3층에는 김이 나는 식판이 차려져 있고(단서), 2층에는 빈 식판이 있다(퍼즐)
  const tray = tx[TRAY_TABLE]!, top3 = rm.r.floor === '3F', tz = tray.z + 0.14;
  clueBoard(rm, top3 ? 'p-2f-tray' : '', 'tray', 0.56, tray.x, 0.785, tz, 0, Math.PI / 2);
  sq(rm, 0.6, 0.014, 0.38, tray.x, 0.765, tz, 0xaab2b9, 0x7d868e);
  for (const [dx, w] of [[0.36, 0.022], [0.41, 0.012], [0.435, 0.012]] as const) sq(rm, w, 0.01, 0.22, tray.x + dx, 0.767, tz, 0xd2d8dd);      // 숟가락·젓가락
  if (top3) { spot(rm, `p-2f-tray|${rm.r.id}|clue`, tray.x, tray.z + 1.0, 1.9, [tray.x, 0.98, tz]); steam(rm, tray.x - 0.12, 0.82, tz); steam(rm, tray.x + 0.12, 0.82, tz + 0.05); }
  else spot(rm, `p-2f-tray|${rm.r.id}`, tray.x, tray.z + 1.0, 1.9, [tray.x, 0.98, tz]);
  clueLamp(rm, 'p-2f-tray', tray.x, 1.75, tray.z + 0.3, 0.6, 3.0);
  floorGlow(rm, tray.x, rm.base + 0.772, tray.z, 2.6, 0.78, 0xbcd0ff, top3 ? 0.3 : 0.2, 1.3);
  // 식탁 밑 은신처(T5-102, 가운데 통로 쪽 끝 T5-106): 꼬리표는 그 식탁 끝 위에
  for (const hs of rm.ctx.floor.hideSpots) if (hs.roomId === rm.r.id) rm.ctx.puzzleSpots.set(`tag|${hs.id}`, { x: hs.pos.x, z: hs.pos.z, r: 0, at: { x: hs.pos.x, h: 0.84, z: hs.pos.z } });
  // 흰 원기둥(하단 연두) + TV
  for (let c = 0; c < cols - 1; c++) for (const r of [1, 3]) {
    const x = rm.x0 + 3.3 + c * 7.0 + 3.5, z = z1 - r * pitchZ - pitchZ / 2 * 0;
    rm.b.add('props', at(paint(cyl(0.32, 0.32, H, 14), 0xf1efe8), x, rm.base + H / 2, z));
    rm.b.add('props', at(paint(cyl(0.34, 0.34, 1.2, 14), LIME, LIME_D), x, rm.base + 0.6, z));
    rm.b.add('props', at(paint(rbox(0.08, 0.5, 0.9, 0.02), 0x15171a), x, rm.base + 2.3, z - 0.32, Math.PI / 2));
    rm.b.add('screen', at(box(0.006, 0.44, 0.8), x, rm.base + 2.3, z - 0.3585, Math.PI / 2));   // 몸체 앞면(z - 0.36)에서 1.5mm 앞(T5-20)
    solid(rm, x, z, 0.7, 0.7, H);
  }
  // 배식대(북쪽 벽): 스테인리스 카운터 + 아크릴 가드 + 식판 쌓기
  const cz = rm.z0 + 1.2;
  blk(rm, rm.w - 8, 0.95, 1.0, rm.cx, 0, cz, 0xc9ced4, 0x9aa0a8); solid(rm, rm.cx, cz, rm.w - 8, 1.0, 0.95);   // 북쪽 벽을 따라 가로(x)로 긴 카운터 — 가로·세로가 바뀌어 방을 세로로 가로질렀다(T3-34)
  rm.b.add('glass', at(box(rm.w - 8, 0.5, 0.02), rm.cx, rm.base + 1.2, cz + 0.4));
  for (let k = 0; k < 6; k++) sq(rm, 0.3, 0.12, 0.4, rm.x0 + 5.5 + k * 3.8, 0.95, cz - 0.1, 0xb4b8bc);
  // 문 쪽 벽 급식표 · 시계
  P.place(rm.b, P.bulletin(2.2, 0.9, 11), rm.x0 + 0.04, rm.base + 1.7, rm.cz + 3, 0);
  P.place(rm.b, P.clock(12, 10), rm.x0 + 0.04, rm.base + 2.7, rm.cz - 3);
  lights(rm, 6, 4, H, 6);
}

/** 프로젝터 대기 화면('신호 없음'): 가운데가 밝은 남청 + 작은 안내 상자. 빈 파란 판으로 보이지 않게 */
function standbyScreen(): THREE.CanvasTexture {
  const w = 512, h = 240, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d') as CanvasRenderingContext2D;
  const g = c.createRadialGradient(w * 0.5, h * 0.45, 10, w * 0.5, h * 0.5, w * 0.62);
  g.addColorStop(0, '#3c5c9c'); g.addColorStop(0.6, '#2a4682'); g.addColorStop(1, '#16264c');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(8,14,32,0.55)'; c.fillRect(w / 2 - 92, h / 2 - 26, 184, 52);
  c.strokeStyle = 'rgba(200,214,255,0.5)'; c.lineWidth = 2; c.strokeRect(w / 2 - 92, h / 2 - 26, 184, 52);
  c.fillStyle = '#c8d6ff'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = "26px 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif"; c.fillText('신호 없음', w / 2, h / 2 + 1);
  c.textAlign = 'left'; c.font = "15px 'Malgun Gothic', sans-serif"; c.fillStyle = 'rgba(200,214,255,0.6)'; c.fillText('HDMI 1', 18, 20);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function buildHall(rm: Rm): void {
  const H = CEIL_MEZZ.hall!;
  const STAGE = 0x1f8a78, STAGE_D = 0x14665a;
  // 무대(북쪽): 청록 바닥·앞판 + 옆 계단
  const sd = 5.6, sz = rm.z0 + sd / 2;
  blk(rm, rm.w, 1.1, sd, rm.cx, 0, sz, STAGE, STAGE_D);
  sq(rm, rm.w, 0.04, 0.3, rm.cx, 1.1, rm.z0 + sd - 0.15, 0x15171a);
  solid(rm, rm.cx, sz, rm.w, sd, 1.1);
  // 무대 옆 계단 네 칸(T3-30, 올라가는 것은 T5-120): 막 틈 앞까지 걸어 올라간다. 옆으로는 떨어지지 않고, 맨 위는 막이 막는다
  const S = HALL_STAIR, foot = rm.r.rect.z0 + S.FRONT + S.DEPTH, slope = Math.atan2(S.H, S.DEPTH - 0.3), run = Math.hypot(S.H, S.DEPTH - 0.3);
  for (const e of [-1, 1]) {
    const x = e < 0 ? rm.r.rect.x0 + S.DX : rm.r.rect.x1 - S.DX, zc = foot - S.DEPTH / 2, wall = e < 0 ? rm.x0 : rm.x1, out = x + e * S.W / 2;      // out = 벽 쪽 끝
    for (let k = 0; k < 4; k++) { const z = foot - 0.2 - k * 0.4; blk(rm, S.W, S.H / 4 * (k + 1), 0.4, x, 0, z, STAGE_D, STAGE); sq(rm, S.W - 0.04, 0.012, 0.045, x, S.H / 4 * (k + 1), z + 0.17, 0xd9c48a); }      // 칸마다 앞 끝의 미끄럼막이: 어두워도 칸이 읽힌다
    solid(rm, (wall + out) / 2, zc, Math.abs(out - wall), S.DEPTH, 1.32, true); solid(rm, x - e * (S.W / 2 + 0.04), zc, 0.08, S.DEPTH, 1.32, true);
    solid(rm, x, rm.r.rect.z0 + S.FRONT - 0.28, S.W + 0.5, 0.56, 2.4);
    const rx = out + e * 0.07;      // 벽 쪽 난간: 기둥 둘과 비스듬한 손잡이. 가운데 쪽에 두었더니 막 틈에서 내다볼 때 교무부장님 앞을 가렸다
    for (const [z, h] of [[foot - 0.12, 0], [foot - S.DEPTH + 0.18, S.H]] as const) rm.b.add('metal', at(paint(cyl(0.018, 0.018, 0.82, 8), 0x8f959c), rx, rm.base + h + 0.41, z));
    rm.b.add('metal', at(paint(cyl(0.024, 0.024, run + 0.1, 8), 0xb4b9bf), rx, rm.base + S.H / 2 + 0.82, foot - 0.12 - (S.DEPTH - 0.3) / 2, 0, slope - Math.PI / 2));
  }
  // 막(뒤·양옆·다리막·갈라지는 막)과 막 틈의 숨는 곳은 hallStage.ts. 여기는 그리로 올라가는 옆 계단 발치의 옅은 빛(T5-106): 어두운 강당에서 숨을 곳이 어디인지
  for (const e of [-1, 1]) floorGlow(rm, rm.cx + e * (rm.w / 2 - 1.2), rm.base + 0.008, rm.z0 + sd + 2.2, 3.4, 2.6, 0xffb870, 0.16, 1.4);
  // 대형 스크린(희미한 대기 화면)
  rm.b.add('props', at(paint(rbox(10.2, 5.0, 0.08, 0.02), 0x15171a), rm.cx, rm.base + 4.6, rm.z0 + 0.55));
  const scr = glowPlane(rm, 9.8, 4.6, new THREE.Vector3(rm.cx, rm.base + 4.6, rm.z0 + 0.6), 0, 0xffffff, 1);
  (scr.material as THREE.MeshBasicMaterial).map = standbyScreen();
  // 창이 없는 방: 대기 화면이 유일한 빛. 무대 바닥 → 앞줄 바닥으로 차가운 번짐이 옅어진다(의자 등받이가 빛 앞에 실루엣으로 줄지어 보이게)
  const blue = [floorGlow(rm, rm.cx, rm.base + 1.1 + 0.006, rm.z0 + 1.2, 17, 8, 0x6a88c8, 0.3, 1.4),
    floorGlow(rm, rm.cx, rm.base + 0.006, rm.z0 + sd + 2.5, 28, 12, 0x6a88c8, 0.12, 1.6)];
  rm.ctx.stage = buildHallStage(rm, { H, sd, screen: scr, screenGlow: blue });      // 막·조명·달·조작대(T5-102)
  // 회색 접이식 의자(각진 상자만, 하나 72삼각형 T3-1d)
  const chair = (): P.Part[] => [
    at0(pp(box(0.44, 0.04, 0.42), 0x8a9098), 0, 0.46, 0), at0(pp(box(0.03, 0.4, 0.42), 0x8a9098, 0x70767e), 0.2, 0.7, 0),
    ...[[0.17, 0.17], [0.17, -0.17], [-0.17, 0.17], [-0.17, -0.17]].map(([x, z]) => at0(pp(box(0.022, 0.46, 0.022), 0x3a3f47), x!, 0.23, z!)),
  ];
  const cx: Xf[] = [];
  // 줄 사이로도 가운데로도 지나간다(T5-106, 12/24 선생님: "너무 촘촘해서 중간을 지나갈 수가"). 한 줄 7개씩 둘 사이에 세로 통로 1.3m,
  // 앞 3줄과 뒤 4줄 사이에 가로 통로 2.3m(조작대와 같은 줄: 불을 켜고 곧장 옆으로 뛴다), 줄 간격 1.2m(의자 사이 0.74m). 막히는 것은 의자 줄뿐
  const N = 7, pitchX = 0.5, W7 = N * pitchX, SPAN = 1.3, rowZ = [2.0, 3.2, 4.4, 7.3, 8.5, 9.7, 10.9].map((d) => rm.z0 + sd + d);
  for (const side of [-1, 1]) for (const off of [2.6 + W7 / 2, 2.6 + W7 + SPAN + W7 / 2]) for (const z of rowZ) {
    const xs = rm.cx + side * off;
    for (let k = 0; k < N; k++) cx.push({ x: xs - W7 / 2 + (k + 0.5) * pitchX, y: rm.base, z, ry: -Math.PI / 2 });
    solid(rm, xs, z, W7, 0.44, 0.9);
  }
  inst(rm, chair(), cx);
  // 아래쪽 벽 나무 패널 + 스피커 + 비상 유도등 · 무대 조명
  band(rm, 1.2, 0xb98a5e, 'wainscot');
  for (const e of [-1, 1]) rm.b.add('props', at(paint(rbox(0.5, 0.8, 0.4, 0.04), 0x15171a), rm.cx + e * 9, rm.base + 5.2, rm.z0 + 0.8));
  for (let k = 0; k < 5; k++) rm.b.add('props', at(paint(cyl(0.12, 0.16, 0.25, 8), 0x2a2e35), rm.x0 + 4 + k * 5.6, rm.base + H - 0.5, rm.z0 + 3.2));
  exitSigns(rm);
  lights(rm, 6, 5, H, 6);
}

/** 반층 방 입구 안내판(SPACES cafeteria·강당입구, P-25, T5-2a): 양문 위, 층계참 쪽 벽에 큰 숫자 사인 '학생식당 2F' / '3F' / '강당입구 4F'.
 *  계단에서 들어서기 전에 읽히게 층참 쪽(+z)을 본다. 흰 판 + 급식실 연두 띠 + 먹색 글자, 숫자만 크게. 판 1장 = 1콜, 12삼각형 */
function lobbySign(ctx: FloorCtx, r: RoomLayout, base: number, floorId: string): void {
  const xs = r.doors.map((d) => d.pos.x), cx = (Math.min(...xs) + Math.max(...xs)) / 2, hall = r.type === 'hall';
  const num = floorId;                                // 강당입구 4F · 학생식당 2F·3F
  const W = 1.9, H = 0.5, px = 768, py = Math.round(px * H / W);
  const cv = document.createElement('canvas'); cv.width = px; cv.height = py;
  const g = cv.getContext('2d')!;
  const fam = "'Pretendard', 'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
  g.fillStyle = '#F1EFE8'; g.fillRect(0, 0, px, py);
  g.fillStyle = hall ? '#D8604A' : '#A8C64A'; g.fillRect(0, py * 0.84, px, py * 0.16);            // 급식실 연두 띠(벽 하단 띠와 같은 색)
  g.fillStyle = hall ? '#B04A38' : '#86A238'; g.fillRect(px * 0.5 - 2, py * 0.16, 4, py * 0.56);  // 가운데 칸막이 선
  g.strokeStyle = '#C9C4B8'; g.lineWidth = 6; g.strokeRect(3, 3, px - 6, py - 6);
  g.fillStyle = '#24302A'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 ${Math.round(py * 0.36)}px ${fam}`; g.fillText(hall ? '강당입구' : '학생식당', px * 0.26, py * 0.46);
  g.font = `800 ${Math.round(py * 0.62)}px ${fam}`; g.fillText(num, px * 0.74, py * 0.46);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  // 밤 층참은 어둡다: 손전등 없이도 글자 윤곽이 남게 아주 약한 자체 발광(유도등보다 훨씬 약하게)
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75, color: 0xe6e3dc });   // T5-2a r2: 자체광을 뺐다(스티커·발광판처럼 떴다, Neon H-36)
  const wz = r.rect.z1 + T / 2, z = wz + 0.026, y = base + DOOR_H + (hall ? 0.6 : 0.42);   // 강당은 문 위 크림 철 보 위로. 판(0.02) 앞면 = 벽 + 0.02, 글자 면은 그보다 6mm 앞
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat);
  face.position.set(cx, y, z);
  const back = new THREE.Mesh(paint(new THREE.BoxGeometry(W + 0.06, H + 0.06, 0.02), 0xd9d4c8), ctx.M.props);
  back.position.set(cx, y, wz + 0.01); back.castShadow = false;
  // 층참에서 계단을 오르는 동안 늘 보이게 방 묶음(방 안·층참 뒤쪽에서만 보임)이 아니라 그 x 의 청크 껍데기에 단다
  const ch = ctx.chunks.find((c) => cx >= c.x0 && cx < c.x1) ?? ctx.chunks[ctx.chunks.length - 1]!;
  ch.group.add(back, face);
}

/** 반층 방 앞 층참 벽의 붙은 것들(안내판·사선 띠·도어락). 이 방이 딸린 층과, 그 위층 월드(내려오며 보는 쪽)가 같은 것을 그린다 */
export function lobbyFront(ctx: FloorCtx, r: RoomLayout, base: number, floorId: string): void {
  if (!r.doors.length) return;
  const xs = r.doors.map((d) => d.pos.x), wz = r.rect.z1 + T / 2;
  lobbySign(ctx, r, base, floorId);
  if (r.type === 'cafeteria') lobbyDiagonal(ctx, (Math.min(...xs) + Math.max(...xs)) / 2, wz, base, floorId === '3F' ? 0xa8c64a : 0xe8873a);   // T5-38: 사선 띠(2층 주황·3층 연두)
  if (r.type === 'hall') hallDoorLock(ctx, xs, wz, base);   // T5-38: 강당 입구 도어락
}

/** 반층 방 하나(바닥·천장·가구·조명). 문짝 자리와 문틀도 여기서 등록한다 */
export function buildMezzRoom(ctx: FloorCtx, r: RoomLayout): MezzBuild {
  const group = new THREE.Group(); group.name = `mezz-${r.id}`;
  const mb = new Batch();
  const pseudo = { innerGroup: group } as unknown as Chunk;
  const rm = makeRm(ctx, pseudo, r, mb);
  const H = CEIL_MEZZ[r.type] ?? 3.3, base = rm.base;
  // 바닥·천장
  mb.add(r.type === 'hall' ? 'floorWood' : 'floorCorr', at(box(r.rect.x1 - r.rect.x0, 0.2, r.rect.z1 - r.rect.z0), (r.rect.x0 + r.rect.x1) / 2, base - 0.1, (r.rect.z0 + r.rect.z1) / 2));
  mb.add('ceiling', at(box(r.rect.x1 - r.rect.x0, 0.12, r.rect.z1 - r.rect.z0), (r.rect.x0 + r.rect.x1) / 2, base + H + 0.06, (r.rect.z0 + r.rect.z1) / 2));
  if (r.type === 'cafeteria') buildCafeteria(rm); else if (r.type === 'hall') buildHall(rm);
  // 문 쪽 벽의 안쪽 면 한 장(T5-106): 천장이 본관 한 층보다 높아서, 옆 방 위로 벽이 비어 밖이 비치던 동남 모서리와 청크 이음새를 덮는다. 문 구멍만 비운다
  {
    const face = (y0: number, y1: number, xa: number, xb: number) => mb.add('wall', at(box(xb - xa, y1 - y0, 0.02), (xa + xb) / 2, base + (y0 + y1) / 2, rm.z1 - 0.012));
    let cur = rm.x0;
    for (const gx of [...r.doors.map((d) => d.pos.x).sort((p, q) => p - q), Infinity]) { const end = Math.min(rm.x1, gx - 0.5); if (end - cur > 0.02) face(0, DOOR_H, cur, end); cur = gx + 0.5; }
    face(DOOR_H, H, rm.x0, rm.x1);
  }
  // 문틀(계단실 뒷벽 z1 의 문 구멍)과 문짝
  const dz = r.rect.z1;
  r.doors.forEach((d, i) => {
    mb.add('props', at(paint(rbox(1.12, 0.08, T + 0.04, 0.01), 0xd9d4c8), d.pos.x, base + DOOR_H + 0.04, dz));
    for (const e of [-1, 1]) mb.add('props', at(paint(rbox(0.06, DOOR_H, T + 0.04, 0.01), 0xd9d4c8), d.pos.x + e * 0.53, base + DOOR_H / 2, dz));
    ctx.doorLeaves.push({ id: `${r.id}-door${i + 1}`, x: d.pos.x, z: dz - (T / 2 + 0.03), slide: (i % 2 === 0 ? -1 : 1) * 0.92, y: base });
  });
  lobbyFront(ctx, r, base, ctx.floor.id);
  const mats = ctx.M as unknown as Record<string, THREE.Material>;
  const built = mb.build(mats, { cast: ['ceiling', 'props', 'metal'] });
  group.add(built);
  group.visible = false;
  return { room: r, group };
}

/** 본관 북쪽 별도 건물 껍데기(동·서·북 면 + 지붕 + 층별 가로 창띠). 남쪽 면은 층마다 다르게 가려지므로 floor.ts 가 한다. 복도 북쪽 창으로 보이는 큰 흰 벽 */
export function mezzFootprint(layout: Layout): { x0: number; x1: number; z0: number; z1: number; roofY: number; levels: { y: number; type: string }[] } | null {
  const rooms: { r: RoomLayout; y: number }[] = [];
  for (const f of layout.floors) for (const r of f.rooms) if (r.dy !== undefined) rooms.push({ r, y: f.y + r.dy });
  if (!rooms.length) return null;
  const x0 = Math.min(...rooms.map((q) => q.r.rect.x0)), x1 = Math.max(...rooms.map((q) => q.r.rect.x1));
  const z0 = Math.min(...rooms.map((q) => q.r.rect.z0)), z1 = Math.max(...rooms.map((q) => q.r.rect.z1));
  const roofY = Math.max(...rooms.map((q) => q.y + (CEIL_MEZZ[q.r.type] ?? 3.3))) + 0.35;
  return { x0, x1, z0, z1, roofY, levels: rooms.map((q) => ({ y: q.y, type: q.r.type })).sort((a, b) => a.y - b.y) };
}

export function buildMezzShell(layout: Layout, art: Art): THREE.Group | null {
  const fp = mezzFootprint(layout);
  if (!fp) return null;
  const b = new Batch();
  const { x0, x1, z0, z1, roofY } = fp;
  const e = 0.14;                                       // 안쪽 방 벽 바깥으로 살짝 띄운다(겹침 방지)
  const wall = (w: number, d: number, x: number, z: number) => b.add('wall', at(box(w, roofY + 0.2, d), x, (roofY - 0.2) / 2, z));
  wall(x1 - x0 + 2 * e, 0.06, (x0 + x1) / 2, z0 - e);
  // 동·서 면은 남쪽 면(z1 + e, mezzSouthFace)까지 늘려 모서리를 닫는다: 전에는 z1에서 끝나 강당 동남 모서리에 하늘이 세로 줄로 비쳤다(T3-41)
  const sideL = z1 - z0 + 2 * e + 0.03, sideZ = (z0 - e + z1 + e + 0.03) / 2;
  wall(0.06, sideL, x0 - e, sideZ); wall(0.06, sideL, x1 + e, sideZ);
  b.add('ceiling', at(box(x1 - x0 + 0.8, 0.4, z1 - z0 + 0.8), (x0 + x1) / 2, roofY + 0.1, (z0 + z1) / 2));
  // 층별 가로 창띠(북·동·서 면): 어두운 유리
  for (const lv of fp.levels) {
    const wy = lv.type === 'hall' ? lv.y + 3.4 : lv.y + (CAFE_WIN[0] + CAFE_WIN[1]) / 2, wh = lv.type === 'hall' ? 2.2 : CAFE_WIN[1] - CAFE_WIN[0];
    for (let x = x0 + 2; x < x1 - 2; x += 5) b.add('screen', at(box(3.6, wh, 0.05), x + 1.8, wy, z0 - e - 0.04));
    for (let z = z0 + 2; z < z1 - 2; z += 5) for (const sx of [x0 - e - 0.04, x1 + e + 0.04]) b.add('screen', at(box(0.05, wh, 3.6), sx, wy, z + 1.8));
  }
  const g = b.build(art.materials as unknown as Record<string, THREE.Material>, { cast: [] });
  g.name = 'mezz-shell';
  for (const c of g.children) c.frustumCulled = false;
  return g;
}

/** 이 층의 남쪽 면(복도 북쪽 창에서 보이는 면): 북쪽 방·계단실이 붙은 구간을 뺀 나머지를 땅에서 지붕까지 덮고 층별 창띠를 단다 */
export function mezzSouthFace(ctx: FloorCtx, fp: NonNullable<ReturnType<typeof mezzFootprint>>, taken: [number, number][], batch: Batch): void {
  const z = fp.z1 + 0.14;
  let cur = fp.x0;
  const spans: [number, number][] = [];
  for (const [a, c] of [...taken].sort((p, q) => p[0] - q[0])) {
    if (c <= cur || a >= fp.x1) continue;
    if (a > cur) spans.push([cur, Math.min(a, fp.x1)]);
    cur = Math.max(cur, c);
  }
  if (cur < fp.x1) spans.push([cur, fp.x1]);
  for (const [a, c] of spans) {
    if (c - a < 0.3) continue;
    // 양 끝이 건물 모서리면 동·서 면(x0 − 0.14, x1 + 0.14) 바깥까지 덮는다(T3-41 모서리 틈)
    const a2 = a <= fp.x0 + 1e-3 ? fp.x0 - 0.17 : a, c2 = c >= fp.x1 - 1e-3 ? fp.x1 + 0.17 : c;
    batch.add('wall', at(box(c2 - a2, fp.roofY + 0.2, 0.06), (a2 + c2) / 2, (fp.roofY - 0.2) / 2, z));
    for (const lv of fp.levels) {
      const wy = lv.type === 'hall' ? lv.y + 3.4 : lv.y + (CAFE_WIN[0] + CAFE_WIN[1]) / 2, wh = lv.type === 'hall' ? 2.2 : CAFE_WIN[1] - CAFE_WIN[0];
      for (let x = Math.ceil((a + 0.4) / 5) * 5 + 0.0; x + 3.6 <= c - 0.4; x += 5) batch.add('screen', at(box(3.6, wh, 0.05), x + 1.8, wy, z + 0.04));
    }
  }
  void ctx;
}
