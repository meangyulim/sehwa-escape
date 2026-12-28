// Remote students and the chaser, drawn from server snapshots (net.getInterpolated, or raw snap messages with the fake net).
// Day and night share this. Everything shown comes from the server; nothing here decides a position or a state.
import * as THREE from 'three';
import { CHASER, STYLE } from '@sehwa/shared/constants';
import { CHASER_STATE, STATE_CODE, STYLE_BIT, STYLE_GYM, STYLE_MASK, WIPE_CODE, readWipe, type ChaserTuple, type PlayerInfo, type PoseTuple } from '@sehwa/shared/protocol';
import { lookOf, packLook } from '@sehwa/shared/look';
import type { FloorId } from '@sehwa/shared/types';
import type { Art, Character } from '../art';
import type { GameAudio } from '../audio/gameAudio';
import { ChaserView, type ChaserPose } from '../chaser/view';
import { surfaceAt } from '../audio/surface';
import { holdCenter, holdSeatsIn, isHoldRoom, seatFacing } from '../world/hold';
import { layout } from './session';

/** Same shape as the snap message and as net.getInterpolated(). */
export interface Snapshot { f: FloorId; p: PoseTuple[]; c: ChaserTuple | null; cf?: number }
/** chaserFloor = server chaserHint.floor: where the chaser really is (differs from `floor` when seen on the stairs from the next floor) */
export interface Viewer { floor: FloorId; x: number; z: number; self: number; floorY: number; chaserFloor?: FloorId;
  /** 보는 눈의 높이(세계 y): 귀걸이 반짝임을 눈 쪽으로 조금 당긴다 */
  eyeY?: number;
  /** 화면 1px 이 1m 거리에서 차지하는 월드 크기(2·tan(fov/2)/화면 높이) — 귀걸이 반짝임 최소 크기(STYLE.SPARKLE.MIN_PX)용. 없으면 반짝임 없음 */
  pxWorld?: number;
  spectator?: { student?: number; groundAt: (x: number, z: number, nearY?: number) => number } }
export interface ChaserInfo { x: number; z: number; mode: number; target: number }

interface Remote { ch: Character; team: number; look: number; style: number; x: number; z: number; seen: boolean; sat: boolean; acc: number; wipe: WipeView | null; spark: THREE.Sprite | null }

const SHOW_DIST = 26;       // students farther than this are not drawn
const MOVING = 0.3;         // m/s above which a standing pose becomes 'walk'
const JUMP_M = 2;
const RUN_STRIDE = 1.1;      // metres between two audible running steps of another student
const WALK_STRIDE = .72;     // and between two walking steps of the student a spectator follows (T5-145)
const OPEN_MAX_S = 6;       // longest she is drawn at a hide spot: opening 1.5 s + hand 2.8 s and some
const SEAT_SNAP = 1.2;
const SETTLE_MS = 2500;     // a look unchanged for this long is worth building
const OFFER_S = 1.8;
const OPEN_STAND = 1.15;    // 여는 자리: 은신처 안 눈에서 이만큼(m). 교실 뒤 통로(마지막 줄 의자 앞)에 서고, 얼굴이 화면 가운데에 읽힌다
const OPEN_STAND_LOW = 1.4;        // 다 열린 뒤 빈손을 내밀고 있는 시간(s) — 잡힘 컷이 그 전에 덮는다      // a caught student this close to a waiting-room seat is drawn sitting on it, facing the table
const holdRoom = layout.floors.flatMap(f => f.rooms).find(r => isHoldRoom(r.id));
const seats = holdRoom ? holdSeatsIn(holdRoom) : [];
const table = holdCenter(seats);           // a bigger step between frames is a teleport, not walking

/** PoseTuple yaw (forward = (-sin yaw, -cos yaw), camera convention) → model rotation.y. The model faces +Z, so turn it half a
 *  circle. T5-49: this used to be applied only in the spectator view, so in play every other student walked backwards (moonwalk). */
export const bodyYaw = (yaw: number): number => yaw + Math.PI;

/** Where another student stands (T5-106): the ground under them, not the floor's own height. The auditorium and both cafeterias are 1.8 m above it, so a
 *  teammate in there was drawn under the floor, and on the stairs they floated. prevY = their height a frame ago (which of two landings they are on);
 *  null = just appeared, or jumped: the stairs know from where one comes in (world/stairs.ts) */
