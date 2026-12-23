// T5-85: the heavy half of the 3D game — renderer, materials, scenery, the whole 5th floor, the chaser, every shader, the first texture and
// geometry uploads — is built while the 2D waiting screen is in front, a few milliseconds at a time. Before this it was one 1~10 s block after
// the teacher's 'start', so slow tablets sat on the waiting screen and lost the day cut. Nothing is shown and no render loop runs until the
// class starts (GDD 3-1): when this is finished the page is idle again.
import * as THREE from 'three';
import { getFloor } from '@sehwa/shared/layout';
import { CHASER_STATE, type PlayerInfo } from '@sehwa/shared/protocol';
import type { FloorId } from '@sehwa/shared/types';
import { actOf, createArt, type Art } from '../art';
import { GameAudio } from '../audio/gameAudio';
import { createWorldSteps, type World } from '../world';
import { RemoteView } from './remote';
import { layout } from './session';

/** The class is on the 5th floor from the first second (the cut is in the start classroom). */
export const START_FLOOR: FloorId = '5F';

export interface Prepared {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  art: Art;
  world: World;
  audio: GameAudio;
  remote: RemoteView;
}
export interface Prep {
  /** 0..1, roughly even in time */
  readonly progress: number;
  /** The class has started: finish in bigger slices and hand everything over. Rejects only when the 3D itself cannot be made (no WebGL). */
  finish(): Promise<Prepared>;
}

/** Slice lengths (ms): while waiting the page must answer taps, after 'start' it only has to repaint the progress line. */
const SLICE = { waiting: 10, started: 45, spare: 7 } as const;
/** Steps the build takes today (scenery + 5F + characters + warm views). Only the progress line uses it, so being a little off is harmless. */
const STEPS = 610;
/** Share of the progress line for shader compiling and for the first uploads. */
const COMPILE = 0.12, WARM = 0.1;

export interface PrepOptions {
  signal: AbortSignal;
  onProgress?(p: number): void;
  /** the 3D cannot be made here (no WebGL): say so now, not after the class has started */
  onFail?(e: unknown): void;
  /** who is in the class right now and which one is me: their bodies are built ahead too */
  roster(): { players: readonly PlayerInfo[]; me: number };
}

export function prepareGame({ signal, onProgress = () => {}, onFail = () => {}, roster }: PrepOptions): Prep {
  let progress = 0, hurry = false, taken = false, made: Partial<Prepared> = {};
  const report = (p: number) => { if (p > progress) { progress = p; onProgress(p); } };
  const mark = (name: string) => { performance.mark(`prep:${name}`); };     // DevTools timeline and tools/out measurements
  const pause = (ms: number) => new Promise<void>(r => { setTimeout(r, ms); });
  /** Let taps, sound and painting in, then go on. A message instead of setTimeout(0): nested timers wait at least 4 ms each, which made the build half as long again. */
  const channel = new MessageChannel(), waiting: Array<() => void> = [];
  channel.port1.onmessage = () => waiting.shift()?.();
  const breathe = () => new Promise<void>(r => { waiting.push(r); channel.port2.postMessage(0); });

  function* build(): Generator<void, Prepared, void> {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(68, innerWidth / Math.max(1, innerHeight), .04, 180);
    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    made = { renderer };
    yield;
    const art = createArt(renderer, scene, camera);
    scene.add(camera);     // the flashlight hangs on the camera: a camera outside the scene lights nothing (T5-78)
    yield;
    const world = yield* createWorldSteps(layout, art, START_FLOOR);
    scene.add(world.root);
    art.setFloorY(world.floorY);
    art.setAct(actOf(START_FLOOR), true);     // act 1 (5F) before the day preset, or the cut starts in act-2 colors
    art.setTimeOfDay('day', true);
    yield;
    const audio = new GameAudio();
    const remote = new RemoteView(art, scene, audio, f => getFloor(layout, f).y, (x, z, nearY) => world.groundAt(x, z, nearY));
    yield;
    for (const hair of [0, 1, 2] as const) { remote.warmStudent(hair); yield; }
    return { scene, camera, renderer, art, world, audio, remote };
  }

  /** Drive a step-wise job in slices; resolves with its result (undefined = the round is gone). */
  async function run<T>(it: Generator<void, T, void>, from: number, to: number, expect: number): Promise<T | undefined> {
    let n = 0;
    for (;;) {
      const t0 = performance.now();
      do {
        if (signal.aborted) return undefined;
        const r = it.next();
        n++;
        if (r.done) { mark(`steps ${n}`); report(to); return r.value; }
      } while (performance.now() - t0 < (hurry ? SLICE.started : SLICE.waiting));
      report(from + (to - from) * Math.min(.98, n / expect));
      await breathe();
    }
  }

  /** Look once at every start classroom (board, corridor side, windows) so the first real frames have nothing left to upload to the GPU. */
  function* warm(p: Prepared): Generator<void, void, void> {
    const rooms = layout.floors.find(f => f.id === START_FLOOR)!.rooms.filter(r => r.type === 'classroom');
    const { camera, world, art, remote } = p;
    for (const r of rooms) {
      const x = (r.rect.x0 + r.rect.x1) / 2, z = (r.rect.z0 + r.rect.z1) / 2;
      remote.chaser.set({ floor: START_FLOOR, x: x - 1, z, yaw: 0, mode: CHASER_STATE.DAY, pose: null, y: world.floorY });
      for (const yaw of [Math.PI / 2, 0, Math.PI]) {
        camera.position.set(x, world.floorY + 1.2, z); camera.rotation.set(0, yaw, 0, 'YXZ');
        remote.chaser.update(0, START_FLOOR);
        world.update(0, 0, camera.position);
        art.frame(0, 0);
        yield;
      }
    }
    remote.chaser.set(null); remote.chaser.update(0, START_FLOOR);
  }

  async function all(): Promise<Prepared | undefined> {
    mark('start');
    const p = await run(build(), 0, 1 - COMPILE - WARM, STEPS);
    if (!p) return undefined;
    mark('built');
    made = p;
    p.art.resize(innerWidth, innerHeight);
    // Every shader now, in parallel where the driver can (KHR_parallel_shader_compile). Drawing a material whose shader is not ready blocks the
    // main thread until it is. Capped so a bad driver or a slow network cannot hold the class.
    await Promise.race([p.art.compile().catch(() => undefined), pause(10000)]);
    if (signal.aborted) return undefined;
    mark('compiled');
    report(1 - WARM);
    if (!hurry) await run(warm(p), 1 - WARM, 1, 18);
    report(1);
    mark('ready');
    return p;
  }

  const done = all();
  done.catch(onFail);
  // While still waiting: the bodies of the class as it picks teams, and the floors above and below (what a class walks to first) — gently.
  void done.then(async p => {
    let floors = false;
    while (p && !hurry && !signal.aborted) {
      const { players, me } = roster();
      const all = p.remote.prebuild(players, me);
      if (all && !floors) floors = p.world.prebuild(SLICE.spare);
      await pause(all && floors ? 500 : 24);
    }
  }).catch(() => undefined);
  signal.addEventListener('abort', () => {     // the round ended before it started: the context goes back (startGame disposes what it took)
    if (taken || !made.renderer) return;
    made.renderer.dispose(); made.renderer.forceContextLoss();
  }, { once: true });

  return {
    get progress() { return progress; },
    async finish() {
      hurry = true;
      const p = await done;
      if (!p) throw new Error('round over');
      taken = true;
      return p;
    },
  };
}
