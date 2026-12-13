import * as THREE from 'three';
import { sightWalls } from '@sehwa/shared/interactables';
import { getFloor } from '@sehwa/shared/layout';
import { STATE_CODE, type PlayerInfo, type WatchTarget } from '@sehwa/shared/protocol';
import type { FloorId, ObjState, Segment } from '@sehwa/shared/types';
import { createArt } from '../art';
import { GameAudio } from '../audio/gameAudio';
import { createWorld } from '../world';
import { RemoteView, type Snapshot } from './remote';
import { cameraReach } from './cameraReach';
import { layout, ui, type Phase } from './session';

// Loaded on first watch only. No student controller, HUD, puzzles or input.
export function createSpectatorScene(panel: HTMLElement) {
  const renderer = new THREE.WebGLRenderer({antialias:false});
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(64,1,.04,180);
  const art = createArt(renderer,scene,camera);
  const world = createWorld(layout,art,'3F');
  scene.add(world.root);
  panel.prepend(renderer.domElement);
  const groundAt = (x:number,z:number,y?:number) => world.groundAt(x,z,y);
  const remote = new RemoteView(art,scene,new GameAudio({ silent:true }),f => getFloor(layout,f).y,groundAt);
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
    if (width !== innerWidth || height !== innerHeight) {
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
      preset = '';
    }
    const room = world.roomAt(x,z);
    if (preset !== room.type) { preset = room.type; art.applyRoomPreset(preset); }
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
  return {draw,reset() { last = 0; }, dispose() { renderer.dispose(); renderer.forceContextLoss(); }};
}
