// 1인칭 플레이어. 이동·충돌·스태미나·웅크리기·점프·사물 조작·은신. 판정은 서버 몫이라 여기서는 연출과 요청만 한다(1단계는 LocalObjects 가 서버 역할).
import type * as THREE from 'three';
import { PLAYER } from '@sehwa/shared/constants';
import { getFloor, segmentsBlock } from '@sehwa/shared/layout';
import { nextState, OBJ, sightWalls, type NoiseKind } from '@sehwa/shared/interactables';
import type { FloorId, InteractableDef, Layout, ObjAction, Segment, Vec2, FloorLayout } from '@sehwa/shared/types';
import { BoxGrid, boxOverlaps, deskSegments, escapeOverlap, moveCircle, type BoxLike } from './physics';
import type { InputState } from './input';
import type { ObjectSync, RequestResult } from './objects';
import { FEEL } from './tuning';
import { HideView, hideProfile } from './hideView';

export interface PlayerHooks {
  /** 소리가 났다(착지·달리기 발소리 등). 사물 소리는 ObjectSync 쪽이 낸다 */
  onNoise?(n: { f: FloorId; x: number; z: number; kind: NoiseKind }): void;
  /** 착지(C2S land 로 보낼 것) */
  onLand?(): void;
  /** 은신 시작/종료(C2S hide 로 보낼 것). spot=null 이면 나옴 */
  onHide?(spot: string | null): void;
  /** 사물 요청 결과 (cooldown·notAllowed 등 안내용) */
  onResult?(def: InteractableDef, action: ObjAction, r: RequestResult): void;
  onLoot?(kind: 'chalk' | 'stamina'): void;
  /** 조사를 눌렀다(T4-2-1): true 를 돌려주면 퍼즐 종이가 이 입력을 가져간 것이라 사물 조작은 하지 않는다. p = 지금 가리키는 사물(없으면 null) */
  beforeInteract?(p: Prompt | null): boolean;
  /** 점프로 바닥을 찼다(소리용) */
  onJump?(): void;
  /** 잠긴 문을 열어 보려 했다(소리용) */
  onLocked?(def: InteractableDef): void;
  /** 계단실에서 층이 바뀌었다(world.setFloor·art.setFloorY 로 화면을 바꾸고, pose 의 f 는 getPose 가 알아서 바뀐다) */
  onFloorChange?(id: FloorId): void;
}

/** world 의 groundAt·stairLink·colliders·walls 만 쓴다(CONTRACTS World 줄). 안 주면 평평한 층 바닥, 가구 충돌 없음 */
export interface Terrain {
  groundAt(x: number, z: number, nearY?: number): number;
  stairLink(x: number, z: number, y: number): FloorId | null;
  /** 지금 층의 가구 충돌 상자(T3-49). 층이 바뀌면 다른 배열을 돌려준다 */
  colliders?(): readonly BoxLike[];
  /** 층 벽 + 월드가 더한 벽(화장실 칸막이·가림벽). 층 벽은 sightWalls 로 이미 막으므로 더한 벽만 골라 쓴다 */
  walls?(): readonly Segment[];
}

/** 지금 '조사' 버튼이 하는 일. key 는 lines.json ui.act 의 키 */
export interface Prompt { id: string; key: string; def: InteractableDef; action: ObjAction | 'hide' | 'unhide' | null }

export class PlayerController {
  pos: Vec2;
  yaw = 0; pitch = 0;
  floor: FloorLayout;
  stamina = 1;                 // 0..1
  /** 체력 다 쓰는 데·다 차는 데 걸리는 초. 판의 난이도 값(T3-28, DIFFICULTY[welcome.difficulty])으로 바꾼다. 기본 보통 */
  staminaS: number = PLAYER.STAMINA_S;
  staminaRegenS: number = PLAYER.STAMINA_REGEN_S;
  crouching = false;
  running = false;
  hiddenIn: string | null = null;
  /** 들고 있는 분필(서버의 loot 가 정한다 — night.ts 가 쓴다). 들고 있으면 다른 분필은 조사 대상이 아니다(GDD 4-1 손에 든 것) */
  hasChalk = false;
  private lastLockedAt = -9;
  prompt: Prompt | null = null;
  /** 숨기 연출(T3-54): 가구 안으로 들어가는 카메라·가리개. 화면 쪽에서 hideView.attach() */
  readonly hideView = new HideView();