export function studentY(groundAt: ((x: number, z: number, nearY?: number) => number) | undefined, x: number, z: number, floorY: number, prevY: number | null): number {
  if (!groundAt) return floorY;
  return groundAt(x, z, prevY !== null && Math.abs(prevY - floorY) <= 2 ? prevY : undefined);
}

/** 남이 보는 물티슈(T5-5a): k = 그릴 닦은 정도, hold = 손이 입가에 있음 */
export interface WipeView { k: number; hold: boolean }
/** snap 의 물티슈 코드(WIPE_CODE)로 그릴 모습을 정한다. wiping = 잡힌 학생(교무실 지우기) 또는 봐주기 중인 학생(state free, T5-34). 지울 멋이 없거나 코드가 없으면 null(평소 모습).
 *  누르는 중: 서버 단계(1/STEPS) 사이를 dt/WIPE_S 씩 채우되 서버 값 ~ 한 단계 위·0.95 안(지우는 건 서버 roster). 뗐으면 서버 값 그대로 멈춤 */
export function wipeView(prev: WipeView | null, posture: number, wiping: boolean, styled: boolean, dt: number): WipeView | null {
  const w = wiping && styled ? readWipe(posture) : null;
  if (!w) return null;
  if (!w.hold) return { k: w.k, hold: false };
  const k = Math.min(Math.max((prev?.k ?? 0) + dt / STYLE.WIPE_S, w.k), w.k + 1 / WIPE_CODE.STEPS, 0.95);
  return { k: Math.max(0.05, k), hold: true };
}

/** 귀걸이 반짝임 세기 0~1: 주기(PERIOD_S)마다 ON_S 동안 켜졌다 꺼진다. 학생마다 시작이 달라 한꺼번에 깜빡이지 않는다 */
export function sparkleLevel(t: number, id: number): number {
  const { PERIOD_S, ON_S } = STYLE.SPARKLE;
  const ph = (((t + id * 0.37) % PERIOD_S) + PERIOD_S) % PERIOD_S;
  return ph < ON_S ? Math.sin(Math.PI * ph / ON_S) : 0;
}
let sparkTex: THREE.CanvasTexture | null = null;
/** 반짝이는 별 한 장(공유): 긴 네 갈래 + 사이의 짧은 네 갈래 */
export function sparkTexture(): THREE.CanvasTexture {
  if (sparkTex) return sparkTex;
  const c = document.createElement('canvas'), M = 64;
  c.width = c.height = 2 * M;
  const g = c.getContext('2d')!, rg = g.createRadialGradient(M, M, 0, M, M, 40);
  for (const [at, col] of [[0, '255,250,230,.95'], [0.16, '255,244,208,.5'], [0.45, '255,238,196,.12'], [1, '255,238,196,0']] as const) rg.addColorStop(at, `rgba(${col})`);
  g.fillStyle = rg; g.fillRect(0, 0, 2 * M, 2 * M);
  /** 가늘고 긴 네 갈래(위아래가 더 길다) */
  const rays = (len: number, wide: number, turn: number, alpha: number): void => {
    g.save(); g.translate(M, M); g.rotate(turn); g.fillStyle = `rgba(255,253,244,${alpha})`; g.beginPath();
    for (let i = 0; i < 4; i++) { const l = i % 2 ? len : len * 0.72; g.moveTo(0, 0); g.quadraticCurveTo(wide, 0, 0, -l); g.quadraticCurveTo(-wide, 0, 0, 0); g.rotate(Math.PI / 2); }
    g.fill(); g.restore();
  };
  rays(62, 11, Math.PI / 2, 1); rays(26, 7, Math.PI / 4, 0.75);
  sparkTex = new THREE.CanvasTexture(c);
  sparkTex.colorSpace = THREE.SRGBColorSpace;
  return sparkTex;
}

