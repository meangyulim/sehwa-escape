// art 모듈의 바깥 창구 (CONTRACTS 1절). world·client는 이것만 쓴다:
//   art.applyRoomPreset(roomType), art.materials, art.createCharacter(kind)
import * as THREE from 'three';
import { createMaterials, type Materials } from './materials';
import { LightRig, type Act } from './lighting';
import { Post } from './post';
import { quality, type Tier } from './quality';
import { createCharacter as makeChar, type CharKind, type CharOpts, type Character } from './characters';
import { SURFACE_UNIFORMS } from './surface';

export interface Art {
  readonly materials: Materials;
  readonly rig: LightRig;
  readonly tier: Tier;
  applyRoomPreset(roomType: string): void;
  /** 층이 바뀔 때: 1 = 5F~4F, 2 = 3F~2F, 3 = 1F~B1 (ART 3-2절 컬러 스크립트, 2초 보간) */
  setAct(act: Act): void;
  createCharacter(kind: CharKind, opts?: CharOpts): Character;
  /** 현재 층 바닥 높이 (재질의 접지 어둠 기준) */
  setFloorY(y: number): void;
  setTier(t: Tier): void;
  resize(w: number, h: number): void;
  frame(dt: number, time: number): void;
}

/** 품질별 캐릭터 조정. 랜턴 점광은 위험 신호라 저품질에서도 켠다. 림은 얼굴만 또렷하게(몸은 약하게), 저품질은 조금 키운다 */
function tierChar(c: Character, t: Tier): void {
  type U = { uRimStr: { value: number } } | undefined;
  const body = c.material.userData.surface as U, face = c.faceMaterial.userData.surface as U;
  const high = t === 'high';
  if (c.warmLight) {
    if (body) body.uRimStr.value = high ? 0.06 : 0.09;
    if (face) face.uRimStr.value = high ? 0.18 : 0.24;
  }
  const g = c.glowDecal?.uniforms.uInt;
  if (g) g.value = high ? 0.05 : 0.09;
}

export function createArt(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): Art {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const materials = createMaterials();
  const rig = new LightRig(scene, camera, renderer, quality.tier);
  const post = new Post(renderer, scene, camera, quality.tier);
  const chars: Character[] = [];

  const pixelRatio = (t: Tier) => Math.min(window.devicePixelRatio, t === 'high' ? 1.5 : 1);
  const api: Art = {
    materials, rig,
    get tier() { return quality.tier; },
    applyRoomPreset(type) { rig.applyRoomPreset(type); },
    setAct(a) { rig.setAct(a); },
    createCharacter(kind, opts) {
      const c = makeChar(kind, opts);
      chars.push(c);
      tierChar(c, quality.tier);
      return c;
    },
    setFloorY(y) { SURFACE_UNIFORMS.uFloorY.value = y; },
    setTier(t) { quality.set(t); },
    resize(w, h) {
      renderer.setPixelRatio(pixelRatio(quality.tier));
      renderer.setSize(w, h);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      post.setSize(w, h);
    },
    frame(dt, time) {
      rig.update(dt);
      post.render(rig.current, time);
    },
  };
  quality.onChange((t) => {
    rig.setTier(t); post.setTier(t);
    for (const c of chars) tierChar(c, t);
    api.resize(window.innerWidth, window.innerHeight);
  });
  return api;
}

export { quality } from './quality';
export type { Tier } from './quality';
export type { Character, CharKind, CharState, ChaserExpr } from './characters';
export type { Act } from './lighting';
