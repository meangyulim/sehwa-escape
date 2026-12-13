// 월드 시험장: ?mode=world  (&floor=3F  &q=high|low  &view=1..9 고정 시점  &shot=1 통계 숨김  &stats=1
//   &x=&z=&yaw=&pitch=&y= 임의 고정 시점(y = 층 바닥 위 발 높이)  &walk=1 이 위치에서 걸어 다니기(계단에서 층 전환까지)
//   &eye=1.05 고정 시점 눈높이(앉은 시점)  &open=문id,문id 문 열기  &hold=N 대기 방(교무실) 대기석에 머그 든 학생 N명 앉히기(T3-5 검수)
//   &seatcam=i 대기석 i번에 앉은 눈으로 본다(그 자리는 비움, x·z·yaw 는 무시, pitch 는 씀))
// 키: WASD 이동 · Shift 달리기 · C 웅크리기 · F 손전등 · Q 품질 · ` 통계 · E 가까운 사물 조작(문·전등·블라인드·전자칠판·물·의자)
// 실제 조작·충돌은 T1-2(player)가 맡는다. 이 파일은 월드가 제대로 보이는지 걸어 다니며 확인하는 용도다.
import * as THREE from 'three';
import { buildLayout } from '@sehwa/shared/layout';
import { nextState } from '@sehwa/shared/interactables';
import type { BuildingDef, FloorId, ObjAction } from '@sehwa/shared/types';
import buildingJson from '../../../data/building.json';
import { createArt, quality } from '../art';
import { WalkControls } from '../art/lookdev/controls';
import { createHud } from '../art/lookdev/hud';
import { Batch } from '../art/geo';
import { createWorld } from './index';
import { HOLD_ROOM_ID, holdCenter, holdSeatsIn, seatFacing } from './hold';

const params = new URLSearchParams(location.search);
const view = Number(params.get('view') ?? 0);
const shot = params.has('shot');
const floorId = (params.get('floor') ?? '3F') as FloorId;


// ?collide=1: 충돌 점검(tools/collide-check.ts)용. 월드를 만드는 동안 Batch 에 들어가는 지오메트리의 월드 상자를 기록한다.
const geoLog: { k: string; b: number[] }[] = [];
if (params.has('collide')) {
  const orig = Batch.prototype.add;
  Batch.prototype.add = function (key: string, g: THREE.BufferGeometry) {
    g.computeBoundingBox();
    const b = g.boundingBox!;
    geoLog.push({ k: key, b: [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z] });
    return orig.call(this, key, g);
  };
}

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.info.autoReset = false;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 420);
scene.add(camera);

const art = createArt(renderer, scene, camera);
const t0 = performance.now();
const layout = buildLayout(buildingJson as unknown as BuildingDef);
const world = createWorld(layout, art, floorId);
scene.add(world.root);
const buildMs = performance.now() - t0;
art.resize(innerWidth, innerHeight);
addEventListener('resize', () => art.resize(innerWidth, innerHeight));

// ---- 시점(캡처용 고정). 복도 z=0, 남쪽 줄 교실 z 1.5~9. yaw: 0=북(-z) · -π/2=동(+x) · π/2=서(-x) · π=남(+z) ----
interface View { x: number; z: number; yaw: number; pitch: number; open?: string[]; on?: string[] }
const VIEWS: Record<number, View> = {
  1: { x: 21, z: 0.3, yaw: -Math.PI / 2 + 0.05, pitch: -0.02 },                         // 복도: 반 팻말·문·창·북쪽 창 불빛
  2: { x: 36.2, z: 5.3, yaw: Math.PI / 2, pitch: -0.12, open: ['2-3-door1'] },          // 교실 뒤 → 칠판·책상 24석
  3: { x: 30.6, z: 2.5, yaw: Math.PI - 0.5, pitch: -0.08 },                             // 교실 앞 → 달빛 창·블라인드·창밖 운동장
  4: { x: 26.3, z: -3.15, yaw: 0.3, pitch: -0.06 },                                      // 화장실
  5: { x: 15.7, z: 0.2, yaw: 0, pitch: 0.02 },                                           // 계단실 입구
  6: { x: 2.5, z: 0.2, yaw: -Math.PI / 2, pitch: 0.0 },                                  // 긴 복도(가시거리·안개)
  7: { x: 52, z: 1.0, yaw: 0.9, pitch: -0.05 },                                          // 북쪽 창 + 창밖 도로·아파트
  8: { x: 28.6, z: 5.4, yaw: -Math.PI / 2, pitch: -0.2, on: ['2-3-light', '2-3-board'] }, // 교실 앞 → 켜진 전등·전자칠판·뒷벽 사물함
  9: { x: 45.5, z: 0.2, yaw: Math.PI / 2 + 0.1, pitch: 0.0, open: ['2-4-door1', '2-4-door2'] }, // 복도에서 열린 문
};

