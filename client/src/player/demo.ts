// 조작 시험장(?mode=player). 월드(T1-1)가 생기기 전에 3F 벽·문·책상을 상자로 그려 조작을 확인한다. 화풍 기준이 아니다.
import * as THREE from 'three';
import building from '../../../data/building.json';
import lines from '../../../data/lines.json';
import { buildLayout, getFloor } from '@sehwa/shared/layout';
import { OBJ, panelSegment } from '@sehwa/shared/interactables';
import type { BuildingDef, FloorId } from '@sehwa/shared/types';
import { TouchControls } from '../ui/touchControls';
import { PlayerController, InputState, LocalObjects, bindKeyboardMouse } from './index';
import { deskSegments } from './physics';
import { createArt } from '../art';
import { createWorld } from '../world';
import { GameAudio } from '../audio/gameAudio';
import { ChaserView } from '../chaser/view';
import { LocalChaser } from '../chaser/local';
import { CaughtCut, EdgeSqueeze, Subtitle } from '../chaser/overlay';

const layout = buildLayout(building as unknown as BuildingDef);
const params = new URLSearchParams(location.search);
const floorId = (params.get('floor') ?? '3F') as FloorId;
const fl = getFloor(layout, floorId);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0e1626);   // 조명·안개는 art.rig 가 맡는다
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 80);
const art = createArt(renderer, scene, camera);
art.setAct(2); art.applyRoomPreset('corridor'); art.setFloorY(fl.y);
art.resize(innerWidth, innerHeight);
addEventListener('resize', () => art.resize(innerWidth, innerHeight));

const wallMat = new THREE.MeshStandardMaterial({ color: 0x6b7aa0 }), deskMat = new THREE.MeshStandardMaterial({ color: 0x7ab36b });
const seg = (s: { a: { x: number; z: number }; b: { x: number; z: number } }, h: number, t: number, m: THREE.Material, y0 = 0): THREE.Mesh => {
  const len = Math.hypot(s.b.x - s.a.x, s.b.z - s.a.z);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, h, t), m);
  mesh.position.set((s.a.x + s.b.x) / 2, fl.y + y0 + h / 2, (s.a.z + s.b.z) / 2);
  mesh.rotation.y = -Math.atan2(s.b.z - s.a.z, s.b.x - s.a.x);
  return mesh;
};
// ?world=1 : 상자 대신 실제 월드(계단·층 전환 시험, T3-1b)
const world = params.has('world') ? createWorld(layout, art, floorId) : null;
if (world) scene.add(world.root);
if (!world) for (const w of fl.walls) scene.add(seg(w, 3.2, 0.12, wallMat));
if (!world) for (const d of deskSegments(fl)) scene.add(seg(d, 0.75, 0.04, deskMat));
const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(140, 30), new THREE.MeshStandardMaterial({ color: 0x2a2f3f }));
floorMesh.rotation.x = -Math.PI / 2; floorMesh.position.set(65, fl.y, 6); if (!world) scene.add(floorMesh);

const objs = new LocalObjects(layout.floors);
const marks = new Map<string, THREE.Mesh>();
const colorOf = (k: string): number => ({ door: 0xd9a35a, lightSwitch: 0xffee66, hideSpot: 0x55ddaa, faucet: 0x55aaff, smartBoard: 0xcc88ff, chalk: 0xffffff, snack: 0xff8855, elevatorCall: 0xff5566, blind: 0x88aa88, chair: 0x99663a }[k] ?? 0xffffff);
for (const o of world ? [] : fl.objects) {
  if (o.kind === 'chair') continue;
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), new THREE.MeshBasicMaterial({ color: colorOf(o.kind) }));
  m.position.set(o.pos.x, fl.y + 1.0, o.pos.z); scene.add(m); marks.set(o.id, m);
}
const doors = new Map<string, THREE.Mesh>();
for (const o of world ? [] : fl.objects) if (o.kind === 'door') {
  const p = panelSegment(o)!; const m = seg(p, 2.4, 0.06, new THREE.MeshStandardMaterial({ color: 0xb08040 })); scene.add(m); doors.set(o.id, m);
  m.visible = (OBJ.door.blocksSightWhen as readonly string[]).includes(o.state);
}
objs.onChange = (id, st, def) => {
  if (world) { world.setObjectState(id, st); return; }
  if (def.kind === 'door') doors.get(id)!.visible = (OBJ.door.blocksSightWhen as readonly string[]).includes(st);
  else if (def.kind === 'lightSwitch') marks.get(id)!.scale.setScalar(st === 'on' ? 2 : 1);
};

