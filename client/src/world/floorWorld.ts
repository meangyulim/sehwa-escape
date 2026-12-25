// 한 층의 실행 중 상태: 청크 가시성·세부 단계·달빛 그림자 범위·방 조명 프리셋·실내등 점광을 카메라 위치로 갱신한다.
import * as THREE from 'three';
import { WORLD } from '@sehwa/shared/constants';
import { hallStairRise } from '@sehwa/shared/layout';
import type { ClueCard, FloorLayout, ObjState, Segment } from '@sehwa/shared/types';
import type { Art } from '../art';
import { LOOK2, LOOK_UNIFORMS, buildAoMap, type Rect2 } from '../art/look';
import { buildDecals } from './decals';
import { CEIL_CORR, NW, T, VIS } from './dims';
import { buildFloor, type FloorBuild, type FloorNeighbors } from './floor';
import { stairGroundRel, stairLinkRel } from './stairs';
import { buildObjects } from './objects';
import type { Interactable, PuzzleSpot, RoomInfo } from './types';
import { HOLD_NEXT_PRESET, HOLD_PRESET, isHoldRoom } from './hold';

/** 실내등 점광 세기(STYLE 1절: #FFE2C0 1.5 / 6.5m / 감쇠 1.2). 화장실 거울등은 늘 켜져 있다 */
const LAMP = { color: 0xffe2c0, intensity: 1.5, range: 6.5, decay: 1.2, near: 14 } as const;
/** 전등 스위치를 켠 방(T3-63, STYLE 1절): 차가운 형광등 흰빛. 그 방 안 = in, 복도·옆에서 = out(벽 너머 바닥 웅덩이).
 *  drop = 실내등 자리보다 낮춘 높이(m): 천장 바로 밑이면 천장만 하얗게 탄다. 감쇠를 낮게(0.6) 둬서 방 가운데만 둥글게 뜨지 않고 고르게 편다(T3-63 재작업).
 *  far = 켠 방 자리는 거리를 이만큼 줄여 친다(복도 약 23m 안이면 그 방 빛이 복도 바닥에 닿는다). in 은 교실 넓이(area m²)
 *  기준, 작은 방(화장실 36m²)은 넓이 비례로 줄인다(최소 0.45) */
const LIT = { color: 0xe4ecff, in: 3.4, out: 0.6, range: 14, decay: 0.6, drop: 0.3, far: 0.6, area: 69, onS: 0.15, offS: 0.1 } as const;
/** 교무실(대기 방) 실내등 색: 랜턴과 같은 계열(ART_SIGNATURE 1절) */
const LAMP_C = new THREE.Color(LAMP.color), LAMP_WARM = new THREE.Color(0xffcc88), LAMP_COOL = new THREE.Color(LIT.color);

/** 켜는 순간 형광등 깜빡임 한 번(0.15s): 켜짐 → 꺼짐 → 차오름. t = 켠 뒤 초 */
function litOnCurve(t: number): number {
  if (t < 0.035) return 0.85;
  if (t < 0.075) return 0.08;
  return Math.min(1, 0.55 + 0.45 * (t - 0.075) / (LIT.onS - 0.075));
}

export class FloorWorld {
  readonly group: THREE.Group;
  readonly walls: Segment[];
  readonly boxes: THREE.Box3[];
  private readonly build: FloorBuild;
  private readonly objects: ReturnType<typeof buildObjects>;
  private readonly decals: ReturnType<typeof buildDecals>;
  private curChunk = -1;
  private packX = -1e9;
  private roomType = '';
  private lampLevel = 0;
  private lampKey = '';
  private lampLit = false;
  /** 새 자리에서 켜지는 정도(0~1) */
  private lampFade = 1;
  /** 방별 전등 밝기(0~1, 깜빡임 포함)와 마지막으로 바뀐 뒤 시간 */
  private readonly litLv = new Map<string, { on: boolean; t: number; lv: number }>();
  /** 리그에 넣는 지금 방 전등 밝기(방을 옮길 때는 약 0.3s로 넘어간다) */
  private rigLit = 0;
  private rigRoom = '';
  private rigBlend = 0;
  /** 스위치는 있는데 켤 때 쓸 실내등 자리가 없는 방: 방 가운데 천장 아래에 하나 */
  private readonly litSpots: { roomId: string; pos: THREE.Vector3 }[] = [];
  visibleChunks = 0;
  /** 복도 양끝 안개색 차폐판: 보이는 청크 범위 바로 너머(숨긴 청크 쪽)를 안개색으로 닫는다 */
  private readonly caps: THREE.Mesh[];
  private readonly capMat = new THREE.MeshBasicMaterial({ color: 0x1a1b3a, fog: false, side: THREE.DoubleSide });

