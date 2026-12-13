// 1단계 로컬 추격자: server/src/chaser.ts 의 순수 함수 stepChaser 를 클라에서 직접 돌린다.
// 2단계에서는 이 클래스를 net 어댑터(서버 snap 의 c, S2C say·obj·caught)로 바꾸고 ChaserView·overlay·audio 는 그대로 쓴다.
import type * as THREE from 'three';
import { CHASER } from '@sehwa/shared/constants';
import { sightWalls } from '@sehwa/shared/interactables';
import { getFloor, segmentsBlock } from '@sehwa/shared/layout';
import { CHASER_STATE } from '@sehwa/shared/protocol';
import type { FloorId, Layout, Vec2 } from '@sehwa/shared/types';
import { createChaser, pickChaserLine, stepChaser, type ChaserNoise, type ChaserState } from '../../../server/src/chaser';
import type { PlayerController } from '../player';
import type { LocalObjects } from '../player';
import type { GameAudio } from '../audio/gameAudio';
import type { ChaserView } from './view';
import type { CaughtCut, EdgeSqueeze, Subtitle } from './overlay';

export interface ChaserLines {
  firstSight: string[];
  chaser: Partial<Record<string, string[]>>;
}

const TICK = 0.05;                 // 두뇌는 20Hz 로 돈다(서버와 같은 약속), 화면은 ChaserView 가 보간
const SAY_COOLDOWN = 8;            // 같은 상태의 대사는 8초에 한 번
const FIRST_SIGHT_COS = Math.cos((55 * Math.PI) / 180);
const PLAYER_ID = 0;

export class LocalChaser {
  state: ChaserState;
  /** 잡힘 컷이 떠 있는 동안 true — 호출자는 플레이어 조작·두뇌를 멈춘다 */
  frozen = false;
  private acc = 0;
  private noises: ChaserNoise[] = [];
  private caught = false;
  private seenOnce = false;
  private pose: 'catch' | 'sigh' | null = null;
  private poseLeft = 0;
  private humAt = 8;
  private sayAt: Partial<Record<string, number>> = {};
  private clock = 0;
  private hideAt = 0;
  private readonly spawnPos: Vec2; private readonly spawnFloor: FloorId;

  constructor(
    private readonly layout: Layout,
    private readonly objs: LocalObjects,
    private readonly player: PlayerController,
    private readonly view: ChaserView,
    private readonly audio: GameAudio,
    private readonly sub: Subtitle,
    private readonly edge: EdgeSqueeze,
    private readonly cut: CaughtCut,
    private readonly lines: ChaserLines,
    private readonly playerSpawn: { floor: FloorId; pos: Vec2; yaw: number },
  ) {
    // 교무부장님은 플레이어 시작점에서 가장 먼 길찾기 지점에서 순찰을 시작한다
    let best: { pos: Vec2; d: number } | null = null;
    for (const n of layout.nav) {
      if (n.floor !== playerSpawn.floor) continue;
      const d = Math.hypot(n.pos.x - playerSpawn.pos.x, n.pos.z - playerSpawn.pos.z);
      if (!best || d > best.d) best = { pos: n.pos, d };
    }
    this.spawnPos = best?.pos ?? playerSpawn.pos; this.spawnFloor = playerSpawn.floor;
    this.state = createChaser(this.spawnFloor, this.spawnPos, (Date.now() & 0xffff) | 1);
    this.view.set(this.pose3(), true);
  }

  /** 플레이어가 낸 소리(착지·달리기·사물). PlayerHooks.onNoise 와 LocalObjects.onNoise 에서 넘긴다 */
  pushNoise(n: { f: FloorId; x: number; z: number; kind: ChaserNoise['kind'] }): void {
    this.noises.push({ floor: n.f, pos: { x: n.x, z: n.z }, kind: n.kind });
  }

  private pose3() {
    return { floor: this.state.floor, x: this.state.pos.x, z: this.state.pos.z, yaw: this.state.yaw, mode: CHASER_STATE[this.state.mode], pose: this.pose };
  }

  /** 매 프레임. camera 는 듣는 사람·보는 사람 기준 */
  update(dt: number, camera: THREE.Camera): void {
    this.audio.setListener(this.player.pos, this.player.yaw);
    if (!this.frozen) {
      this.clock += dt;
      this.acc += Math.min(dt, 0.1);
      while (this.acc >= TICK) { this.acc -= TICK; this.step(TICK); }
      if (this.poseLeft > 0 && (this.poseLeft -= dt) <= 0) this.pose = null;
    }
    this.edge.set(!this.frozen && !this.caught && this.state.mode === 'CHASE' && this.state.target === PLAYER_ID);
    this.view.set(this.pose3());
    this.view.update(dt, this.player.floorId);
    this.view.fadeIcon(camera.position);
  }

