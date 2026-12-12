// 조명 리그: 환경광(반구) + 달빛(그림자) + 손전등 + 방 단위 프리셋(lightPresets.json) + 안개.
import * as THREE from 'three';
import presetsJson from './lightPresets.json';
import type { Tier } from './quality';

export interface Preset {
  exposure: number; hemiSky: string; hemiGround: string; hemiInt: number;
  moonColor: string; moonInt: number; fogColor: string; fogNear: number; fogFar: number;
  flashInt: number; bloomStrength: number; bloomRadius: number; bloomThreshold: number;
  vignette: number; grain: number; low_hemiInt: number; low_moonInt: number; low_patch: number;
}
type PresetTable = Record<string, Partial<Preset> | string>;
const TABLE = presetsJson as unknown as PresetTable;
/** 막(층 묶음)별 환경색 (ART 3-2절 컬러 스크립트): 1 = 5F~4F, 2 = 3F~2F, 3 = 1F~B1 */
export type Act = 1 | 2 | 3;

export function getPreset(type: string, act: Act = 2): Preset {
  const base = TABLE.default as Preset;
  const over = TABLE[type];
  const a = TABLE[`act${act}`];
  return { ...base, ...(typeof a === 'object' ? a : {}), ...(typeof over === 'object' ? over : {}) };
}

// 달빛 그림자 범위 밖은 '달빛 없음'으로 처리한다(빛 새는 것 방지). 범위 밖 방은 바닥 빛 데칼로 대신한다.
let shadowPatched = false;
function patchShadowChunk(): void {
  if (shadowPatched) return;
  shadowPatched = true;
  const c = THREE.ShaderChunk as unknown as Record<string, string>;
  const src = c.shadowmap_pars_fragment ?? '';
  // 2D 그림자(PCF)만 바꾼다. 점광 그림자는 쓰지 않는다.
  c.shadowmap_pars_fragment = src.replace(/(float getShadow\([^)]*\) \{\s*float shadow = )1\.0;/g, '$10.0;');
}

export class LightRig {
  readonly hemi: THREE.HemisphereLight;
  /** 남색 바닥광(방향 없음): 어떤 면도 순수 검정이 되지 않게(P-6 3). 천장·나무 패널처럼 반구광이 약한 면을 받친다 */
  readonly fill: THREE.AmbientLight;
  readonly moon: THREE.DirectionalLight;
  readonly flash: THREE.SpotLight;
  readonly fog: THREE.Fog;
  /** 달빛 방향(빛이 나아가는 쪽, 정규화) */
  readonly moonDir = new THREE.Vector3(-0.36, -0.52, -0.78).normalize();
  current: Preset;
  private target: Preset;
  private act: Act = 2;
  private room = 'default';
  private col = { sky: new THREE.Color(), ground: new THREE.Color(), fog: new THREE.Color() };
  private tier: Tier;
  private patchMats: THREE.ShaderMaterial[] = [];

  constructor(private scene: THREE.Scene, camera: THREE.Camera, private renderer: THREE.WebGLRenderer, tier: Tier) {
    patchShadowChunk();
    this.tier = tier;
    this.current = getPreset('default', this.act);
    this.target = this.current;
    const p = this.current;
    this.col.sky.set(p.hemiSky); this.col.ground.set(p.hemiGround); this.col.fog.set(p.fogColor);
    this.hemi = new THREE.HemisphereLight(p.hemiSky, p.hemiGround, p.hemiInt);
    scene.add(this.hemi);
    this.fill = new THREE.AmbientLight(0x4c5278, 0.3);
    scene.add(this.fill);

    this.moon = new THREE.DirectionalLight(p.moonColor, p.moonInt);
    this.moon.shadow.mapSize.set(1024, 1024);
    this.moon.shadow.bias = -0.0008;
    this.moon.shadow.normalBias = 0.02;
    this.moon.shadow.radius = 1.4;
    this.moon.shadow.camera.layers.enable(1);   // 그림자 전용 가림막(레이어 1)
    scene.add(this.moon, this.moon.target);

    // 플레이어 손전등은 차가운 흰색(따뜻한 빛은 교무부장님과 안전한 곳만, ART 3-1절·P-6 2). 가장자리를 끝까지 풀어 원이 잘리지 않게
    this.flash = new THREE.SpotLight(0xdce6ff, p.flashInt, 17, 0.5, 1.0, 1.6);
    this.flash.position.set(0.18, -0.25, 0.1);
    this.flash.target.position.set(0, -0.6, -4);
    camera.add(this.flash, this.flash.target);

    this.fog = new THREE.Fog(p.fogColor, p.fogNear, p.fogFar);
    scene.fog = this.fog;
    scene.background = new THREE.Color(p.fogColor);
    renderer.shadowMap.type = THREE.PCFShadowMap;
    this.setTier(tier);
  }