  /** opts.build = 미리 나눠 지은 결과(buildFloorSteps, T5-33). 없으면 여기서 한 번에 짓는다(느림). opts.stateOf = 사물의 지금 상태 */
  constructor(private readonly art: Art, readonly floor: FloorLayout, private readonly lamp: THREE.PointLight, nb: FloorNeighbors = { up: null, down: null },
    opts: { build?: FloorBuild; stateOf?: (id: string) => ObjState | undefined } = {}) {
    this.build = opts.build ?? buildFloor(art, floor, nb);
    this.objects = buildObjects(this.build.ctx, opts.stateOf);
    this.decals = buildDecals(this.build.ctx);
    this.group = this.build.group;
    this.group.add(this.decals.group);
    this.walls = this.build.walls;
    this.boxes = this.build.boxes;
    const capGeo = new THREE.PlaneGeometry(3.4, CEIL_CORR + 0.4);
    capGeo.rotateY(Math.PI / 2);
    this.caps = [0, 1].map(() => { const m = new THREE.Mesh(capGeo, this.capMat); m.frustumCulled = false; m.visible = false; m.renderOrder = -1; this.group.add(m); return m; });
    this.group.visible = false;
    const ctx = this.build.ctx;
    for (const o of floor.objects) {
      if (o.kind !== 'lightSwitch' || isHoldRoom(o.roomId)) continue;
      if (ctx.lampSpots.some((sp) => sp.roomId === o.roomId && !sp.always)) continue;
      const r = floor.rooms.find((q) => q.id === o.roomId);
      if (r) this.litSpots.push({ roomId: r.id, pos: new THREE.Vector3((r.rect.x0 + r.rect.x1) / 2, ctx.baseY(r.id) + 2.35, (r.rect.z0 + r.rect.z1) / 2) });
    }
  }

  /** 멈춰 있는 건물의 위치 행렬은 한 번만 계산한다(T5-76: 숨은 위·아래 층까지 1,400개를 매 프레임 다시 계산해 느린 기기에서 프레임 시간의 12~18%를 썼다).
   *  움직이는 것 = 복도 끝 차폐판과 userData.moves(은신처 문짝)뿐이고, 자리가 달라졌을 때만 다시 계산한다. 부모(월드 루트)에 붙인 뒤에 부른다 */
  freeze(): void {
    const movers: THREE.Object3D[] = [...this.caps];
    this.group.traverse((o) => { if (o.userData.moves) movers.push(o); });
    this.group.updateMatrixWorld(true);
    this.group.traverse((o) => { o.matrixAutoUpdate = false; });
    for (const m of movers) m.matrixAutoUpdate = true;
    const last = movers.map(() => NaN), all = THREE.Object3D.prototype.updateMatrixWorld, g = this.group;
    const seen = new THREE.Matrix4().copy(g.parent?.matrixWorld ?? new THREE.Matrix4());
    g.updateMatrixWorld = function (force?: boolean) {
      // 부모는 매 프레임 '바뀌었다'(force)고 알려 온다(matrixAutoUpdate) → 정말 달라졌을 때만 전부 다시
      if (force && g.parent && !g.parent.matrixWorld.equals(seen)) { seen.copy(g.parent.matrixWorld); all.call(g, true); return; }
      if (!g.visible) return;
      movers.forEach((m, i) => { const s = m.position.x + m.rotation.y * 1000; if (s !== last[i]) { last[i] = s; m.updateMatrixWorld(false); } });
    };
  }