  private terrain: Terrain | null = null;
  private footY: number;                        // 발 높이(월드 절대). 계단·반층에서 층 y 와 다르다
  private y = 0; private vy = 0;                // 점프 높이(바닥 기준)
  private eye: number = PLAYER.EYE;
  private exhausted = false;
  private lastJumpAt = -10; private clock = 0;
  /** T3-70: 은신처가 열리는 1.5초 — 나오기·시선 조작이 잠긴다(밖에서 눈치챌 틈도 없다) */
  hideLocked = false;
  private busyUntil = 0;                        // 먹는 동안 무방비
  private runNoiseAt = 0;
  private enterPos: Vec2 | null = null;
  private colliders: Segment[] = [];
  /** 벽·닫힌 문(시선을 막는 선분). 벽 너머 사물은 꼬리표도 조작도 없다(T5-11) */
  private sight: Segment[] = [];
  private floorSight: Segment[] = [];   // 층 벽만(화장실 칸 안 은신처는 칸막이에 가리지 않는다)
  private seenVersion = -1;
  private desks: Segment[] = [];
  // 가구 충돌(T3-49): 월드가 준 상자 배열(바뀌면 격자를 다시 만든다), 월드가 더한 벽, 시작할 때 몸이 이미 들어가 있던 상자(나올 때까지 안 막는다)
  private boxSrc: readonly BoxLike[] | null = null;
  private grid: BoxGrid | null = null;
  private extraWalls: Segment[] = [];
  private readonly inside = new Set<number>();
  private readonly objs: InteractableDef[] = [];

  constructor(
    private readonly layout: Layout,
    private readonly camera: THREE.PerspectiveCamera,
    private readonly input: InputState,
    private readonly sync: ObjectSync & { version?: number },
    spawn: { floor: FloorId; pos: Vec2; yaw?: number },
    private readonly hooks: PlayerHooks = {},
  ) {
    this.floor = getFloor(layout, spawn.floor);
    this.footY = this.floor.y;
    this.pos = { ...spawn.pos };
    this.yaw = spawn.yaw ?? 0;
    this.loadFloor();
  }

  /** 카메라(눈) 월드 y — 시험·HUD 용 */
  camY(): number { return this.footY + this.eye + this.y; }
  get floorId(): FloorId { return this.floor.id; }
  get airborne(): boolean { return this.y > 0 || this.vy > 0; }
  get busy(): boolean { return this.clock < this.busyUntil; }

  /** C2S pose 에 그대로 쓴다 */
  getPose(): { f: FloorId; x: number; z: number; yaw: number; run: 0 | 1; crouch: 0 | 1 } {
    return { f: this.floor.id, x: this.pos.x, z: this.pos.z, yaw: this.yaw, run: this.running ? 1 : 0, crouch: this.crouching || this.hiddenIn ? 1 : 0 };
  }

  setTerrain(t: Terrain | null): void { this.terrain = t; }

  setFloor(id: FloorId, pos?: Vec2): void {
    this.floor = getFloor(this.layout, id);
    if (pos) { this.pos = { ...pos }; this.footY = this.floor.y; }
    this.loadFloor();
    if (pos) this.markInside();
  }

  /** 서버가 은신을 풀었을 때(틴트 봐주기 T5-34): 서버에 알리지 않고 은신처 밖 원래 자리로 나온다 */
  stepOut(): void {
    if (!this.hiddenIn) return;
    this.leaveHide(false);
    this.hideLocked = false;
    this.hideView.reset();      // 틈 시야를 천천히 열지 않고 teleport 처럼 바로 걷는 시야로
  }
  /** 서버가 제자리에 묶는 동안(봐주기 T5-34): 입력·이동은 건너뛰고 카메라만 갱신 */
  frozen = false;