export class RemoteView {
  readonly chaser: ChaserView;
  private readonly others = new Map<number, Remote>();
  private carry: 'folder' | 'lantern' | null = null;
  private bowLeft = 0;
  private info: ChaserInfo | null = null;
  private last: Snapshot | null = null;
  /** 은신처를 여는 연기(T3-71, ART 3-5): open = 랜턴을 내밀고 숙임(toOffer 초 뒤 손 내밀기로 — 본 은신처만), offer = 빈손을 내밂 */
  private opening: { x: number; z: number; sx: number; sz: number; low: boolean; phase: 'open' | 'offer'; toOffer: number; left: number; age: number } | null = null;
  /** 잡힘 컷 전 잠깐(내가 열린 은신처에서 찾아졌을 때): 서버가 나를 교무실로 옮겨도 이 동안은 그 자리 장면을 그대로 그린다 */
  private holdLeft = 0;
  private lastPose: ChaserPose | null = null;
  private clock = 0;

  constructor(private readonly art: Art, private readonly scene: THREE.Scene, private readonly audio: GameAudio, private readonly floorY: (f: FloorId) => number,
    private readonly groundAt?: (x: number, z: number, nearY?: number) => number) {
    this.chaser = new ChaserView(art, scene, audio, floorY, groundAt);
  }

