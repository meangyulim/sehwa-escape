// 조명 리그: 환경광(반구) + 해·달(방향광 하나, 그림자) + 손전등 + 방 단위 프리셋(lightPresets.json) + 안개.
// 시간대(ART_SIGNATURE 2-1절): night(기본) · day(시작 컷 낮) · morning(아침 한 컷). 낮→밤 전환은 playDusk(8초, 시작 컷 12~20초).
// 같은 건물·같은 재질에 프리셋만 바꾼다. 광원 수는 시간대와 무관하게 고정(셰이더 재컴파일 없음): 끌 때는 세기 0.
import * as THREE from 'three';
import presetsJson from './lightPresets.json';
import { LOOK2, lookDay, lookNight } from './look';
import type { Tier } from './quality';
import { SURFACE_UNIFORMS, SKY_UNIFORMS } from './surface';

/** 막(층 묶음)별 환경색 (ART 3-2절 컬러 스크립트): 1 = 5F~4F, 2 = 3F~2F, 3 = 1F~B1 */
export type Act = 1 | 2 | 3;
export type TimeOfDay = 'night' | 'day' | 'morning';

const NUM = ['exposure', 'hemiInt', 'moonInt', 'fogNear', 'fogFar', 'flashInt', 'bloomStrength', 'bloomRadius', 'bloomThreshold',
  'vignette', 'grain', 'low_hemiInt', 'low_moonInt', 'low_patch', 'fillHigh', 'fillLow', 'lift', 'desatK', 'extDay', 'lampK',
  'patchK', 'shaftK', 'winGlowK', 'stars', 'moonVis', 'cityGlow', 'dust', 'warmK'] as const;
const COL = ['hemiSky', 'hemiGround', 'moonColor', 'fogColor', 'fillColor', 'liftColor', 'patchColor', 'skyPatchColor', 'winGlow',
  'skyTop', 'skyHor', 'sunGlow'] as const;
type NumKey = typeof NUM[number];
type ColKey = typeof COL[number];
/** 풀린 프리셋: 색은 THREE.Color(선형), lightDir = 빛이 나아가는 방향(정규화) */
export type Preset = Record<NumKey, number> & Record<ColKey, THREE.Color> & { lightDir: THREE.Vector3 };

type Raw = Record<string, number | string | number[]>;
const TABLE = presetsJson as unknown as Record<string, Raw | string>;

function resolve(keys: string[]): Preset {
  let r: Raw = {};
  for (const k of keys) { const v = TABLE[k]; if (typeof v === 'object') r = { ...r, ...v }; }
  const p = {} as Preset;
  for (const k of NUM) p[k] = r[k] as number;
  for (const k of COL) p[k] = new THREE.Color(r[k] as string);
  const d = r.lightDir as number[];
  p.lightDir = new THREE.Vector3(d[0], d[1], d[2]).normalize();
  return p;
}

/** tod: 'night' | 'day' | 'morning' | 'duskA' | 'duskB' (전환 중간 단계) */
export function getPreset(type: string, act: Act = 2, tod: string = 'night'): Preset {
  const keys = ['default', `act${act}`, type];
  if (tod !== 'night') keys.push(tod, `${tod}_${type}`);
  const p = resolve(keys);
  if (LOOK2 && tod === 'night') lookNight(p, type === 'holdOffice' || type === 'holdNext' || type === 'wc');
  else if (tod === 'day' || tod === 'morning') lookDay(p as unknown as Record<string, unknown>);
  return p;
}

function copyPreset(p: Preset): Preset {
  const o = {} as Preset;
  for (const k of NUM) o[k] = p[k];
  for (const k of COL) o[k] = p[k].clone();
  o.lightDir = p.lightDir.clone();
  return o;
}

/** 전등 켠 방 덧칠(T3-63): lightPresets.json 의 lit ← lit_{방 종류} 에 적힌 키만 */
interface LitOver { n: [NumKey, number][]; c: [ColKey, THREE.Color][] }
function litOverOf(room: string): LitOver {
  const r: Raw = {};
  for (const k of ['lit', `lit_${room}`]) { const v = TABLE[k]; if (typeof v === 'object') Object.assign(r, v); }
  const o: LitOver = { n: [], c: [] };
  for (const k of NUM) if (typeof r[k] === 'number') o.n.push([k, r[k] as number]);
  for (const k of COL) if (typeof r[k] === 'string') o.c.push([k, new THREE.Color(r[k] as string)]);
  return o;
}