  /** 서버가 위치를 옮길 때(잡힘 등). 은신·웅크림 해제 */
  teleport(floor: FloorId, pos: Vec2): void {
    if (this.hiddenIn) this.leaveHide(false);
    this.hideView.reset();
    this.crouching = false; this.y = 0; this.vy = 0;
    this.setFloor(floor, pos);
    this.footY = this.terrain ? this.terrain.groundAt(pos.x, pos.z, this.floor.y) : this.floor.y;
    this.markInside();
  }

  private loadFloor(): void {
    this.desks = deskSegments(this.floor);
    this.objs.length = 0; this.objs.push(...this.floor.objects);
    this.seenVersion = -1;
    this.prompt = null;
  }

  /** 월드의 가구 상자 배열이 바뀌었으면(처음·층 이동·계단) 격자와 더한 벽을 다시 만든다 */
  private syncBoxes(): void {
    const src = this.terrain?.colliders?.() ?? null;
    if (src === this.boxSrc) return;
    this.boxSrc = src;
    this.grid = src ? new BoxGrid(src) : null;
    const own = new Set(this.floor.walls);
    this.extraWalls = (this.terrain?.walls?.() ?? []).filter((w) => !own.has(w));
    this.seenVersion = -1;
    this.markInside();
  }

  /** 몸 높이와 겹치는 근처 상자 번호. 지금 몸이 들어가 있는 상자(대기석·시작 의자·쉬는 자리 등)는 뺀다 */
  private nearBoxes(p: Vec2, reach: number): number[] {
    if (!this.grid) return [];
    return this.grid.near(p.x, p.z, reach, this.footY + FEEL.BODY_STEP, this.footY + FEEL.BODY_TOP).filter((i) => !this.inside.has(i));
  }
  private boxSegments(p: Vec2, reach: number): Segment[] {
    const out: Segment[] = [];
    for (const i of this.nearBoxes(p, reach)) out.push(...this.grid!.segments(i));
    return out;
  }

  /** 서버가 놓은 자리(잡혀 앉는 대기석·시작 의자·쉬는 자리 등)가 상자 안이면 밀어내지 않고, 그 상자는 몸이 빠져나갈 때까지 막지 않는다 */
  private markInside(): void {
    this.inside.clear();
    if (!this.grid) return;
    for (const i of this.grid.near(this.pos.x, this.pos.z, PLAYER.RADIUS, this.footY + FEEL.BODY_STEP, this.footY + FEEL.BODY_TOP)) {
      if (boxOverlaps(this.pos, PLAYER.RADIUS, this.grid.boxes[i]!)) this.inside.add(i);
    }
  }
  private releaseInside(): void {
    for (const i of this.inside) if (!boxOverlaps(this.pos, PLAYER.RADIUS, this.grid!.boxes[i]!)) this.inside.delete(i);
  }

  private rebuildColliders(): void {
    this.floorSight = sightWalls(this.floor, (id) => this.sync.stateOf(id));
    this.sight = [...this.floorSight, ...this.extraWalls];
    this.colliders = [...this.sight, ...this.desks];
    this.seenVersion = this.sync.version ?? 0;
    // 안전장치(T3-21d): 시작·순간이동·문 닫힘 뒤 충돌체와 겹쳐 있으면 가장 가까운 빈 자리로 (겹친 채로는 사방이 막힌다)
    if (!this.hiddenIn) {
      const before = this.pos;
      this.pos = escapeOverlap(this.pos, PLAYER.RADIUS, this.colliders);
      if (this.pos !== before) this.markInside();
    }
  }

