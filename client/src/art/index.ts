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

/** 품질별 캐릭터 조정. 랜턴 점광은 위험 신호라 저품질에서도 켠다(그림자만 없음). 저품질은 림을 조금 키운다 */
function tierChar(c: Character, t: Tier): void {
  const u = c.material.userData.surface as { uRimStr: { value: number } } | undefined;
  if (c.warmLight && u) u.uRimStr.value = t === 'high' ? 0.22 : 0.3;
  const g = c.glowDecal?.uniforms.uInt;
  if (g) g.value = t === 'high' ? 0.04 : 0.08;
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
      // 랜턴 그림자는 가까울 때만 갱신 (멀면 마지막 맵 유지, 6면 렌더 생략)
      for (const c of chars) {
        if (!c.warmLight?.castShadow) continue;
        const near = c.root.position.distanceTo(camera.position) < 16;
        c.warmLight.shadow.autoUpdate = near;
      }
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
export type { Character, CharKind, CharState } from './characters';
export type { Act } from './lighting';