/** out = a→b 보간 (out이 a와 같아도 된다). kn = 수치, kc = 색 */
function blend(out: Preset, a: Preset, b: Preset, kn: number, kc: number): void {
  // 방향: 한쪽 빛이 꺼져 있으면 켜진 쪽 방향을 쓴다(해가 진 뒤 달 쪽으로 그림자가 휙 도는 것 방지). 세기보다 먼저 판단
  if (a.moonInt <= 0.01) out.lightDir.copy(b.lightDir);
  else if (b.moonInt <= 0.01) out.lightDir.copy(a.lightDir);
  else out.lightDir.copy(a.lightDir).lerp(b.lightDir, kn).normalize();
  for (const k of NUM) out[k] = a[k] + (b[k] - a[k]) * kn;
  for (const k of COL) out[k].copy(a[k]).lerp(b[k], kc);
}

// 해·달 그림자 범위 밖은 '빛 없음'으로 처리한다(빛 새는 것 방지). 범위 밖 방은 바닥 빛 데칼로 대신한다.
let shadowPatched = false;
function patchShadowChunk(): void {
  if (shadowPatched) return;
  shadowPatched = true;
  const c = THREE.ShaderChunk as unknown as Record<string, string>;
  const src = c.shadowmap_pars_fragment ?? '';
  // 2D 그림자(PCF)만 바꾼다. 점광 그림자는 쓰지 않는다.
  c.shadowmap_pars_fragment = src.replace(/(float getShadow\([^)]*\) \{\s*float shadow = )1\.0;/g, '$10.0;');
}

/** 층 → 막(ART 3-2절 컬러 스크립트): 6F·5F·4F = 1, 3F·2F = 2, 1F·B1 = 3 */
export function actOf(floor: string): Act {
  return floor === '3F' || floor === '2F' ? 2 : floor === '1F' || floor === 'B1' ? 3 : 1;
}

/** 전환 타임라인: day → duskA(주황) → duskB(보라) → 밤. 시각은 전체 길이의 비율 */
const DUSK_KEYS = [0, 0.36, 0.7, 1] as const;
/** 형광등이 하나씩 꺼지는 구간(전환 비율) */
const LAMP_OFF = [0.32, 0.74] as const;

type PatchKind = 'sun' | 'sky';

export class LightRig {
  readonly hemi: THREE.HemisphereLight;
  /** 바닥광(방향 없음): 어떤 면도 순수 검정이 되지 않게(P-6 3). 밤 남색 / 낮 따뜻한 회백 */
  readonly fill: THREE.AmbientLight;
  /** 해·달 방향광 하나 (이름은 밤 기준으로 남겨 둔다) */
  readonly moon: THREE.DirectionalLight;
  readonly flash: THREE.SpotLight;
  /** 손전등을 가졌는가(T4-2-2). false 면 밤 프리셋의 손전등 세기가 0.4초쯤에 걸쳐 0 으로, true 면 되돌아온다. 기본 true */
  flashOn = true;
  private flashGain = 1;
  private beam: THREE.Mesh | null = null;
  readonly fog: THREE.Fog;
  /** 밤 달빛 방향(고정, CPU로 투영한 바닥 데칼용). 시간대별 실제 방향은 lightDir */
  readonly moonDir = new THREE.Vector3(-0.36, -0.52, -0.78).normalize();
  /** 지금 빛이 나아가는 방향(시간대에 따라 바뀜). SURFACE_UNIFORMS.uLightDir와 같은 객체 */
  readonly lightDir: THREE.Vector3 = SURFACE_UNIFORMS.uLightDir.value;
  current: Preset;
  private target: Preset;
  private act: Act = 2;
  private room = 'default';
  private tod: TimeOfDay = 'night';
  private tier: Tier;
  private patchMats: { m: THREE.ShaderMaterial; kind: PatchKind }[] = [];
  private shaftMats: THREE.ShaderMaterial[] = [];
  private skyMats: THREE.ShaderMaterial[] = [];
  private warmMats: THREE.Material[] = [];
  private shadowBox: THREE.Box3 | null = null;
  private shadowDir = new THREE.Vector3();
  private dusk: { t: number; dur: number; keys: Preset[]; room: string; act: Act; frozen?: boolean; done?: () => void } | null = null;
  private dust: THREE.Points;
  private dustMat: THREE.PointsMaterial;
  private time = 0;
  /** 지금 있는 방의 전등 밝기 0~1(T3-63, 깜빡임 포함). world 가 매 프레임 넣는다. 밤에만 듣는다(낮·아침은 extDay 만큼 줄어 0) */
  litK = 0;
  private litOver = new Map<string, LitOver>();
  private litMix: Preset;
  private shown: Preset;