  update(dtRaw: number): void {
    const dt = Math.min(dtRaw, FEEL.DT_MAX);
    this.clock += dt;
    if (this.frozen) {
      this.input.consumeLook(); this.input.takeEdges(); this.running = false;
      this.integrateJump(dt); this.followGround(dt); this.applyCamera(dt);
      return;
    }
    const look = this.input.consumeLook();
    if (!(this.hiddenIn && this.hideLocked)) {
      this.yaw += look.yaw;
      this.pitch = Math.max(-FEEL.PITCH_MAX, Math.min(FEEL.PITCH_MAX, this.pitch + look.pitch));
    }
    if (this.hiddenIn) { const c = this.hideView.clampLook(this.yaw, this.pitch); this.yaw = c.yaw; this.pitch = c.pitch; }
    const edges = this.input.takeEdges();
    this.syncBoxes();
    if ((this.sync.version ?? 0) !== this.seenVersion) this.rebuildColliders();

    if (this.hiddenIn) {
      this.running = false;
      this.refreshPrompt();
      if (edges.interact && !this.hideLocked) this.leaveHide(true);
    } else {
      if (this.busy) { this.running = false; }
      else {
        if (edges.crouch && !this.airborne) this.crouching = !this.crouching;
        this.tryJump(edges.jump);
        this.move(dt);
      }
      this.refreshPrompt();
      if (edges.interact && !this.busy) this.interact();
      this.bumpChairs();
    }
    this.integrateJump(dt);
    this.followGround(dt);
    this.applyCamera(dt);
  }

  /** 계단·반층 방 높이를 따라가고, 계단실에서 층이 바뀌면 알린다 */
  private followGround(dt: number): void {
    const t = this.terrain;
    if (!t) { this.footY = this.floor.y; return; }
    const g = t.groundAt(this.pos.x, this.pos.z, this.footY);
    const k = Math.min(1, FEEL.GROUND_LERP * dt);
    this.footY = Math.abs(g - this.footY) > 1 ? g : this.footY + (g - this.footY) * k;
    const link = t.stairLink(this.pos.x, this.pos.z, this.footY);
    if (link && link !== this.floor.id) { this.setFloor(link); this.hooks.onFloorChange?.(link); }
  }

  // ───────── 이동 ─────────
  private move(dt: number): void {
    const mx = this.input.moveX, my = this.input.moveY;
    const mag = Math.min(1, Math.hypot(mx, my));
    const moving = mag > 0.01;
    // 달리기: 웅크림·소진 중에는 불가. 바닥나면 STAMINA_RESUME 까지 차야 다시 달린다
    if (this.exhausted && this.stamina >= FEEL.STAMINA_RESUME) this.exhausted = false;
    this.running = moving && this.input.wantsRun && !this.crouching && !this.exhausted && this.stamina > 0;
    if (this.running) {
      this.stamina = Math.max(0, this.stamina - dt / this.staminaS);
      if (this.stamina === 0) { this.exhausted = true; this.running = false; this.input.runLatched = false; }
    } else {
      this.stamina = Math.min(1, this.stamina + dt / this.staminaRegenS);
    }
    if (this.running && this.clock >= this.runNoiseAt) {
      this.runNoiseAt = this.clock + FEEL.RUN_NOISE_S;
      this.hooks.onNoise?.({ f: this.floor.id, x: this.pos.x, z: this.pos.z, kind: 'run' });
    }
    if (!moving) return;
    const speed = this.crouching ? PLAYER.CROUCH : this.running ? PLAYER.RUN : PLAYER.WALK;
    // 시점 yaw 기준: 앞 = (-sin, -cos), 오른쪽 = (cos, -sin)
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    const dx = (fx * my + rx * mx) / Math.max(1, Math.hypot(mx, my)) * speed * dt;
    const dz = (fz * my + rz * mx) / Math.max(1, Math.hypot(mx, my)) * speed * dt;
    const segs = this.grid ? [...this.colliders, ...this.boxSegments(this.pos, Math.hypot(dx, dz) + PLAYER.RADIUS + 0.1)] : this.colliders;
    this.pos = moveCircle(this.pos, { x: dx, z: dz }, PLAYER.RADIUS, segs);
    if (this.inside.size) this.releaseInside();
  }

