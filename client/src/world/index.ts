// 월드 모듈의 바깥 창구 (CONTRACTS 1절): createWorld(layout, art) → World.
// 건물 형상은 shared/layout 결과에서만 만든다. 조명·재질·캐릭터는 art 모듈만 호출한다.
import * as THREE from 'three';
import { floorExtent, getFloor } from '@sehwa/shared/layout';
import type { FloorId, Layout, Segment } from '@sehwa/shared/types';
import type { Art } from '../art';
import { worldExterior } from './exteriorWorld';
import { FloorWorld, LAMP } from './floorWorld';
import { elevatorLedCall, elevatorLedUpdate } from './elevatorLed';
import { groundHoles } from './floor';
import { buildMezzShell, mezzFootprint } from './mezz';
import type { Interactable, RoomInfo, World } from './types';

export type { Interactable, RoomInfo, World } from './types';

/** 층 → 막(ART 3-2절 컬러 스크립트): 1 = 5F~4F(두려움), 2 = 3F~2F(의심), 3 = 1F~B1(이해). 6F는 1막 */
const ACT: Record<FloorId, 1 | 2 | 3> = { '6F': 1, '5F': 1, '4F': 1, '3F': 2, '2F': 2, '1F': 3, B1: 3 };
const ORDER: FloorId[] = ['B1', '1F', '2F', '3F', '4F', '5F', '6F'];

export function createWorld(layout: Layout, art: Art, startFloor: FloorId = '3F'): World {
  const root = new THREE.Group(); root.name = 'world';
  // 창밖 풍경은 한 번만(층 높이와 무관한 지면 기준)
  const extent = Math.max(...layout.floors.map((f) => floorExtent(f)));
  root.add(worldExterior(getFloor(layout, startFloor).y, art.rig.moonDir, extent, groundHoles(layout.floors)));
  // 본관 북쪽 별도 건물(급식실·강당) 바깥 껍데기: 복도 북쪽 창으로 보이는 큰 흰 벽
  const fp = mezzFootprint(layout);
  const shell = buildMezzShell(layout, art);
  if (shell) root.add(shell);
  const floorOf = (id: FloorId | undefined) => (id ? layout.floors.find((f) => f.id === id) ?? null : null);
  // 실내등 점광 하나(그림자 없음). 개수를 고정해 두고 세기만 바꾼다
  const lamp = new THREE.PointLight(LAMP.color, 0, LAMP.range, LAMP.decay);
  root.add(lamp);

  const floors = new Map<FloorId, FloorWorld>();
  const solvedRooms = new Set<string>();
  let current: FloorWorld | null = null;
  let currentId: FloorId = startFloor;

  const world: World = {
    root,
    get floorId() { return currentId; },
    get floorY() { return current?.floorY ?? getFloor(layout, currentId).y; },
    setFloor(id) {
      let fw = floors.get(id);
      if (!fw) {
        const i = ORDER.indexOf(id);
        fw = new FloorWorld(art, getFloor(layout, id), lamp, { up: floorOf(ORDER[i + 1]), down: floorOf(ORDER[i - 1]), mezz: fp });
        root.add(fw.group);
        floors.set(id, fw);
        for (const rid of solvedRooms) fw.setLockerSolved(rid, true);
      }
      current?.setActive(false);
      current = fw; currentId = id;
      fw.setActive(true);
      art.setFloorY(fw.floorY);
      art.setAct(ACT[id]);
    },
    update(dt, time, camera) { elevatorLedUpdate(dt); current?.update(dt, time, camera); },
    elevatorCalled(floorId) { elevatorLedCall(floorId); },
    puzzleSpot(key) { return current?.puzzleSpot(key) ?? null; },
    setCalendar(days) { return current?.setCalendar(days) ?? false; },
    setLockerSolved(roomId, solved) { if (solved) solvedRooms.add(roomId); else solvedRooms.delete(roomId); for (const fw of floors.values()) fw.setLockerSolved(roomId, solved); },
    getInteractables(): Interactable[] { return current?.interactables() ?? []; },
    setObjectState(id, state) { for (const fw of floors.values()) fw.setObjectState(id, state); },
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
    setMoonPatches(on) { for (const fw of floors.values()) fw.setMoonPatches(on); },
    debug() { return { visibleChunks: current?.visibleChunks ?? 0, chunks: current?.chunkCount ?? 0 }; },
  };
  world.setFloor(startFloor);
  return world;
}