  private step(dt: number): void {
    const p = this.player;
    if (!p.hiddenIn) this.hideAt = 0; else if (!this.hideAt) this.hideAt = this.clock;   // when the student slipped in (later = bigger)
    const res = stepChaser(this.state, {
      layout: this.layout,
      players: [{ id: PLAYER_ID, floor: p.floorId, pos: p.pos, state: this.caught ? 'caught' : p.hiddenIn ? 'hidden' : 'free', run: p.running, crouch: p.crouching, hide: p.hiddenIn ?? undefined, hideAt: p.hiddenIn ? this.hideAt : undefined }],
      noises: this.noises,
      objs: this.objs.changed(),
      dt,
    });
    this.noises = [];
    this.state = res.state;
    for (const e of res.events) {
      if (e.t === 'obj') this.objs.setByChaser(e.id, e.state);
      else if (e.t === 'say') this.say(e.key);
      else if (e.t === 'caught') this.onCaught();
    }
    if (e0(res.events, 'lost')) { this.pose = 'sigh'; this.poseLeft = 1.4; }
    this.hum();
    this.checkFirstSight();
  }

  private near(): boolean {
    const s = this.state;
    return s.floor === this.player.floorId && Math.hypot(s.pos.x - this.player.pos.x, s.pos.z - this.player.pos.z) <= CHASER.SIGHT;
  }

  private say(key: 'suspect' | 'chaseStart' | 'lost' | 'caught'): void {
    if (!this.near() || this.clock - (this.sayAt[key] ?? -99) < SAY_COOLDOWN) return;
    this.sayAt[key] = this.clock;
    this.sub.show(pickChaserLine(this.lines.chaser, key, Math.random()));
  }

  /** 순찰 중 흥얼거림: 가까울 때 12~20초마다 */
  private hum(): void {
    if (this.state.mode !== 'PATROL' || this.clock < this.humAt || !this.near()) return;
    this.humAt = this.clock + 12 + Math.random() * 8;
    const pool = this.lines.chaser.patrolHum ?? [];
    if (pool.length) this.sub.show(pool[Math.floor(Math.random() * pool.length)]!);
  }

  /** 처음 추격자를 본 사람에게만 한 번(조임은 추격 대상일 때만, update 에서) — 시야 안(앞쪽 ±55도, 14m, 벽·닫힌 문 없음) */
  private checkFirstSight(): void {
    if (this.seenOnce || !this.near()) return;
    const p = this.player, s = this.state;
    const dx = s.pos.x - p.pos.x, dz = s.pos.z - p.pos.z, d = Math.hypot(dx, dz);
    if (d > CHASER.SIGHT || d < 0.01) return;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    if ((dx * fx + dz * fz) / d < FIRST_SIGHT_COS) return;
    const walls = sightWalls(getFloor(this.layout, p.floorId), (id) => this.objs.stateOf(id));
    if (segmentsBlock(walls, p.pos, s.pos)) return;
    this.seenOnce = true;
    this.sub.show(this.lines.firstSight[0] ?? '', { me: true });
  }

  private onCaught(): void {
    this.caught = true; this.frozen = true;
    this.pose = 'catch'; this.poseLeft = CHASER.CATCH_PAUSE_S;
    this.view.set(this.pose3());
    // 잡는 동작이 잠깐 보인 뒤 암전
    window.setTimeout(() => this.cut.show(() => this.restart()), 650);
  }

  /** 잡힘 컷 뒤 재시작: 플레이어는 시작점, 교무부장님은 먼 곳에서 순찰 */
  restart(): void {
    this.player.teleport(this.playerSpawn.floor, this.playerSpawn.pos);
    this.player.yaw = this.playerSpawn.yaw; this.player.pitch = 0;
    this.state = createChaser(this.spawnFloor, this.spawnPos, (Date.now() & 0xffff) | 1);
    this.noises = []; this.caught = false; this.frozen = false; this.pose = null; this.poseLeft = 0;
    this.humAt = this.clock + 8; this.sayAt = {};
    this.view.set(this.pose3(), true);
  }
}

function e0(events: readonly { t: string; key?: string }[], key: string): boolean {
  return events.some((e) => e.t === 'say' && e.key === key);
}
