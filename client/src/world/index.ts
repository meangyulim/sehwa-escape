// 월드 모듈의 바깥 창구 (CONTRACTS 1절): createWorld(layout, art) → World.
// 건물 형상은 shared/layout 결과에서만 만든다. 조명·재질·캐릭터는 art 모듈만 호출한다.
import * as THREE from 'three';
import { floorExtent, getFloor } from '@sehwa/shared/layout';
import type { ClueCard, FloorId, Layout, ObjState, Segment } from '@sehwa/shared/types';
import type { Art } from '../art';
import { drain } from '../art/geo';
import { worldExterior } from './exteriorWorld';
import { FloorWorld, LAMP, textures } from './floorWorld';
import { elevatorLedCall, elevatorLedUpdate } from './elevatorLed';
import { buildFloor, buildFloorSteps, groundHoles, type FloorBuild } from './floor';
import { PREFETCH_MS, floorsToKeep, nextToPrefetch, prefetchBudget } from './floorCache';
import { buildMezzShell, mezzFootprint } from './mezz';
import type { Interactable, RoomInfo, World } from './types';

export type { Interactable, PuzzleSpot, RoomInfo, World } from './types';

/** 층 → 막(ART 3-2절 컬러 스크립트): 1 = 5F~4F(두려움), 2 = 3F~2F(의심), 3 = 1F~B1(이해). 6F는 1막 */
const ACT: Record<FloorId, 1 | 2 | 3> = { '6F': 1, '5F': 1, '4F': 1, '3F': 2, '2F': 2, '1F': 3, B1: 3 };
const ORDER: FloorId[] = ['B1', '1F', '2F', '3F', '4F', '5F', '6F'];
/** 계단에서 오르내림을 볼 때 쓰는 눈높이 어림(m): 발밑 면을 고르는 기준일 뿐이라 정확할 필요 없다 */
const EYE = 1.5;

/** 한 번에 짓는다(관전·개발 화면). 게임은 대기 화면에서 createWorldSteps 로 나눠 짓는다(T5-85) */
export function createWorld(layout: Layout, art: Art, startFloor: FloorId = '3F'): World {
  return drain(createWorldSteps(layout, art, startFloor));
}