  // ───────── 점프 ─────────
  private tryJump(pressed: boolean): void {
    if (!pressed || this.airborne || this.crouching || this.hiddenIn || this.busy) return;
    if (this.clock - this.lastJumpAt < PLAYER.JUMP_MIN_S) return;
    this.lastJumpAt = this.clock;
    this.vy = Math.sqrt(2 * FEEL.GRAVITY * PLAYER.JUMP_H);
    this.hooks.onJump?.();
  }

  private integrateJump(dt: number): void {
    if (this.vy === 0 && this.y === 0) return;
    this.vy -= FEEL.GRAVITY * dt;
    this.y += this.vy * dt;
    if (this.y <= 0) {
      this.y = 0; this.vy = 0;
      this.hooks.onNoise?.({ f: this.floor.id, x: this.pos.x, z: this.pos.z, kind: 'land' });
      this.hooks.onLand?.();
    }
  }

  // ───────── 사물 조작 ─────────
  private actionFor(def: InteractableDef): ObjAction | null {
    const st = this.sync.stateOf(def.id);
    for (const a of Object.keys(OBJ[def.kind].actions) as ObjAction[]) if (nextState(def.kind, st, a)) return a;
    return null;
  }

  private refreshPrompt(): void {
    if (this.hiddenIn) {
      const def = this.objs.find((o) => o.id === this.hiddenIn)!;
      this.prompt = { id: def.id, key: 'hideSpot.leave', def, action: 'unhide' };
      return;
    }
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    let best: Prompt | null = null, bestScore = Infinity;
    let straight: Prompt | null = null, straightScore = Infinity;
    let door: Prompt | null = null, doorScore = Infinity;
    for (const o of this.objs) {
      const dx = o.pos.x - this.pos.x, dz = o.pos.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > PLAYER.REACH) continue;
      if (o.kind === 'chalk' && this.hasChalk) continue;
      const cos = d > 1e-6 ? (dx * fx + dz * fz) / d : 1;
      if (d > FEEL.NEAR_ANY && cos < FEEL.FACE_COS) continue;
      const score = d + (o.kind === 'chair' ? FEEL.CHAIR_BIAS : 0);
      // 벽·닫힌 문에 가린 사물은 제외(문 자신은 0.25m 앞에서 끊어 문짝에 안 가려지게)
      const k = d > 1e-6 ? Math.max(0, d - 0.25) / d : 0;
      if (d > FEEL.NEAR_ANY && segmentsBlock(o.kind === 'hideSpot' ? this.floorSight : this.sight, this.pos, { x: this.pos.x + dx * k, z: this.pos.z + dz * k })) continue;
      let p: Prompt | null = null;
      if (o.kind === 'hideSpot') p = { id: o.id, key: 'hideSpot.enter', def: o, action: 'hide' };
      else {
        const a = this.actionFor(o);
        if (a) p = { id: o.id, key: `${o.kind}.${a}`, def: o, action: a };
        else if (this.sync.stateOf(o.id) === 'locked') p = { id: o.id, key: `${o.kind}.locked`, def: o, action: null };
      }
      if (!p) continue;
      // 문 우선(T3-66): 문을 정면으로 보고 가까이 있으면 따로 기억해 둔다
      if (o.kind === 'door' && d <= FEEL.DOOR_FIRST_DIST && cos >= FEEL.FACE_COS && score < doorScore) { door = p; doorScore = score; }
      if (o.kind !== 'door' && cos >= FEEL.STRAIGHT_COS && score < straightScore) { straight = p; straightScore = score; }
      if (score >= bestScore) continue;
      best = p; bestScore = score;
    }
    // 문 옆 벽 사물(블라인드·스위치)이 문 조사를 가로채지 않게. 그 사물을 똑바로 보면 그 사물.
    if (door) best = straight ?? door;
    this.prompt = best;
  }

  private interact(): void {
    const p = this.prompt;
    if (this.hooks.beforeInteract?.(p)) return;
    if (p && !p.action && p.def.kind === 'door' && this.clock - this.lastLockedAt > .6) { this.lastLockedAt = this.clock; this.hooks.onLocked?.(p.def); }
    if (!p || !p.action) return;
    if (p.action === 'hide') { this.enterHide(p.def); return; }
    if (p.action === 'unhide') return;
    const r = this.sync.request(p.def, p.action, this.pos, { run: this.running, crouch: this.crouching });
    this.hooks.onResult?.(p.def, p.action, r);
    if (r !== 'ok') return;
    const loot = OBJ[p.def.kind].loot;
    if (loot === 'chalk') this.hooks.onLoot?.('chalk');
    if (loot === 'stamina') { this.stamina = 1; this.exhausted = false; this.busyUntil = this.clock + PLAYER.EAT_S; this.hooks.onLoot?.('stamina'); }
  }

  /** 던지기 목표(GDD 4-1): 화면 가운데가 가리키는 쪽으로 THROW_RANGE, 벽이 먼저면 벽 앞 0.25m. 서버가 같은 거리·벽으로 다시 판정한다 */
  throwTarget(): Vec2 {
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), far: number = PLAYER.THROW_RANGE;
    const at = (t: number): Vec2 => ({ x: this.pos.x + fx * t, z: this.pos.z + fz * t });
    if (!segmentsBlock(this.floorSight, this.pos, at(far))) return at(far);
    let lo = 0, hi: number = far;
    for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; if (segmentsBlock(this.floorSight, this.pos, at(mid))) hi = mid; else lo = mid; }
    return at(Math.max(0, lo - 0.25));
  }

  /** 달리다 의자에 부딪히면 넘어진다(P-13). 걷기·웅크리기는 닿아도 괜찮다 */
  private bumpChairs(): void {
    if (!this.running) return;
    for (const o of this.objs) {
      if (o.kind !== 'chair') continue;
      if (Math.hypot(o.pos.x - this.pos.x, o.pos.z - this.pos.z) > PLAYER.RADIUS + FEEL.CHAIR_BUMP) continue;
      if (this.sync.stateOf(o.id) !== 'upright') continue;
      const r = this.sync.request(o, 'push', this.pos, { run: true, crouch: false });
      this.hooks.onResult?.(o, 'push', r);
    }
  }

  // ───────── 은신 ─────────
  private enterHide(def: InteractableDef): void {
    const from = { x: this.camera.position.x, y: this.camera.position.y, z: this.camera.position.z, yaw: this.yaw, pitch: this.pitch };
    this.hideView.begin(hideProfile(def, this.floor.rooms.find((r) => r.id === def.roomId)), from, this.yaw);
    this.yaw = this.hideView.base; this.pitch = 0;      // 들어가며 틈(열린 쪽)을 향해 돈다(카메라는 from 에서 섞여 돈다)
    this.hiddenIn = def.id; this.enterPos = { ...this.pos };
    this.pos = { ...def.pos }; this.crouching = false; this.input.runLatched = false;
    this.hooks.onHide?.(def.id);
  }

  private leaveHide(notify: boolean): void {
    if (this.enterPos) this.pos = moveCircle(this.enterPos, { x: 0, z: 0 }, PLAYER.RADIUS, [...this.colliders, ...this.boxSegments(this.enterPos, PLAYER.RADIUS + 0.1)]);
    this.hiddenIn = null; this.enterPos = null;
    this.hideView.end();
    this.markInside();
    if (notify) this.hooks.onHide?.(null);
  }

  // ───────── 카메라 ─────────
  private applyCamera(dt: number): void {
    const target = this.hiddenIn ? FEEL.EYE_HIDDEN : this.crouching ? FEEL.EYE_CROUCH : PLAYER.EYE;
    this.eye += (target - this.eye) * Math.min(1, FEEL.EYE_LERP * dt);
    this.camera.rotation.order = 'YXZ';
    this.hideView.step(dt, this.yaw);
    const c = this.hideView.pose({ x: this.pos.x, y: this.footY + this.eye + this.y, z: this.pos.z, yaw: this.yaw, pitch: this.pitch }, this.footY, this.y);
    this.camera.position.set(c.x, c.y, c.z);
    this.camera.rotation.set(c.pitch, c.yaw, 0);
  }
}
