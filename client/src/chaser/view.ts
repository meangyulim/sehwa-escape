// 교무부장님 표시: 캐릭터 모델(art.createCharacter('chaser')) + 랜턴 높이 자세(setAlert) + 구두 소리. 머리 위 아이콘은 ?debug=1 에서만.
// 입력은 S2C snap 의 c([x, z, yaw, 상태코드])와 같은 모양이라, 2단계에서 서버 스냅샷으로 그대로 바꿔 끼운다.
import * as THREE from 'three';
import { stairFootCandidates } from '@sehwa/shared/layout';
import type { FloorId } from '@sehwa/shared/types';
import { CHASER_STATE } from '@sehwa/shared/protocol';
import type { Art, Character, CharState } from '../art';
import type { GameAudio } from '../audio/gameAudio';
import { layout } from '../ui/session';
import { surfaceAt } from '../audio/surface';

export interface ChaserPose {
  floor: FloorId; x: number; z: number;
  /** 두뇌 규칙의 yaw: atan2(dz, dx) (0 = +x) */
  yaw: number;
  /** CHASER_STATE 코드: 0 순찰 · 1 의심 · 2 추격 · 3 수색 · 4 낮(서류철, 순찰 자세) */
  mode: number;
  /** 로컬 두뇌만 아는 동작(잡은 직후 'catch', 놓친 직후 'sigh'). 서버 스냅샷에는 없다 */
  pose?: CharState | null;
  /** 처음 놓을 때 groundAt 의 기준 높이(월드 절대). 위·아래층 계단실의 교무부장님은 그 층 바닥 높이 */
  y?: number;
  /** 다른 층에서 계단 너머로 보이는 중(snap.cf != 0): 구두 소리를 −9 dB 더 줄인다(SOUND.md 믹싱 2) */
  cross?: boolean;
}

const ICON: Record<number, string> = { 0: '♪', 1: '?', 2: '!', 3: '?', 4: '♪' };
const ICON_COLOR: Record<number, string> = { 0: '#FFD6A0', 1: '#FFC878', 2: '#FFBB5C', 3: '#FFC878', 4: '#FFD6A0' };
const STRIDE_WALK = 0.55, STRIDE_RUN = 0.9;      // 캐릭터 걸음 주기와 같은 보폭(characters.ts)
const ICON_FADE_FAR = 16;
const DEBUG_ICON = typeof location !== 'undefined' && new URLSearchParams(location.search).get('debug') === '1';
const ALERT = ['patrol', 'suspect', 'chase', 'lost'] as const;   // CHASER_STATE 코드 0~3 순서

function iconTexture(glyph: string, color: string): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(14,22,38,0.72)';
  g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2); g.fill();
  g.lineWidth = 5; g.strokeStyle = color; g.stroke();
  g.fillStyle = color; g.font = 'bold 76px system-ui, "Malgun Gothic", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(glyph, 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 계단 경사(곧게 편 값)와 월드 계단 단 높이 차가 이 안이면 같은 면으로 본다 */
const STEP_SNAP = 0.4;

/** 계단실 안이면 발 높이(월드 절대): 관측자 층·위·아래 층 기준 후보 중 near 에 가장 가까운 것. first = 처음 놓을 때 교무부장님 층 바닥 높이
 *  (그 층 기준 후보를 먼저 본다 — 층참처럼 위·아래 후보가 near 에서 같은 거리일 때). 계단실 밖이면 null */
export function stairY(floor: FloorId, x: number, z: number, near: number, first?: number): number | null {
  const all = stairFootCandidates(layout, floor, { x, z });
  if (!all.length) return null;
  const own = first === undefined ? [] : all.filter((c) => Math.abs((layout.floors.find((f) => f.id === c.floor)?.y ?? NaN) - first) < 0.01);
  let best = NaN, bd = Infinity;
  for (const c of own.length ? own : all) if (Math.abs(c.y - near) < bd) { bd = Math.abs(c.y - near); best = c.y; }
  return best;
}