/** createWorld 를 잘게 나눈 것(T5-85): 창밖 풍경·별동 껍데기·시작 층의 방 하나하나마다 yield. 대기 화면이 멈추지 않게 조금씩 부른다 */
export function* createWorldSteps(layout: Layout, art: Art, startFloor: FloorId = '3F'): Generator<void, World, void> {
  const root = new THREE.Group(); root.name = 'world';
  // 창밖 풍경은 한 번만(층 높이와 무관한 지면 기준)
  const extent = Math.max(...layout.floors.map((f) => floorExtent(f)));
  root.add(yield* worldExterior(getFloor(layout, startFloor).y, art.rig.moonDir, extent, groundHoles(layout.floors)));
  yield;
  // 본관 북쪽 별도 건물(급식실·강당) 바깥 껍데기: 복도 북쪽 창으로 보이는 큰 흰 벽
  const fp = mezzFootprint(layout);
  const shell = buildMezzShell(layout, art);
  if (shell) root.add(shell);
  yield;
  const floorOf = (id: FloorId | undefined) => (id ? layout.floors.find((f) => f.id === id) ?? null : null);
  // 실내등 점광 하나(그림자 없음). 개수를 고정해 두고 세기만 바꾼다
  const lamp = new THREE.PointLight(LAMP.color, 0, LAMP.range, LAMP.decay);
  root.add(lamp);

  const floors = new Map<FloorId, FloorWorld>();
  const solvedRooms = new Set<string>();
  let solvedPuzzles: string[] = [];
  const clueCards = new Map<string, ClueCard>();
  // 층을 (다시) 지을 때 그대로 입힐 지금 상태(T5-33: 미리 지은 층·버렸다 다시 지은 층도 문·불이 맞게)
  const objStates = new Map<string, ObjState>();
  let moonPatches: boolean | null = null;
  let current: FloorWorld | null = null;
  let currentId: FloorId = startFloor;
  const have = (id: FloorId) => layout.floors.some((f) => f.id === id);
  const nbOf = (id: FloorId) => { const i = ORDER.indexOf(id); return { up: floorOf(ORDER[i + 1]), down: floorOf(ORDER[i - 1]), mezz: fp }; };

  // ---- 층 미리 짓기(T5-33): 지금 층의 위·아래 층을 프레임마다 조금씩 짓고(buildFloorSteps), 지금 층 ± 1 밖의 층은 버린다(최대 3층) ----
  /** 짓는 중인 층(층마다 따로: 오르다 돌아서 내려가도 지은 만큼은 남는다) */
  const jobs = new Map<FloorId, Generator<void, FloorBuild, void>>();
  const finish = (id: FloorId, build: FloorBuild): FloorWorld => {
    const fw = new FloorWorld(art, getFloor(layout, id), lamp, nbOf(id), { build, stateOf: (oid) => objStates.get(oid) });
    root.add(fw.group);
    fw.freeze();
    floors.set(id, fw);
    for (const rid of solvedRooms) fw.setLockerSolved(rid, true);
    fw.setPuzzlesSolved(solvedPuzzles);
    for (const [id, card] of clueCards) fw.setClueCard(id, card);
    if (moonPatches !== null) fw.setMoonPatches(moonPatches);
    return fw;
  };
  /** 그 층을 지금 당장(남은 조각을 한 번에) */
  const ensure = (id: FloorId): FloorWorld => {
    const have0 = floors.get(id);
    if (have0) return have0;
    let build: FloorBuild;
    const it = jobs.get(id);
    jobs.delete(id);
    if (it) for (;;) { const r = it.next(); if (r.done) { build = r.value; break; } }
    else build = buildFloor(art, getFloor(layout, id), nbOf(id));
    return finish(id, build);
  };
  let restUntil = 0;
  const pump = (budgetMs: number, prefer: 'up' | 'down' | null, waiting = false): void => {
    const t0 = performance.now();
    const calm = !waiting && budgetMs <= PREFETCH_MS.idle;
    if (calm && t0 < restUntil) return;
    try {
    while (performance.now() - t0 < budgetMs) {
      const id = nextToPrefetch(currentId, ORDER, have, (q) => floors.has(q), prefer);
      if (!id) return;
      let it = jobs.get(id);
      if (!it) { it = buildFloorSteps(art, getFloor(layout, id), nbOf(id)); jobs.set(id, it); }
      const r = it.next();
      if (!r.done) continue;
      jobs.delete(id);
      const fw = finish(id, r.value);
      art.compileObject(fw.group).catch(() => undefined);   // 셰이더는 병렬로 미리(처음 그릴 때 멈추지 않게)
    }
    } finally { const cost = performance.now() - t0; if (calm && cost > budgetMs) restUntil = t0 + cost + Math.min(160, cost * 2.5); }   // T5-77: 느린 기기에서 방 하나가 오래 걸렸으면 몇 프레임 쉬었다 짓는다(층에 막 온 뒤의 끊김)
  };
  const evict = (): void => {
    const keepIds = floorsToKeep(currentId, ORDER, have);
    for (const id of [...jobs.keys()]) if (!keepIds.has(id)) jobs.delete(id);   // 반쯤 지은 조각은 장면에 붙지 않았으니 그냥 버린다(GC)
    const drop = [...floors.keys()].filter((id) => !keepIds.has(id));
    if (!drop.length) return;
    for (const id of drop) floors.get(id)!.group.removeFromParent();
    // 장면의 다른 곳(남은 층·캐릭터·창밖)과 art.materials 가 쓰는 것은 남긴다
    const keep = new Set<object>();
    const add = (m: THREE.Material) => { keep.add(m); for (const t of textures(m)) keep.add(t); };
    for (const m of Object.values(art.materials as unknown as Record<string, THREE.Material>)) if ((m as THREE.Material)?.isMaterial) add(m);
    (root.parent ?? root).traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) keep.add(m.geometry);
      if (m.material) for (const q of Array.isArray(m.material) ? m.material : [m.material]) add(q);
    });
    for (const id of drop) { floors.get(id)!.dispose(keep); floors.delete(id); }
  };

  const world: World = {
    root,
    get floorId() { return currentId; },
    get floorY() { return current?.floorY ?? getFloor(layout, currentId).y; },
    setFloor(id) {
      const fw = ensure(id);
      current?.setActive(false);
      current = fw; currentId = id;
      fw.setActive(true);
      art.setFloorY(fw.floorY);
      art.setAct(ACT[id]);
      evict();
    },
    update(dt, time, camera) {
      elevatorLedUpdate(dt); current?.update(dt, time, camera);
      if (!current) return;
      // 계단실 안: 발밑이 층 바닥보다 높으면 오르는 중(위 층 먼저), 낮으면 내려가는 중
      const inStair = current.roomAt(camera.x, camera.z).type === 'stair';
      const rel = inStair ? current.groundAt(camera.x, camera.z, camera.y - EYE) - current.floorY : 0;
      pump(prefetchBudget(inStair), rel > 0.3 ? 'up' : rel < -0.3 ? 'down' : null);
    },
    prebuild(budgetMs) {
      pump(budgetMs, 'down', true);
      return !nextToPrefetch(currentId, ORDER, have, (q) => floors.has(q), 'down');
    },
    elevatorCalled(floorId) { elevatorLedCall(floorId); },
    puzzleSpot(key) { return current?.puzzleSpot(key) ?? null; },
    setClueCard(id, card) { if (card) clueCards.set(id, card); else clueCards.delete(id); for (const fw of floors.values()) fw.setClueCard(id, card); },
    setPuzzlesSolved(ids) { solvedPuzzles = [...ids]; for (const fw of floors.values()) fw.setPuzzlesSolved(solvedPuzzles); },
    setStage(lights) { for (const fw of floors.values()) fw.setStage(lights); },
    setHallSeat(on) { for (const fw of floors.values()) fw.setHallSeat(on); },
    setLockerSolved(roomId, solved) { if (solved) solvedRooms.add(roomId); else solvedRooms.delete(roomId); for (const fw of floors.values()) fw.setLockerSolved(roomId, solved); },
    getInteractables(): Interactable[] { return current?.interactables() ?? []; },
    setObjectState(id, state) { objStates.set(id, state); for (const fw of floors.values()) fw.setObjectState(id, state); },
    walls(): Segment[] { return current?.walls ?? []; },
    colliders() { return current?.boxes ?? []; },
    roomAt(x, z): RoomInfo { return current?.roomAt(x, z) ?? { id: 'corridor', name: '복도', type: 'corridor' }; },
    groundAt(x, z, nearY) { return current?.groundAt(x, z, nearY) ?? 0; },
    stairLink(x, z, y) {
      const k = current?.stairLink(x, z, y);
      if (!k) return null;
      const t = ORDER[ORDER.indexOf(currentId) + (k === 'up' ? 1 : -1)];
      return t && layout.floors.some((f) => f.id === t) ? t : null;
    },
    roomWindows(roomId) { return current?.roomWindows(roomId) ?? []; },
    setMoonPatches(on) { moonPatches = on; for (const fw of floors.values()) fw.setMoonPatches(on); },
    debug() { return { visibleChunks: current?.visibleChunks ?? 0, chunks: current?.chunkCount ?? 0 }; },
  };
  // 시작 층: 방 하나씩 짓고(buildFloorSteps) 마지막에 세운다
  const it = buildFloorSteps(art, getFloor(layout, startFloor), nbOf(startFloor));
  for (;;) {
    const r = it.next();
    yield;
    if (!r.done) continue;
    finish(startFloor, r.value);
    break;
  }
  yield;
  world.setFloor(startFloor);
  return world;
}
