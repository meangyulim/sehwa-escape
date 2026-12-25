// art 모듈의 바깥 창구 (CONTRACTS 1절). world·client는 이것만 쓴다:
//   art.applyRoomPreset(roomType), art.materials, art.createCharacter(kind)
import * as THREE from 'three';
import { createMaterials, texturesReady, type Materials } from './materials';
import { LightRig, type Act, type TimeOfDay } from './lighting';
import { Post } from './post';
import { budgetRatio, quality, type Tier } from './quality';
import { createCharacter as makeChar, type CharKind, type CharOpts, type Character } from './characters';
import { SURFACE_UNIFORMS } from './surface';

const SCREEN_NIGHT = new THREE.Color(0x0d1117), SCREEN_DAY = new THREE.Color(0x3a414b);

export interface Art {
  readonly materials: Materials;
  readonly rig: LightRig;
  readonly tier: Tier;
  applyRoomPreset(roomType: string): void;
  /** 층이 바뀔 때: 1 = 6F~4F, 2 = 3F~2F, 3 = 1F~B1 — `actOf(floorId)` (ART 3-2절 컬러 스크립트, 2초 보간, instant면 즉시).
   *  시작 컷(5F)은 setTimeOfDay('day', true) 전에 setAct(1, true) */
  setAct(act: Act, instant?: boolean): void;
  /** 시간대(ART_SIGNATURE 2-1절): 'day' 시작 컷의 낮 · 'morning' 아침 한 컷 · 'night' 본 게임. 약 2초 보간(instant면 즉시).
   *  낮·아침에는 교무부장님이 랜턴 대신 서류철을 든다(createCharacter로 만든 캐릭터 전부) */
  setTimeOfDay(tod: TimeOfDay, instant?: boolean): void;
  /** 낮 → 밤 타임랩스(기본 8초 = 시작 컷 12~20초, STYLE 1-1절). 끝 = 지금 막·방의 밤 프리셋 그대로, onDone 호출. 교무부장님은 끝날 때 랜턴으로 바뀐다 */
  playDusk(duration?: number, onDone?: () => void): void;
  createCharacter(kind: CharKind, opts?: CharOpts): Character;
  /** 만든 캐릭터를 없앤다(모습·조가 바뀌어 새로 만들 때) */
  removeCharacter(c: Character): void;
  /** 현재 층 바닥 높이 (재질의 접지 어둠 기준) */
  setFloorY(y: number): void;
  /** 손전등을 켜고 끈다(T4-2-2, 조가 손전등 보상을 얻었는가). 기본 켜짐 — 게임 밤에서만 끈다 */
  setFlashlight(on: boolean): void;
  setTier(t: Tier): void;
  resize(w: number, h: number): void;
  frame(dt: number, time: number): void;
  /** 장면의 모든 셰이더를 병렬로 미리 컴파일한다(T3-21d). 준비 전 그리면 메인 스레드가 수 초 멈추므로 첫 화면 전에 기다린다.
   *  끝나면 화면에 안 보이게 한 번 그려 후처리·그림자 셰이더도 만든다(이것은 짧게 멈춘다: 검은 화면 동안 부를 것) */
  compile(): Promise<void>;
  /** 물체 하나(미리 지은 층 등, 숨겨져 있어도 됨)의 셰이더만 장면 조명 기준으로 병렬 컴파일한다(T5-33). 화면은 그리지 않는다 */
  compileObject(obj: THREE.Object3D): Promise<void>;
}

/** 품질별 캐릭터 조정. 랜턴 점광은 위험 신호라 저품질에서도 켠다. 림은 얼굴만 또렷하게(몸은 약하게), 저품질은 조금 키운다 */
function tierChar(c: Character, t: Tier): void {
  type U = { uRimStr: { value: number } } | undefined;
  const body = c.material.userData.surface as U, face = c.faceMaterial.userData.surface as U, hair = c.hairMaterial.userData.surface as U;
  const high = t === 'high';
  if (c.warmLight) {
    if (body) body.uRimStr.value = high ? 0.06 : 0.09;
    if (hair) hair.uRimStr.value = high ? 0.06 : 0.09;
    if (face) face.uRimStr.value = high ? 0.18 : 0.24;
  }
  c.setLowTier(t === 'low');
  const g = c.glowDecal?.uniforms.uInt;
  if (g) g.value = high ? 0.05 : 0.09;
}