export class ChaserView {
  readonly character: Character;
  readonly root = new THREE.Group();
  private readonly icon: THREE.Sprite;
  private readonly iconMat: THREE.SpriteMaterial;
  private readonly textures = new Map<number, THREE.CanvasTexture>();
  private target: ChaserPose | null = null;
  private x = 0; private z = 0; private ry = 0;
  private placed = false;
  private speed = 0;
  private stepAcc = 0;
  /** lantern lift sound: the last pose and a short cooldown so a jittering speed cannot ring it twice */
  private wasPeek = false;
  private lanternCool = 0;
  private shownMode = -1; private pop = 0;
  private floor: FloorId | null = null;
  private y = NaN;
  /** floorY: 층 id → 바닥 높이(m). groundAt: 월드 절대 높이(계단·반층 방 위에 정확히 서게, 없으면 평평한 층 바닥) */
  constructor(art: Art, scene: THREE.Scene, private readonly audio: GameAudio, private readonly floorY: (f: FloorId) => number,
    private readonly groundAt?: (x: number, z: number, nearY?: number) => number) {
    this.character = art.createCharacter('chaser');
    this.root.add(this.character.root);
    for (const m of Object.values(CHASER_STATE)) this.textures.set(m, iconTexture(ICON[m]!, ICON_COLOR[m]!));
    this.iconMat = new THREE.SpriteMaterial({ map: this.textures.get(0)!, transparent: true, depthWrite: false, toneMapped: false, fog: false });
    this.icon = new THREE.Sprite(this.iconMat);
    this.icon.position.y = 1.95; this.icon.scale.setScalar(0.3); this.icon.renderOrder = 5;
    this.icon.visible = DEBUG_ICON;
    this.root.add(this.icon);
    this.lightHome = this.character.warmLight?.parent ?? null;
    this.lightPark.position.y = -1000;
    scene.add(this.lightPark);
    this.root.visible = false;
    scene.add(this.root);
    this.hide();
  }

  // T3-21d: the lantern PointLight must stay in the scene's light list while the chaser is hidden. three.js puts the light count in
  //  every lit shader, so hiding it with root.visible changed the count and recompiled every material (3~6 s freeze when the chaser
  //  left the start-cut door, and each time she enters or leaves the viewer's floor at night). Hidden = light parked far below, off.
  private readonly lightPark = new THREE.Group();
  private readonly lightHome: THREE.Object3D | null;
  private hide(): void {
    this.root.visible = false;
    const l = this.character.warmLight;
    if (l && l.parent !== this.lightPark) { this.lightPark.add(l); l.intensity = 0; }
  }
  private show(): void {
    this.root.visible = true;
    const l = this.character.warmLight;
    if (l && this.lightHome && l.parent !== this.lightHome) this.lightHome.add(l);   // intensity comes back on the next character.update
  }

  get pos(): { x: number; z: number } { return { x: this.x, z: this.z }; }
  get floorId(): FloorId | null { return this.floor; }
  get currentSpeed(): number { return this.speed; }
  get mode(): number { return this.target?.mode ?? 0; }

  /** 새 상태를 받는다(로컬 두뇌 틱 또는 서버 snap). 순간이동처럼 큰 변화는 보간 없이 바로 놓는다 */
  set(p: ChaserPose | null, snap = false): void {
    this.target = p;
    if (!p) { this.hide(); this.placed = false; return; }
    if (!this.placed || snap || p.floor !== this.floor || Math.hypot(p.x - this.x, p.z - this.z) > 6) {
      this.x = p.x; this.z = p.z; this.ry = Math.PI / 2 - p.yaw; this.placed = true; this.speed = 0; this.y = NaN;
    }
    this.floor = p.floor;
  }