const controls = new WalkControls(camera, renderer.domElement, world.walls(), world.colliders(), world.floorY);
const hud = createHud();
hud.onJoystick((x, y) => controls.setJoystick(x, y));
hud.onButton('run', (d) => { controls.runLatch = d; });
hud.onButton('crouch', (d) => { if (d) controls.crouchLatch = !controls.crouchLatch; });
hud.onButton('hand', (d) => { if (d) interactNearest(); });
let showStats = params.has('stats') && !shot;

const custom: View | undefined = params.has('x')
  ? { x: Number(params.get('x')), z: Number(params.get('z') ?? 0), yaw: Number(params.get('yaw') ?? 0), pitch: Number(params.get('pitch') ?? 0) } : undefined;
const startY = Number(params.get('y') ?? 0);
const walk = params.has('walk');
const v = VIEWS[view] ?? (walk ? undefined : custom);
if (walk && custom) {
  controls.place(custom.x, custom.z, custom.yaw, custom.pitch);
  controls.pos.y = world.groundAt(custom.x, custom.z, world.floorY + startY);
}
if (v) {
  controls.place(v.x, v.z, v.yaw, v.pitch);
  controls.pos.y = world.groundAt(v.x, v.z, world.floorY + startY); controls.update(0);
  for (const id of v.open ?? []) world.setObjectState(id, 'open');
  for (const id of v.on ?? []) world.setObjectState(id, 'on');
  if (params.has('eye')) camera.position.y = controls.pos.y + Number(params.get('eye'));
} else if (!(walk && custom)) controls.place(2.5, 0.2, -Math.PI / 2, 0);

/** 가까운 사물 하나를 가능한 첫 동작으로 바꾼다(시험용) */
function interactNearest(): void {
  let best: ReturnType<typeof world.getInteractables>[number] | null = null, bd = 2.2;
  for (const o of world.getInteractables()) {
    if (o.def.kind === 'hideSpot') continue;
    const d = Math.hypot(o.def.pos.x - controls.pos.x, o.def.pos.z - controls.pos.z);
    if (d < bd) { bd = d; best = o; }
  }
  if (!best) { hud.toast('가까운 사물 없음'); return; }
  const acts: ObjAction[] = ['open', 'close', 'on', 'off', 'lower', 'raise', 'push', 'pickup'];
  for (const a of acts) {
    const ns = nextState(best.def.kind, best.state, a);
    if (ns) { world.setObjectState(best.def.id, ns); hud.toast(`${best.def.id}: ${best.state} → ${ns}`); return; }
  }
  hud.toast(`${best.def.id}: 할 수 있는 동작 없음`);
}
addEventListener('keydown', (e) => {
  if (e.code === 'KeyQ') { quality.set(quality.tier === 'high' ? 'low' : 'high'); hud.toast(`품질: ${quality.tier === 'high' ? '고품질' : '저품질'}`); }
  if (e.code === 'KeyF') art.rig.flash.visible = !art.rig.flash.visible;
  if (e.code === 'KeyE') interactNearest();
  if (e.code === 'Backquote') showStats = !showStats;
});

for (const id of (params.get('open') ?? '').split(',').filter(Boolean)) world.setObjectState(id, 'open');
if (params.has('tod')) art.setTimeOfDay(params.get('tod') as 'day' | 'morning' | 'night', true);   // &tod=day 낮 검수
// 대기석 학생(검수용): 잡힌 순서대로 앉아 코코아 머그를 든다
const seated: ReturnType<typeof art.createCharacter>[] = [];
{
  const n = Number(params.get('hold') ?? 0);
  const room = layout.floors.flatMap((f) => f.rooms).find((r) => r.id === HOLD_ROOM_ID);
  if (n > 0 && room) {
    const fy = layout.floors.find((f) => f.rooms.includes(room))!.y;
    const seats = holdSeatsIn(room), c = holdCenter(seats);
    const cam = params.has('seatcam') ? Number(params.get('seatcam')) : -1;
    if (cam >= 0 && seats[cam]) {
      const s = seats[cam]!, f = seatFacing(s, c);
      camera.position.set(s.x - f.x * 0.12, fy + 1.0, s.z - f.z * 0.12);
      camera.rotation.set(Number(params.get('pitch') ?? -0.1), Math.atan2(-f.x, -f.z), 0, 'YXZ');
    }
    seats.slice(0, n).forEach((s, i) => {
      if (i === cam) return;
      const ch = art.createCharacter('student', { team: i % 6, hair: (i % 3) as 0 | 1 | 2, hoodie: i % 3, style: i % 2 ? 2 : 0 });
      const f = seatFacing(s, c);
      ch.root.position.set(s.x, fy, s.z); ch.root.rotation.y = Math.atan2(f.x, f.z);
      ch.setState('sit'); ch.setCarry('mug');
      scene.add(ch.root); seated.push(ch);
    });
  }
}