export function createArt(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): Art {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const materials = createMaterials();
  const rig = new LightRig(scene, camera, renderer, quality.tier);
  const post = new Post(renderer, scene, camera, quality.tier);
  // 교무실(대기 방)의 따뜻한 빛: 밤에만(warmK). 창 시트지·천장등·스탠드 갓
  for (const m of [materials.warmFrost, materials.officeGlow, materials.milkGlass]) rig.registerWarm(m);
  const chars: Character[] = [];

  const pixelRatio = (t: Tier, w: number, h: number) => budgetRatio(window.devicePixelRatio, t === 'high' ? 1.5 : 1, w, h);
  const api: Art = {
    materials, rig,
    get tier() { return quality.tier; },
    applyRoomPreset(type) { rig.applyRoomPreset(type); },
    setAct(a, instant = false) { rig.setAct(a, instant); },
    setTimeOfDay(tod, instant = false) {
      rig.setTimeOfDay(tod, instant);
      for (const c of chars) if (c.kind === 'chaser') c.setCarry(tod === 'night' ? 'lantern' : 'folder');
    },
    playDusk(duration = 8, onDone) {
      const chs = chars.filter((c) => c.kind === 'chaser');
      for (const c of chs) c.setCarry('folder');
      rig.playDusk(duration, () => { for (const c of chs) c.setCarry('lantern'); onDone?.(); });
    },
    createCharacter(kind, opts) {
      const c = makeChar(kind, opts);
      chars.push(c);
      tierChar(c, quality.tier);
      if (c.kind === 'chaser') c.setCarry(rig.timeOfDay === 'night' && rig.duskProgress < 0 ? 'lantern' : 'folder');
      return c;
    },
    removeCharacter(c) { const i = chars.indexOf(c); if (i >= 0) chars.splice(i, 1); c.dispose(); },
    setFloorY(y) { SURFACE_UNIFORMS.uFloorY.value = y; },
    setTier(t) { quality.set(t); },
    resize(w, h) {
      renderer.setPixelRatio(pixelRatio(quality.tier, w, h) * quality.scale);
      renderer.setSize(w, h);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      post.setSize(w, h);
    },
    setFlashlight(on) { rig.flashOn = on; },
    frame(dt, time) {
      rig.update(dt);
      rig.shadowTick(chars);
      // 창 너머 하늘빛 판(계단실 층참 창 등): 밤 달빛 → 낮 흰 하늘
      materials.moonGlow.color.copy(rig.effective.winGlow).multiplyScalar(rig.effective.winGlowK);
      materials.skyWin.color.copy(materials.moonGlow.color);
      // 꺼진 TV·모니터 화면(T5-2a r3): 낮·아침에는 방 빛이 비쳐 회남색, 밤에는 거의 검정(저품질 아침에 구멍처럼 보였다)
      materials.screen.emissive.copy(SCREEN_NIGHT).lerp(SCREEN_DAY, SURFACE_UNIFORMS.uDay.value);
      post.render(rig.effective, time);
    },
    async compileObject(obj) {
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(post.sceneTarget);   // 프로그램 키는 지금 대상에서 정해진다(compile 과 같은 이유)
      const ready = renderer.compileAsync(obj, camera, scene);
      renderer.setRenderTarget(prev);
      await ready;
    },
    async compile() {
      // 타일 텍스처가 늦게 오면 그때 셰이더가 다시 만들어진다(컷 도중 멈춤) → 받을 때까지(최대 5초) 기다린다
      await Promise.race([texturesReady, new Promise((r) => setTimeout(r, 5000))]);
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(post.sceneTarget);   // 프로그램 키(출력 색공간·톤매핑)는 지금 대상에서 정해진다
      // 후처리 재질은 전체 화면 삼각형(위치·uv만, 법선 없음)과 같은 속성의 판으로 컴파일해야 키가 같다
      const passes = new THREE.Scene(), quad = new THREE.BufferGeometry();
      quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3));
      quad.setAttribute('uv', new THREE.Float32BufferAttribute([0, 2, 0, 0, 2, 0], 2));
      for (const m of post.passMaterials) passes.add(new THREE.Mesh(quad, m));
      const ready = Promise.all([renderer.compileAsync(scene, camera), renderer.compileAsync(passes, camera)]);
      renderer.setRenderTarget(prev);
      await ready;
      quad.dispose();
      if (!renderer.getContext().isContextLost()) post.render(rig.current, 0);   // 남은 것(그림자 깊이·화면 출력 셰이더 2개)은 여기서 짧게 만든다
    },
  };
  quality.onScale(() => api.resize(window.innerWidth, window.innerHeight));
  quality.onChange((t) => {
    rig.setTier(t); post.setTier(t);
    for (const c of chars) tierChar(c, t);
    api.resize(window.innerWidth, window.innerHeight);
  });
  return api;
}

export { quality } from './quality';
export type { Tier } from './quality';
export type { Character, CharKind, CharState, ChaserExpr, Carry } from './characters';
export type { Act, TimeOfDay, Preset } from './lighting';
export { actOf } from './lighting';