  constructor(private scene: THREE.Scene, camera: THREE.Camera, private renderer: THREE.WebGLRenderer, tier: Tier) {
    patchShadowChunk();
    this.tier = tier;
    this.current = getPreset('default', this.act);
    this.target = copyPreset(this.current);
    this.litMix = copyPreset(this.current);
    this.shown = this.current;
    const p = this.current;
    this.hemi = new THREE.HemisphereLight(p.hemiSky, p.hemiGround, p.hemiInt);
    scene.add(this.hemi);
    this.fill = new THREE.AmbientLight(0x4c5278, 0.3);
    scene.add(this.fill);

    this.moon = new THREE.DirectionalLight(p.moonColor, p.moonInt);
    this.moon.shadow.mapSize.set(1024, 1024);
    this.moon.shadow.autoUpdate = false;       // T5-76: 건물은 멈춰 있다 → 그림자 지도는 shadowTick 이 필요할 때만 다시 그린다
    this.moon.shadow.bias = -0.0008;
    this.moon.shadow.normalBias = 0.02;
    this.moon.shadow.radius = 1.4;
    this.moon.shadow.camera.layers.enable(1);   // 그림자 전용 가림막(레이어 1)
    scene.add(this.moon, this.moon.target);

    // 플레이어 손전등은 차가운 흰색(따뜻한 빛은 교무부장님과 안전한 곳만, ART 3-1절·P-6 2). 가장자리를 끝까지 풀어 원이 잘리지 않게
    this.flash = new THREE.SpotLight(0xdce6ff, p.flashInt, 17, 0.56, 1.0, 1.6);   // 각 0.56: 가운데 웅덩이가 둥글게 뜨지 않게 넓고 옅게(T3-63 재작업)
    this.flash.position.set(0.18, -0.25, 0.1);
    this.flash.target.position.set(0, -0.6, -4);
    camera.add(this.flash, this.flash.target);
    if (LOOK2) { camera.add(this.beam = flashBeam()); this.flash.angle = 0.5; this.flash.penumbra = 1; this.flash.decay = 0.75; this.flash.distance = 24; this.flash.target.position.set(0, -0.35, -4); }

    this.fog = new THREE.Fog(p.fogColor, p.fogNear, p.fogFar);
    scene.fog = this.fog;
    scene.background = new THREE.Color(p.fogColor);
    renderer.shadowMap.type = THREE.PCFShadowMap;

    // 아침 햇살 속 먼지(ART_SIGNATURE 2-1절): setDustArea로 방 하나를 채운다. preset.dust가 0이면 숨김
    const n = 260, pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos[i * 3] = Math.random(); pos[i * 3 + 1] = Math.random(); pos[i * 3 + 2] = Math.random(); seed[i] = Math.random(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const cv = document.createElement('canvas'); cv.width = cv.height = 32;
    const cx = cv.getContext('2d')!; const gr = cx.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    cx.fillStyle = gr; cx.fillRect(0, 0, 32, 32);
    this.dustMat = new THREE.PointsMaterial({ map: new THREE.CanvasTexture(cv), size: 0.018, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    this.dust = new THREE.Points(g, this.dustMat);
    this.dust.visible = false; this.dust.frustumCulled = false; this.dust.renderOrder = 4;
    this.dust.userData.seed = seed; this.dust.userData.base = pos.slice();
    scene.add(this.dust);

    this.setTier(tier);
  }

  /** 해·달 그림자가 덮을 영역(월드 AABB). 현재 방과 그 앞 복도를 넣는다. */
  setShadowArea(box: THREE.Box3): void {
    this.shadowBox = box.clone();
    this.fitShadow();
  }

  private fitShadow(): void {
    const box = this.shadowBox;
    if (!box) return;
    const dir = this.lightDir;
    this.shadowDir.copy(dir);
    const center = box.getCenter(new THREE.Vector3());
    const dist = 40;
    this.moon.position.copy(center).addScaledVector(dir, -dist);
    this.moon.target.position.copy(center);
    this.moon.updateMatrixWorld(); this.moon.target.updateMatrixWorld();
    // 빛 공간에서 상자 꼭짓점을 감싸는 직교 범위
    const view = new THREE.Matrix4().lookAt(this.moon.position, center, new THREE.Vector3(0, 1, 0));
    const inv = view.clone().invert();
    const lb = new THREE.Box3();
    for (let i = 0; i < 8; i++) {
      const v = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z);
      lb.expandByPoint(v.sub(this.moon.position).applyMatrix4(inv));
    }
    // 해가 낮을수록 그림자 여드름(줄무늬)이 생긴다: 고도에 맞춰 bias를 키운다(밤 달빛 고도 31°에서는 STYLE 값 그대로)
    const e = Math.min(1, Math.max(0, -dir.y / 0.5));
    this.moon.shadow.bias = -0.0008 - 0.0014 * (1 - e);
    this.moon.shadow.normalBias = 0.02 + 0.05 * (1 - e);
    const cam = this.moon.shadow.camera;
    cam.left = lb.min.x; cam.right = lb.max.x; cam.bottom = lb.min.y; cam.top = lb.max.y;
    cam.near = 1; cam.far = dist * 2 + 20;
    cam.updateProjectionMatrix();
    this.moon.shadow.needsUpdate = true;
  }

  private shadowAge = 0;
  private readonly shadowPad = new THREE.Box3();
  /** 매 프레임: 그림자 범위 안에 사람이 있으면 두 프레임마다, 아니면 0.4초마다만(문짝·가구 상세가 바뀐 것) 그림자 지도를 다시 그린다. 범위·해 방향이 바뀌면 fitShadow 가 바로 */
  shadowTick(chars: readonly { root: THREE.Object3D }[]): void {
    const box = this.shadowBox;
    if (this.tier !== 'high' || !box) return;
    this.shadowAge++;
    const near = this.shadowPad.copy(box).expandByScalar(1);
    if (this.shadowAge >= 24 || (this.shadowAge >= 2 && chars.some((c) => c.root.visible && c.root.parent && near.containsPoint(c.root.position)))) this.moon.shadow.needsUpdate = true;
    if (this.moon.shadow.needsUpdate) this.shadowAge = 0;
  }

  /** 아침 먼지가 떠다닐 영역(보통 지금 교실) */
  setDustArea(box: THREE.Box3): void {
    const s = box.getSize(new THREE.Vector3());
    this.dust.position.copy(box.min); this.dust.scale.copy(s);
    this.dustMat.size = 0.018;
  }

  /** 바닥 창틀 빛 데칼 재질을 등록하면 프리셋 세기·색을 따라간다.
   *  userData.base = 기본 세기, userData.highScale = 고품질 배율(그림자 범위 안 = 0: 진짜 빛이 대신).
   *  처음 색이 달빛(#9DB8FF)이면 'sun'(시간대의 해·달 색), 아니면 'sky'(북쪽 창 등 하늘빛, skyPatchColor) */
  registerPatch(m: THREE.ShaderMaterial): void {
    const c = (m.uniforms.uColor?.value as THREE.Color | undefined)?.getHex();
    const kind: PatchKind = (m.userData.kind as PatchKind | undefined) ?? (c === 0x9db8ff || c === undefined ? 'sun' : 'sky');
    this.patchMats.push({ m, kind });
    this.apply(this.current);
  }
  /** 창에서 드는 빛줄기(shaftMaterial). userData.base = 기본 세기 */
  registerShaft(m: THREE.ShaderMaterial): void { this.shaftMats.push(m); this.apply(this.current); }
  /** 밤에만 켜지는 따뜻한 빛(교무실 대기 방의 창 시트지·천장등·복도로 새는 빛, T3-5). 세기 × warmK(밤 1, 낮·아침 0, 노을 보라 0.3).
   *  ShaderMaterial = uInt(userData.base, 저품질 userData.lowScale 배), MeshStandard = emissiveIntensity, MeshBasic = color 배율. 처음 값이 기본 */
  registerWarm(m: THREE.Material): void {
    const u = (m as THREE.ShaderMaterial).uniforms?.uInt;
    if (u) m.userData.base ??= u.value as number;
    else if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial) m.userData.base ??= (m as THREE.MeshStandardMaterial).emissiveIntensity;
    else if ((m as THREE.MeshBasicMaterial).color) m.userData.baseColor ??= (m as THREE.MeshBasicMaterial).color.clone();
    this.warmMats.push(m);
    this.apply(this.current);
  }
  /** 창 너머 하늘빛 번짐(계단실 등). uColor·uInt, userData.base */
  registerSkyGlow(m: THREE.ShaderMaterial): void { this.skyMats.push(m); this.apply(this.current); }

  setTier(t: Tier): void {
    this.tier = t;
    const high = t === 'high';
    this.renderer.shadowMap.enabled = high;
    this.moon.castShadow = high;
    this.moon.shadow.needsUpdate = true;
    this.moon.visible = high;
    this.apply(this.current);
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (!m) return;
      for (const mm of Array.isArray(m) ? m : [m]) mm.needsUpdate = true;
    });
  }

  get timeOfDay(): TimeOfDay { return this.tod; }
  /** 화면에 실제로 쓰인 값(전등 덧칠까지 섞인 것). 후처리는 이것을 읽는다 */
  get effective(): Preset { return this.shown; }
  /** 전환 진행(0~1), 전환 중이 아니면 -1 */
  get duskProgress(): number { return this.dusk ? Math.min(1, this.dusk.t / this.dusk.dur) : -1; }

  applyRoomPreset(type: string, instant = false): void {
    this.room = type;
    this.target = getPreset(type, this.act, this.tod);
    if (instant) { this.current = copyPreset(this.target); this.apply(this.current); }
  }

  /** 층이 바뀌면 막을 바꾼다(actOf(층)). 환경값은 약 2초에 걸쳐 보간된다(ART 3-2절) */
  setAct(a: Act, instant = false): void { this.act = a; this.applyRoomPreset(this.room, instant); }

  /** 시간대 바꾸기(약 2초 보간, instant면 즉시). 전환 중이면 전환을 멈춘다 */
  setTimeOfDay(tod: TimeOfDay, instant = false): void {
    this.dusk = null;
    this.tod = tod;
    SURFACE_UNIFORMS.uLampOff.value = 0;
    this.applyRoomPreset(this.room, instant);
  }

  /** 낮 → 밤 타임랩스(ART_SIGNATURE 2-1절, 기본 8초 = 시작 컷 12~20초): 하늘 주황 → 보라 → 남색, 창틀 그림자가 길어지다 사라지고 형광등이 하나씩 꺼진다.
   *  끝 값 = 지금 막·방의 밤 프리셋(시작 컷은 setAct(1) 뒤에 부른다). 손전등은 전환 내내 0이고 끝나는 순간(암전 안) 밤 값으로 켜진다.
   *  끝나면 시간대 = night, onDone 호출 */
  playDusk(duration = 8, onDone?: () => void): void {
    this.tod = 'day';
    this.dusk = { t: 0, dur: Math.max(0.1, duration), keys: this.duskKeys(), room: this.room, act: this.act, done: onDone };
  }
  /** 캡처·검수용: 전환의 한 순간(0~1)에 멈춘다 */
  freezeDusk(progress: number): void {
    this.dusk = { t: progress, dur: 1, keys: this.duskKeys(), room: this.room, act: this.act, frozen: true };
    this.stepDusk(0);
  }

  private duskKeys(): Preset[] {
    return [getPreset(this.room, this.act, 'day'), getPreset(this.room, this.act, 'duskA'), getPreset(this.room, this.act, 'duskB'), getPreset(this.room, this.act, 'night')];
  }

  private stepDusk(dt: number): void {
    const d = this.dusk!;
    const frozen = !!d.frozen;
    if (d.room !== this.room || d.act !== this.act) { d.keys = this.duskKeys(); d.room = this.room; d.act = this.act; }
    if (!frozen) d.t += dt;
    const s = Math.min(1, d.t / d.dur);
    let i = 0;
    const K: readonly number[] = DUSK_KEYS;
    while (i < 2 && s > (K[i + 1] ?? 1)) i++;
    const k0 = K[i] ?? 0, k1 = K[i + 1] ?? 1;
    const u = (s - k0) / (k1 - k0);
    const e = u * u * (3 - 2 * u);
    blend(this.current, d.keys[i]!, d.keys[i + 1]!, e, e);
    this.current.flashInt = 0;   // 앉아 있는 컷에서 손전등 원이 책상에 떠오르지 않게(T3-21)
    const lo = (s - LAMP_OFF[0]) / (LAMP_OFF[1] - LAMP_OFF[0]);
    SURFACE_UNIFORMS.uLampOff.value = Math.min(1, Math.max(0, lo));
    if (s >= 1 && !frozen) {
      const done = d.done;
      this.dusk = null; this.tod = 'night';
      this.target = getPreset(this.room, this.act, 'night');
      this.current = copyPreset(this.target);   // 끝 = 밤 프리셋 그대로(손전등 포함, 암전 뒤 B0에서 색이 튀지 않게)
      SURFACE_UNIFORMS.uLampOff.value = 0;
      done?.();
    }
  }

  update(dt: number): void {
    this.time += dt;
    this.flashGain += ((this.flashOn ? 1 : 0) - this.flashGain) * (1 - Math.exp(-dt * 6));
    if (this.dusk) this.stepDusk(dt);
    else {
      const kn = 1 - Math.exp(-dt * 2.5), kc = 1 - Math.exp(-dt * 1.6);
      blend(this.current, this.current, this.target, kn, kc);
    }
    this.apply(this.current);
    if (this.dust.visible) {
      // 느리게 떠오르고 맴돈다(공기 중 먼지). 위치는 상자 안 0~1 좌표
      const a = this.dust.geometry.getAttribute('position') as THREE.BufferAttribute;
      const base = this.dust.userData.base as Float32Array, seed = this.dust.userData.seed as Float32Array;
      const t = this.time;
      for (let i = 0; i < seed.length; i++) {
        const sd = seed[i] ?? 0, bx = base[i * 3] ?? 0, by = base[i * 3 + 1] ?? 0, bz = base[i * 3 + 2] ?? 0;
        a.setXYZ(i, bx + Math.sin(t * 0.13 + sd * 40) * 0.015, (by + t * 0.004 * (0.5 + sd)) % 1, bz + Math.cos(t * 0.11 + sd * 31) * 0.015);
      }
      a.needsUpdate = true;
    }
  }

  private apply(base: Preset): void {
    const high = this.tier === 'high';
    let p = base;
    const lk = this.litK * (1 - Math.min(1, Math.max(0, base.extDay)));
    if (lk > 0.002) {
      let o = this.litOver.get(this.room);
      if (!o) { o = litOverOf(this.room); this.litOver.set(this.room, o); }
      p = this.litMix;
      blend(p, base, base, 0, 0);
      for (const [k, v] of o.n) p[k] = base[k] + (v - base[k]) * lk;
      for (const [k, c] of o.c) p[k].copy(base[k]).lerp(c, lk);
    }
    this.shown = p;
    this.renderer.toneMappingExposure = p.exposure;
    this.hemi.color.copy(p.hemiSky); this.hemi.groundColor.copy(p.hemiGround);
    this.hemi.intensity = high ? p.hemiInt : p.low_hemiInt;
    this.fill.color.copy(p.fillColor);
    this.fill.intensity = high ? p.fillHigh : p.fillLow;         // 저품질은 후처리(어둠 들어올림)가 없어서 조금 더
    this.moon.color.copy(p.moonColor);
    this.moon.intensity = high ? p.moonInt : p.low_moonInt;
    this.lightDir.copy(p.lightDir);
    if (this.shadowBox && this.shadowDir.distanceToSquared(this.lightDir) > 1e-8) this.fitShadow();
    this.fog.color.copy(p.fogColor); this.fog.near = p.fogNear; this.fog.far = p.fogFar;
    (this.scene.background as THREE.Color).copy(p.fogColor);
    this.flash.intensity = p.flashInt * this.flashGain;
    if (this.beam) { const k = this.flash.intensity / 4.4; this.beam.visible = k > 0.02; (this.beam.material as THREE.ShaderMaterial).uniforms.uK!.value = k; }
    SURFACE_UNIFORMS.uNightK.value = p.desatK;
    SURFACE_UNIFORMS.uDay.value = p.extDay;
    SURFACE_UNIFORMS.uLampK.value = p.lampK * 2.4;
    SKY_UNIFORMS.uTop.value.copy(p.skyTop); SKY_UNIFORMS.uHor.value.copy(p.skyHor); SKY_UNIFORMS.uSunC.value.copy(p.sunGlow);
    SKY_UNIFORMS.uSun.value.copy(p.lightDir).negate();
    SKY_UNIFORMS.uStars.value = p.stars; SKY_UNIFORMS.uMoonVis.value = p.moonVis; SKY_UNIFORMS.uCity.value = p.cityGlow;
    for (const { m, kind } of this.patchMats) {
      const u = m.uniforms.uInt; const base = m.userData.base as number;
      const k = high ? (m.userData.highScale as number ?? 0) : p.low_patch / 0.55;
      if (kind === 'sun') { m.uniforms.uColor!.value.copy(p.patchColor); if (u) u.value = base * k * p.patchK; }
      else { m.uniforms.uColor!.value.copy(p.skyPatchColor); if (u) u.value = base * (high ? k : 2.4 * k); }   // 저품질: 북쪽 창 바닥 빛이 사라져 복도가 단색 평면이 됐다(T5-2a, Neon 1단계)
    }
    for (const m of this.shaftMats) { m.uniforms.uColor!.value.copy(p.patchColor); m.uniforms.uInt!.value = (m.userData.base as number) * p.shaftK; }
    for (const m of this.skyMats) { m.uniforms.uColor!.value.copy(p.winGlow); m.uniforms.uInt!.value = (m.userData.base as number) * p.winGlowK / 1.6; }
    for (const m of this.warmMats) {
      const k = Math.max(0, p.warmK);
      const u = (m as THREE.ShaderMaterial).uniforms?.uInt;
      if (u) u.value = (m.userData.base as number) * k * (high ? 1 : (m.userData.lowScale as number | undefined) ?? 1);
      else if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial) (m as THREE.MeshStandardMaterial).emissiveIntensity = (m.userData.base as number) * k;
      else if (m.userData.baseColor) { (m as THREE.MeshBasicMaterial).color.copy(m.userData.baseColor as THREE.Color).multiplyScalar(k); m.visible = k > 0.02; }   // 낮: 꺼진 등은 숨겨 아래 형광등(lampTube)이 보이게
    }
    this.dust.visible = p.dust > 0.01;
    this.dustMat.opacity = 0.55 * p.dust * (high ? 1 : 0.7);
    this.dustMat.color.copy(p.patchColor);
  }
}

