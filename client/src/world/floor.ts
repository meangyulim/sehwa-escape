// 한 층의 3D 월드. 건물 형상은 전부 shared/layout 의 FloorLayout 에서 만든다(벽·문·계단·방·사물).
// 구조: 남쪽 줄 방 하나(+ 그 앞 복도 + 그 x의 북쪽 방) = 청크. 청크마다 재질별로 병합한 메시 묶음을 갖고,
// 카메라에서 먼 청크는 숨기고 책상·의자는 가까우면 상세 / 중간이면 저폴리 인스턴스로 바꾼다(ART 10절 성능 한계).
import * as THREE from 'three';
import { WORLD } from '@sehwa/shared/constants';
import { floorExtent } from '@sehwa/shared/layout';
import type { FloorId, FloorLayout, Segment } from '@sehwa/shared/types';
import type { Art } from '../art';
import { PAL } from '../art/palette';
import { Batch, holedWall, rbox, box, paint, at, textTexture } from '../art/geo';
import * as P from '../art/props';
import { elevatorLedMaterial } from './elevatorLed';
import { slidingWindow, protrudingSign, signFace, elevatorFront, SIGN, blueSignTexture } from '../art/prefabs';
import type { Chunk, FloorCtx, StateSetter } from './ctx';
import { T, CEIL_CLASS, CEIL_CORR, CEIL_SHAFT, CEIL_MEZZ, DOOR_H, WIN_S, IWIN, NW } from './dims';
import { buildClassroom, buildGenericRoom, buildWc, BOARD_DZ } from './rooms';
import { buildDecoratedRoom, buildHoldRoom, buildSpecialRoom } from './special';
import { roomLife } from './roomLife';
import { buildShaft, makeStairInfo } from './stairs';
import { buildMezzRoom, lobbyFront, mezzFootprint, mezzSouthFace, type MezzBuild } from './mezz';
import { mergeAll, mergeIntervals, rng, hashStr, wainscot } from './util';
import { isHoldRoom } from './hold';
import { dressCorridor34, is34F } from './floor34';
import { dressHall6F } from './westDecor';
import { themeOf } from './floorTheme';
import { buildPartition } from './partition';
import { is2F, isDressedFloor, baseboard, leafOverlay, woodInteriorWindow, entryEastWindow, entryPanes, entryDoor, entryLeaves, buildEntrance, dressCorridor2F, signText2F } from './floor2f';

const EPS = 1e-6;
const FLOOR_ORDER: FloorId[] = ['B1', '1F', '2F', '3F', '4F', '5F', '6F'];
type Iv = [number, number];
const zKey = (z: number) => Math.round(z * 100);
/** B1 의 유일한 창: 지구과학실험실 남벽 높은 띠창 [아래턱, 위] (Q-7) */
const B1_STRIP_ROOM = 'b1-earth';
const B1_STRIP = [1.8, 2.4] as const;

function subtractIv(a: Iv[], b: Iv[]): Iv[] {
  let cur: Iv[] = a.map((i) => [i[0], i[1]] as Iv);
  for (const [b0, b1] of b) {
    const next: Iv[] = [];
    for (const [a0, a1] of cur) {
      if (b1 <= a0 || b0 >= a1) { next.push([a0, a1]); continue; }
      if (b0 > a0) next.push([a0, b0]);
      if (b1 < a1) next.push([b1, a1]);
    }
    cur = next;
  }
  return cur;
}

export interface FloorBuild {
  ctx: FloorCtx;
  group: THREE.Group;
  walls: Segment[];
  boxes: THREE.Box3[];
  /** 이 층 소속 반층 방(급식실·강당) 안쪽 묶음 */
  mezz: MezzBuild[];
}

/** 바로 위·아래 층(계단이 이어지는지·반층 방이 층참을 갖는지 알기 위해) */
export interface FloorNeighbors { up: FloorLayout | null; down: FloorLayout | null; /** 본관 북쪽 별도 건물(급식실·강당)의 발자국 — 모든 층 창밖에 보이는 큰 벽 */ mezz?: ReturnType<typeof mezzFootprint> }

/** 창밖 풍경 땅판(y −0.02)에서 뺄 곳(T3-41): 1F·B1 계단 구덩이와 B1 띠창 채광정. 땅판이 1F 바닥 높이를 지나므로
 *  1F에서 B1로 내려가는 계단을 덮어 '평평한 어두운 바닥'으로 보이게 했고, B1 띠창 위를 막아 하늘·달을 가렸다 */
export function groundHoles(floors: FloorLayout[]): { x0: number; x1: number; z0: number; z1: number }[] {
  const out: { x0: number; x1: number; z0: number; z1: number }[] = [];
  for (const f of floors) if (f.id === '1F' || f.id === 'B1') for (const s of f.stairs) out.push({ x0: s.x0, x1: s.x1, z0: s.z0, z1: s.z1 });
  const r = floors.find((f) => f.id === 'B1')?.rooms.find((q) => q.id === B1_STRIP_ROOM);
  if (r) {   // floor.ts 남쪽 창 basement 분기와 같은 치수(옹벽 안쪽 면)
    const SOUTH_Z = WORLD.CORRIDOR_HALF + WORLD.SOUTH_DEPTH, cx = (r.rect.x0 + r.rect.x1) / 2, hw = Math.min(3.2, r.rect.x1 - r.rect.x0 - 1.5) / 2 + 0.45;
    out.push({ x0: cx - hw, x1: cx + hw, z0: SOUTH_Z, z1: SOUTH_Z + (T + 0.1) / 2 + 2.6 });
  }
  return out;
}

/** 층 하나를 한 번에 조립한다(느림: 한 층 약 1초). 게임 중에는 buildFloorSteps 를 프레임마다 조금씩 돌린다(T5-33) */
export function buildFloor(art: Art, floor: FloorLayout, nb: FloorNeighbors = { up: null, down: null }): FloorBuild {
  const it = buildFloorSteps(art, floor, nb);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}

/** 층 조립을 잘게 나눈 것(T5-33): 방 하나·벽 한 토막·청크 병합 하나마다 yield 한다. 갱신·가시성은 FloorWorld(floorWorld.ts)가 맡는다.
 *  yield 사이에 다른 층·게임이 돌아도 된다(이 층의 그룹은 끝날 때까지 장면에 붙지 않는다) */
