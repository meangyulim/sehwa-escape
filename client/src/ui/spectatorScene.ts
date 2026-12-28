import * as THREE from 'three';
import { sightWalls } from '@sehwa/shared/interactables';
import { getFloor } from '@sehwa/shared/layout';
import { STATE_CODE, type PlayerInfo, type WatchTarget } from '@sehwa/shared/protocol';
import type { FloorId, ObjState, Segment } from '@sehwa/shared/types';
import { actOf, createArt } from '../art';
import { GameAudio } from '../audio/gameAudio';
import { createWorldSteps } from '../world';
import type { Prepared } from './prepare';
import { RemoteView, type Snapshot } from './remote';
import { cameraReach } from './cameraReach';
import { createSpectatorSound } from './spectatorSound';
import { layout, ui, type Phase } from './session';

/** What a spectator draws with. The teacher's desk builds its own (buildStage); a student who got out lends the game that is already on
 *  the device (T5-104): a second school beside the first was too much memory for a phone and left the view black. */
export type Stage = Pick<Prepared,'scene'|'camera'|'renderer'|'art'|'world'|'remote'> & { audio?: GameAudio };

const START: FloorId = '5F';
/** Steps of the build today. Only the percentage uses it, so being a little off is harmless. */
const STEPS = 560;

function* stageSteps(made: (r: THREE.WebGLRenderer) => void): Generator<void, Stage, void> {
  const renderer = new THREE.WebGLRenderer({antialias:false});
  made(renderer);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(64,1,.04,180);
  yield;
  const art = createArt(renderer,scene,camera);
  yield;
  const world = yield* createWorldSteps(layout,art,START);
  scene.add(world.root);
  const audio = new GameAudio();
  const remote = new RemoteView(art,scene,audio,f => getFloor(layout,f).y,(x,z,y) => world.groundAt(x,z,y));
  return { scene, camera, renderer, art, world, remote, audio };
}

/** Build the school in short slices so the desk keeps answering. hurry() = the teacher is already looking at the empty view. */
export async function buildStage(o: { signal: AbortSignal; hurry(): boolean; progress(p: number): void }): Promise<Stage | null> {
  let gl: THREE.WebGLRenderer | null = null;
  const drop = () => { gl?.dispose(); gl?.forceContextLoss(); return null; };
  const it = stageSteps(r => { gl = r; }), t = new MessageChannel(), waiting: Array<() => void> = [];
  t.port1.onmessage = () => waiting.shift()?.();
  for (let n = 0;;) {
    const from = performance.now();
    do {
      if (o.signal.aborted) return drop();
      const r = it.next();
      n++;
      if (!r.done) continue;
      // every shader now, in parallel where the driver can: the first picture is not another block
      await Promise.race([r.value.art.compile().catch(() => undefined), new Promise(q => { setTimeout(q,10000); })]);
      if (o.signal.aborted) return drop();
      o.progress(1);
      return r.value;
    } while (performance.now()-from < (o.hurry() ? 45 : 9));
    o.progress(Math.min(.95,n/STEPS));
    await new Promise<void>(q => { waiting.push(q); t.port2.postMessage(0); });
  }
}

