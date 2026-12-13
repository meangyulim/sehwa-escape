import * as THREE from 'three';
import { CHASER, NET, PLAYER, RULES, WORLD } from '@sehwa/shared/constants';
import { getFloor } from '@sehwa/shared/layout';
import type { ObjState, InteractableDef, FloorId } from '@sehwa/shared/types';
import type { fakeNet } from './fakeNet';
import { createArt } from '../art';
import { GameAudio } from '../audio/gameAudio';
import { createWorld } from '../world';
import { PlayerController, InputState, bindKeyboardMouse, type ObjectSync } from '../player';
import { TouchControls } from './touchControls';
import { colors, floor, layout, ui, teamName, teamOf, label, full, type RoundNet, type Message } from './session';
import { dismissal } from './transition';
import { createNight } from './night';
import { createMinimap } from './minimap';
import { RemoteView, type Snapshot } from './remote';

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

export function showLobby(root: HTMLElement, net: RoundNet, welcome: Message<'welcome'>, demo?: ReturnType<typeof fakeNet>) {
  const { signal } = net;
  const spawn = welcome.pos!;
  const count = () => demo?.count ?? RULES.MAX_TEAMS;
  let players = welcome.players;
  const team = () => players.find(p => p.id === welcome.you)?.team ?? 0;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(68,1,.04,180);
  const renderer = new THREE.WebGLRenderer({ antialias: false });
  const canvas = renderer.domElement;
  root.classList.add('lobby');
  root.innerHTML = `<div class="tag team"><b></b></div>
    <div class="fade"></div><div class="caption" role="status"></div>
    <div class="hud-lines"><div class="speech" role="status"></div>
      <div class="paper tape hint" role="status"></div></div>`;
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
  addEventListener('resize',resize,{ signal });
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
  const unbind = bindKeyboardMouse(input,canvas);
  signal.addEventListener('abort', () => {
    unbind();
    touch.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }, { once:true });
  const player = new PlayerController(layout,camera,input,sync,{floor:spawn.f,pos:{x:spawn.x,z:spawn.z},yaw:spawn.yaw},{
    onHide: spot => net.send({t:'hide',spot}), onLand: () => net.send({t:'land'}),
    onFloorChange: id => { world.setFloor(id); art.setFloorY(world.floorY); }
  });
  player.setTerrain(world);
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
  // Day chaser in front of the student: 'interact' with nothing else to do greets her (P-14).
  const bowable = () => remote.dayChaserNear(player.pos.x,player.pos.z,CHASER.GREET_DIST);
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
    } else if (edges.interact) {
      if (!player.prompt && !seat && bowable()) net.send({t:'greet'});
      else input.pressInteract();
    }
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
    const key = seated ? 'seat.stand' : near ? 'seat.sit' : player.prompt?.key ?? (bowable() ? 'greet' : undefined);
    touch.setPrompt(key && !blocked ? (ui.act as Record<string,string>)[key] ?? null : null);
    touch.sync(player.stamina,player.crouching,audio.volume);
    const text = blocked ? ui.teamFull : performance.now() < until ? notice : ui.hints[step] ?? '';
    if (hint.textContent !== text) hint.textContent = text;
  }

  const audio = new GameAudio();
  const remote = new RemoteView(art,scene,audio,f => getFloor(layout,f).y,(x,z,nearY) => world.groundAt(x,z,nearY));
  let chaserFloor: FloorId | undefined;   // server chaserHint: the chaser's real floor (it may only be visible on the stairs)
  net.on('chaserHint', m => { chaserFloor = m.floor; });
  const minimap = createMinimap(root, { net, welcome, remote, players: () => players });
  let lastSnap: Snapshot | null = null;   // fake net: no interpolation, draw the raw snap
  net.on('snap', m => { lastSnap = m; });
  const transition = dismissal(root,art,net,welcome);
  const night = createNight({
    root, net, welcome, art, world, player, touch, remote, audio, hint,
    hideStory: () => transition.hideStory(), players: () => players, stateOf: id => states.get(id)!
  });
  net.on('correct', m => {
    if (night.active) return;          // night handles its own corrections (floor changes, caught, release)
    if (m.why === 'spawn' && !transition.day) return;
    seated = undefined;
    player.teleport(m.f,{x:m.x,z:m.z});
    if (m.yaw !== null) player.yaw = m.yaw;
  });
  // ?debug=1: handles for the Playwright net test (tools/night-stage2.ts)
  if (new URLSearchParams(location.search).get('debug') === '1') Object.assign(window,{ __sehwa:{ net:demo, player, remote, night, world, input } });
  // The dusk fade ended and the screen is black: the server's night is already running, join it.
  addEventListener('sehwa:B0', e => {
    seated = undefined;
    night.start((e as CustomEvent<{ spawn?: Message<'correct'> }>).detail.spawn);
  }, { signal });
  let prev = performance.now(), lastSent = 0, time = 0, preset = '';
  function frame(now:number) {
    const dt = Math.min(.1,(now-prev)/1000);
    prev = now;
    if (signal.aborted || transition.ended) return;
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
    // real net: remote players and the chaser drawn NET.INTERP_MS behind the server, blended between snaps
    const smooth = net.live?.getInterpolated(now) ?? null;
    audio.setListener(player.pos,player.yaw);
    night.update(dt,now,smooth?.ts ?? null);
    const room = world.roomAt(player.pos.x,player.pos.z);
    if (room.type !== preset) { preset = room.type; art.applyRoomPreset(preset); }
    remote.update(dt,smooth ?? lastSnap,{ floor:player.floorId, x:player.pos.x, z:player.pos.z, self:welcome.you, floorY:world.floorY, chaserFloor },players);
    minimap.update(now, player, seated?.pos);
    world.update(dt,time,camera.position);
    art.frame(dt,time);
  }
  player.update(0);
  requestAnimationFrame(frame);
}