  /** 전등 켬/끔 전환(T3-63): 방마다 0.15s(켤 때 깜빡임 한 번), 끌 때 0.1s. 형광등 판·복도 빛샘을 맞춘다 */
  private stepLit(dt: number, camX: number): void {
    const lit = this.objects.lit, ctx = this.build.ctx, high = this.art.tier === 'high';
    for (const id of lit) if (!this.litLv.has(id)) this.litLv.set(id, { on: false, t: 0, lv: 0 });
    for (const [id, e] of this.litLv) {
      const on = lit.has(id);
      if (on !== e.on) { e.on = on; e.t = 0; }
      const prev = e.lv;
      e.t += dt;
      e.lv = on ? litOnCurve(e.t) : Math.max(0, Math.min(prev, 1 - e.t / LIT.offS));
      const glow = ctx.lightMeshes.get(id);
      if (glow) glow.visible = e.lv > 0.5;
      this.decals.setLit(id, e.lv, high, camX);
      if (!on && e.lv <= 0) { this.litLv.delete(id); if (glow) glow.visible = false; this.decals.setLit(id, 0, high, camX); }
    }
  }
  private readonly lowCache = new Map<THREE.Vector3, THREE.Vector3>();
  private lowered(p: THREE.Vector3): THREE.Vector3 {
    let q = this.lowCache.get(p);
    if (!q) { q = p.clone(); q.y -= LIT.drop; this.lowCache.set(p, q); }
    return q;
  }
  private readonly scaleCache = new Map<string, number>();
  /** 켠 방 실내등 세기 배율: 교실 넓이 기준, 작은 방은 줄인다 */
  private roomScale(id: string): number {
    let k = this.scaleCache.get(id);
    if (k === undefined) {
      const r = this.floor.rooms.find((q) => q.id === id);
      k = r ? Math.min(1, Math.max(0.45, ((r.rect.x1 - r.rect.x0) * (r.rect.z1 - r.rect.z0)) / LIT.area)) : 1;
      this.scaleCache.set(id, k);
    }
    return k;
  }
  private litOf(id: string): number { return this.litLv.get(id)?.lv ?? 0; }

  get floorY(): number { return this.floor.y; }
  get chunkCount(): number { return this.build.ctx.chunks.length; }
  interactables(): Interactable[] { return this.objects.list; }
  setObjectState(id: string, s: ObjState): void { this.objects.setState(id, s); }
  puzzleSpot(key: string): PuzzleSpot | undefined { return this.build.ctx.puzzleSpots.get(key); }
  roomWindows(roomId: string): { x0: number; x1: number; y0: number; y1: number; z: number }[] {
    return this.build.ctx.moonWindows.filter((w) => w.room.id === roomId).map((w) => ({ x0: w.wx0, x1: w.wx1, y0: w.wy0, y1: w.wy1, z: w.wz }));
  }
  setMoonPatches(on: boolean): void { this.decals.setMoonPatches(on); }
  /** 이 방의 사물함 자물쇠와 단서 빛을 숨기거나 다시 보인다(방이 이 층에 없으면 false) */
  setLockerSolved(roomId: string, solved: boolean): boolean {
    const p = this.build.ctx.padlocks.get(roomId);
    if (!p) return false;
    p.mesh.visible = !solved; p.lamp.hidden = solved;
    return true;
  }
  /** 푼 퍼즐의 단서 빛(LampSpot.puzzle)을 끈다. 풀리지 않은 것은 다시 켠다(T5-46) */
  setPuzzlesSolved(ids: readonly string[]): void {
    for (const s of this.build.ctx.lampSpots) if (s.puzzle) { s.hidden = ids.includes(s.puzzle); if (s.glow) s.glow.visible = !s.hidden; }
    this.build.ctx.stage?.open(ids.includes('p-4f-hall'));
  }
  setStage(lights: readonly string[]): void { this.build.ctx.stage?.lights(lights); }
  setHallSeat(on: boolean): void { this.build.ctx.stage?.seat(on); }
  setClueCard(id: string, card: ClueCard | null): void { this.build.ctx.clueBoards.get(id)?.set(card); }

