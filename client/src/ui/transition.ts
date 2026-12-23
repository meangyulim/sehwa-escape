// Start flow after the teacher presses 'start' (GDD 3-2, STORY 4-1·5절 A0·B0, P-26):
//   2D waiting screen -> day cut (INTRO_S = 20s, fixed camera in my own seat) -> black -> B0 (night clock 0).
// The server decides when (S intro.at / nightAt, S phase). This module only plays the 20 seconds and hands over to the night.
// Joining late (more than INTRO_LATE_S into the cut: late entry, reconnect, a tablet that was still loading) skips the cut:
// the waiting screen stays until night begins and B0 plays from the own seat — same road for all of them.
import * as THREE from 'three';
import { RULES, WORLD } from '@sehwa/shared/constants';
import { startRoomOf } from '@sehwa/shared/memo';
import { CHASER_STATE } from '@sehwa/shared/protocol';
import type { FloorId, ObjState, RoomLayout } from '@sehwa/shared/types';
import lines from '../../../data/lines.json';
import type { Art } from '../art';
import type { GameAudio } from '../audio/gameAudio';
import type { World } from '../world';
import { createChalkBoard } from './chalk';
import { dayCut, pauseSound } from '../audio/scenes';
import type { RemoteView } from './remote';
import { layout, ui, type Message, type Phase, type RoundNet } from './session';

/** STORY 5절 A0, seconds from the cut start. Everything the cut does is on this table. */
const A0 = {
  open: 2,                 // 0-2 black, bell, caption ui.dismissal
  board: 4.2,              // 2-4.2 the blackboard
  door: 6.2,               // turn to the open front door by here
  windowFrom: 11.5, windowBy: 13.5,
  duskAt: 12, duskS: 8,    // dusk 12-20 (ART_SIGNATURE 2-1: the transition is 8 seconds)
  deskFrom: 18, fadeAt: 19,
  say: { hum0: 3, hum1: 6.4, run: 9.8, hum2: 13 } as const,
  walk: { speed: 1.6, stopAt: 6, prayUntil: 8.5, goneAt: 9.6 } as const,   // chaser: arrives at the door at 6, prays, walks away
  runStepsAt: 9, runSteps: 5, runStepGap: 0.17,                            // someone running down the hall, out of sight
  lineS: 2.4,
} as const;
const EYE_SEATED = 1.12, STOP_DX = 0.25;
const LINE_MIN_MS = 1200;   // a line shown late (after a stall) stays at least this long before the next queued one
const START_FLOOR: FloorId = '5F';

const ease = (u: number) => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const lerpAngle = (a: number, b: number, u: number) => a + wrap(b - a) * u;
/** Camera yaw (forward = (-sin, -cos)) that looks from (sx, sz) at (x, z). */
const yawTo = (sx: number, sz: number, x: number, z: number) => Math.atan2(-(x - sx), -(z - sz));

/** The classroom the server seated me in (or, for a late joiner at the door, the nearest one). */
export function startRoom(x: number, z: number): RoomLayout | undefined {
  const rooms = layout.floors.find(f => f.id === START_FLOOR)?.rooms.filter(r => r.type === 'classroom') ?? [];
  let best: RoomLayout | undefined, bd = Infinity;
  for (const r of rooms) {
    const dx = Math.max(r.rect.x0 - x, 0, x - r.rect.x1), dz = Math.max(r.rect.z0 - z, 0, z - r.rect.z1);
    const d = Math.hypot(dx, dz);
    if (d < bd) { best = r; bd = d; }
  }
  return best;
}

export interface FlowCtx {
  root: HTMLElement;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  art: Art;
  world: World;
  remote: RemoteView;
  audio: GameAudio;
  net: RoundNet;
  welcome: Message<'welcome'>;
  /** The 2D waiting screen. It goes away when the 3D takes over (cut start, or B0 when the cut is skipped). */
  cover?: HTMLElement;
  /** performance.now() when this tab first saw that the class started (phase intro / welcome after it) */
  firstSeen: number;
  phase: Phase;
  intro?: Message<'intro'>;
  seat?: Message<'correct'>;
  story?: string;
  myTeam(): number;
  stateOf(id: string): ObjState;
  /** Black screen reached and night has begun: enter the night at the server's spawn (null: welcome.pos). */
  onNight(spawn: Message<'correct'> | undefined, late: boolean): void;
}

