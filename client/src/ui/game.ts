// The 3D game after 'start': day cut (transition.ts) -> B0 -> night (night.ts). The heavy half (renderer, world, characters, shaders) is
// built by prepare.ts while the class waits (T5-85); this puts the class on it. The waiting screen is 2D and draws nothing (GDD 3-1).
// lobby.ts hands over here with what it already saw.
import { DIFFICULTY, WAY_LEVEL, type Difficulty } from '@sehwa/shared/constants';
import { sightWalls } from '@sehwa/shared/interactables';
import { getFloor } from '@sehwa/shared/layout';
import type { ObjState, FloorId } from '@sehwa/shared/types';
import type { PlayerInfo, RoomMode } from '@sehwa/shared/protocol';
import type { fakeNet } from './fakeNet';
import { actOf, quality } from '../art';
import { MIN_FRAME_MS } from '../art/quality';
import { createPerf } from './perf';
import { createAmbience } from '../audio/ambience';
import { awayMusic, nightFloor } from '../audio/scenes';
import { PlayerController, InputState, bindKeyboardMouse, type ObjectSync } from '../player';
import { TouchControls } from './touchControls';
import { createLookSpeed } from './lookSpeed';
import { colorOf, layout, rooms, solo, teamName, ui, type RoundNet, type Message, type Phase } from './session';
import { startFlow } from './transition';
import { createNight } from './night';
import { createMinimap } from './minimap';
import { createWorldPrompt } from './worldPrompt';
import { createNameTags } from './nameTags';
import { createFinale } from './finale';
import { createAfterEscape } from './afterEscape';
import { createMorning } from './morning';
import type { Snapshot } from './remote';
import { START_FLOOR, type Prepared } from './prepare';
import lines from '../../../data/lines.json';

export { prepareGame } from './prepare';

export interface GameStart {
  demo?: ReturnType<typeof fakeNet>;
  /** The 2D waiting screen element; the game removes it when the 3D takes over. */
  cover?: HTMLElement;
  /** performance.now() when this tab first saw the class had started */
  firstSeen: number;
  phase: Phase;
  players: PlayerInfo[];
  /** messages the waiting screen already received */
  intro?: Message<'intro'>;
  seat?: Message<'correct'>;
  story?: string;
  /** one school for everybody, or one per team (S setup while waiting, else welcome.mode) */
  mode?: RoomMode;
  /** the room's difficulty as of the hand-over (S setup while waiting, else welcome.difficulty) — T3-28 */
  difficulty?: Difficulty;
  stage?: Stage;
}

/** Whoever turns the scenes from outside: '스토리만 보기' (?mode=story, solo/story.ts, T5-112). A class has none. */
export interface Stage { ready(h: StageHandle): void; /** the button on the last card of the credits */ home(): void }
export interface StageHandle { root: HTMLElement; net: RoundNet; night: ReturnType<typeof createNight>; player: PlayerController; input: InputState; flow: ReturnType<typeof startFlow> }