  /** 달빛 그림자가 덮을 영역(월드 AABB). 현재 방과 그 앞 복도를 넣는다. */
  setShadowArea(box: THREE.Box3): void {
    const center = box.getCenter(new THREE.Vector3());
    const dist = 40;
    this.moon.position.copy(center).addScaledVector(this.moonDir, -dist);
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
    const cam = this.moon.shadow.camera;
    cam.left = lb.min.x; cam.right = lb.max.x; cam.bottom = lb.min.y; cam.top = lb.max.y;
    cam.near = 1; cam.far = dist * 2 + 20;
    cam.updateProjectionMatrix();
    this.moon.shadow.needsUpdate = true;
  }

  /** 저품질 바닥 빛 데칼 재질을 등록하면 프리셋 세기를 따라간다. */
  registerPatch(m: THREE.ShaderMaterial): void { this.patchMats.push(m); }

  setTier(t: Tier): void {
    this.tier = t;
    const high = t === 'high';
    this.renderer.shadowMap.enabled = high;
    this.moon.castShadow = high;
    this.moon.visible = high;
    this.apply(this.current);
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (!m) return;
      for (const mm of Array.isArray(m) ? m : [m]) mm.needsUpdate = true;
    });
  }

  applyRoomPreset(type: string, instant = false): void {
    this.room = type;
    this.target = getPreset(type, this.act);
    if (instant) {
      this.current = this.target;
      this.col.sky.set(this.current.hemiSky); this.col.ground.set(this.current.hemiGround); this.col.fog.set(this.current.fogColor);
      this.apply(this.current);
    }
  }

  /** 층이 바뀌면 막을 바꾼다. 환경값은 약 2초에 걸쳐 보간된다(ART 3-2절) */
  setAct(a: Act, instant = false): void { this.act = a; this.applyRoomPreset(this.room, instant); }

  update(dt: number): void {
    const k = 1 - Math.exp(-dt * 2.5);
    const c = this.current, t = this.target;
    const lerp = (a: number, b: number) => a + (b - a) * k;
    this.current = { ...t,
      exposure: lerp(c.exposure, t.exposure), hemiInt: lerp(c.hemiInt, t.hemiInt), moonInt: lerp(c.moonInt, t.moonInt),
      fogNear: lerp(c.fogNear, t.fogNear), fogFar: lerp(c.fogFar, t.fogFar), flashInt: lerp(c.flashInt, t.flashInt),
      low_hemiInt: lerp(c.low_hemiInt, t.low_hemiInt), low_patch: lerp(c.low_patch, t.low_patch),
      vignette: lerp(c.vignette, t.vignette), bloomStrength: lerp(c.bloomStrength, t.bloomStrength) };
    const kc = 1 - Math.exp(-dt * 1.6);
    this.col.sky.lerp(new THREE.Color(t.hemiSky), kc); this.col.ground.lerp(new THREE.Color(t.hemiGround), kc); this.col.fog.lerp(new THREE.Color(t.fogColor), kc);
    this.apply(this.current);
  }

  private apply(p: Preset): void {
    const high = this.tier === 'high';
    this.renderer.toneMappingExposure = p.exposure;
    this.hemi.color.copy(this.col.sky); this.hemi.groundColor.copy(this.col.ground);
    this.hemi.intensity = high ? p.hemiInt : p.low_hemiInt;
    this.fill.intensity = high ? 0.35 : 0.85;         // 저품질은 후처리(어둠 들어올림)가 없어서 조금 더
    this.moon.color.set(p.moonColor);
    this.moon.intensity = high ? p.moonInt : p.low_moonInt;
    this.fog.color.copy(this.col.fog); this.fog.near = p.fogNear; this.fog.far = p.fogFar;
    (this.scene.background as THREE.Color).copy(this.col.fog);
    this.flash.intensity = p.flashInt;
    for (const m of this.patchMats) {
      const u = m.uniforms.uInt; const base = m.userData.base as number;
      if (u) u.value = base * (high ? (m.userData.highScale as number ?? 0) : p.low_patch / 0.55);
    }
  }
}
