// "단순한 형태, 풍부한 표면"(ART 2절 2번)을 셰이더로 처리한다.
// MeshStandardMaterial에 월드 좌표 기반 미세 변화(얼룩·결·러프니스), 바닥 접지 어둠, 밤 채도 감소, 림라이트를 주입한다.
// 텍스처(tex-*.webp)가 생기면 map으로 곱해지고, 이 주입은 그대로 위에 얹힌다.
import * as THREE from 'three';
import { CEIL_TILES, LOOK2, LOOK_FN, LOOK_PARS, LOOK_SHADE, LOOK_UNIFORMS } from './look';

export type Pattern = 'none' | 'planks' | 'terrazzo' | 'panel' | 'paint' | 'grain' | 'brick' | 'tiles';

export interface SurfaceOpts {
  pattern?: Pattern;
  noise?: number;        // 알베도 얼룩 세기 (0~0.3)
  noiseScale?: number;   // 얼룩 주파수 (1/m)
  rough?: number;        // 러프니스 변화 세기
  contact?: number;      // 벽·가구 아래쪽 접지 어둠 (0~0.6)
  desat?: number;        // 밤 채도 감소 (ART 3절: 0.3)
  rim?: THREE.ColorRepresentation;
  rimStr?: number;
  rimPow?: number;
  /** 직접광 상한(조도 기준, 0=끔). 캐릭터가 바로 앞 랜턴에 하얗게 타지 않게: 받는 빛만 자르고 색 차이(흰 이너 vs 진회색 재킷)는 그대로 둔다 */
  lightCap?: number;
  /** 알베도 곱(색). uDay(창밖 낮 비율)로 밤 값 ↔ 낮 값을 섞는다. 캐릭터 색을 시간대마다 원화에 맞추는 용(T5-65). 기본 흰색 = 그대로 */
  tintNight?: THREE.ColorRepresentation;
  tintDay?: THREE.ColorRepresentation;
  /** 낮 보충광: 알베도 × 값을 간접 난반사에 더한다(× uDay). 실내 낮에 캐릭터 앞면이 칙칙하게 죽지 않게(T5-65). 기본 0 */
  dayFill?: number;
}

/** 전 재질 공용 uniform. uFloorY = 현재 층 바닥 높이(접지 어둠 기준).
 *  나머지는 시간대(낮·전환·아침·밤)를 조명 리그가 매 프레임 쓴다(lighting.ts apply):
 *  uNightK 밤 채도 감소·림 세기 계수(밤 1, 낮 0) · uDay 창밖 풍경 낮 색 비율 · uLampK 형광등 발광 · uLampOff 형광등 끄기 진행(0~1, 씨앗보다 크면 꺼짐)
 *  uLightDir 해·달 빛이 나아가는 방향(창틀 바닥 빛 투영) */
export const SURFACE_UNIFORMS = {
  uFloorY: { value: 0 },
  uNightK: { value: 1 },
  uDay: { value: 0 },
  uLampK: { value: 0 },
  uLampOff: { value: 0 },
  uLightDir: { value: new THREE.Vector3(-0.36, -0.52, -0.78).normalize() },
  /** 얼룩 무늬 한 장(아래 noiseTexture) */
  uNoiseTex: { value: noiseTexture() as THREE.Texture },
};

/** 표면 얼룩·결의 원천(T5-77). 예전에는 화소마다 해시 수십 번(얼룩 3겹 + 거칠기 + 무늬)을 계산했다 → 반복 무늬 한 장을 읽는다: 태블릿 GPU 부담이 크게 줄고, 밉맵 덕에 먼 바닥이 자글거리지 않는다.
 *  64칸 값 잡음, 칸마다 4화소, 이음매 없이 반복 */
