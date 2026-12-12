import * as THREE from 'three';
import { NET, PLAYER, RULES, WORLD } from '@sehwa/shared/constants';
import type { ObjState, InteractableDef } from '@sehwa/shared/types';
import type { fakeNet } from './fakeNet';
import type { GameNet } from '../net';
import { createArt, type Character } from '../art';
import { createWorld } from '../world';
import { PlayerController, InputState, bindKeyboardMouse, type ObjectSync } from '../player';
import { TouchControls } from './touchControls';
import { colors, floor, layout, ui, teamName, teamOf, label, full, type Net, type Message } from './session';
import { dismissal } from './transition';

function signs(scene: THREE.Scene) {
  const group = new THREE.Group();
  scene.add(group);
  for (const room of floor.rooms) {
    const n = teamOf(room.id, RULES.MAX_TEAMS);
    if (!n) continue;
    const paper = document.createElement('canvas');
    paper.width = 256; paper.height = 192;
    const c = paper.getContext('2d')!;
    c.fillStyle = colors[n]!;
    c.fillRect(0,0,256,192);
    c.fillStyle = '#fff3d8';
    c.fillRect(12,12,232,168);
    c.fillStyle = '#1b2a4a';
    c.textAlign = 'center';
    c.font = '900 108px "Sehwa Serif", "Sehwa Sans", "Malgun Gothic", serif';
    c.fillText(teamName(n),128,133);
    c.fillStyle = '#d7bb88';
    c.fillRect(84,0,88,22);
    const map = new THREE.CanvasTexture(paper);
    map.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshBasicMaterial({ map, toneMapped: false });
    for (const [i,d] of room.doors.entries()) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(.57,.43),material);
      sign.rotation.y = Math.PI;
      sign.position.set(d.pos.x+(i ? -1 : 1)*(WORLD.DOOR_W/2+.42),floor.y+1.65,d.pos.z-.135);
      sign.userData.team = n;
      group.add(sign);
    }
  }
  return (count: number) => { for (const s of group.children) s.visible = s.userData.team <= count; };
}