  /** 듣는 사람이 있는 층에서만 보이고 들린다 */
  update(dt: number, viewerFloor: FloorId): void {
    const p = this.target;
    if (!p || p.floor !== viewerFloor) { this.wasPeek = false; this.hide(); return; }
    this.show();
    const k = 1 - Math.exp(-dt * 14);
    const px = this.x, pz = this.z;
    this.x += (p.x - this.x) * k; this.z += (p.z - this.z) * k;
    const tryaw = Math.PI / 2 - p.yaw;
    let dy = tryaw - this.ry; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.ry += dy * (1 - Math.exp(-dt * 9));
    const moved = Math.hypot(this.x - px, this.z - pz);
    const inst = dt > 1e-4 ? moved / dt : 0;
    this.speed += (inst - this.speed) * Math.min(1, dt * 10);
    const base = this.floorY(p.floor);
    // nearY: 처음엔 서버가 알려 준 교무부장님 층 높이(p.y), 이후엔 직전 높이 — 계단 위·아래 어느 면인지 고르는 기준
    const near = Number.isNaN(this.y) ? (p.y ?? base) : this.y;
    const stair = stairY(p.floor, this.x, this.z, near, Number.isNaN(this.y) ? p.y : undefined);
    if (stair !== null) {
      // 계단실(T3-10 ①): 관측자 층 월드는 다른 층의 계단·층참 높이를 모른다 → 위·아래 층 기준 높이 후보 중 직전 높이에 가까운 것.
      //  관측자 층 월드의 발판 높이가 그 후보와 가까우면(같은 면) 계단 단 높이를 그대로 쓴다
      const w = this.groundAt?.(this.x, this.z, stair);
      const g = w !== undefined && Math.abs(w - stair) < STEP_SNAP ? w : stair;
      this.y = Number.isNaN(this.y) ? g : this.y + (g - this.y) * Math.min(1, dt * 20);
    } else if (this.groundAt) {
      const g = this.groundAt(this.x, this.z, near);
      this.y = Number.isNaN(this.y) ? g : this.y + (g - this.y) * Math.min(1, dt * 20);
    } else this.y = base;
    this.root.position.set(this.x, this.y, this.z);
    this.character.root.rotation.y = this.ry;

    // 동작: 추격 = 몸을 앞으로, 서서 의심·수색 = 랜턴 들어 올려 살피기, 걷는 중 = 걷기
    let st: CharState = this.speed > 0.2 ? (this.speed > 3 ? 'run' : 'walk') : 'idle';
    if (p.mode === CHASER_STATE.CHASE) st = 'chase';
    else if (this.speed <= 0.2 && (p.mode === CHASER_STATE.SUSPECT || p.mode === CHASER_STATE.SEARCH)) st = 'peek';
    if (p.pose) st = p.pose;
    this.character.setState(st);
    // suspicion: stops and lifts the lantern (SOUND.md: once, 7 m)
    this.lanternCool = Math.max(0, this.lanternCool - dt);
    if (st === 'peek' && !this.wasPeek && this.lanternCool === 0) { this.lanternCool = 3; this.audio.sample('lantern', { x: this.x, z: this.z }); }
    this.wasPeek = st === 'peek';
    this.character.setAlert(ALERT[p.mode] ?? 'patrol');
    this.character.update(dt, this.speed);

    // 구두 소리: 걸음 주기마다 한 번. 거리 감쇠는 audio 쪽(listener 기준)
    if (this.speed > 0.2) {
      const run = this.speed > 3;
      this.stepAcc += moved;
      const stride = run ? STRIDE_RUN : STRIDE_WALK;
      if (this.stepAcc >= stride) { this.stepAcc -= stride; this.audio.play(run ? 'chaserStepRun' : 'chaserStep', { x: this.x, z: this.z }, { surface: stair !== null ? 'stair' : surfaceAt(p.floor, this.x, this.z), extraDb: p.cross ? -9 : 0 }); }
    } else this.stepAcc = 0;

    if (!DEBUG_ICON) return;
    // 디버그 전용 머리 위 아이콘: 상태가 바뀌면 톡 튀어 오른다. 멀면 흐려진다(카메라 거리는 sprite 가 안다)
    if (p.mode !== this.shownMode) {
      this.shownMode = p.mode;
      this.iconMat.map = this.textures.get(p.mode) ?? this.textures.get(0)!;
      this.iconMat.needsUpdate = true;
      this.pop = 1;
    }
    this.pop = Math.max(0, this.pop - dt * 3);
    const s = 0.3 * (1 + 0.5 * Math.sin(this.pop * Math.PI)) * (p.mode === CHASER_STATE.CHASE ? 1.25 : 1);
    this.icon.scale.setScalar(s);
    this.icon.position.y = 1.95 + 0.04 * Math.sin(performance.now() / 400);
  }

  /** 카메라와의 거리로 아이콘을 흐리게(먼 곳의 점이 깜박이지 않게) */
  fadeIcon(cameraPos: THREE.Vector3): void {
    const d = Math.hypot(cameraPos.x - this.x, cameraPos.z - this.z);
    if (!DEBUG_ICON) return;
    this.iconMat.opacity = Math.max(0, Math.min(1, (ICON_FADE_FAR - d) / 5));
  }
}