/** 손전등 빛줄기(T5-77): 카메라 오른쪽 아래에서 앞으로 퍼지는 옅은 원뿔. 결이 천천히 흐른다 */
function flashBeam(): THREE.Mesh {
  const L = 6.5, g = new THREE.CylinderGeometry(0.03, L * 0.42, L, 24, 1, true).translate(0, -L / 2, 0).rotateX(Math.PI / 2);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uK: { value: 0 } },
    vertexShader: 'varying float vD; varying vec3 vN; varying vec3 vP; void main(){ vD = -position.z / 6.5; vN = normalize(normalMatrix * normal); vec4 q = modelViewMatrix * vec4(position, 1.0); vP = q.xyz; gl_Position = projectionMatrix * q; }',
    fragmentShader: 'uniform float uK; varying float vD; varying vec3 vN; varying vec3 vP; void main(){ float d = clamp(vD, 0.0, 1.0); float e = clamp(abs(dot(normalize(vN), normalize(vP))), 0.0, 1.0); float a = e * e * smoothstep(0.02, 0.14, d) * (1.0 - d) * (1.0 - d); gl_FragColor = vec4(vec3(0.72, 0.8, 1.0) * a * uK * 0.09, 1.0); }',
  });
  const b = new THREE.Mesh(g, m);
  b.position.set(0.18, -0.25, 0.1); b.lookAt(-0.18, 0.35 - 0.25, 4.1); b.rotation.set(-0.085, 0.044, 0); b.frustumCulled = false; b.renderOrder = 5;
  return b;
}