function noiseTexture(): THREE.DataTexture {
  const C = 64, S = 256, k = S / C, v = new Float32Array(C * C), d = new Uint8Array(S * S);
  let s = 20261222; for (let i = 0; i < v.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; v[i] = s / 4294967296; }
  const at = (x: number, y: number) => v[((y + C) % C) * C + ((x + C) % C)]!;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const fx = x / k, fy = y / k, i = Math.floor(fx), j = Math.floor(fy); let u = fx - i, w = fy - j; u = u * u * (3 - 2 * u); w = w * w * (3 - 2 * w);
    d[y * S + x] = Math.round(255 * ((at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - w) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * w));
  }
  const t = new THREE.DataTexture(d, S, S, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/** 하늘 구 uniform(창밖 하늘, lookdev/exterior.ts sky). 조명 리그가 프리셋으로 매 프레임 쓴다.
 *  uSun = 해(빛이 오는 쪽) 방향, uSunC = 해 쪽 하늘 번짐 색, uStars·uMoonVis·uCity = 별·달·도시 불빛 세기 */
export const SKY_UNIFORMS = {
  uTop: { value: new THREE.Color(0x070c18) },
  uHor: { value: new THREE.Color(0x22335a) },
  uSunC: { value: new THREE.Color(0) },
  uSun: { value: new THREE.Vector3(0, 1, 0) },
  uStars: { value: 1 },
  uMoonVis: { value: 1 },
  uCity: { value: 1 },
};

export const NIGHT_DESAT = 0.3;

const NOISE = /* glsl */ `
float sh_hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
uniform sampler2D uNoiseTex;
float sh_noise(vec3 x){ return texture2D(uNoiseTex, (x.xz + x.y * vec2(0.37, 0.71)) / 64.0).r; }
float sh_fbm(vec3 p){ return 0.55*sh_noise(p) + 0.3*sh_noise(p*2.03+7.1) + 0.15*sh_noise(p*4.07+3.3); }
`;

const PATTERN_GLSL: Record<Pattern, string> = {
  none: 'float pat = 1.0;',
  paint: 'float pat = 1.0 - 0.05*sh_noise(sp*vec3(0.6,2.5,0.6));',
  // 교실 나무무늬 장판: 폭 0.18m 판, 길이 1.2m, 판마다 색 차이 + 이음매 + 결
  planks: `
    float pw = 0.18; float row = floor(sp.z/pw);
    float off = sh_hash2(vec2(row, 3.1))*1.2;
    float seg = floor((sp.x+off)/1.2);
    float tint = sh_hash2(vec2(row, seg));
    float fz = fract(sp.z/pw); float fx = fract((sp.x+off)/1.2);
    float seam = smoothstep(0.0, 0.035, min(fz, 1.0-fz)) * smoothstep(0.0, 0.006, min(fx, 1.0-fx));
    float grain = sh_noise(vec3(sp.x*1.5, 0.0, sp.z*60.0 + row*13.0));
    float pat = (0.9 + 0.16*tint) * mix(0.72, 1.0, seam) * (0.94 + 0.1*grain);`,
  // 복도 테라조: 잔 점무늬 + 1.2m 줄눈
  terrazzo: `
    float chip = sh_noise(sp*38.0);
    float chip2 = sh_noise(sp*61.0+5.0);
    vec2 g = fract(sp.xz/1.2); float gl = min(min(g.x,1.0-g.x), min(g.y,1.0-g.y));
    float pat = (1.0 + 0.10*step(0.78, chip) - 0.12*step(0.8, chip2)) * mix(0.86, 1.0, smoothstep(0.0, 0.008, gl));`,
  // 벽 하단 나무 패널: 세로 결 + 0.3m 판 이음매 (벽 방향과 무관하게 x+z 사용)
  panel: `
    float u = sp.x + sp.z; float fu = fract(u/0.3);
    float seamP = smoothstep(0.0, 0.025, min(fu, 1.0-fu));
    float grainP = sh_noise(vec3(u*55.0, sp.y*1.2, 0.0));
    float pat = mix(0.7, 1.0, seamP) * (0.9 + 0.14*grainP) * (0.95 + 0.1*sh_hash2(vec2(floor(u/0.3), 1.0)));`,
  grain: 'float pat = 0.92 + 0.12*sh_noise(vec3((sp.x+sp.z)*40.0, sp.y*2.0, 0.0));',
  tiles: CEIL_TILES,   // 천장 텍스(T5-77)
  // 붉은 벽돌 바깥벽: 0.075m 줄, 0.21m 장, 반장씩 엇갈림 + 장마다 색 차이 + 밝은 줄눈 (벽 방향과 무관하게 x+z)
  brick: `
    float ub = sp.x + sp.z; float rb = floor(sp.y/0.075);
    float cb = floor((ub + 0.105*mod(rb, 2.0))/0.21);
    float fy = fract(sp.y/0.075); float fb = fract((ub + 0.105*mod(rb, 2.0))/0.21);
    float mort = smoothstep(0.0, 0.1, min(fy, 1.0-fy)) * smoothstep(0.0, 0.035, min(fb, 1.0-fb));
    float pat = mix(1.55, (0.82 + 0.3*sh_hash2(vec2(rb, cb))), mort);`,
};

export function applySurface(mat: THREE.MeshStandardMaterial, o: SurfaceOpts = {}): THREE.MeshStandardMaterial {
  const pattern = o.pattern ?? 'none';
  const u = {
    uNoise: { value: o.noise ?? 0.08 },
    uNoiseScale: { value: o.noiseScale ?? 1.3 },
    uRough: { value: o.rough ?? 0.15 },
    uContact: { value: o.contact ?? 0.35 },
    uDesat: { value: o.desat ?? NIGHT_DESAT },
    uRimColor: { value: new THREE.Color(o.rim ?? 0x000000) },
    uRimStr: { value: o.rimStr ?? 0 },
    uRimPow: { value: o.rimPow ?? 3 },
    uLightCap: { value: o.lightCap ?? 0 },
    uPatMix: { value: 1 },          // 텍스처가 들어오면 낮춘다(무늬 중복 방지)
    uTintNight: { value: new THREE.Color(o.tintNight ?? 0xffffff) },
    uTintDay: { value: new THREE.Color(o.tintDay ?? 0xffffff) },
    uDayFill: { value: o.dayFill ?? 0 },
  };
  mat.userData.surface = u;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, SURFACE_UNIFORMS, LOOK2 ? LOOK_UNIFORMS : {});
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSW;\nvarying vec3 vSN;')
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        vec4 sw4 = vec4(transformed, 1.0);
        vec3 snrm = objectNormal;
        #ifdef USE_INSTANCING
          sw4 = instanceMatrix * sw4; snrm = mat3(instanceMatrix) * snrm;
        #endif
        sw4 = modelMatrix * sw4; vSW = sw4.xyz; vSN = normalize(mat3(modelMatrix) * snrm);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vSW; varying vec3 vSN;
        uniform float uNoise, uNoiseScale, uRough, uContact, uDesat, uRimStr, uRimPow, uFloorY, uPatMix, uLightCap, uNightK, uDay, uDayFill;
        uniform vec3 uRimColor, uTintNight, uTintDay;
        ${NOISE}${LOOK2 ? LOOK_PARS + LOOK_FN : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 sp = vSW;
        ${PATTERN_GLSL[pattern]}
        float blot = sh_fbm(sp*uNoiseScale);
        diffuseColor.rgb *= mix(1.0, pat, uPatMix) * (1.0 + (blot-0.5)*2.0*uNoise) * mix(uTintNight, uTintDay, uDay);
        float hh = sp.y - uFloorY;
        float side = 1.0 - abs(vSN.y);
        float ground = mix(1.0 - uContact, 1.0, smoothstep(0.0, 0.9, hh));
        diffuseColor.rgb *= mix(1.0, ground, side);
        float lum = dot(diffuseColor.rgb, vec3(0.299,0.587,0.114));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lum), uDesat * uNightK);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor * (1.0 + (sh_noise(sp*uNoiseScale*3.1+11.0)-0.5)*2.0*uRough), 0.04, 1.0);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        if (uLightCap > 0.0) {
          vec3 irr = reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(0.02));
          float mI = max(irr.r, max(irr.g, irr.b));
          float k = mI > uLightCap ? uLightCap / mI : 1.0;
          reflectedLight.directDiffuse *= k; reflectedLight.directSpecular *= k;
        }
        reflectedLight.indirectDiffuse += diffuseColor.rgb * uDayFill * uDay;${LOOK2 ? LOOK_SHADE(pattern === 'planks' || pattern === 'terrazzo') : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float rimF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), uRimPow);
        totalEmissiveRadiance += uRimColor * rimF * uRimStr * mix(0.35, 1.0, uNightK);   // 낮에는 달빛 림을 거의 끈다`);
  };
  mat.customProgramCacheKey = () => `surf:${pattern}`;
  return mat;
}