(window as unknown as { __dbg: object }).__dbg = { scene, art, renderer, camera, world, controls, THREE };
const clock = new THREE.Timer();
clock.connect(document);
function instLog(): { k: string; b: number[] }[] {
  const out: { k: string; b: number[] }[] = [];
  const m = new THREE.Matrix4(), bb = new THREE.Box3();
  world.root.traverse((o) => {
    const im = o as THREE.InstancedMesh;
    if (!im.isInstancedMesh || !im.geometry) return;
    im.geometry.computeBoundingBox();
    for (let i = 0; i < im.count; i++) {
      im.getMatrixAt(i, m);
      bb.copy(im.geometry.boundingBox!).applyMatrix4(m);
      out.push({ k: 'inst:' + im.parent?.parent?.name, b: [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z] });
    }
  });
  return out;
}
let elapsed = 0, frames = 0, fpsAcc = 0, fpsN = 0, fps = 0;
renderer.setAnimationLoop(() => {
  clock.update();
  const dt = Math.min(clock.getDelta(), 0.1);
  elapsed += dt; frames++;
  quality.sample(dt * 1000, elapsed * 1000);
  fpsAcc += dt; fpsN++;
  if (fpsAcc > 0.5) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
  if (!v) {
    controls.pos.y = world.groundAt(controls.pos.x, controls.pos.z, controls.pos.y);
    controls.update(dt);
    controls.pos.y = world.groundAt(controls.pos.x, controls.pos.z, controls.pos.y);
    const link = world.stairLink(controls.pos.x, controls.pos.z, controls.pos.y);
    if (link) {   // 계단: 같은 위치·절대 높이로 이웃 층 월드로 갈아탄다
      world.setFloor(link);
      const w = (controls as unknown as { walls: ReturnType<typeof world.walls>; boxes: ReturnType<typeof world.colliders> });
      w.walls.splice(0, w.walls.length, ...world.walls()); w.boxes.splice(0, w.boxes.length, ...world.colliders());
      controls.pos.y = world.groundAt(controls.pos.x, controls.pos.z, controls.pos.y);
    }
  }
  world.update(dt, elapsed, controls.pos);
  for (const ch of seated) ch.update(dt, 0);
  hud.setTimer(Math.max(0, 24 * 60 + 13 - elapsed));
  renderer.info.reset();
  art.frame(dt, elapsed);
  const i = renderer.info, dbg = world.debug(), here = world.roomAt(controls.pos.x, controls.pos.z);
  if (showStats) hud.setStats(`${quality.tier}  ${fps.toFixed(0)} fps\ncalls ${i.render.calls}  tris ${(i.render.triangles / 1000).toFixed(1)}k\nchunks ${dbg.visibleChunks}/${dbg.chunks}  build ${buildMs.toFixed(0)}ms\n${world.floorId} ${here.id} ${here.name}  x ${controls.pos.x.toFixed(1)} z ${controls.pos.z.toFixed(1)} y ${controls.pos.y.toFixed(2)}`);
  else hud.setStats(null);
  if (frames === 90) (window as unknown as { __collide: unknown }).__collide = params.has('collide') ? { geos: geoLog, boxes: world.colliders().map((b) => [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z]), walls: world.walls(), floorY: world.floorY, inst: instLog(), hides: layout.floors.find((f) => f.id === floorId)!.hideSpots.map((h) => ({ id: h.id, x: h.pos.x, z: h.pos.z })), objs: layout.floors.find((f) => f.id === floorId)!.objects.map((o) => ({ id: o.id, kind: o.kind, x: o.pos.x, z: o.pos.z })), stairs: layout.floors.find((f) => f.id === floorId)!.stairs, rooms: layout.floors.find((f) => f.id === floorId)!.rooms.map((r) => ({ id: r.id, type: r.type, dy: r.dy ?? 0, rect: r.rect, doors: r.doors.map((q) => ({ pos: { x: q.pos.x, z: q.pos.z } })) })) } : null;
  if (frames === 90) (window as unknown as { __ready: boolean }).__ready = true;
  (window as unknown as { __stats: object }).__stats = { fps, calls: i.render.calls, tris: i.render.triangles, tier: quality.tier, buildMs, chunks: dbg };
});