export function* buildFloorSteps(art: Art, floor: FloorLayout, nb: FloorNeighbors = { up: null, down: null }): Generator<void, FloorBuild, void> {
  const FY = floor.y;
  const M = art.materials as unknown as FloorCtx['M'];
  const group = new THREE.Group(); group.name = `floor-${floor.id}`;
  const ext = floorExtent(floor);
  const southRooms = floor.rooms.filter((r) => Math.abs(r.rect.z0 - WORLD.CORRIDOR_HALF) < EPS && !r.annex && !r.deadEnd).sort((a, b) => a.rect.x0 - b.rect.x0);
  const northRooms = floor.rooms.filter((r) => Math.abs(r.rect.z1 + WORLD.CORRIDOR_HALF) < EPS);

  // ---- 청크 경계 ----
  const edgeSet = new Set<number>([0, ext]);
  for (const r of southRooms) { edgeSet.add(r.rect.x0); edgeSet.add(r.rect.x1); }
  const edges = [...edgeSet].filter((e) => e >= -EPS && e <= ext + EPS).sort((a, b) => a - b);
  const chunks: Chunk[] = [];
  for (let i = 0; i + 1 < edges.length; i++) {
    const x0 = edges[i]!, x1 = edges[i + 1]!;
    if (x1 - x0 < 0.5) continue;
    const c: Chunk = {
      i: chunks.length, x0, x1, batch: new Batch(), group: new THREE.Group(), inner: new Batch(), innerGroup: new THREE.Group(), hi: new THREE.Group(), lo: new THREE.Group(),
      ext: [x0, x1], room: southRooms.find((r) => Math.abs(r.rect.x0 - x0) < EPS) ?? null,
    };
    c.group.name = `chunk-${c.i}`; c.innerGroup.name = 'inner';
    chunks.push(c);
  }
  const chunkAt = (x: number): Chunk => {
    for (const c of chunks) if (x < c.x1 - EPS) return c;
    return chunks[chunks.length - 1]!;
  };

  const ctx: FloorCtx = {
    art, M, floor, FY, Y: (h) => FY + h, chunks, chunkAt, group,
    extraWalls: [], boxes: [], blobs: [], setters: new Map<string, StateSetter>(),
    moonWindows: [], spill: [], northWin: [], exitGlows: [], lightMeshes: new Map(), lampGrid: new Map(), lampSpots: [], puzzleSpots: new Map(), padlocks: new Map(), clueBoards: new Map(), warmSpill: null, signs: [],
    stairGlow: [], faucetSpots: new Map(), doorLeaves: [], blindWins: new Map(), holes: new Map(),
    addHole(z, x0, x1, y0, y1, bleed) { const k = zKey(z); const l = this.holes.get(k) ?? []; l.push({ x0, x1, y0, y1, ...(bleed ? { bleed } : {}) }); this.holes.set(k, l); },
    stairs: [],
    mezzRooms: floor.rooms.filter((r) => r.dy !== undefined),
    baseY(roomId) { return FY + (floor.rooms.find((r) => r.id === roomId)?.dy ?? 0); },
  };
  const Y = ctx.Y;
  const rnd = rng(hashStr(floor.id));

  // ---- 벽 선 정리 ----
  const hLines = new Map<number, Iv[]>();
  const vSegs: Segment[] = [];
  for (const w of floor.walls) {
    if (Math.abs(w.a.z - w.b.z) < EPS) {
      const k = zKey(w.a.z); const l = hLines.get(k) ?? [];
      l.push([Math.min(w.a.x, w.b.x), Math.max(w.a.x, w.b.x)]); hLines.set(k, l);
    } else if (Math.abs(w.a.x - w.b.x) < EPS) {
      if (floor.rooms.some((q) => q.partition && Math.abs(q.partition.x - w.a.x) < EPS && Math.max(w.a.z, w.b.z) <= q.rect.z1 + EPS && Math.min(w.a.z, w.b.z) >= q.rect.z0 - EPS)) continue;   // 유리 칸막이는 partition.ts
      vSegs.push(w);
    }
  }
  for (const [k, l] of hLines) hLines.set(k, mergeIntervals(l));
  const inRect = (r: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number) => x >= r.x0 - EPS && x <= r.x1 + EPS && z >= r.z0 - EPS && z <= r.z1 + EPS;
  const ceilAt = (x: number, z: number): number | null => {
    for (const s of floor.stairs) if (inRect(s, x, z)) return CEIL_SHAFT;
    for (const r of floor.rooms) if (inRect(r.rect, x, z)) return r.dy !== undefined ? r.dy + (CEIL_MEZZ[r.type] ?? 3.3) : r.type === 'wc' ? CEIL_CORR : CEIL_CLASS;
    if (Math.abs(z) <= WORLD.CORRIDOR_HALF + EPS && x >= -EPS && x <= ext + EPS) return CEIL_CORR;
    return null;
  };
  const hOf = (a: number | null, b: number | null): number => Math.max(a ?? 0, b ?? 0) || CEIL_CORR;

  // ---- 방 안쪽 + 바닥·천장 ----
  const label = floor.id;
  const fi = FLOOR_ORDER.indexOf(floor.id);
  for (const r of floor.rooms) {
    yield;
    const { x0, x1, z0, z1 } = r.rect;
    const ch = chunkAt((x0 + x1) / 2);
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (r.dy !== undefined) continue;   // 반층 방은 mezz.ts 가 따로 만든다
    if (r.type !== 'wc' && isHoldRoom(r.id) && floor.id === '2F') {
      // 중앙교무실 바닥 두 가지(T5-17 ⑨): 복도 쪽 통로(약 1.3m) = 짙은 회색 돌 무늬 타일, 책상 구역 = 베이지·크림 큰 포세린 타일. 경계 직선
      const za = z0 + T / 2 + 1.3;
      ch.batch.add('officeTile', paint(at(box(w, 0.1, za - z0), cx, FY - 0.05, (z0 + za) / 2), 0x6e7072));
      ch.batch.add('officeTile', paint(at(box(w, 0.1, z1 - za), cx, FY - 0.05, (za + z1) / 2), 0xe6dcc8));
      ch.batch.add('wallWhite', at(box(w, 0.12, d + T), cx, Y(CEIL_CLASS) + 0.06, cz));
    } else if (r.type !== 'wc') {
      ch.batch.add(r.type === 'study' || r.type === 'edutech' ? 'carpet' : 'floorWood', at(box(w, 0.1, d), cx, FY - 0.05, cz));
      ch.batch.add('ceiling', at(box(w, 0.12, d + T), cx, Y(CEIL_CLASS) + 0.06, cz));
    }
    if (r.type === 'classroom') buildClassroom(ctx, ch, r);
    else if (r.type === 'wc') buildWc(ctx, ch, r);
    else if (isHoldRoom(r.id)) yield* buildHoldRoom(ctx, ch, r);
    else if (buildDecoratedRoom(ctx, ch, r)) { /* 방 id 전용 꾸밈(T3-46) */ }
    else if (r.type === 'room' || r.type === 'locked') buildGenericRoom(ctx, ch, r);
    else yield* buildSpecialRoom(ctx, ch, r);
    yield;
    yield* roomLife(ctx, ch, r);   // T5-84: 에어컨·블라인드·걸레받이와 방별 빈자리 채우기
  }
  const mezz: MezzBuild[] = [];
  for (const r of ctx.mezzRooms) { yield; mezz.push(buildMezzRoom(ctx, r)); }
  const hasStairAt = (f: FloorLayout | null, x: number): boolean => !!f && f.stairs.some((q) => Math.abs((q.x0 + q.x1) / 2 - x) < 0.01);
  const mezzAt = (f: FloorLayout | null, x: number): boolean => !!f && f.rooms.some((q) => q.dy !== undefined && q.doors.some((d) => d.pos.x > x - 1.5 && d.pos.x < x + 1.5));
  for (const s of floor.stairs) {
    yield;
    const ch = chunkAt((s.x0 + s.x1) / 2), cxs = (s.x0 + s.x1) / 2;
    const info = makeStairInfo(s, hasStairAt(nb.up, cxs), hasStairAt(nb.down, cxs), mezzAt(floor, cxs), !mezzAt(nb.down, cxs));
    const lobbyXs = (f: FloorLayout | null): number[] => (f ? f.rooms.filter((q) => q.dy !== undefined).flatMap((q) => q.doors.map((d) => d.pos.x)).filter((x) => x > s.x0 && x < s.x1) : []);
    buildShaft(ctx, ch, info, label, FLOOR_ORDER[fi + 1] ?? '옥상', FLOOR_ORDER[fi - 1] ?? '', mezzAt(floor, cxs), { own: lobbyXs(floor), down: info.hasDown ? lobbyXs(nb.down) : [] });
    // T3-56: 아래층에 반층 방(급식실·강당)이 붙은 계단은 아래 층참을 아래층 월드가 맡는다 — 그 전까지 이 층 월드에서는 뒷벽이 민짜라
    // 내려가는 동안 문이 없다가 층 전환 때 갑자기 나타났다. 같은 자리에 닫힌 문(틀·문짝·유리 뒤 어둠)을 미리 붙여 둔다.
    if (info.hasDown && nb.down && mezzAt(nb.down, cxs)) {
      const by = FY - info.dy, zw = info.z0;
      for (const q of nb.down.rooms) if (q.dy !== undefined && q.doors.some((d) => d.pos.x > s.x0 && d.pos.x < s.x1)) lobbyFront(ctx, q, by, nb.down.id);   // 안내판·띠·도어락도 같이: 층이 바뀔 때 새로 나타나지 않게
      for (const q of nb.down.rooms) for (const d of q.doors) {
        if (q.dy === undefined || d.pos.x <= s.x0 || d.pos.x >= s.x1) continue;
        ch.batch.add('props', at(paint(rbox(1.12, 0.08, T + 0.04, 0.01), 0xd9d4c8), d.pos.x, by + DOOR_H + 0.04, zw));
        for (const e of [-1, 1]) ch.batch.add('props', at(paint(rbox(0.06, DOOR_H, T + 0.04, 0.01), 0xd9d4c8), d.pos.x + e * 0.53, by + DOOR_H / 2, zw));
        ch.batch.add('props', at(paint(box(0.8, 0.86, 0.01), 0x16224a), d.pos.x, by + 1.53, zw + T / 2 + 0.012));   // 유리 뒤: 어두운 방
        P.place(ch.batch, P.slidingDoor(), d.pos.x, by, zw + T / 2 + 0.03);
      }
    }
  }
  // ---- 세로 벽의 문(T3-56): 별동·막다른 방(자기주도학습실)의 복도 끝 문, 별동 방 사이 문, 홀→계단 문, 잠긴 서쪽 연결문 ----
  // 가로 벽 문은 아래 복도 창 단계에서 문짝을 달았지만 세로 벽 문은 구멍만 뚫려 있었고(문 위 보도 없어 천장까지 뚫림) 문짝이 없었다.
  {
    const seenV = new Set<string>();
    const partDoor = (x: number, z: number) => floor.rooms.some((q) => q.partition && Math.abs(q.partition.x - x) < EPS && Math.abs(q.partition.doorZ - z) < EPS);
    const vDoor = (id: string, x: number, z: number, inX: 1 | -1, gap: boolean, style?: 'frost' | 'porthole' | 'staff') => {
      const ch = chunkAt(x);
      ch.batch.add('props', at(paint(rbox(T + 0.04, 0.08, 1.08, 0.01), PAL.frame), x, Y(DOOR_H) + 0.04, z));
      if (gap) {
        const H = hOf(ceilAt(x - 0.4, z), ceilAt(x + 0.4, z));
        if (H - DOOR_H > 0.02) ch.batch.add('wall', at(box(T, H - DOOR_H - 0.006, WORLD.DOOR_W), x, Y((DOOR_H + 0.006 + H) / 2), z));
      }
      ctx.doorLeaves.push({ id, x: x + inX * (T / 2 + 0.03), z, slide: inX > 0 ? -0.92 : 0.92, ry: inX > 0 ? Math.PI / 2 : -Math.PI / 2, ...(style ? { style } : {}) });
    };
    for (const r of floor.rooms) {
      if (r.dy !== undefined || r.type === 'exit' || r.type === 'elevator') continue;
      r.doors.filter((d) => !d.isExit).forEach((d, i) => {
        const key = `${d.pos.x.toFixed(3)}|${d.pos.z.toFixed(3)}`;
        const first = !seenV.has(key);
        seenV.add(key);
        const west = Math.abs(d.pos.x - r.rect.x0) < EPS, east = Math.abs(d.pos.x - r.rect.x1) < EPS;
        if (!first || (!west && !east) || d.pos.z <= r.rect.z0 + EPS || d.pos.z >= r.rect.z1 - EPS || partDoor(d.pos.x, d.pos.z)) return;
        if (d.open) {   // T5-57: 문짝 없는 트임 — 문틀·문짝 없이 위 보만(2.3m)
          const H = hOf(ceilAt(d.pos.x - 0.4, d.pos.z), ceilAt(d.pos.x + 0.4, d.pos.z)), top = 2.3;
          if (H - top > 0.02) chunkAt(d.pos.x).batch.add('wall', at(box(T, H - top, d.width ?? WORLD.DOOR_W), d.pos.x, Y((top + H) / 2), d.pos.z));
          return;
        }
        vDoor(`${r.id}-door${i + 1}`, d.pos.x, d.pos.z, west ? 1 : -1, true, r.id === '6f-study' ? 'frost' : d.style);   // 12/21 사진 s05: 6층 카페 = 젖빛 유리문
      });
    }
    for (const o of floor.objects) if (o.kind === 'door' && o.id.endsWith('-westlink')) vDoor(o.id, o.pos.x, o.pos.z, o.dir.x > 0 ? 1 : -1, false);
  }

  yield;
  // ---- 복도 바닥·천장·형광등·유도등 ----
  for (const c of chunks) {
    yield;
    const w = c.x1 - c.x0, cx = (c.x0 + c.x1) / 2;
    // 복도 바닥: 복도를 가로지르는 방(음악실·매점·행정실)이 있는 구간은 비우고, 방 문턱은 벽 가운데에서 만난다 — 같은 높이로 겹치면 두 바닥이 다퉈 우글거린다(T5-84)
    const fk = isDressedFloor(ctx) ? 'floorCorr2' : 'floorCorr';   // 2~4층: 회갈색 윤 타일(T5-17·T5-36)
    for (const [a, b] of subtractIv([[c.x0, c.x1]], mergeIntervals(floor.rooms.filter((r) => r.dy === undefined && r.rect.z0 < 1 && r.rect.z1 > -1).map((r) => [r.rect.x0, r.rect.x1] as Iv)))) {
      c.batch.add(fk, at(box(b - a, 0.1, 3), (a + b) / 2, FY - 0.05, 0));
      for (const s of [-1, 1]) for (const [p, q] of subtractIv([[a, b]], mergeIntervals(floor.rooms.filter((r) => r.dy === undefined && r.type !== 'wc' && Math.abs((s > 0 ? r.rect.z0 : r.rect.z1) - s * 1.5) < EPS).map((r) => [r.rect.x0, r.rect.x1] as Iv).concat(s < 0 ? floor.stairs.map((q) => [q.x0, q.x1] as Iv) : [])))) c.batch.add(fk, at(box(q - p, 0.1, T / 2), (p + q) / 2, FY - 0.05, s * (1.5 + T / 4)));
    }
    c.batch.add('ceiling', at(box(w, 0.12, 3), cx, Y(CEIL_CORR) + 0.06, 0));
    for (let x = 2 + Math.ceil((c.x0 - 2) / 3.2) * 3.2; x < c.x1; x += 3.2) if (x > 1 && x < ext - 1) P.place(c.batch, P.fluorescent(1.25), x, Y(CEIL_CORR), 0);
  }
  // 유도등: 계단 입구 위(벽걸이) + 계단 사이를 이어 주는 천장 매달림
  const stairXs = floor.stairs.map((s) => (s.x0 + s.x1) / 2).sort((a, b) => a - b);
  for (const x of stairXs) {
    P.place(chunkAt(x).batch, P.exitSign(-1), x, Y(2.42), -1.5 + T / 2 + 0.03, -Math.PI / 2);
    ctx.exitGlows.push(new THREE.Vector3(x, Y(2.42), -1.3));
  }
  const hangXs: number[] = [];
  for (let k = 0; k + 1 <= stairXs.length; k++) {
    const a = stairXs[k]!, bnd = stairXs[k + 1] ?? ext;
    for (let x = a + 15; x < bnd - 8; x += 15) hangXs.push(x);
  }
  for (const x of hangXs) {
    const ch = chunkAt(x);
    ch.batch.add('props', at(paint(box(0.01, 0.12, 0.01), 0x8a8f96), x, Y(CEIL_CORR) - 0.06, 0.12));
    ch.batch.add('props', at(paint(box(0.01, 0.12, 0.01), 0x8a8f96), x, Y(CEIL_CORR) - 0.06, -0.12));
    P.place(ch.batch, P.exitSign(1), x, Y(CEIL_CORR) - 0.2, 0);
    ctx.exitGlows.push(new THREE.Vector3(x, Y(CEIL_CORR) - 0.2, 0));
  }

  // ---- 창 ----
  // (1) 교실 쪽 복도 미닫이 창(문과 문 사이, 시트지 2/3) + 문 위 보 + 반 팻말
  const blindRig = ctx.blindWins;
  for (const r of floor.rooms) {
    yield;
    const onSouth = Math.abs(r.rect.z0 - 1.5) < EPS, onNorth = Math.abs(r.rect.z1 + 1.5) < EPS;
    if (!onSouth && !onNorth) continue;
    const wallZ = onSouth ? 1.5 : -1.5, side: 1 | -1 = onSouth ? 1 : -1;
    const doors = r.doors.filter((d) => Math.abs(d.pos.z - wallZ) < EPS && !d.isExit).sort((a, b) => a.pos.x - b.pos.x);
    const ch = chunkAt((r.rect.x0 + r.rect.x1) / 2);
    const openFront = r.type === 'exit' && doors.some((d) => (d.width ?? 0) > 2);   // T5-30: 문·벽 없는 현관 — 작은 문틀 없음, 팻말은 보 위
    if (!openFront) for (const d of doors) {
      ch.batch.add('props', at(paint(rbox(1.08, 0.08, T + 0.04, 0.01), PAL.frame), d.pos.x, Y(DOOR_H) + 0.04, wallZ));
    }
    if (r.type === 'wc') {
      // 2층 교무 구역 화장실(남·여교사용)은 문 위 검정 사각 팻말(floor2f)로 — 돌출 '화장실' 팻말은 달지 않는다(T5-17)
      if (!(is2F(ctx) && /wc-[mf]$/.test(r.id))) ctx.signs.push({ label: '화장실', x: doors[0]!.pos.x, y: Y(DOOR_H) + 0.06 + SIGN.h / 2 + 0.05, z: wallZ + (onNorth ? T / 2 : -T / 2), ry: onNorth ? 0 : Math.PI });
      // T3-49 ⑦: 화장실 입구도 문 사물(닫힘 = 길·시야를 막는다)이라 문짝을 그린다. 없으면 닫힌 문 너머 세면대가 보였다
      doors.forEach((d) => ctx.doorLeaves.push({ id: `${r.id}-door${r.doors.indexOf(d) + 1}`, x: d.pos.x, z: wallZ + side * (T / 2 + 0.03), slide: 0.92, style: 'wc' }));
      continue;
    }
    if (doors.length && r.type !== 'elevator') { // T3-47: 엘리베이터는 이름 팻말 없음
      ctx.signs.push({
        label: r.name.startsWith('(') ? '' : r.name,
        x: doors[0]!.pos.x, y: Y(openFront ? 2.3 : DOOR_H) + 0.06 + SIGN.h / 2 + 0.05, z: wallZ + (onNorth ? T / 2 : -T / 2), ry: onNorth ? 0 : Math.PI,
      });
    }
    // 대기 방(교무실, T3-5): 시트지가 안쪽 호박색 불빛에 비쳐 빛나고(warmFrost), 복도 바닥·맞은편 벽에 빛이 샌다(decals warmSpill)
    const hold = isHoldRoom(r.id);
    // 2층(T5-17): 중앙교무실 복도 입구 = 밤색 프레임 유리벽 + 미닫이 유리문(문 동작은 그대로), 교무 구역 방 문 = 흰 문 + 좁은 세로 유리
    const entry = hold && is2F(ctx) && onSouth ? entryDoor(r) : null;
    const office2F = is2F(ctx) && r.type !== 'classroom' && r.type !== 'computer';
    // 문짝(미닫이): 첫 문은 +x, 둘째 문은 -x 쪽으로 밀린다
    doors.forEach((d, idx) => {
      const di = r.doors.indexOf(d), id = `${r.id}-door${di + 1}`, z = wallZ + side * (T / 2 + 0.03);
      // T5-21: 중앙교무실 입구 = 가운데 두 칸이 좌우로 갈라지는 자동 미닫이(두 짝이 한 문 사물). 문 구멍·충돌·상태는 그대로
      if (entry && entry.idx === di) { for (const l of entryLeaves(d.pos.x)) ctx.doorLeaves.push({ id, z, style: 'entry', ...l }); return; }
      const style = /^2f-lounge-/.test(r.id) ? 'lounge' as const : office2F || r.id === '1f-sci-prep' ? 'office' as const : undefined;   // 휴게실은 문 유리도 가린다(12/23 선생님)
      ctx.doorLeaves.push({ id, x: d.pos.x, z, slide: (idx % 2 === 0 ? 1 : -1) * 0.92, ...(style ? { style } : {}) });
    });
    if (entry) {
      const ep = entryPanes(entry.x);
      ctx.addHole(wallZ, ep.x0, entry.x - 0.5, 0, DOOR_H, true);
      ctx.addHole(wallZ, entry.x + 0.5, ep.x1, 0, DOOR_H, true);
      buildEntrance(ctx, ch, entry.x);
    }
    if (hold) ctx.warmSpill = { wins: [], doors: doors.map((d) => d.pos.x), wallZ, side };
    if (doors.length >= 2) {
      const w0 = doors[0]!.pos.x + 0.75, w1 = entry ? entryPanes(entry.x).x0 - 0.25 : doors[1]!.pos.x - 0.75;
      if (w1 - w0 > 1.0) {
        ctx.addHole(wallZ, w0, w1, IWIN[0], IWIN[1], true);      // bleed: 창이 벽 묶음 경계를 지나는 방(교무실)에서 6cm 벽 조각이 창 가운데 남지 않게
        const win = entry ? woodInteriorWindow(w1 - w0, IWIN[1] - IWIN[0], 'warmFrost') : slidingWindow(w1 - w0, IWIN[1] - IWIN[0], 0.62, hold ? 2 : 3 + Math.floor(rnd() * 5), 11 + Math.floor(rnd() * 60));
        if (hold) {
          for (const q of win) if (q.key === 'frost') q.key = 'warmFrost';
          ctx.warmSpill!.wins.push({ x0: w0, x1: w1, n: Math.max(2, Math.round((w1 - w0) / 0.95)) });
        }
        P.place(ch.batch, win, (w0 + w1) / 2, Y(IWIN[0]), wallZ, onSouth ? Math.PI : 0);
        blindRig.set(r.id, { x0: w0, x1: w1, z: wallZ, side });
        if (onSouth && floor.id !== 'B1') ctx.spill.push([w0 + 0.1, w1 - 0.1, 0.15, 1.42]);
      }
    }
    const we = entry && entryEastWindow(r, entry.x);
    if (we) {
      ctx.addHole(wallZ, we[0], we[1], IWIN[0], IWIN[1], true);   // 벽이 묶음 경계(북쪽 방 경계)에서 갈리는 자리를 지난다: bleed 가 없으면 6cm 벽 조각이 창 가운데 남는다
      P.place(ch.batch, woodInteriorWindow(we[1] - we[0], IWIN[1] - IWIN[0], 'warmFrost'), (we[0] + we[1]) / 2, Y(IWIN[0]), wallZ, Math.PI);
      ctx.warmSpill?.wins.push({ x0: we[0], x1: we[1], n: Math.round((we[1] - we[0]) / 0.95) });
      ctx.spill.push([we[0] + 0.1, we[1] - 0.1, 0.15, 1.42]);
    }
    if (onSouth && doors[0] && floor.id !== 'B1') ctx.spill.push([doors[0].pos.x - 0.6, doors[0].pos.x + 0.6, -0.4, 1.45]);
  }
  for (const s of floor.stairs) ctx.spill.push([(s.x0 + s.x1) / 2 - 1.1, (s.x0 + s.x1) / 2 + 1.1, -1.45, 0.3]);
  // 팻말 한 장짜리 글자 아틀라스
  yield;
  buildSigns(ctx);

  // (2) 교실 바깥(남쪽) 창: 교실은 3개, 작은 방은 폭에 맞게. 창밖은 운동장
  const SOUTH_Z = WORLD.CORRIDOR_HALF + WORLD.SOUTH_DEPTH;
  const basement = floor.id === 'B1';   // B1: 창 없음. 예외 = 지구과학실험실 남벽 높은 띠창 하나(Q-7)
  for (const r of southRooms) {
    yield;
    if (basement && r.id !== B1_STRIP_ROOM) continue;
    const w = r.rect.x1 - r.rect.x0;
    const ch = chunkAt((r.rect.x0 + r.rect.x1) / 2);
    let centers: number[], ww: number;
    if (basement) { centers = [(r.rect.x0 + r.rect.x1) / 2]; ww = Math.min(3.2, w - 1.5); }
    else if (w >= 8) { centers = [0.17, 0.5, 0.83].map((f) => r.rect.x0 + w * f); ww = 2.5; }
    else { const n = Math.max(1, Math.floor(w / 3.2)); centers = Array.from({ length: n }, (_, i) => r.rect.x0 + (w * (i + 0.5)) / n); ww = Math.min(2.5, w / n - 0.9); }
    // T3-73: 현관 유리 양문(isExit 문) 구간에는 외벽 창을 두지 않는다(창틀·턱이 문짝을 가로질렀다)
    centers = centers.filter((c) => !r.doors.some((d) => d.isExit && Math.abs(d.pos.x - c) < ww / 2 + 0.6));
    if (ww < 0.8 || !centers.length) continue;
    const blindRnd = rng(hashStr(r.id) + 3);
    const [ws0, ws1] = basement ? B1_STRIP : WIN_S;
    centers.forEach((cx) => {
      ctx.addHole(SOUTH_Z, cx - ww / 2, cx + ww / 2, ws0, ws1);
      P.place(ch.inner, P.windowFrame(ww, ws1 - ws0, basement ? 1 : 2, basement ? [] : [0.62], 0.08), cx, Y(ws0), SOUTH_Z);
      ch.inner.add('props', at(paint(rbox(ww + 0.1, 0.04, 0.34, 0.012), 0xd6d0c2), cx, Y(ws0) - 0.02, SOUTH_Z - 0.08));
      if (r.type === 'classroom') {
        // 블라인드: 다 올림 / 반 / 살을 기울여 내림 (줄무늬 그림자)
        const drop = [0.3, 0.75, 1.3][Math.floor(blindRnd() * 3)]!;
        // 살은 그림자를 드리우지 않는다(T5-2a, Neon 1단계 검수: 1024 그림자 지도에서 살 그림자가 바닥·책상에 점박이 모아레로 깨졌다).
        // 창틀·창살만 그림자를 그려 바닥 빛이 '창틀 모양'으로 읽힌다(아침 컷 P-27 ②도 같은 이유)
        for (const pt of P.blinds(ww - 0.05, drop, drop > 1.2 ? 0.5 : 0.12)) ch.inner.add('propsNS', pt.g.clone().translate(cx, Y(WIN_S[1]) - 0.04, SOUTH_Z - T / 2 - 0.12));
      }
      ctx.moonWindows.push({ room: r, wx0: cx - ww / 2, wx1: cx + ww / 2, wy0: Y(ws0 + 0.04), wy1: Y(ws1 - 0.04), wz: SOUTH_Z - T / 2 - 0.05 });
      if (basement) {
        // 반지하 채광정: 창 밖은 어두운 옹벽 우물. 지상 운동장·펜스를 가리고 위로 하늘과 달만 보인다(SPACES B1 공통)
        const zo = SOUTH_Z + (T + 0.1) / 2, D = 2.6, hw = ww / 2 + 0.45, top = 0.1, bot = FY - 0.1, hh = top - bot, wc = 0x1d2838, wb = 0x07090d;
        const well = (g: THREE.BufferGeometry) => ch.batch.add('wall', paint(g, wc, wb));
        well(at(box(2 * hw + 0.4, hh, 0.3), cx, bot + hh / 2, zo + D + 0.15));
        for (const s of [-1, 1]) well(at(box(0.3, hh, D + 0.3), cx + s * (hw + 0.15), bot + hh / 2, zo + (D + 0.3) / 2));
        well(at(box(2 * hw + 0.4, 0.2, D + 0.3), cx, bot - 0.1, zo + (D + 0.3) / 2 - 0.05));
        // 옹벽 상단 턱(지면 높이)
        well(at(box(2 * hw + 0.9, 0.12, 0.6), cx, top + 0.06, zo + D + 0.3));
        // 우물 맞은편 옹벽 안쪽 면에 위에서 내려온 달빛(T5-2a, ART 3-6 '창가 망원경과 그 너머 달'): 방 안에서 띠창으로는 옹벽 가운데쯤만
        // 보여 회색 판이었다 → 위가 밝고 아래로 사라지는 차가운 빛 번짐(가산, 점광 없음). 시간대 하늘빛(winGlow)을 따른다. B1 = 차가운 빛만
        const gh = 2.0, gm = new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
          uniforms: { uColor: { value: new THREE.Color(PAL.moon) }, uInt: { value: 0.5 } },
          vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
          fragmentShader: 'varying vec2 vUv; uniform vec3 uColor; uniform float uInt; void main(){ float sx = smoothstep(0.0,0.25,vUv.x)*smoothstep(1.0,0.75,vUv.x); float v = pow(clamp(vUv.y,0.0,1.0),1.8); gl_FragColor = vec4(uColor*uInt*sx*v, 1.0); }',
        });
        gm.userData.base = 1.5; art.rig.registerSkyGlow(gm);
        const glowWall = new THREE.Mesh(new THREE.PlaneGeometry(2 * hw, gh).rotateY(Math.PI), gm);
        glowWall.position.set(cx, top - gh / 2, zo + D - 0.01); glowWall.renderOrder = 3;
        ch.innerGroup.add(glowWall);
      }
    });
  }

  // (3) 복도 북쪽 바깥 벽: 북쪽 방·계단 뒤가 아닌 구간은 창 줄(창밖 = 도로 건너 아파트·건너편 중). 긴 구간 한 곳에 게시판
  const northLine = hLines.get(zKey(-WORLD.CORRIDOR_HALF)) ?? [];
  const northBacked: Iv[] = mergeIntervals([...northRooms.map((r) => [r.rect.x0, r.rect.x1] as Iv), ...floor.stairs.map((s) => [s.x0, s.x1] as Iv)]);
  const exteriorN = subtractIv(northLine, northBacked);
  let boardNo = 0;
  for (const [a, bnd] of exteriorN) {
    yield;
    if (bnd - a < 1.4 || floor.id === 'B1') continue;
    const runs: Iv[] = [];
    if (bnd - a >= 14) {
      const spot = a + (bnd - a) * (0.35 + 0.1 * (boardNo % 3)), halfW = 1.9;
      runs.push([a + 0.4, spot - halfW], [spot + halfW, bnd - 0.4]);
      const ch = chunkAt(spot);
      P.place(ch.batch, P.bulletin(3.2, 1.0, 7 + boardNo), spot, Y(1.55), -1.5 + T / 2, -Math.PI / 2);
      if (boardNo % 2 === 0) magazineShelf(ch.batch, spot + 0.0, Y(0.45), -1.5 + T / 2);
      boardNo++;
    } else runs.push([a + 0.4, bnd - 0.4]);
    for (const [r0, r1] of runs) {
      const len = r1 - r0;
      if (len < 0.9) continue;
      const n = Math.max(1, Math.ceil(len / 3.6)), seg = (len - 0.25 * (n - 1)) / n;
      for (let i = 0; i < n; i++) {
        const w0 = r0 + i * (seg + 0.25), w1 = w0 + seg;
        if (seg <= 0.8) continue;
        // 북쪽 별도 건물(급식실·강당) 발자국 앞은 창밖이 6m 앞 콘크리트 벽뿐 — 창·달빛 무늬 없이 막힌 벽으로 둔다(T3-37)
        if (nb.mezz && w1 > nb.mezz.x0 - 0.4 && w0 < nb.mezz.x1 + 0.4) continue;
        const cx = (w0 + w1) / 2, ch = chunkAt(cx);
        ctx.addHole(-WORLD.CORRIDOR_HALF, w0, w1, NW.y0, NW.y1);
        P.place(ch.batch, slidingWindow(seg, NW.y1 - NW.y0, 0), cx, Y(NW.y0), -1.5);
        ch.batch.add('props', at(paint(rbox(seg + 0.08, 0.035, T + 0.14, 0.01), 0xd6d0c2), cx, Y(NW.y0) - 0.07, -1.5 + 0.04));
        ctx.northWin.push([w0, w1]);
      }
    }
  }

  // 엘리베이터(방 type 'elevator', 북쪽 줄 중앙계단 서쪽·문이 복도로): 스테인리스 문 + 주황 벽. 안내문 '야간 운행 정지 -교무부-'(Q-2)
  for (const r of floor.rooms) {
    if (r.type !== 'elevator') continue;
    const door = r.doors[0];
    if (!door) continue;
    const south = door.pos.z > 0;
    const ch = chunkAt(door.pos.x);
    P.place(ch.batch, elevatorFront(CEIL_CORR), door.pos.x, FY, door.pos.z + (south ? -T / 2 : T / 2), south ? Math.PI : 0);
    const tex = textTexture([
      { text: '야간 운행', x: 128, y: 70, size: 44, color: '#2a2a2a' }, { text: '정지', x: 128, y: 130, size: 56, color: '#b02020' },
      { text: '-교무부-', x: 128, y: 200, size: 36, color: '#2a2a2a' }], 256, 280, '#f3ecdc');
    const note = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.23), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, color: 0xbab6aa }));
    const zz = door.pos.z + (south ? -T / 2 : T / 2) + (south ? -1 : 1) * 0.058;
    note.position.set(door.pos.x + (south ? 1 : -1) * 0.29, Y(1.45), zz);
    note.rotation.y = south ? Math.PI : 0;
    ch.group.add(note);
    // T5-39: 문 반대쪽 옆 '카드키 소지자만' 안내판(같은 판 크기·재질 계열)
    const tex2 = textTexture([
      { text: '카드키', x: 128, y: 90, size: 56, color: '#2a2a2a' }, { text: '소지자만', x: 128, y: 170, size: 48, color: '#b02020' }], 256, 280, '#f3ecdc');
    const note2 = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.23), new THREE.MeshStandardMaterial({ map: tex2, roughness: 0.9, color: 0xbab6aa }));
    note2.position.set(door.pos.x - (south ? 1 : -1) * 0.29, Y(1.45), zz);
    note2.rotation.y = south ? Math.PI : 0;
    ch.group.add(note2);
    // T5-22: 문 위 빨간 LED 층 표시(prefab의 검은 창 앞면 위). 재질은 모든 층 공유 — elevatorLed.ts
    const led = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.09), elevatorLedMaterial());
    led.position.set(door.pos.x, Y(2.4), door.pos.z + (south ? -T / 2 : T / 2) + (south ? -1 : 1) * 0.0465);
    led.rotation.y = south ? Math.PI : 0;
    ch.group.add(led);
  }

  // ---- 벽 ----
  const breaks = new Set<number>(edges);
  for (const r of floor.rooms) { breaks.add(r.rect.x0); breaks.add(r.rect.x1); }
  for (const s of floor.stairs) { breaks.add(s.x0); breaks.add(s.x1); }
  const breakList = [...breaks].sort((a, b) => a - b);
  const holesFor = (z: number, a: number, bnd: number) => {
    const out: [number, number, number, number][] = [];
    for (const h of ctx.holes.get(zKey(z)) ?? []) {
      const o = [Math.max(a, h.x0), Math.min(bnd, h.x1)] as const;
      // 구멍을 창틀보다 6mm 크게: 창틀·창턱이 벽 구멍 안쪽 면과 같은 자리에 겹쳐 깜박이던 것(T5-84)
      if (o[1] - o[0] > EPS) out.push([o[0] - a - (h.bleed && o[0] - a < EPS ? 0.03 : 0.006), o[1] - a + (h.bleed && bnd - o[1] < EPS ? 0.03 : 0.006), h.y0 > 0.01 ? h.y0 - 0.006 : h.y0, h.y1 + 0.006]);
    }
    return out;
  };
  // 신식 사무실(대기 방 교무실 + 유리 칸막이로 이어진 교감실, T3-43): 방 쪽 벽에 나무 허리판이 없다(SPACES office '실제 모습')
  const plainRects = floor.rooms.filter((r) => isHoldRoom(r.id) || r.partition || floor.rooms.some((q) => q.partition?.to === r.id)).map((r) => r.rect);
  const plainAt = (x: number, z: number) => plainRects.some((q) => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1);
  const wsSides = (sides: number[], probe: (s: number) => [number, number]) => sides.filter((s) => !plainAt(...probe(s)));
  // 2층 교무 구역(대기 방 교무실 + 유리 칸막이로 이어진 교감실) 복도 벽 = 잎 무늬 벽지(T5-17)
  const leafZone: [number, number][] = plainRects.map((q) => [q.x0, q.x1]);
  for (const [k, solids] of hLines) {
    const z = k / 100;
    const thick = zKey(z) === zKey(SOUTH_Z) ? T + 0.1 : T;
    for (const [a, bnd] of solids) {
      // 방·계단 경계에서 쪼갠다(높이가 달라지는 곳)
      const cuts = [a, ...breakList.filter((x) => x > a + EPS && x < bnd - EPS), bnd];
      for (let i = 0; i + 1 < cuts.length; i++) {
        yield;
        const s0 = cuts[i]!, s1 = cuts[i + 1]!, mid = (s0 + s1) / 2;
        const H = hOf(ceilAt(mid, z - 0.4), ceilAt(mid, z + 0.4));
        const ch = chunkAt(mid);
        for (const g of holedWall('x', s0 - 0.03, s1 + 0.03, z, 0, H + 0.06, thick, holesFor(z, s0, s1).map(([a, b, c, d]) => [a + 0.03, b + 0.03, c, d] as [number, number, number, number]))) ch.batch.add('wall', g.translate(0, FY, 0));
        if (isDressedFloor(ctx) && (zKey(z) === zKey(1.5) || zKey(z) === zKey(-1.5))) {
          // 2층(T5-17): 복도 쪽은 나무 허리판 대신 흰 벽 + 민트 걸레받이, 교무 구역(교무실·교감실 줄)은 잎 무늬 벽지
          const south = zKey(z) === zKey(1.5), face = south ? z - T / 2 : z + T / 2, sd: 1 | -1 = south ? -1 : 1;
          if (south) wainscot(ch.batch, 'x', s0, s1, z, wsSides([1], (q) => [mid, z + q * 0.4]), [], FY);
          const hs = holesFor(z, s0, s1);
          baseboard(ch.batch, FY, s0, s1, face, sd, hs.filter((h) => h[2] < 0.12).map(([a, b]) => [s0 + a, s0 + b] as [number, number]), themeOf(floor.id).base);
          if (south && leafZone.some(([a, b]) => mid > a && mid < b)) leafOverlay(ch.batch, FY, s0, s1, face, sd, hs);
        }
        else if (zKey(z) === zKey(1.5)) wainscot(ch.batch, 'x', s0, s1, z, wsSides([-1, 1], (sd) => [mid, z + sd * 0.4]), [], FY);
        else if (zKey(z) === zKey(-1.5)) wainscot(ch.batch, 'x', s0, s1, z, [1], [], FY);
        else if (zKey(z) === zKey(SOUTH_Z)) wainscot(ch.batch, 'x', s0, s1, z, [-1], [], FY, 0.85);
      }
    }
    // 열린 곳(문·계단 입구·화장실 입구) 위 보
    for (let i = 0; i + 1 < solids.length; i++) {
      const g0 = solids[i]![1], g1 = solids[i + 1]![0], mid = (g0 + g1) / 2;
      // 문·계단 입구(2m 안팎)보다 훨씬 넓은 틈은 개구부가 아니라 바깥(북쪽 방 사이 빈 땅)이다: 보를 걸면 복도 창밖에
      // 수십 m짜리 띠가 떠 보인다(T3-26)
      if (g1 - g0 > 4.5) continue;
      // 반층 방 문 구멍: 층참 높이(+dy)부터 뚫려 있다 — 그 아래는 막고, 문 위 보도 그만큼 올린다
      const mz = ctx.mezzRooms.find((q) => Math.abs(q.rect.z1 - z) < 0.02 && q.doors.some((d) => d.pos.x >= g0 - EPS && d.pos.x <= g1 + EPS));
      const sill = mz?.dy ?? 0;
      const H = hOf(ceilAt(mid, z - 0.4), ceilAt(mid, z + 0.4)), top = (g1 - g0 > 1.5 ? 2.3 : DOOR_H) + sill + 0.006;   // 문틀 윗면과 6mm 어긋나게(T5-84)
      if (sill > 0) chunkAt(mid).batch.add('wall', at(box(g1 - g0, sill - 0.01, T), mid, FY + (sill - 0.01) / 2, z));
      if (H - top > 0.02) chunkAt(mid).batch.add('wall', at(box(g1 - g0, H - top, T), mid, FY + (top + H) / 2, z));
    }
  }
  for (const w of vSegs) {
    yield;
    const z0 = Math.min(w.a.z, w.b.z), z1 = Math.max(w.a.z, w.b.z), x = w.a.x, mz = (z0 + z1) / 2;
    const H = hOf(ceilAt(x - 0.4, mz), ceilAt(x + 0.4, mz));
    const ch = chunkAt(x);
    for (const g of holedWall('z', z0 - 0.03, z1 + 0.03, x, 0, H + 0.06, T, [])) ch.batch.add('wall', g.translate(0, FY, 0));
    if (mz > 1.5) {
      // T5-24: 교실 앞벽(방이 +x 쪽)의 허리판·난간은 칠판 폭에서 끊는다 — 칠판 아랫부분(0.9~1.05m)을 가리던 어두운 띠
      const sides = wsSides([-1, 1], (sd) => [x + sd * 0.4, mz]);
      const boards = floor.rooms.filter((r) => r.type === 'classroom' && Math.abs(r.rect.x0 - x) < 0.05 && r.rect.z0 < z1 && r.rect.z1 > z0)
        .map((r) => { const c = (r.rect.z0 + r.rect.z1) / 2 + BOARD_DZ; return [c - 2.1, c + 2.1] as [number, number]; });
      const a0 = Math.max(z0, 1.5 + T / 2), a1 = Math.min(z1, SOUTH_Z - T / 2);
      wainscot(ch.batch, 'z', a0, a1, x, sides.filter((s) => !(s > 0 && boards.length)), [], FY);
      if (boards.length && sides.includes(1)) wainscot(ch.batch, 'z', a0, a1, x, [1], boards, FY);
    }
  }
  // 유리 칸막이(T3-42): 사무실 사이 벽
  for (const r of floor.rooms) if (r.partition) { yield; buildPartition(ctx, chunkAt(r.partition.x + 0.1), r); }
  yield;

  // ---- 건물 바깥면: 바닥 아래·창 아래 벽돌(창으로 내려다볼 때 보이는 외벽) + 돌출부 ----
  for (const [a, bnd] of exteriorN) {
    for (let x0 = a; x0 < bnd - EPS; x0 += 20) {
      const x1 = Math.min(bnd, x0 + 20), ch = chunkAt((x0 + x1) / 2);
      ch.batch.add('brick', at(box(x1 - x0, FY + NW.y0 + 0.2, 0.03), (x0 + x1) / 2, (FY + NW.y0 - 0.2) / 2, -1.5 - T / 2 - 0.02));
    }
  }
  for (const r of southRooms) {
    if (basement) continue;   // B1 띠창 밖은 벽돌이 아니라 하늘과 달(SPACES B1 공통)
    const ch = chunkAt((r.rect.x0 + r.rect.x1) / 2), w = r.rect.x1 - r.rect.x0, bz = SOUTH_Z + (T + 0.1) / 2 + 0.02;
    const ex = r.doors.find((d) => d.isExit);
    if (!ex) { ch.batch.add('brick', at(box(w, FY + WIN_S[0] + 0.2, 0.03), (r.rect.x0 + r.rect.x1) / 2, (FY + WIN_S[0] - 0.2) / 2, bz)); continue; }
    // T5-68: 현관 바깥 문 구멍 앞은 벽돌 띠를 비운다(문 너머가 벽돌로 막혀 보였다) — 바닥 아래는 그대로
    const g0 = ex.pos.x - WORLD.DOOR_W / 2, g1 = ex.pos.x + WORLD.DOOR_W / 2, top = FY + WIN_S[0];
    ch.batch.add('brick', at(box(w, FY + 0.2, 0.03), (r.rect.x0 + r.rect.x1) / 2, (FY - 0.2) / 2, bz));
    for (const [a, b] of [[r.rect.x0, g0], [g1, r.rect.x1]] as const) if (b - a > 0.01) ch.batch.add('brick', at(box(b - a, top - FY, 0.03), (a + b) / 2, (FY + top) / 2, bz));
  }
  const northBlocks = [...northRooms.map((r) => r.rect), ...floor.stairs];
  for (const b of northBlocks) {
    const ch = chunkAt((b.x0 + b.x1) / 2);
    const H0 = -0.2, H1 = FY + 12, zN = b.z0 - T / 2 - 0.02, zS = -1.5 - T / 2;
    // 옆 칸이 바로 붙어 있으면 그쪽 벽돌 판은 이웃 방·계단실 안쪽에 얹히므로 만들지 않는다(T3-37)
    const sides = [[b.x0 - T / 2 - 0.02, northBlocks.some((o) => o !== b && Math.abs(o.x1 - b.x0) < 0.05)], [b.x1 + T / 2 + 0.02, northBlocks.some((o) => o !== b && Math.abs(o.x0 - b.x1) < 0.05)]] as const;
    for (const [x, shared] of sides) if (!shared) ch.batch.add('brick', at(box(0.03, H1 - H0, zS - zN), x, (H0 + H1) / 2, (zN + zS) / 2));
    const hole = ctx.holes.get(zKey(b.z0))?.find((h) => h.x0 >= b.x0 - EPS && h.x1 <= b.x1 + EPS);
    const fpm = nb.mezz;
    if (fpm && b.x0 < fpm.x1 && b.x1 > fpm.x0) continue;   // 북쪽이 별도 건물(반층 방)에 붙은 칸: 북면 벽돌은 그 건물 안쪽이 된다
    if (hole) {
      ch.batch.add('brick', at(box(b.x1 - b.x0 + 0.4, Y(hole.y0) - H0, 0.03), (b.x0 + b.x1) / 2, (H0 + Y(hole.y0)) / 2, zN));
      ch.batch.add('brick', at(box(b.x1 - b.x0 + 0.4, H1 - Y(hole.y1), 0.03), (b.x0 + b.x1) / 2, (Y(hole.y1) + H1) / 2, zN));
      ch.batch.add('brick', at(box(hole.x0 - b.x0 + 0.2, hole.y1 - hole.y0, 0.03), (b.x0 - 0.2 + hole.x0) / 2, Y((hole.y0 + hole.y1) / 2), zN));
      ch.batch.add('brick', at(box(b.x1 + 0.2 - hole.x1, hole.y1 - hole.y0, 0.03), (hole.x1 + b.x1 + 0.2) / 2, Y((hole.y0 + hole.y1) / 2), zN));
    } else ch.batch.add('brick', at(box(b.x1 - b.x0 + 0.4, H1 - H0, 0.03), (b.x0 + b.x1) / 2, (H0 + H1) / 2, zN));
  }
  if (nb.mezz) mezzSouthFace(ctx, nb.mezz, [...northRooms.map((r) => [r.rect.x0, r.rect.x1] as [number, number]), ...floor.stairs.map((s) => [s.x0, s.x1] as [number, number])], chunkAt(nb.mezz.x0 + 1).batch);
  // 양 끝(복도 끝)이 열려 있으면 하늘이 밝은 사각형으로 보이므로 막는다
  for (const x of [0, ext]) {
    const has = vSegs.some((w) => Math.abs(w.a.x - x) < EPS && Math.min(w.a.z, w.b.z) <= -1.4 && Math.max(w.a.z, w.b.z) >= 1.4);
    if (!has) chunkAt(x).batch.add('wall', at(box(T, CEIL_CORR, 3.2), x, Y(CEIL_CORR / 2), 0));
  }

  yield;
  // ---- 2층 복도 살림(T5-17) ----
  if (is2F(ctx)) {
    const hold = floor.rooms.find((r) => isHoldRoom(r.id));
    const zone = plainRects.length ? { x0: Math.min(...plainRects.map((q) => q.x0)), x1: Math.max(...plainRects.map((q) => q.x1)) } : null;
    dressCorridor2F(ctx, { southRooms, northRooms, ext, entryX: hold ? entryDoor(hold)?.x ?? null : null, holdRect: zone });
  } else if (is34F(ctx)) dressCorridor34(ctx, { southRooms, northRooms, ext });   // T5-36
  else if (floor.id === '6F') dressHall6F(ctx);   // T5-38

  // ---- 병합: 청크 묶음 ----
  const cast = ['wall', 'ceiling', 'wainscot', 'props', 'board', 'screen', 'metal', 'stall', 'lacquer'];
  for (const c of chunks) {
    yield;
    const mats = Object.assign(Object.create(M) as Record<string, THREE.Material>, { propsNS: M.props });   // propsNS = 그림자 없는 소품(블라인드 살). 펼치기 대신 프로토타입: 재질 묶음이 Proxy여도(tools/footprints) 키를 잃지 않게
    const g = yield* c.batch.buildSteps(mats, { cast });
    yield;
    c.innerGroup.add(yield* c.inner.buildSteps(mats, { cast }), c.hi, c.lo);
    c.group.add(g, c.innerGroup);
    group.add(c.group);
    const bb = new THREE.Box3().setFromObject(g);
    c.ext = [Math.min(c.x0, bb.min.x), Math.max(c.x1, bb.max.x)];
  }

  // ---- 달빛을 막는 지붕(그림자 전용 레이어 1, 카메라에는 안 보인다) ----
  const roof = new THREE.Mesh(new THREE.BoxGeometry(ext + 4, 0.3, 17), new THREE.MeshBasicMaterial());
  roof.position.set(ext / 2, Y(CEIL_CLASS) + 0.27, 0.5); roof.castShadow = true; roof.layers.set(1); roof.frustumCulled = false;
  const northBlock = new THREE.Mesh(new THREE.BoxGeometry(ext + 4, 3.2, 0.3), new THREE.MeshBasicMaterial());
  northBlock.position.set(ext / 2, Y(1.6), -1.75); northBlock.castShadow = true; northBlock.layers.set(1); northBlock.frustumCulled = false;
  group.add(roof, northBlock);

  for (const m of mezz) group.add(m.group);
  return { ctx, group, walls: [...floor.walls, ...ctx.extraWalls], boxes: ctx.boxes, mezz };
}