const input = new InputState();
bindKeyboardMouse(input, renderer.domElement);
const touch = params.has('touch') || matchMedia('(pointer: coarse)').matches ? new TouchControls(input, lines.ui, document.body) : null;
const spawnRoom = fl.rooms.find((r) => r.type === 'classroom')!;
const door = spawnRoom.doors[0]!;
const hud = document.createElement('div');
hud.style.cssText = 'position:fixed;left:12px;bottom:12px;color:#fff;font:14px monospace;pointer-events:none;text-shadow:0 0 3px #000';
document.body.append(hud);
const log: string[] = [];
let chaser: LocalChaser | null = null;
const px = params.get('x'), pz = params.get('z');
const spawn = { floor: floorId, pos: px && pz ? { x: Number(px), z: Number(pz) } : { x: door.pos.x, z: door.pos.z + (door.pos.z < 5 ? -1.2 : 1.2) }, yaw: params.has('yaw') ? Number(params.get('yaw')) : door.pos.z < 5 ? Math.PI : 0 };
const pc = new PlayerController(layout, camera, input, objs, spawn, {
  onNoise: (n) => { log.push(`noise ${n.kind}`); chaser?.pushNoise(n); }, onLand: () => log.push('land'), onHide: (s) => log.push(`hide ${s}`),
  onResult: (d, a, r) => log.push(`${d.kind}.${a} ${r}`),
  onFloorChange: (id) => { log.push(`floor ${id}`); if (world) { world.setFloor(id); art.setFloorY(world.floorY); } },
});
if (world) pc.setTerrain(world);
objs.onNoise = (n) => { log.push(`noise ${n.kind}`); chaser?.pushNoise(n); };

// 추격자(T1-4): ?chaser=0 으로 끈다
const audio = new GameAudio();
if (params.get('chaser') !== '0') {
  const view = new ChaserView(art, scene, audio, (f) => getFloor(layout, f).y);
  const cut = new CaughtCut({ lines: lines.caughtSelf, restart: lines.ui.restart }, () => audio.play('cocoaChime'));
  chaser = new LocalChaser(layout, objs, pc, view, audio, new Subtitle(), new EdgeSqueeze(), cut, lines, spawn);
}
(window as unknown as Record<string, unknown>).__player = { world, pc, objs, input, log, get chaser() { return chaser; } };

let last = performance.now();
renderer.setAnimationLoop((t) => {
  const dt = (t - last) / 1000; last = t;
  objs.update(dt);
  world?.update(dt, t / 1000, camera.position);
  if (!chaser?.frozen) pc.update(dt);
  chaser?.update(dt, camera);
  touch?.setPrompt(pc.prompt ? (lines.ui.act as Record<string, string>)[pc.prompt.key] ?? null : null);
  touch?.sync(pc.stamina, pc.crouching);
  hud.textContent = `${pc.floorId} y${camera.position.y.toFixed(2)} (${pc.pos.x.toFixed(1)}, ${pc.pos.z.toFixed(1)}) stam ${(pc.stamina * 100) | 0}% ${pc.crouching ? 'crouch ' : ''}${pc.running ? 'run ' : ''}${pc.prompt ? '> ' + pc.prompt.key : ''}\n${log.slice(-4).join(' | ')}`;
  art.frame(dt, t / 1000);
});