/** No student controller, HUD, puzzles or input. lent = the stage belongs to the game: its size and its end are the game's business. */
export function createSpectatorScene(panel: HTMLElement, stage: Stage, lent = false) {
  const { renderer, camera, art, world, remote } = stage;
  const sound = !lent && stage.audio ? createSpectatorSound(stage.audio) : undefined;
  const fov = camera.fov;
  camera.fov = 64;
  camera.updateProjectionMatrix();
  panel.prepend(renderer.domElement);
  const groundAt = (x:number,z:number,y?:number) => world.groundAt(x,z,y);
  let floor: FloorId | undefined, day: boolean | undefined, preset = '';
  let revision = -1, walls: Segment[] = [];
  let width = 0, height = 0;
  let time = 0, last = 0, yaw = 0, reach = 0, eye = 0;
  const previous = new THREE.Vector3(), pos = new THREE.Vector3();
  const applied = new Map<string,ObjState>();

  function draw(now: number, target: WatchTarget, snap: Snapshot, players: PlayerInfo[], phase: Phase,
    states: Map<string,ObjState>, version: number) {
    const pose = 'p' in target ? snap.p.find(p => p[0] === target.p) : undefined;
    if ('p' in target ? !pose : !snap.c) return;
    const x = pose ? pose[1] : snap.c![0], z = pose ? pose[2] : snap.c![1];
    const dt = last ? Math.min(.1,(now-last)/1000) : 0;
    time += dt;
    if (!lent && (width !== innerWidth || height !== innerHeight)) {
      width = innerWidth; height = innerHeight;
      camera.aspect = width/height;
      camera.updateProjectionMatrix();
      const scale = Math.min(1,Math.sqrt(1280*800/(width*height)));
      const w = Math.round(width*scale), h = Math.round(height*scale);
      renderer.setSize(w,h,false);
      art.resize(w,h);
      renderer.domElement.style.width = renderer.domElement.style.height = '100%';
    }
    if (floor !== snap.f) {
      floor = snap.f;
      world.setFloor(floor);
      art.setFloorY(world.floorY);
      art.setAct(actOf(floor),true);
      applied.clear();
      revision = -1;
      preset = '';
    }
    if (revision !== version) {
      const level = getFloor(layout,floor);
      // objs contains only differences from the initial layout. Restore defaults
      // as well, so that a different team's open doors don't leak across worlds.
      for (const o of level.objects) {
        const state = states.get(o.id) ?? o.state;
        if (applied.get(o.id) === state) continue;
        world.setObjectState(o.id,state);
        applied.set(o.id,state);
      }
      walls = sightWalls(level,id => states.get(id));
      revision = version;
    }
    if (day !== (phase === 'lobby')) {
      day = phase === 'lobby';
      art.setTimeOfDay(day ? 'day' : 'night',true);
      if (lent) art.setFlashlight(false);     // my own torch hangs on this camera
      preset = '';
    }
    const room = world.roomAt(x,z);
    if (preset !== room.type) { preset = room.type; art.applyRoomPreset(preset); }
    sound?.frame(dt,target,snap,{x,z},yaw,room.id,states);
    remote.update(dt,snap,{floor,x,z,self:0,floorY:world.floorY,spectator:{student:pose?.[0],groundAt}},players);
    const body = remote.body(pose?.[0] ?? 0);
    if (!body) return;
    // The chaser's character is nested under a moving group.
    body.getWorldPosition(pos);
    const seated = pose?.[4] === STATE_CODE.caught;
    // Seats back up against the wall. Look across the table to keep the mug in view.
    const heading = body.rotation.y + (seated ? .48 : Math.PI);
    const snapTo = !last || previous.distanceToSquared(pos) > 9;
    const blend = snapTo ? 1 : 1-Math.exp(-dt*9);
    yaw += Math.atan2(Math.sin(heading-yaw),Math.cos(heading-yaw))*blend;
    const dx = Math.sin(yaw), dz = Math.cos(yaw);
    const limit = cameraReach(walls,pos,dx,dz,seated ? 2.1 : 3.05);
    // Pull in immediately, ease out only when the obstruction clears.
    reach = Math.min(limit,reach+(limit-reach)*blend);
    eye += (pos.y+(seated ? 1.95 : 2.32)-eye)*blend;
    camera.position.set(pos.x+dx*reach,eye,pos.z+dz*reach);
    camera.lookAt(pos.x-dx*.24,pos.y+(seated ? .83 : 1.14),pos.z-dz*.24);
    previous.copy(pos);
    last = now;
    world.update(dt,time,camera.position);
    art.frame(dt,time);
    return pose ? ui.watchState[pose[4]] : ui.alerts[snap.c![3]];
  }
  return {draw,sound,reset() { last = 0; }, dispose() {
    if (lent) { camera.fov = fov; camera.updateProjectionMatrix(); return; }
    renderer.dispose(); renderer.forceContextLoss();
  }};
}