export function startGame(root: HTMLElement, net: RoundNet, welcome: Message<'welcome'>, start: GameStart, ready: Prepared) {
  const { signal } = net;
  const demo = start.demo;
  const separate = (start.mode ?? welcome.mode) === 'separate';
  let players = start.players;
  const team = () => players.find(p => p.id === welcome.you)?.team ?? 0;
  const { scene, camera, renderer, art, world, audio, remote } = ready;
  const canvas = renderer.domElement;
  root.classList.add('lobby','dismissed');     // dismissed = HUD hidden until the night opens
  root.insertAdjacentHTML('beforeend', `<div class="tag team"><b></b></div>
    <div class="fade"></div><div class="caption" role="status"></div>
    <div class="hud-lines"><div class="speech" role="status"></div>
      <div class="paper tape hint" role="status"></div></div>`);
  root.prepend(canvas);
  const perf = createPerf(root, renderer, signal);
  quality.onChange(t => { if (t === 'low') perf.slow(); });     // T5-55: GPU note + ?perf readout
  net.on('snap', () => perf.snap(performance.now()));
  // The class is on the 5th floor from the first second (the cut is in the start classroom).
  const spawn = welcome.pos && welcome.pos.f === START_FLOOR ? welcome.pos
    : { f: START_FLOOR, ...firstClassroomCenter(), yaw: Math.PI / 2 };
  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth,innerHeight);
    art.resize(innerWidth,innerHeight);
  }
  resize();
  addEventListener('resize',resize,{ signal });
  visualViewport?.addEventListener('resize',resize,{ signal });
  addEventListener('orientationchange',resize,{ signal });
  const panel = root.querySelector<HTMLElement>('.team')!;
  const hint = root.querySelector<HTMLElement>('.hint')!;
  function roster() {
    panel.style.setProperty('--color', colorOf(team()));
    panel.querySelector('b')!.textContent = teamName(team());
  }
  roster();
  net.on('roster', m => { players = m.players; roster(); });
  net.on('setup', roster);      // the teacher renamed the team in the night (T5-105)

  // T5-23: one-line caption (3s) on every elevator call press, including during the cooldown.
  let elevatorTimer = 0;
  function elevatorNotice(id: string) {
    const cap = root.querySelector<HTMLElement>('.caption');
    if (cap) {
      cap.textContent = ui.elevatorCall;
      clearTimeout(elevatorTimer);
      elevatorTimer = window.setTimeout(() => { if (cap.textContent === ui.elevatorCall) cap.textContent = ''; }, 3000);
    }
    const f = layout.floors.find(fl => fl.objects.some(o => o.id === id));
    if (f) (world as { elevatorCalled?: (f: FloorId) => void }).elevatorCalled?.(f.id);
  }

  const states = new Map<string,ObjState>();
  for (const f of layout.floors) for (const o of f.objects) states.set(o.id,o.state);
  const sync: ObjectSync & { version: number } = {
    version:0, stateOf: id => states.get(id)!,
    request(def,action) {
      net.send({ t:'interact', id:def.id, action });
      night.noteInteract();
      if (def.kind === 'elevatorCall') elevatorNotice(def.id);
      return 'ok';
    }
  };
  function change(id:string,state:ObjState) {
    states.set(id,state); sync.version++; world.setObjectState(id,state);
  }
  net.on('obj', m => change(m.id,m.state));
  net.on('objs', m => m.s.forEach(([id,s])=>change(id,s)));

  // ---------- sounds that follow the server (docs/SOUND.md): obj = light switch, tap, snack; noise = doors, chalk, lift, failed puzzles ----------
  const objAt = new Map<string,{ id:string; kind:string; roomId:string; f:FloorId; x:number; z:number }>();
  for (const f of layout.floors) for (const o of f.objects) objAt.set(o.id,{ id:o.id, kind:o.kind, roomId:o.roomId, f:f.id, x:o.pos.x, z:o.pos.z });
  // lit-room hum and running taps follow the object states and the listener a few times a second (audio/ambience.ts)
  const ambience = createAmbience(objAt.values(),id => states.get(id));
  function ambienceTick() { ambience.update(player.floorId,world.roomAt(player.pos.x,player.pos.z).id,player.pos.x,player.pos.z); }
  net.on('obj', m => {
    const o = objAt.get(m.id);
    if (!o || o.f !== player.floorId) return;
    const at = { x:o.x, z:o.z };
    if (o.kind === 'lightSwitch') audio.sample(m.state === 'on' ? 'switch-on' : 'switch-off', at);
    else if (o.kind === 'snack' && m.state === 'taken') audio.sample('snack');
    if (o.kind === 'faucet' || o.kind === 'lightSwitch') ambienceTick();
  });
  net.on('noise', m => {
    if (m.f !== player.floorId) return;
    const at = { x:m.x, z:m.z };
    switch (m.kind) {
      case 'door': audio.sample('slide', at); break;
      case 'doorSlam': audio.sample('rail', at); audio.sample('slam', at, { delay:.8 }); break;
      case 'chalk': audio.sample('chalk-hit', at); break;
      case 'elevator': audio.sample('ding', at); break;
      case 'puzzleFail': audio.sample('drum', at); break;
      default: break;
    }
  });
  function hideSound(spot: string | null) {
    if (spot === null) { audio.sample('fabric', undefined, { db:-4 }); return; }
    const room = layout.floors.flatMap(f => f.rooms).find(r => spot.startsWith(`${r.id}-h`));
    // classroom -h2 = the cleaning-tool cabinet, wc = stall door: a locker; the rest (lectern, bench, shelves, curtain) is cloth
    if (room && ((room.type === 'classroom' && spot.endsWith('-h2')) || room.type === 'wc')) { audio.sample('locker-open'); audio.sample('locker-close',undefined,{ delay:.7 }); }
    else audio.sample('fabric');
  }

  const input = new InputState();
  const touch = new TouchControls(input,ui,root);
  const unbind = bindKeyboardMouse(input,canvas);
  createLookSpeed(root, signal, welcome.free ? { alone: () => players.filter(p => p.team === team() && p.state !== 'asleep').length < 2, go: () => net.send({ t: 'back', stay: false }) } : undefined);
  signal.addEventListener('abort', () => {
    unbind();
    touch.dispose();
    flow.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }, { once:true });
  const player: PlayerController = new PlayerController(layout,camera,input,sync,{floor:spawn.f,pos:{x:spawn.x,z:spawn.z},yaw:spawn.yaw},{
    onHide: spot => { net.send({t:'hide',spot}); hideSound(spot); },
    beforeInteract: p => night.puzzle.interact(p, !!player.hiddenIn) || night.teachers.press(), onLoot: kind => { if (kind === 'chalk') audio.sample('chalk-pickup'); },
    onLocked: def => audio.sample('door-locked', { x:def.pos.x, z:def.pos.z }),
    onFloorChange: id => { world.setFloor(id); art.setFloorY(world.floorY); art.setAct(actOf(id)); nightFloor(actOf(id)); ambience.reset(); }
  });
  player.setTerrain(world);
  player.hideView.attach();
  signal.addEventListener('abort', () => player.hideView.detach(), { once:true });
  // T3-28: stamina follows the room's difficulty (fixed once the class starts); a missing value = an old server = normal
  //  T5-105: with a school per team it is the team's own, and the teacher may ease it in the night; moving to another team changes it too
  const teamLevel = () => (separate ? rooms.get(team())?.level : undefined) ?? start.difficulty ?? welcome.difficulty ?? 'normal';
  function tuneStamina() {
    const tune = DIFFICULTY[teamLevel()];
    player.staminaS = tune.STAMINA_S; player.staminaRegenS = tune.STAMINA_REGEN_S;
  }
  tuneStamina();
  net.on('setup', tuneStamina); net.on('roster', tuneStamina);

  let chaserFloor: FloorId | undefined;   // server chaserHint: the chaser's real floor (it may only be visible on the stairs)
  net.on('chaserHint', m => { chaserFloor = m.floor; });
  const minimap = createMinimap(root, { net, welcome, remote, players: () => players, signal: net.signal, goal: () => night.goal, path: () => night.way.path, led: () => teamLevel() === WAY_LEVEL });
  let lastSnap: Snapshot | null = null;   // fake net: no interpolation, draw the raw snap
  net.on('snap', m => { lastSnap = m; });
  const flow = startFlow({
    root, scene, camera, art, world, remote, audio, net, welcome, cover: start.cover,
    firstSeen: start.firstSeen, phase: start.phase, intro: start.intro, seat: start.seat, story: start.story,
    myTeam: team, stateOf: id => states.get(id)!,
    onNight: (spawnMsg, late) => {
      input.drop();     // whatever the fingers did during the cut is not the player's move
      if (after.active) return;      // reloaded after my team got out, and the pause ended only now: the follow view owns the 3D
      night.start(spawnMsg, late);
    },
  });
  const worldPrompt = createWorldPrompt(root,camera,() => input.pressInteract());
  // T5-124: the others' names above their heads, not through walls or closed doors
  const names = createNameTags(root,camera);
  let sightOf = '', sight: ReturnType<typeof sightWalls> = [];
  function nameStep(dt:number) {
    const key = `${player.floorId}|${sync.version}`;
    if (key !== sightOf) { sightOf = key; sight = sightWalls(getFloor(layout,player.floorId),id => states.get(id)); }
    names.update(dt,remote,players,player.hiddenIn ? player.eyeAt : player.pos,sight);
  }
  const night = createNight({
    root, net, welcome, separate, art, world, player, input, chaserFloor: () => chaserFloor, touch, remote, audio, hint, worldPrompt, camera,
    hideStory: after => flow.hideStory(after), teamBoard: clue => flow.teamBoard(clue), players: () => players, stateOf: id => states.get(id)!, map: minimap, level: teamLevel
  });
  // T4-3: the ending (B5 door, B6 checklist, B7 epilogue) is a 2D paper layer; the morning cut is the only 3D part after the end
  let seatPos: { x: number; z: number } | null = start.seat ? { x: start.seat.x, z: start.seat.z } : welcome.pos ? { x: welcome.pos.x, z: welcome.pos.z } : null;
  net.on('correct', m => { if (m.why === 'spawn') seatPos = { x: m.x, z: m.z }; });
  const fadeEl = root.querySelector<HTMLElement>('.fade')!;
  const morning = createMorning({
    scene, camera, art, world, remote, audio, seat: () => seatPos, self: welcome.you, players: () => players,
    fade: (black, seconds) => { fadeEl.style.transitionDuration = `${seconds}s`; root.classList.toggle('blackout', black); },
  });
  // T4-10: once my team is out I follow the chaser; the game frame below stops while that view is up
  const after = createAfterEscape({ root, net, me: welcome.you, separate, players: () => players, states: () => states, version: () => sync.version, book: () => night.puzzle.toggleNight(), fresh: () => night.fresh, stage: { scene, camera, renderer, art, world, remote } });
  const follow = () => { audio.setListener({ x: 1e5, z: 1e5 }, 0); after.start(); awayMusic(); };     // I am outside: nothing in there is heard from where I stood
  const iAmOut = () => players.find(p => p.id === welcome.you)?.state === 'escaped';
  // a tab that (re)loads after my team got out has no B5: the roster says so and no door scene started
  const checkOut = () => { if (iAmOut() && !finale.shown) setTimeout(() => { if (!finale.shown && iAmOut()) { finale.skipDoor(); follow(); } }, 1500); };
  net.on('roster', checkOut);
  const finale = createFinale({
    root, net, audio, me: welcome.you, team, players: () => players, signal, separate, afterDoor: follow, friends: () => night.teachers.found,
    free: !!welcome.free,
    acts: solo ? [{ text: lines.credits.home, run: () => (start.stage ? start.stage.home() : location.reload()) }]
      : welcome.free ? [{ text: ui.free.again, run: () => net.send({ t: 'back', stay: true }) }, { text: ui.free.rooms, run: () => net.send({ t: 'back', stay: false }) }] : [],
    morning: (buns, done) => { root.querySelector<HTMLElement>('.caption')!.textContent = ''; flow.boardMode('morning'); morning.start(buns, done); },
  });
  start.stage?.ready({ root, net, night, player, input, flow });
  // ?debug=1: handles for the Playwright net test (tools/night-stage2.ts)
  if (new URLSearchParams(location.search).get('debug') === '1') Object.assign(window,{ __sehwa:{ net:demo, player, remote, night, world, input, flow, finale, morning } });

  // T3-21d: compile every shader now, in parallel (KHR_parallel_shader_compile), while the 2D cover / black screen is in front.
  //  Drawing a material whose shader is not ready blocks the main thread until it is (3~4 s on the first cut frame), so nothing is
  //  drawn and the cut clock does not show a frame until then (the cut keeps its own clock: it resumes at the right second, black
  //  until then, and late lines are still shown). art.compile also waits for the tile textures (a late map recompiles the floors).
  //  Capped so a bad driver or a slow network cannot hold the screen black.
  let warm = false;
  const warmed = () => { warm = true; };
  art.compile().then(warmed,warmed);
  setTimeout(warmed,10000);

  let sampleFrom = 0;
  let prev = performance.now(), time = 0, preset = '', ambienceAcc = 0, frames = 0;
  function frame(now:number) {
    if (signal.aborted) return;
    requestAnimationFrame(frame);
    if (now - prev < MIN_FRAME_MS) return;     // T5-55: 144 Hz screens draw every other frame (dt keeps growing meanwhile)
    const dt = Math.min(.1,(now-prev)/1000);
    prev = now;
    perf.frame(now);
    if (!flow.ended && !flow.paused && !after.active && warm) { sampleFrom ||= now; quality.sample(dt*1000, now - sampleFrom); }
    if (flow.ended || after.active) names.hide();
    if (flow.ended) {     // after the end only the morning cut draws (finale.ts); the rest is paper over black
      if (morning.active && warm) { time += dt; morning.tick(dt,now); world.update(dt,time,camera.position); art.frame(dt,time); }
      return;
    }
    if (after.active) return;     // T4-10: only the follow view draws (afterEscape.ts)
    if (flow.paused) { input.drop(); if (night.active && minimap.isOpen) { night.still(); minimap.update(now, player); } return; }      // the paused sound is handled by the flow (pauseSound); the map still opens (T5-110)
    if (flow.waiting && !night.active) return;   // waiting: the 2D screen is in front, draw nothing
    if (!warm) return;
    time += dt;
    if (flow.cutting) {
      flow.tick(dt,now);
      if ((frames = (frames + 1) % 6) === 0) remote.prebuild(players, welcome.you);     // whoever got a team only at 'start' (T5-85): one body at a time, before the night shows them all
    }
    // real net: remote players and the chaser drawn NET.INTERP_MS behind the server, blended between snaps
    const smooth = net.live?.getInterpolated(now) ?? null;
    const eye = flow.cutting ? camera.position : { x:player.pos.x, z:player.pos.z };
    audio.setListener(eye,flow.cutting ? camera.rotation.y : player.yaw);
    night.update(dt,now,smooth?.ts ?? null);
    if (night.active && (ambienceAcc += dt) >= .25) { ambienceAcc = 0; ambienceTick(); }
    const room = world.roomAt(eye.x,eye.z);
    if (room.type !== preset) { preset = room.type; art.applyRoomPreset(preset); }
    if (!flow.cutting) remote.update(dt,smooth ?? lastSnap,{ floor:player.floorId, x:player.pos.x, z:player.pos.z, self:welcome.you, floorY:world.floorY, eyeY:camera.position.y, chaserFloor, pxWorld:2*Math.tan(camera.fov*Math.PI/360)/Math.max(1,innerHeight) },players);
    if (night.active) { minimap.update(now, player); nameStep(dt); }
    world.update(dt,time,camera.position);
    art.frame(dt,time);
  }
  player.update(0);
  // this tab was reloaded after my team got out: welcome already says so, and the team's status that follows it is old news, not the door opening now
  if (welcome.players.find(p => p.id === welcome.you)?.state === 'escaped') { finale.skipDoor(); setTimeout(() => { if (!signal.aborted) follow(); }, 1500); }
  else checkOut();
  requestAnimationFrame(frame);
}

function firstClassroomCenter() {
  const r = layout.floors.find(f => f.id === START_FLOOR)!.rooms.find(room => room.type === 'classroom')!;
  return { x: (r.rect.x0 + r.rect.x1) / 2, z: (r.rect.z0 + r.rect.z1) / 2 };
}