  roomAt(x: number, z: number): RoomInfo {
    for (const s of this.floor.stairs) if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1) return { id: 'stair', name: '계단', type: 'stair' };
    for (const r of this.floor.rooms) if (x >= r.rect.x0 && x <= r.rect.x1 && z >= r.rect.z0 && z <= r.rect.z1) return { id: r.id, name: r.name, type: r.type };
    return { id: 'corridor', name: '복도', type: 'corridor' };
  }

  /** 그 자리 바닥 높이(월드 절대). 계단·층참에서 두 면이 겹치는 곳은 발 높이 nearY 에 가까운 면 */
  groundAt(x: number, z: number, nearY?: number): number {
    for (const r of this.build.ctx.mezzRooms) if (x >= r.rect.x0 && x <= r.rect.x1 && z >= r.rect.z0 && z <= r.rect.z1) return this.floor.y + (r.dy ?? 0) + hallStairRise(r, x, z);
    for (const s of this.build.ctx.stairs) {
      if (x < s.x0 || x > s.x1 || z > s.z1 || z < s.z0) continue;
      return this.floor.y + stairGroundRel(s, x, z, nearY === undefined ? NaN : nearY - this.floor.y);
    }
    return this.floor.y;
  }

  /** 계단실 안에서 층을 바꿔야 하면 'up'(위 층 월드) / 'down'(아래 층 월드). y = 발 높이(월드 절대) */
  stairLink(x: number, z: number, y: number): 'up' | 'down' | null {
    for (const s of this.build.ctx.stairs) {
      if (x < s.x0 || x > s.x1 || z > s.z1 || z < s.z0) continue;
      return stairLinkRel(s, x, z, y - this.floor.y);
    }
    return null;
  }

  /** 층을 버린다(T5-33, 최대 3층만 남긴다): 이 층만 쓰는 형상·재질·텍스처의 GPU 메모리를 푼다. keep = 장면의 다른 곳이 쓰는 것(건드리지 않음) */
  dispose(keep: Set<object>): void {
    this.group.removeFromParent();
    const done = new Set<object>();
    const free = (r: { dispose(): void }) => { if (keep.has(r) || done.has(r)) return; done.add(r); r.dispose(); };
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
      if (m.geometry) free(m.geometry);
      if (!m.material) return;
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        for (const t of textures(mat)) free(t);
        free(mat);
      }
    });
  }

  /** 층이 보일 때/숨길 때 */
  setActive(on: boolean): void {
    this.group.visible = on;
    if (on) { this.curChunk = -1; this.roomType = ''; this.packX = -1e9; if (LOOK2) this.lookFloor(); }
  }

  // ---- 그래픽 2차(T5-77): 공간 음영 지도 · 바닥에 비칠 창과 유도등 ----
  private ao: ReturnType<typeof buildAoMap> | null = null;
  private lookAt = 0;
  /** 이 층의 벽·가구 지도를 셰이더에 건다 */
  private lookFloor(): void {
    if (!this.ao) {
      const walls: Rect2[] = this.floor.walls.map((w) => ({ x0: Math.min(w.a.x, w.b.x) - T / 2, x1: Math.max(w.a.x, w.b.x) + T / 2, z0: Math.min(w.a.z, w.b.z) - T / 2, z1: Math.max(w.a.z, w.b.z) + T / 2, k: 1 }));
      const FY = this.floor.y, things: Rect2[] = [];
      for (const b of this.boxes) { const lo = b.min.y - FY, hi = b.max.y - FY; if (lo < 0.35 && hi > 0.2 && b.max.x - b.min.x < 12) things.push({ x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z, k: Math.min(1, 0.55 + hi * 0.3) }); }
      const xs = this.floor.rooms.flatMap((r) => [r.rect.x0, r.rect.x1]), zs = this.floor.rooms.flatMap((r) => [r.rect.z0, r.rect.z1]);
      this.ao = buildAoMap(walls, things, { x0: Math.min(...xs) - 1, x1: Math.max(...xs) + 1, z0: Math.min(...zs, -2) - 1, z1: Math.max(...zs) + 1 });
    }
    LOOK_UNIFORMS.uAoMap.value = this.ao.map; LOOK_UNIFORMS.uAoRect.value.copy(this.ao.rect);
  }
  /** 바닥에 비칠 창 여섯과 유도등 둘: 지금 방의 남쪽 창, 복도면 가까운 북쪽 창 */
  private lookNear(cam: THREE.Vector3, roomId: string): void {
    const c = this.build.ctx, FY = this.floor.y, own = c.moonWindows.filter((w) => w.room.id === roomId);
    const wins = own.length ? own.map((w) => [w.wx0, w.wx1, w.wy0, w.wy1] as const) : roomId === 'corridor' ? c.northWin.map(([a, b]) => [a, b, FY + NW.y0, FY + NW.y1] as const) : [];
    const near = [...wins].sort((a, b) => Math.abs((a[0] + a[1]) / 2 - cam.x) - Math.abs((b[0] + b[1]) / 2 - cam.x)).slice(0, 6);
    LOOK_UNIFORMS.uWinZ.value = own.length ? own[0]!.wz : -WORLD.CORRIDOR_HALF;
    LOOK_UNIFORMS.uWin.value.forEach((v, i) => { const w = near[i]; if (w) v.set(w[0], w[1], w[2], w[3]); else v.set(1, 0, 0, 0); });
    const signs = roomId === 'corridor' ? [...c.exitGlows].sort((a, b) => a.distanceToSquared(cam) - b.distanceToSquared(cam)) : [];
    LOOK_UNIFORMS.uSign.value.forEach((v, i) => { const s = signs[i]; if (s) v.set(s.x, s.y, s.z, 1); else v.set(0, 0, 0, 0); });
  }

  update(dt: number, time: number, cam: THREE.Vector3): void {
    const { art } = this;
    const chunks = this.build.ctx.chunks;
    const high = art.tier === 'high';
    // 안개가 멀리까지 가는 낮 프리셋에서는 껍데기 청크 컷 경계가 하늘색 사각형으로 보이므로 안개 끝에 가깝게 늘린다(T3-37)
    const R = Math.max(high ? VIS.shellHigh : VIS.shellLow, art.rig.fog.far > 40 ? Math.min(72, art.rig.fog.far * 0.9) : 0), RI = high ? VIS.innerHigh : VIS.innerLow;

    // 카메라가 있는 청크(경계에서 1.5m 이상 벗어나야 바뀐다)
    let ci = this.curChunk;
    const c0 = chunks[ci];
    if (!c0 || cam.x < c0.x0 - 1.5 || cam.x > c0.x1 + 1.5) {
      ci = chunks.findIndex((c) => cam.x < c.x1);
      if (ci < 0) ci = chunks.length - 1;
    }
    if (ci !== this.curChunk) {
      this.curChunk = ci;
      const a = chunks[ci]!, b = a;
      // 달빛 그림자는 지금 청크(약 9m)만. 바닥 빛 데칼은 나머지 교실이 대신한다
      art.rig.setShadowArea(new THREE.Box3(
        new THREE.Vector3(a.x0 - 0.4, this.floor.y - 0.3, -2.2),
        new THREE.Vector3(b.x1 + 0.4, this.floor.y + 3.0, WORLD.CORRIDOR_HALF + WORLD.SOUTH_DEPTH + 0.6)));
      this.decals.setShadowRange(a.x0, b.x1);
    }
    if (Math.abs(cam.x - this.packX) > 2) { this.packX = cam.x; this.objects.pack(cam.x, R + 2); }

    // 청크 가시성: 먼 청크는 숨기고, 책상·의자는 가까우면 상세, 그다음은 저폴리
    let vis = 0;
    for (const c of chunks) {
      const d = Math.max(0, c.ext[0] - cam.x, cam.x - c.ext[1]);
      const on = d < R;
      c.group.visible = on;
      if (!on) continue;
      vis++;
      const inner = d < RI;
      c.innerGroup.visible = inner;
      if (inner) { const near = d < VIS.hiDetail; c.hi.visible = near; c.lo.visible = !near; }
    }
    this.visibleChunks = vis;
    this.build.ctx.stage?.update(dt);
    // 반층 방 안쪽: 계단실 뒤쪽·방 안에 있을 때만
    let inMezz = false;
    for (const m of this.build.mezz) {
      const r = m.room.rect;
      m.group.visible = cam.x > r.x0 - 3 && cam.x < r.x1 + 3 && cam.z < -3.5 && cam.z > r.z0 - 3;
      if (cam.x > r.x0 && cam.x < r.x1 && cam.z > r.z0 && cam.z < r.z1 - 0.6) inMezz = true;
    }
    // 반층 방 안에서는 본관 방 안쪽(가구)이 벽에 다 가려진다: 그리지 않는다(T3-1d, 강당 무대에서 40만 삼각형 → 한도 안)
    if (inMezz) for (const c of chunks) c.innerGroup.visible = false;
    // 대기 방(교무실) 안: 양옆 방은 벽에 가려진다. 그 방 청크만 안쪽을 그린다(대기석 8명이 앉아도 드로콜·삼각형 한도 안, T3-5)
    const hold = this.floor.rooms.find((r) => isHoldRoom(r.id));
    if (hold && cam.x > hold.rect.x0 && cam.x < hold.rect.x1 && cam.z > hold.rect.z0 + 0.3 && cam.z < hold.rect.z1) {
      const hi0 = chunks.findIndex((c) => c.room === hold);
      // 유리 칸막이로 이어진 방(교감실, T3-42)은 유리 너머로 보이므로 안쪽도 그린다
      const seeThrough = new Set(this.floor.rooms.flatMap((r) => (r.id === hold.id && r.partition ? [r.partition.to] : r.partition?.to === hold.id ? [r.id] : [])));
      chunks.forEach((c, i) => {
        if (c.room !== hold && !(c.room && seeThrough.has(c.room.id))) c.innerGroup.visible = false;
        // 유리 너머 방의 동쪽 벽은 그 다음 청크(휴게실)의 껍데기에 속하므로, 보이는 방의 이웃 한 칸까지 껍데기를 그린다
        const nearSee = chunks.some((q, j) => !!q.room && seeThrough.has(q.room.id) && Math.abs(i - j) <= 1);
        if (Math.abs(i - hi0) > 1 && !nearSee) c.group.visible = false;   // 이웃 한 칸까지만. 복도 끝은 차폐판(안개색)이 닫는다
      });
    }
    let lo = -1, hi = -1;
    chunks.forEach((c, i) => { if (c.group.visible) { if (lo < 0) lo = i; hi = i; } });
    this.capMat.color.copy(art.rig.fog.color);
    const capAt = (m: THREE.Mesh, show: boolean, x: number) => { m.visible = show; if (show) m.position.set(x, this.floor.y + (CEIL_CORR + 0.4) / 2 - 0.1, 0); };
    capAt(this.caps[0]!, lo > 0, chunks[Math.max(lo, 0)]!.x0 - 0.02);
    capAt(this.caps[1]!, hi >= 0 && hi < chunks.length - 1, chunks[Math.max(hi, 0)]!.x1 + 0.02);

    // 방 조명 프리셋(방이 바뀔 때만)
    const here = this.roomAt(cam.x, cam.z);
    if (LOOK2 && time - this.lookAt > 0.15) { this.lookAt = time; this.lookNear(cam, here.id); }
    // 대기 방(중앙교무실)은 방 종류(office)가 아니라 전용 프리셋: 건물에서 가장 밝고 따뜻한 방(T3-5)
    //   유리 칸막이로 이어진 방(교감실, T3-43)은 그 빛이 유리 너머로 드는 holdNext
    const holdNext = !!hold && (hold.partition?.to === here.id || this.floor.rooms.some((r) => r.id === here.id && r.partition?.to === hold.id));
    const type = here.type === 'stair' ? 'corridor' : isHoldRoom(here.id) ? HOLD_PRESET : holdNext ? HOLD_NEXT_PRESET : here.type;
    if (type !== this.roomType) { this.roomType = type; art.applyRoomPreset(type); }

    // 전등(T3-63): 방별 밝기 → 형광등 판·복도 빛샘, 지금 방 밝기 → 리그 덧칠(lit 프리셋)
    this.stepLit(dt, cam.x);
    const hereLit = isHoldRoom(here.id) ? 0 : this.litOf(here.id);
    if (here.id !== this.rigRoom) { this.rigRoom = here.id; this.rigBlend = 0.32; }
    if (this.rigBlend > 0) { this.rigBlend = Math.max(0, this.rigBlend - dt); this.rigLit += (hereLit - this.rigLit) * (1 - Math.exp(-dt * 9)); if (Math.abs(hereLit - this.rigLit) < 0.02) this.rigBlend = 0; }
    else this.rigLit = hereLit;
    art.rig.litK = this.rigLit;

    // 실내등 점광: 가까운 곳 중 켜진 방(스위치 on)이나 화장실 거울등 하나. 개수를 고정해 셰이더가 다시 컴파일되지 않게 세기만 바꾼다
    //   교무실(대기 방) 자리는 세기·거리가 크고(k·range) 밤에만 켜진다(warm × warmK). 복도 쪽 자리는 문틈·창으로 복도에 빛을 흘린다
    //   켠 방(T3-63): 지금 서 있는 켠 방이 늘 먼저, 차가운 흰빛 LIT(방 안 in / 밖 out), 세기에 깜빡임(litLv)을 곱한다
    let best: { key: string; pos: THREE.Vector3; int: number; range: number; decay: number; col: THREE.Color } | null = null, bestD: number = LAMP.near;
    const warmK = art.rig.current.warmK;
    const consider = (key: string, pos: THREE.Vector3, d: number, int: number, range: number, decay: number, col: THREE.Color) => {
      const dd = key === this.lampKey ? d * 0.85 : d;     // 지금 자리를 조금 더 붙든다: 두 등 한가운데에 서면 번갈아 깜빡인다
      if (dd < bestD) { bestD = dd; best = { key, pos, int, range, decay, col }; }
    };
    const spots = [...this.build.ctx.lampSpots, ...this.litSpots.map((q) => ({ ...q, always: false as const, k: undefined, kOut: undefined, range: undefined, warm: false, hidden: false }))];
    spots.forEach((s, i) => {
      if (s.hidden) return;
      const lv = this.litOf(s.roomId);
      const inRoom = here.id === s.roomId;
      const litInt = (inRoom ? LIT.in * this.roomScale(s.roomId) : LIT.out) * lv;
      if (!s.always) {
        if (lv <= 0 || s.warm) return;
        const d = inRoom ? 0 : Math.hypot(s.pos.x - cam.x, s.pos.z - cam.z) * LIT.far;
        consider(`l${i}`, this.lowered(s.pos), d, litInt, LIT.range, LIT.decay, LAMP_COOL);
        return;
      }
      if (s.warm && warmK < 0.02) return;
      const d = Math.hypot(s.pos.x - cam.x, s.pos.z - cam.z) / (s.warm ? 1.6 : 1) * (s.puzzle ? 0.4 : 1);   // T5-46: 단서 빛이 먼저 뽑힌다   // 교무실 빛이 근처 화장실 거울등보다 먼저
      const k = inRoom ? s.k ?? 1 : s.kOut ?? s.k ?? 1;
      // 늘 켜진 자리(화장실 거울등)의 방도 스위치를 켜면 형광등 흰빛으로 바뀐다
      if (!s.warm && lv > 0) consider(`a${i}`, lv > 0.5 ? this.lowered(s.pos) : s.pos, inRoom ? 0 : d * LIT.far, LAMP.intensity * k * (1 - lv) + litInt, LAMP.range + (LIT.range - LAMP.range) * lv, LIT.decay, LAMP_COOL);
      else consider(`a${i}`, s.pos, d, LAMP.intensity * k * (s.warm ? warmK : 1), s.range ?? LAMP.range, LAMP.decay, s.warm ? LAMP_WARM : LAMP_C);
    });
    const b = best as { key: string; pos: THREE.Vector3; int: number; range: number; decay: number; col: THREE.Color } | null;
    // 등은 온 건물이 하나를 나눠 쓴다. 다른 층이 쓰다 왔으면 처음부터
    if (this.lamp.userData.by !== this) { this.lamp.userData.by = this; this.lampLevel = 0; this.lampKey = ''; }
    // 켠 방 불빛이 꺼져 다른 자리로 넘어갈 때는 남은 빛이 방에 번지지 않게 바로 끈다
    if (this.lampLit && (!b || b.key !== this.lampKey)) this.lampLevel = 0;
    // 자리를 옮길 때는 그 자리에서 끄고 → 옮기고 → 켠다. 켜진 채로 옮기면 빛 웅덩이가 복도를 휙 쓸고 지나간다(12/23 선생님 제보: 5층에만 여섯 곳, 길게는 74m)
    if (b && b.key !== this.lampKey) {
      if (b.col === LAMP_COOL && b.int > LIT.out) this.lampLevel = 0;      // 지금 방의 전등을 막 켰다: 기다리지 않는다
      else if (this.lampLevel >= 0.03) this.lampLevel = Math.max(0, this.lampLevel - Math.max(this.lampLevel, 0.4) * dt * 7);
      if (this.lampLevel < 0.03) { this.lampKey = b.key; this.lampLevel = 0; this.lampFade = b.col === LAMP_COOL ? 1 : 0; }      // 켠 방은 켜지는 곡선(litLv)이 따로 있어 바로 따른다
    }
    if (b && b.key === this.lampKey) {      // 같은 자리에서 켜고 끌 때는 litLv 가 이미 0.15s 곡선이라 바로 따른다
      this.lampFade = Math.min(1, this.lampFade + dt * 2.6);
      this.lamp.distance = b.range; this.lamp.decay = b.decay; this.lamp.color.copy(b.col); this.lamp.position.copy(b.pos);
      this.lampLevel = b.int * this.lampFade * this.lampFade * (3 - 2 * this.lampFade); this.lampLit = b.col === LAMP_COOL;
    } else if (!b) { this.lampLevel = this.lampLevel < 0.01 ? 0 : this.lampLevel * Math.exp(-dt * 6); this.lampLit = false; if (!this.lampLevel) this.lampKey = ''; }
    this.lamp.intensity = this.lampLevel;

    this.objects.update(dt);
    this.decals.update(time, high);
  }
}

/** 재질이 쓰는 텍스처(map 등 속성 + ShaderMaterial uniforms) */
export function textures(mat: THREE.Material): THREE.Texture[] {
  const out: THREE.Texture[] = [];
  for (const v of Object.values(mat)) if ((v as THREE.Texture)?.isTexture) out.push(v as THREE.Texture);
  const u = (mat as THREE.ShaderMaterial).uniforms;
  if (u) for (const k in u) { const v = u[k]?.value as THREE.Texture | undefined; if (v?.isTexture) out.push(v); }
  return out;
}

export { LAMP };