export function showLobby(root: HTMLElement, net: Net, welcome: Message<'welcome'>, demo?: ReturnType<typeof fakeNet>) {
  const spawn = welcome.pos!;
  const count = () => demo?.count ?? RULES.MAX_TEAMS;
  let players = welcome.players;
  const team = () => players.find(p => p.id === welcome.you)?.team ?? 0;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(68,1,.04,180);
  const renderer = new THREE.WebGLRenderer({ antialias: false });
  const canvas = renderer.domElement;
  root.classList.add('lobby');
  root.innerHTML = `<div class="tag team"><b></b></div><div class="paper tape hint" role="status"></div>
    <div class="fade"></div><div class="caption" role="status"></div>`;
  root.prepend(canvas);
  const art = createArt(renderer, scene, camera);
  const world = createWorld(layout, art, spawn.f);
  scene.add(world.root);
  art.setFloorY(world.floorY);
  art.setTimeOfDay('day',true);
  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth,innerHeight);
    art.resize(innerWidth,innerHeight);
  }
  resize();
  addEventListener('resize',resize);
  const updateSigns = signs(scene);
  const hint = root.querySelector<HTMLElement>('.hint')!;
  const panel = root.querySelector<HTMLElement>('.team')!;
  let step = team() ? 3 : 0, notice = '', until = 0;
  function toast(text: string) { notice = text; until = performance.now()+2400; }
  function roster() {
    panel.style.setProperty('--color',colors[team()]!);
    panel.querySelector('b')!.textContent = teamName(team());
    if (team()) step = 3;
    updateSigns(count());
  }
  roster();
  net.on('roster', m => {
    const old = team();
    players = m.players;
    if (team() && team() !== old) toast(label(ui.teamJoined,team()));
    roster();
  });
  net.on('error', m => toast(m.code === 'full' ? ui.teamFull : ui[m.code]));

  const states = new Map<string,ObjState>();
  for (const f of layout.floors) for (const o of f.objects) states.set(o.id,o.state);
  const sync: ObjectSync & { version: number } = {
    version:0, stateOf: id => states.get(id)!,
    request(def,action) {
      net.send({ t:'interact', id:def.id, action });
      if (def.kind === 'door' && action === 'open') step = Math.max(step,2);
      return 'ok';
    }
  };
  function change(id:string,state:ObjState) {
    states.set(id,state); sync.version++; world.setObjectState(id,state);
  }
  net.on('obj', m => change(m.id,m.state));
  net.on('objs', m => m.s.forEach(([id,s])=>change(id,s)));

  const input = new InputState();
  const touch = new TouchControls(input,ui,root);
  bindKeyboardMouse(input,canvas);
  const player = new PlayerController(layout,camera,input,sync,{floor:spawn.f,pos:{x:spawn.x,z:spawn.z},yaw:spawn.yaw},{
    onHide: spot => net.send({t:'hide',spot}), onLand: () => net.send({t:'land'})
  });
  const chairs = floor.objects.filter(o => o.kind === 'chair');
  let seated: InteractableDef | undefined;
  function nearestSeat() {
    if (player.hiddenIn || player.airborne || player.busy || player.floorId !== floor.id) return;
    const room = world.roomAt(player.pos.x,player.pos.z);
    if (room.type !== 'classroom') return;
    if (player.prompt && player.prompt.def.kind !== 'chair') return;
    let nearest: InteractableDef | undefined;
    let distance: number = PLAYER.REACH;
    for (const o of chairs) {
      if (o.roomId !== room.id || states.get(o.id) !== 'upright') continue;
      const d = Math.hypot(o.pos.x-player.pos.x,o.pos.z-player.pos.z);
      if (d < distance) { nearest = o; distance = d; }
    }
    return nearest;
  }
  function isFull(n: number) { return n !== 0 && team() !== n && full(players,n,count()); }
  // Consume the seat action before the normal chair-push action, leaving other edges intact.
  function updateStudent(dt:number) {
    const edges = input.takeEdges();
    const seat = seated ?? nearestSeat();
    if (edges.interact && seat) {
      if (seated) seated = undefined;
      else {
        const n = teamOf(seat.roomId,count());
        if (isFull(n)) toast(ui.teamFull);
        else {
          seated = seat;
          player.yaw = Math.PI/2;
          player.pitch = 0;
          if (n && n !== team()) net.send({t:'team',team:n});
        }
      }
    } else if (edges.interact) input.pressInteract();
    if (seated) {
      const look = input.consumeLook();
      player.yaw += look.yaw;
      player.pitch = THREE.MathUtils.clamp(player.pitch+look.pitch,-1.35,1.35);
      camera.position.set(seated.pos.x, floor.y+1.12, seated.pos.z);
      camera.rotation.set(player.pitch,player.yaw,0,'YXZ');
    } else {
      if (edges.jump) input.pressJump();
      if (edges.crouch) input.pressCrouch();
      player.update(dt);
    }
    if (step === 0 && (Math.hypot(player.pos.x-spawn.x,player.pos.z-spawn.z) > .18 ||
        Math.abs(player.yaw-spawn.yaw) > .1)) step = 1;
    const near = seated ? undefined : nearestSeat();
    const blocked = near && isFull(teamOf(near.roomId,count()));
    const key = seated ? 'seat.stand' : near ? 'seat.sit' : player.prompt?.key;
    touch.setPrompt(key && !blocked ? (ui.act as Record<string,string>)[key] ?? null : null);
    touch.sync(player.stamina,player.crouching);
    const text = blocked ? ui.teamFull : performance.now() < until ? notice : ui.hints[step] ?? '';
    if (hint.textContent !== text) hint.textContent = text;
  }

  const others = new Map<number,{ ch:Character; team:number }>();
  const chaser = art.createCharacter('chaser');
  chaser.setCarry('folder');
  chaser.root.visible = false;
  scene.add(chaser.root);
  net.on('snap', m => {
    if (m.f !== player.floorId) return;
    for (const {ch} of others.values()) ch.root.visible = false;
    for (const [id,x,z,yaw,,pose] of m.p) {
      if (id === welcome.you) continue;
      const info = players.find(p=>p.id === id);
      if (!info) continue;
      let remote = others.get(id);
      if (!remote || remote.team !== info.team) {
        if (remote) scene.remove(remote.ch.root);
        remote = { ch:art.createCharacter('student',{team:info.team,style:info.style}),team:info.team };
        others.set(id,remote); scene.add(remote.ch.root);
      }
      const {ch} = remote;
      ch.root.position.set(x,world.floorY,z);
      ch.root.rotation.y = yaw;
      ch.root.visible = Math.hypot(player.pos.x-x,player.pos.z-z) < 20;
      ch.setState(pose === 2 ? 'crouch' : pose === 1 ? 'run' : 'idle');
    }
    chaser.root.visible = !!m.c;
    if (m.c) {
      chaser.root.position.set(m.c[0],world.floorY,m.c[1]);
      chaser.root.rotation.y = m.c[2];
      chaser.setState('walk');
    }
  });
  const transition = dismissal(root,art,net,welcome);
  net.on('correct', m => {
    if (m.why === 'spawn' && !transition.day) return;
    seated = undefined;
    player.teleport(m.f,{x:m.x,z:m.z});
    if (m.yaw !== null) player.yaw = m.yaw;
  });
  let prev = performance.now(), lastSent = 0, time = 0, preset = '';
  function frame(now:number) {
    const dt = Math.min(.1,(now-prev)/1000);
    prev = now;
    if (transition.stopped) return;
    requestAnimationFrame(frame);
    if (transition.paused) return;
    time += dt;
    if (transition.day) {
      updateStudent(dt);
      if (now-lastSent >= 1000/NET.POSE_HZ) {
        const pose = player.getPose();
        if (seated) Object.assign(pose,seated.pos,{ run:0, crouch:0 });
        net.send({t:'pose',...pose});
        lastSent = now;
      }
    }
    const room = world.roomAt(player.pos.x,player.pos.z);
    if (room.type !== preset) { preset = room.type; art.applyRoomPreset(preset); }
    // real net: remote players and the chaser drawn NET.INTERP_MS behind the server, blended between snaps
    const smooth = (net as Partial<Pick<GameNet,'getInterpolated'>>).getInterpolated?.(now);
    if (smooth && smooth.f === player.floorId) {
      for (const [id,x,z,yaw] of smooth.p) {
        const r = others.get(id);
        if (r) { r.ch.root.position.set(x,world.floorY,z); r.ch.root.rotation.y = yaw; }
      }
      if (smooth.c) { chaser.root.position.set(smooth.c[0],world.floorY,smooth.c[1]); chaser.root.rotation.y = smooth.c[2]; }
    }
    for (const {ch} of others.values()) if (ch.root.visible) ch.update(dt,0);
    if (chaser.root.visible) chaser.update(dt,PLAYER.WALK);
    world.update(dt,time,camera.position);
    art.frame(dt,time);
  }
  player.update(0);
  requestAnimationFrame(frame);
}