export function startFlow(c: FlowCtx) {
  const { root, net, art, world, camera, remote, audio } = c;
  const caption = root.querySelector<HTMLElement>('.caption')!;
  const fade = root.querySelector<HTMLElement>('.fade')!;
  let phase = c.phase, intro = c.intro, seat = c.seat, story = c.story ?? '';
  let t0 = NaN;                 // performance.now() of the cut's second 0
  let cutting = false, dusk = false, done = false, showStory = true, cutOver = false;
  let board = null as ReturnType<typeof createChalkBoard> | null;
  let geo = null as ReturnType<typeof prepare> | null;
  let lineUntil = 0, stepsDone = 0, nextStep = 0, opened = false, cover = c.cover;
  let stopScore = () => {};     // the cut's bell and air (audio/scenes.ts), started with the cut clock
  const saidKeys = new Set<string>();
  const lineQueue: string[] = [];
  let lineFrom = 0;
  const late = c.welcome.late === true;
  // ?debug=1&introLate=SECONDS lets a slow dev machine (software GL) still play the cut; real play always uses the shared rule.
  const q = new URLSearchParams(location.search);
  const lateMs = (q.get('debug') === '1' && Number(q.get('introLate')) > 0 ? Number(q.get('introLate')) : RULES.INTRO_LATE_S) * 1000;

  function dropCover() { cover?.remove(); cover = undefined; }
  function say(text: string, ms = A0.lineS * 1000) {
    caption.textContent = text;
    lineFrom = performance.now();
    lineUntil = lineFrom + ms;
  }

  /** Everything the cut needs from the seat: the board, the front door, the window wall, the corridor. */
  function prepare(s: { x: number; z: number }) {
    const room = startRoom(s.x, s.z);
    if (!room) return null;
    const r = room.rect, cz = (r.z0 + r.z1) / 2;
    const door = [...room.doors].sort((a, b) => a.pos.x - b.pos.x)[0]!;
    const dir = Math.sign(door.pos.z - cz) || 1;                   // from the room toward the corridor along z
    const eyeY = world.floorY + EYE_SEATED;
    const dist = (x: number, z: number) => Math.hypot(x - s.x, z - s.z);
    const aim = (x: number, z: number, y: number) => ({ yaw: yawTo(s.x, s.z, x, z), pitch: Math.atan2(world.floorY + y - eyeY, dist(x, z)) });
    const windowZ = dir > 0 ? r.z0 : r.z1;
    return {
      room, eyeY, dir, doorX: door.pos.x, doorZ: door.pos.z,
      zc: door.pos.z + dir * WORLD.CORRIDOR_HALF, zStop: door.pos.z + dir * 0.6,
      board: aim(r.x0, cz, 1.5), door: aim(door.pos.x, door.pos.z + dir * 0.9, 1.45),
      window: aim(s.x - 0.4, windowZ, 2.0), desk: { yaw: yawTo(s.x, s.z, r.x0, cz), pitch: -0.62 },
    };
  }
  function dropBoard() { board?.dispose(); board = null; }
  let boardRoom = '';
  function setBoard(room: RoomLayout | undefined, clue: string | undefined) {
    dropBoard();
    const fl = room && layout.floors.find(f => f.rooms.includes(room));
    if (!room || !fl) return;
    boardRoom = room.id;
    board = createChalkBoard(c.scene, room, fl.y, c.myTeam, clue);
  }
  /** At night the board is my team's own start classroom, wherever I (re)joined - not the classroom nearest to me (T5-74, H-54). */
  function ensureBoard(s: { x: number; z: number }, night = false) {
    if (board) return;
    const own = night && c.myTeam() ? layout.floors.flatMap(f => f.rooms).find(r => r.id === startRoomOf(c.myTeam())) : undefined;
    setBoard(own ?? startRoom(s.x, s.z), intro?.clue ?? c.welcome.clue);
  }

  // ---------- decide cut or skip ----------
  /** The 3D is ready and I know the seat and the intro: either play the cut from the right second, or wait out the night. */
  function decide() {
    if (cutting || cutOver || done || !intro || phase !== 'intro') return;
    const elapsed = performance.now() - c.firstSeen + (intro.ts - intro.at);
    if (elapsed > lateMs) { cutOver = true; const h = cover?.querySelector('h2'); if (h) h.textContent = ui.ready.night; return; }       // no cut: the waiting screen stays and says the night is about to begin
    const s = seat ?? (c.welcome.pos ? { x: c.welcome.pos.x, z: c.welcome.pos.z } : null);
    geo = s ? prepare(s) : null;
    if (!s || !geo) { cutOver = true; return; }
    t0 = performance.now() - elapsed;
    cutting = true;
    stopScore = dayCut(elapsed / 1000, intro.at);
    ensureBoard(s);
    board?.setMode('day');
    art.setAct(1, true);
    art.setTimeOfDay('day', true);
    art.applyRoomPreset('classroom');
    openFrontDoor();
    root.classList.add('blackout', 'dismissed');
    fade.style.transitionDuration = '.25s';
    setTimeout(dropCover, 300);
    tick(0, performance.now());
  }

  let doorId = '';
  function openFrontDoor() {
    if (!geo) return;
    const fl = layout.floors.find(f => f.id === START_FLOOR)!;
    let best = 1.2;
    for (const o of fl.objects) {
      if (o.kind !== 'door') continue;
      const d = Math.hypot(o.pos.x - geo.doorX, o.pos.z - geo.doorZ);
      if (d < best) { best = d; doorId = o.id; }
    }
    if (doorId) world.setObjectState(doorId, 'open');
  }
  /** The door goes back to what the server says (the cut is only a show). */
  function restoreDoor() { if (doorId) world.setObjectState(doorId, c.stateOf(doorId)); doorId = ''; }

  // ---------- the 20 seconds ----------
  function tick(_dt: number, now: number) {
    if (!cutting || !geo) return;
    const t = (now - t0) / 1000;
    const s = seat ?? (c.welcome.pos ? { x: c.welcome.pos.x, z: c.welcome.pos.z } : { x: 0, z: 0 });
    if (t < A0.open) { if (!caption.textContent) say(ui.dismissal, (A0.open - t) * 1000); saidKeys.add('dismissal'); }
    else if (!opened) {
      opened = true;
      if (saidKeys.has('dismissal')) caption.textContent = '';
      fade.style.transitionDuration = '1.1s';
      root.classList.remove('blackout');
    }
    if (caption.textContent && t >= A0.open && now > lineUntil) caption.textContent = '';
    // T3-21d: a line is never dropped. If the device stalled past its second, it still shows (in order, each at least LINE_MIN_MS).
    const quote = (key: string, at: number, text: string | undefined) => {
      if (t >= at && !saidKeys.has(key)) { saidKeys.add(key); lineQueue.push(text ?? ''); }
    };
    quote('dismissal', 0, ui.dismissal);
    quote('hum0', A0.say.hum0, lines.chaser.dayHum[0]);
    quote('hum1', A0.say.hum1, lines.chaser.dayHum[1]);
    quote('run', A0.say.run, lines.chaser.dayRun[0]);
    quote('hum2', A0.say.hum2, lines.chaser.dayHum[2]);
    if (lineQueue.length && (!caption.textContent || now - lineFrom >= LINE_MIN_MS)) say(lineQueue.shift()!);

    // camera: board -> front door -> window -> desk, a little breathing on top
    let yaw = geo.board.yaw, pitch = geo.board.pitch;
    if (t >= A0.board) {
      const u = ease((t - A0.board) / (A0.door - A0.board));
      yaw = lerpAngle(geo.board.yaw, geo.door.yaw, u); pitch = geo.board.pitch + (geo.door.pitch - geo.board.pitch) * u;
    }
    if (t >= A0.windowFrom) {
      const u = ease((t - A0.windowFrom) / (A0.windowBy - A0.windowFrom));
      yaw = lerpAngle(geo.door.yaw, geo.window.yaw, u); pitch = geo.door.pitch + (geo.window.pitch - geo.door.pitch) * u;
    }
    if (t >= A0.deskFrom) {
      const u = ease((t - A0.deskFrom) / (RULES.INTRO_S - A0.deskFrom));
      yaw = lerpAngle(geo.window.yaw, geo.desk.yaw, u * .6); pitch = geo.window.pitch + (geo.desk.pitch - geo.window.pitch) * u;
    }
    camera.position.set(s.x, geo.eyeY + Math.sin(t * 1.3) * .004, s.z);
    camera.rotation.set(pitch + Math.sin(t * .9) * .003, yaw, 0, 'YXZ');

    if (t >= A0.duskAt && !dusk) { dusk = true; art.playDusk(A0.duskS); }

    // the chaser walks the corridor, stops at the front door, folds her hands, leaves
    const w = A0.walk;
    if (t >= A0.open - .5 && t < w.goneAt) {
      const into = -geo.dir * Math.PI / 2;                      // server-style yaw (0 = +x): into the room
      // She stops on the west half of the opening: the sliding leaf of the front door (world/floor.ts: first door slides +x) covers the east half.
      const stopX = geo.doorX - STOP_DX;
      let x = stopX, z = geo.zStop, yaw2 = into, pose: 'pray' | null = null;
      if (t < w.stopAt) {
        x = stopX + w.speed * (w.stopAt - t);
        z = geo.zc + (geo.zStop - geo.zc) * ease((t - (w.stopAt - 1)) / 1);
        yaw2 = t < w.stopAt - .7 ? Math.PI : into;
      } else if (t < w.prayUntil) pose = 'pray';
      else {
        x = stopX + w.speed * (t - w.prayUntil);
        z = geo.zStop + (geo.zc - geo.zStop) * ease((t - w.prayUntil) / .8);
        yaw2 = 0;
      }
      remote.chaser.set({ floor: START_FLOOR, x, z, yaw: yaw2, mode: CHASER_STATE.DAY, pose, y: world.floorY });
    } else if (t >= w.goneAt) remote.chaser.set(null);
    remote.chaser.update(_dt, START_FLOOR);

    // someone runs down the corridor behind the chaser's back (heard, not seen)
    if (t >= A0.runStepsAt && stepsDone < A0.runSteps && t >= nextStep) {
      audio.play('chaserStepRun', { x: geo.doorX + 9 - stepsDone * 1.4, z: geo.zc });
      stepsDone++; nextStep = t + A0.runStepGap;
    }

    // the last second: to black, then wait for the server's night
    if (t >= A0.fadeAt && !root.classList.contains('blackout')) {
      fade.style.transitionDuration = `${RULES.INTRO_S - A0.fadeAt - .1}s`;
      root.classList.add('blackout');
    }
    if (t >= RULES.INTRO_S) { cutting = false; cutOver = true; }
    if (!cutting) { remote.chaser.set(null); restoreDoor(); stopScore(); toNight(); }
  }

  // ---------- night ----------
  /** Phase playing: the screen goes black (already black after a cut), then the night begins at the own seat. */
  function toNight() {
    if (done || phase !== 'playing') return;
    if (cutting) return;                         // the cut finishes first (<= 0.5s clock skew)
    done = true;
    root.classList.add('blackout', 'dismissed');
    fade.style.transitionDuration = '.3s';
    caption.textContent = '';
    setTimeout(() => {
      if (net.signal.aborted || phase === 'ended') return;
      const s = seat ?? undefined;
      const at = s ?? (c.welcome.pos ? { x: c.welcome.pos.x, z: c.welcome.pos.z } : undefined);
      if (at) ensureBoard(at, true);
      board?.setMode('night');
      dropCover();
      caption.textContent = late ? '' : story;
      c.onNight(s, late);
    }, 300);
  }

  function update() {
    pauseSound(phase === 'paused');
    if (phase === 'ended') {
      root.classList.add('blackout', 'dismissed');
      dropCover();
      caption.textContent = ui.phase.ended;
      return;
    }
    if (phase === 'paused') { caption.textContent = ui.phase.paused; return; }
    if (phase === 'playing') {
      if (done) caption.textContent = showStory ? story : '';
      else toNight();
    }
  }
  net.on('phase', m => { phase = m.phase; update(); if (phase === 'intro') decide(); });
  net.on('end', () => { phase = 'ended'; update(); });
  net.on('announce', m => { if (m.kind === 'story') story = m.text; });
  net.on('correct', m => {
    if (m.why !== 'spawn') return;
    const moved = seat && (seat.x !== m.x || seat.z !== m.z);
    seat = m;
    if (cutting && moved) {     // the teacher moved me to another team during the cut: new seat, new classroom
      restoreDoor(); dropBoard();
      geo = prepare(m); ensureBoard(m); board?.setMode('day'); openFrontDoor();
    }
    decide();
  });
  net.on('intro', m => { intro = m; board?.setClue(m.clue); decide(); });
  update();
  decide();

  return {
    /** The cut is playing (or about to): the camera belongs to the cut and the player cannot move. */
    get cutting() { return cutting; },
    /** Night has not begun and the cut is not running: the 3D is only loaded, the 2D waiting screen is in front. */
    get waiting() { return !cutting && !done && phase !== 'ended'; },
    get paused() { return phase === 'paused'; },
    get stopped() { return done || phase === 'ended'; },
    get ended() { return phase === 'ended'; },
    tick,
    /** ?debug=1 only (captures): jump the cut clock to this second. */
    seek(seconds: number) { t0 = performance.now() - seconds * 1000; },
    /** Night has begun: stop re-showing the prologue caption on later phase changes. */
    hideStory(afterMs = 0) {
      showStory = false;
      if (afterMs) setTimeout(() => { if (!net.signal.aborted) caption.textContent = ''; }, afterMs);
      else caption.textContent = '';
    },
    /** Night: the duty numbers of my (maybe new) team, asked for when I walk into its start classroom - the teacher may have moved me. */
    teamBoard(clue: string) {
      const id = startRoomOf(c.myTeam());
      if (board && boardRoom === id) return board.setClue(clue);
      setBoard(layout.floors.flatMap(f => f.rooms).find(r => r.id === id), clue);
      board?.setMode('night');
    },
    /** The morning cut (T4-3): the start board, wiped clean. */
    boardMode(m: 'day' | 'night' | 'morning') { board?.setMode(m); },
    dispose() { stopScore(); board?.dispose(); board = null; },
  };
}