/** 반 팻말·화장실 팻말: 문 위에서 복도로 직각으로 튀어나온 양면 판(prefabs.protrudingSign).
 *  모든 층·모든 방 같은 파란 팻말(T5-17 → T5-20, SPACES 복도 절): 짙은 파랑 바탕 + 흰 글씨 + 작은 영문. 판 몸은 청크 묶음에 합치고,
 *  글자는 층 하나에 아틀라스 한 장·메시 하나. 2층만 'N학년부 교무실' → 'N학년부실'(Q-19 ②, signText2F) */
function buildSigns(ctx: FloorCtx): void {
  const f2 = ctx.floor.id === '2F';
  const signs = ctx.signs.filter((s) => s.label).map((s) => ({ ...s, label: f2 ? signText2F(s.label) : s.label }));
  const labels = [...new Set(signs.map((s) => s.label))];
  if (!labels.length) return;
  const rows = labels.length;
  const mat = new THREE.MeshStandardMaterial({ map: blueSignTexture(labels), roughness: 0.9, color: 0xc8ccd6 });
  const geos: THREE.BufferGeometry[] = [];
  for (const s of signs) {
    P.place(ctx.chunkAt(s.x).batch, protrudingSign(), s.x, s.y, s.z, s.ry);
    const m = new THREE.Matrix4().makeRotationY(s.ry).setPosition(s.x, s.y, s.z);
    for (const side of [1, -1] as const) geos.push(signFace(labels.indexOf(s.label), rows, side).applyMatrix4(m));
  }
  const g = mergeAll(geos);
  if (g) { const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.name = 'signs-blue'; ctx.group.add(mesh); }
}

/** 잡지 전시 선반 (벽 부착, 표지가 보이게 비스듬히). 표지는 바랜 단색 */
function magazineShelf(b: Batch, x: number, y: number, z: number): void {
  const parts: P.Part[] = [{ key: 'props', g: at(paint(rbox(0.04, 0.9, 2.2, 0.01), 0x9a7a58), 0.02, 0.2, 0) }];
  const cols = [0xd8c8a8, 0x8aa4c8, 0xc87a6a, 0xa8c08a, 0xe8dcc8, 0x6a7a9a];
  for (let r = 0; r < 2; r++) {
    parts.push({ key: 'props', g: at(paint(rbox(0.16, 0.03, 2.1, 0.008), 0x8a6a4a), 0.1, r * 0.42 - 0.04, 0) });
    for (let i = 0; i < 5; i++) {
      const g = paint(box(0.012, 0.4, 0.32), cols[(i + r * 3) % cols.length]!);
      g.rotateZ(0.22); g.translate(0.12, r * 0.42 + 0.17, -0.84 + i * 0.42);
      parts.push({ key: 'props', g });
    }
  }
  P.place(b, parts, x, y, z, -Math.PI / 2);
}