  /** 귀걸이 반짝임(T5-34, GDD 4-2): 같은 조 친구 화면에만, 같은 층(snap)·STYLE.SPARKLE.RANGE 안, 벽 뒤는 깊이로 가려진다. 클라 연출뿐(서버 신호 없음) */
  private sparkle(r: Remote, id: number, info: PlayerInfo, state: number, x: number, z: number, v: Viewer, me: PlayerInfo | undefined): void {
    const d = Math.hypot(v.x - x, v.z - z);
    const on = !!me && me.team !== 0 && info.team === me.team && (info.style & STYLE_BIT.EARRING) !== 0 && v.pxWorld !== undefined
      && state === STATE_CODE.free && d < STYLE.SPARKLE.RANGE;
    const a = on ? sparkleLevel(this.clock, id) : 0;
    if (a <= 0) { if (r.spark) r.spark.visible = false; return; }
    if (!r.spark) {
      r.spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, toneMapped: false }));
      r.spark.renderOrder = 20;
      this.scene.add(r.spark);
    }
    const s = r.spark;
    s.visible = true;
    // 귀걸이가 있는 자리에서, 한 번은 오른쪽 한 번은 왼쪽(머리에 가려진 쪽이면 반대쪽). 전에는 머리 한가운데 1.42m 라, 머리가 작아진 뒤(T5-80) 정수리에 반달만 떴다(T5-114)
    const side = (Math.floor((this.clock + id * 0.37) / STYLE.SPARKLE.PERIOD_S) & 1) as 0 | 1, p = r.ch.earring(side, s.position);
    if ((p.x - x) * (v.x - x) + (p.z - z) * (v.z - z) < -0.03 * d) r.ch.earring(side ? 0 : 1, p);
    const pull = Math.min(0.26, d * 0.3) / Math.max(d, 0.3);      // 옆머리에 반쯤 잠기지 않게 보는 눈 쪽으로
    p.x += (v.x - p.x) * pull; p.z += (v.z - p.z) * pull; p.y += ((v.eyeY ?? p.y) - p.y) * pull;
    // 멀어도 별이 MIN_PX 보다 작아지지 않게, 가까우면 귀걸이에 맞춰 0.2m. 켜진 순간에 가장 크다
    const size = Math.max(0.2, STYLE.SPARKLE.MIN_PX * (v.pxWorld ?? 0) * Math.max(1, d)) * (0.5 + 0.5 * a);
    s.scale.set(size, size, 1);
    (s.material as THREE.SpriteMaterial).opacity = a;
  }

  /** The chaser on the viewer's floor, from the latest snapshot (null = not here). */
  get chaserInfo(): ChaserInfo | null { return this.info; }
  /** Latest snapshot (the viewer's floor): who is where, with state codes. */
  get snapshot(): Snapshot | null { return this.last; }
  /** Follow the actual seated pose or stair height, including the chaser's animation. */
  body(id: number): THREE.Object3D | undefined {
    return id === 0 ? this.chaser.character.root : this.others.get(id)?.ch.root;
  }

  /** Where another student's head is (world, at the ear): only while their body is drawn, so never for one who hides (names above heads, T5-124) */
  head(id: number, out: THREE.Vector3): boolean {
    const r = this.others.get(id);
    if (!r || !r.ch.root.visible) return false;
    r.ch.earring(0, out); out.x = r.ch.root.position.x; out.z = r.ch.root.position.z;
    return true;
  }

  /** Remote students drawn right now (debug and tests). */
  get visibleCount(): number { let n = 0; for (const r of this.others.values()) if (r.ch.root.visible) n++; return n; }

  /** The day chaser is within `dist` of (x, z), so 'greet' can be sent. */
  dayChaserNear(x: number, z: number, dist: number): boolean {
    const c = this.info;
    return !!c && c.mode === CHASER_STATE.DAY && Math.hypot(c.x - x, c.z - z) <= dist;
  }

  /** 그 층에서 교무부장님이 은신처를 열기 시작했다. (x, z) = 은신처 안 눈 자리(바라볼 곳), (fx, fz) = 은신처가 트인 쪽(안에서 본 정면),
   *  low = 문 없는 낮은 곳(교탁·실험대 밑), offerIn = 이만큼(s) 뒤 손을 내민다(본 은신처 = 다 열리기 조금 전, 수색 = 모르니 Infinity).
   *  서는 자리는 그림으로 정한다(ART 3-5): 눈 자리에서 트인 쪽으로 OPEN_STAND — 안에서 보면 화면 가운데, 얼굴이 잘리지 않는 거리.
   *  서버 자리(은신처 점 + 0.5m)와 1m 안쪽 차이라 판정과 어긋나 보이지 않는다 */
  openSpot(x: number, z: number, fx: number, fz: number, low: boolean, offerIn: number, stand?: number): void {
    const d = stand ?? (low ? OPEN_STAND_LOW : OPEN_STAND);   // 화장실 칸은 시선(경첩 틈) 방향으로 문짝(0.7m)이 열리는 자리 밖 1.85m
    this.opening = { x, z, sx: x + fx * d, sz: z + fz * d, low, phase: 'open', toOffer: offerIn, left: Infinity, age: 0 };
  }
  /** 다 열렸다: 누군가 찾았으면 손을 내민 채 잠시, 비었으면 연기를 끝낸다 */
  openEnd(found: boolean): void {
    const o = this.opening;
    if (!o) return;
    if (!found) { this.opening = null; return; }
    o.phase = 'offer'; o.left = OFFER_S;
  }
  /** 이만큼(s) 교무부장님·학생을 마지막 모습 그대로 그린다(잡힘 컷 전 '찾았다~' 한 박자) */
  holdScene(seconds: number): void { this.holdLeft = Math.max(this.holdLeft, seconds); }

  private stepOpening(dt: number): void {
    const o = this.opening;
    if (!o) return;
    if ((o.age += dt) > OPEN_MAX_S) { this.opening = null; return; }      // I left the floor (or looked away) before 'end' came
    o.toOffer -= dt;
    if (o.phase === 'open' && o.toOffer <= 0) { o.phase = 'offer'; o.left = OFFER_S + 1; }
    if (o.phase === 'offer' && (o.left -= dt) <= 0) this.opening = null;
  }

  /** 여는 연기 중이면 자세와 바라보는 방향(은신처 안)을 덮어쓴다 */
  private withOpening(p: ChaserPose): ChaserPose {
    const o = this.opening;
    if (!o || p.pose) return p;
    return { ...p, x: o.sx, z: o.sz, yaw: Math.atan2(o.z - o.sz, o.x - o.sx), pose: o.phase === 'offer' ? 'offer' : o.low ? 'openLow' : 'open' };
  }

  private make(info: PlayerInfo): void {
    this.drop(info.id);
    const look = lookOf(info), ch = this.art.createCharacter('student', { team: info.team, style: info.style & STYLE_MASK, gym: (info.style & STYLE_GYM) !== 0, ...look });
    ch.root.visible = false;
    this.others.set(info.id, { ch, team: info.team, look: packLook(look), style: info.style, x: NaN, z: NaN, seen: false, sat: false, acc: 0, wipe: null, spark: null });
    this.scene.add(ch.root);
  }
  private drop(id: number): void {
    const r = this.others.get(id);
    if (!r) return;
    this.others.delete(id); this.art.removeCharacter(r.ch); if (r.spark) this.scene.remove(r.spark);
  }
  private known: readonly PlayerInfo[] | null = null;
  /** whoever is not in the class any more (sent out, T5-117, or came back with a new seat) takes their body along */
  private tidy(players: readonly PlayerInfo[]): void {
    if (players === this.known) return;
    this.known = players;
    for (const id of [...this.others.keys()]) if (!players.some((p) => p.id === id)) this.drop(id);
  }
  /** the body drawn for this student is not the one they have now (another team, or they stood in front of the mirror again) */
  private stale(p: PlayerInfo): boolean { const r = this.others.get(p.id); return !r || r.team !== p.team || r.look !== packLook(lookOf(p)); }
  private readonly wants = new Map<number, { look: number; at: number }>();
  /** T5-85: build the bodies of the class ahead, hidden, `max` at a time. All 29 in the first night frame froze slow tablets for over a second.
   *  Returns true when everyone who has a team is there. A student still choosing at the mirror (T5-118) is rebuilt once they have left it alone for a while. */
  prebuild(players: readonly PlayerInfo[], self: number, max = 1, now = performance.now()): boolean {
    this.tidy(players);
    for (const p of players) {
      if (p.id === self || p.team < 1 || !this.stale(p)) continue;
      const look = packLook(lookOf(p)), w = this.wants.get(p.id);
      if (!w || w.look !== look) this.wants.set(p.id, { look, at: now });
      if (this.others.get(p.id)?.team === p.team && now - (w && w.look === look ? w.at : now) < SETTLE_MS) continue;
      if (max-- <= 0) return false;
      this.make(p);
    }
    return true;
  }
  /** T5-85: a hidden student with this hair, so the student shaders are compiled and the shared shapes exist before anyone is seen */
  warmStudent(hair: 0 | 1 | 2): void {
    const ch = this.art.createCharacter('student', { team: 1, style: 0, gym: false, hair, tone: hair === 1 ? 1 : 0, deco: hair === 0 ? 2 : 0, hoodie: 0 });      // one of them with glasses: the only see-through part
    ch.root.visible = false; ch.root.position.y = -1000;
    this.scene.add(ch.root);
  }

  /** Server said the chaser bows (chaserSay dayBow): fold hands for a while. */
  bow(seconds: number): void { this.bowLeft = seconds; }

  update(dt: number, snap: Snapshot | null, v: Viewer, players: readonly PlayerInfo[]): void {
    this.bowLeft = Math.max(0, this.bowLeft - dt);
    this.stepOpening(dt);
    this.tidy(players);
    if (this.holdLeft > 0) {
      this.holdLeft = Math.max(0, this.holdLeft - dt);
      const lp = this.lastPose;
      if (lp) { this.chaser.set(this.withOpening(lp)); this.chaser.update(dt, lp.floor); }
      for (const r of this.others.values()) if (r.ch.root.visible) r.ch.update(dt, 0);
      return;
    }
    const cur = snap && snap.f === v.floor ? snap : null;
    this.last = cur;
    const was = new Set<number>();
    for (const [id, r] of this.others) { if (r.seen) was.add(id); r.seen = false; }
    this.clock += dt;
    const me = v.spectator ? undefined : players.find(p => p.id === v.self);
    let miss: PlayerInfo | null = null, missDist = Infinity;
    if (cur) {
      for (const [id, x, z, yaw, state, posture] of cur.p) {
        if (id === v.self) continue;
        const info = players.find(p => p.id === id);
        if (!info) continue;
        const r = this.others.get(id);
        if (!r || this.stale(info)) {     // not built yet (T5-85), or drawn with an old look: the nearest one now, the rest in the next frames
          const d = Math.hypot(v.x - x, v.z - z);
          if (d < missDist) { missDist = d; miss = info; }
          continue;
        }
        if (r.style !== info.style) {
          r.style = info.style;
          r.ch.setStyle(info.style & STYLE_MASK);
          r.ch.setGym((info.style & STYLE_GYM) !== 0);
        }
        r.seen = true;
        const step = Math.hypot(x - r.x, z - r.z);
        const speed = dt > 0 && step < JUMP_M ? step / dt : 0;
        r.x = x; r.z = z;
        const { ch } = r;
        ch.root.position.set(x, studentY(v.spectator?.groundAt ?? this.groundAt, x, z, v.floorY, was.has(id) && step < JUMP_M ? ch.root.position.y : null), z);
        ch.root.rotation.y = bodyYaw(yaw);
        let seat: typeof seats[number] | undefined;
        if (state === STATE_CODE.caught && holdRoom && v.floor === holdRoom.floor) {
          // Adjacent seats can both be inside the snap radius.
          let nearest = SEAT_SNAP;
          for (const s of seats) {
            const distance = Math.hypot(s.x-x,s.z-z);
            if (distance < nearest) { nearest = distance; seat = s; }
          }
        }
        if (seat) {
          const f = seatFacing(seat, table);
          ch.root.position.set(seat.x, v.floorY, seat.z);
          ch.root.rotation.y = Math.atan2(f.x, f.z);
          if (!r.sat) { r.sat = true; ch.setCarry('mug'); }
        } else if (r.sat) { r.sat = false; ch.setCarry('none'); }
        ch.root.visible = state !== STATE_CODE.hidden && state !== STATE_CODE.escaped
          && (state !== STATE_CODE.asleep || id === v.spectator?.student)
          && Math.hypot(v.x - x, v.z - z) < SHOW_DIST;
        // someone else's footsteps: only a run is heard (12 m, SOUND.md); a walk or a crouch is not
        const led = id === v.spectator?.student, stride = posture === 1 ? RUN_STRIDE : WALK_STRIDE;
        if ((posture === 1 || (led && posture === 0)) && !seat && ch.root.visible && step < JUMP_M) {
          r.acc += step;
          if (r.acc >= stride) { r.acc -= stride; this.audio.play('step', { x, z }, { surface: surfaceAt(v.floor, x, z), self: led, extraDb: led && posture === 0 ? -3 : 0 }); }
        } else r.acc = 0;
        // 물티슈(T5-5a): 서버가 snap 자세 칸에 싣는 누르는 중·닦은 정도(WIPE_CODE). 누르면 손이 입가에서 닦고 틴트가 옅어지고,
        // 떼면 손을 내리고 틴트는 닦은 만큼에서 멈춘다. 멋이 지워지면(roster) 평소 모습
        const wv = wipeView(r.wipe, posture, state === STATE_CODE.caught || state === STATE_CODE.free, (info.style & STYLE_MASK) !== 0, dt);
        const pw = r.wipe;
        if (wv?.hold) ch.setWipe(wv.k);
        else if (wv && (!pw || pw.hold || pw.k !== wv.k)) { ch.setWipe(0); ch.setTintAmount(1 - wv.k); }
        else if (!wv && pw) ch.setWipe(0);
        r.wipe = wv;
        ch.setState(seat ? 'sit' : posture === 2 ? 'crouch' : posture === 1 ? 'run' : speed > MOVING ? 'walk' : 'idle');
        ch.update(dt, seat ? 0 : speed);
        this.sparkle(r, id, info, state, x, z, v, me);
      }
    }
    if (miss) this.make(miss);
    for (const r of this.others.values()) if (!r.seen) { r.ch.root.visible = false; if (r.spark) r.spark.visible = false; }

    const c = cur?.c ?? null;
    this.info = c ? { x: c[0], z: c[1], mode: c[3], target: c[4] } : null;
    if (!cur || !c) { this.lastPose = null; this.chaser.set(null); this.chaser.update(dt, v.floor); return; }
    const carry = c[3] === CHASER_STATE.DAY ? 'folder' : 'lantern';
    if (carry !== this.carry) { this.carry = carry; this.chaser.character.setCarry(carry); }
    this.lastPose = { floor: cur.f, x: c[0], z: c[1], yaw: c[2], mode: c[3], pose: this.bowLeft > 0 ? 'pray' : null,
      y: this.floorY(v.chaserFloor ?? cur.f), cross: (cur.cf ?? 0) !== 0 };
    this.chaser.set(this.withOpening(this.lastPose));
    this.chaser.update(dt, v.floor);
  }
}

/** Chaser lines are shown only when the viewer is this close. */
export const LINE_RANGE = CHASER.SIGHT;
