// 그래픽 2차(T5-77, 12/22 선생님 승인). 주소에 ?look=1 을 붙이면 예전 화면(비교용).
//  ① 공간 음영: 벽·가구 가까이의 바닥·천장·벽 모서리가 어두워진다. 층마다 벽·가구 자리를 위에서 본 흐린 지도 한 장(uAoMap)에서 읽는다(광원 추가 없음)
//  ② 바닥 반사: 창·유도등이 바닥에 비친다. 거울 렌더 없이 식으로 — 반사 광선이 창 면에 닿는 자리가 창 안이면 하늘빛
//  ③ 밤 색: 환경광의 남색을 덜고(나무·벽·철이 제 색으로 갈린다) 달빛은 또렷하게  ④ 천장 텍스 무늬  ⑤ 손전등 빛줄기·달빛 먼지
import * as THREE from 'three';

export const LOOK2 = typeof location !== 'undefined' && new URLSearchParams(location.search).get('look') !== '1';

const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;
const WINS = 6, SIGNS = 2;
export const LOOK_UNIFORMS = {
  uAoMap: { value: blank as THREE.Texture },
  /** x0, z0, 1/폭, 1/깊이 */
  uAoRect: { value: new THREE.Vector4(0, 0, 1, 1) },
  /** 바닥에 비칠 창: x0, x1, y0, y1(월드). 남는 칸은 x0 > x1 */
  uWin: { value: Array.from({ length: WINS }, () => new THREE.Vector4(1, 0, 0, 0)) },
  uWinZ: { value: 0 },
  uWinCol: { value: new THREE.Color(0.2, 0.3, 0.56) },
  uSign: { value: Array.from({ length: SIGNS }, () => new THREE.Vector4(0, 0, 0, 0)) },
};

export interface Rect2 { x0: number; x1: number; z0: number; z1: number; k: number }
const PX = 7;   // 1m 당 칸 수
/** 위에서 본 흐린 지도. r = 벽 + 가구(좁게), g = 벽만(넓게) */
export function buildAoMap(walls: readonly Rect2[], things: readonly Rect2[], b: { x0: number; x1: number; z0: number; z1: number }): { map: THREE.DataTexture; rect: THREE.Vector4 } {
  const w = Math.ceil((b.x1 - b.x0) * PX), h = Math.ceil((b.z1 - b.z0) * PX);
  const fill = (rs: readonly Rect2[], a: Float32Array) => {
    for (const r of rs) {
      const i0 = Math.max(0, Math.round((r.x0 - b.x0) * PX)), i1 = Math.min(w, Math.max(i0 + 1, Math.round((r.x1 - b.x0) * PX)));
      const j0 = Math.max(0, Math.round((r.z0 - b.z0) * PX)), j1 = Math.min(h, Math.max(j0 + 1, Math.round((r.z1 - b.z0) * PX)));
      for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const q = j * w + i; if (r.k > a[q]!) a[q] = r.k; }
    }
    return a;
  };
  /** 상자 흐림을 세 번 = 가우스에 가깝다 */
  const blur = (a: Float32Array, r: number) => {
    const t = new Float32Array(a.length), n = 2 * r + 1;
    for (let pass = 0; pass < 3; pass++) {
      for (let j = 0; j < h; j++) { let s = 0; const o = j * w; for (let i = -r; i <= r; i++) s += a[o + Math.min(w - 1, Math.max(0, i))]!; for (let i = 0; i < w; i++) { t[o + i] = s / n; s += a[o + Math.min(w - 1, i + r + 1)]! - a[o + Math.max(0, i - r)]!; } }
      for (let i = 0; i < w; i++) { let s = 0; for (let j = -r; j <= r; j++) s += t[Math.min(h - 1, Math.max(0, j)) * w + i]!; for (let j = 0; j < h; j++) { a[j * w + i] = s / n; s += t[Math.min(h - 1, j + r + 1) * w + i]! - t[Math.max(0, j - r) * w + i]!; } }
    }
    return a;
  };
  const near = fill(things, fill(walls, new Float32Array(w * h))), wide = blur(fill(walls, new Float32Array(w * h)), 3);
  blur(near, 1);
  const d = new Uint8Array(w * h * 4);
  for (let q = 0; q < w * h; q++) { d[q * 4] = Math.min(255, near[q]! * 255); d[q * 4 + 1] = Math.min(255, wide[q]! * 330); d[q * 4 + 3] = 255; }
  const map = new THREE.DataTexture(d, w, h);
  map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
  return { map, rect: new THREE.Vector4(b.x0, b.z0, 1 / (b.x1 - b.x0), 1 / (b.z1 - b.z0)) };
}

export const LOOK_PARS = /* glsl */ `
  uniform sampler2D uAoMap; uniform vec4 uAoRect; uniform vec4 uWin[${WINS}]; uniform float uWinZ; uniform vec3 uWinCol; uniform vec4 uSign[${SIGNS}];`;

/** lights_fragment_end 뒤: 간접광(전부)과 직접광(일부)에 공간 음영을 곱한다. 이 층 높이의 면만 */
export const LOOK_SHADE = (floor: boolean): string => /* glsl */ `
  {
    // 코앞에서 손전등을 받은 면이 하얗게 타지 않게: 받는 빛이 무릎값을 넘으면 눌러 담는다(색은 그대로)
    vec3 dIr = reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(0.02)); float dM = max(dIr.r, max(dIr.g, dIr.b));
    if (dM > 0.8) reflectedLight.directDiffuse *= (0.8 + (dM - 0.8) * 0.3) / dM;
    float hF = vSW.y - uFloorY;
    if (hF > -0.2 && hF < 3.2) {
      vec2 auv = (vSW.xz - uAoRect.xy) * uAoRect.zw;
      vec2 a0 = texture2D(uAoMap, auv).rg;
      float ao;
      if (vSN.y > 0.6) ao = 1.0 - 0.8 * smoothstep(0.02, 0.85, a0.r) * exp(-max(hF, 0.0) * 3.0);
      else if (vSN.y < -0.6) ao = 1.0 - 0.6 * smoothstep(0.1, 0.95, a0.g);
      else {
        float a1 = texture2D(uAoMap, auv + vSN.xz * 0.5 * uAoRect.zw).g;
        ao = (1.0 - 0.55 * smoothstep(0.22, 0.8, a1)) * (1.0 - 0.42 * exp(-max(hF, 0.0) * 3.4)) * (1.0 - 0.38 * exp(-max(2.72 - hF, 0.0) * 3.6));
      }
      ao = mix(1.0, ao, uNightK * 0.6 + 0.4);
      reflectedLight.indirectDiffuse *= ao;
      reflectedLight.directDiffuse *= mix(1.0, ao, 0.4);
    }
    ${floor ? /* glsl */ `
    if (vSN.y > 0.9 && hF > -0.1 && hF < 0.06) {
      vec3 V = normalize(vSW - cameraPosition);
      vec3 R = vec3(V.x, -V.y, V.z);
      float vd = distance(vSW, cameraPosition);
      R.xz += (vec2(sh_noise(vec3(vSW.xz * 2.6, 1.0)), sh_noise(vec3(vSW.xz * 2.6, 9.0))) - 0.5) * 0.03 / (1.0 + vd * 0.5);   // 왁스 칠이 고르지 않은 바닥
      float cosV = clamp(-V.y, 0.0, 1.0);
      float F = 0.05 + 0.95 * pow(1.0 - cosV, 4.0);
      float gloss = (0.72 + 0.56 * blot) * mix(1.0, 0.55, smoothstep(0.02, 0.6, a0r(vSW)));
      vec3 refl = vec3(0.0);
      float t = (uWinZ - vSW.z) / (abs(R.z) < 1e-4 ? 1e-4 : R.z);
      if (t > 0.0 && t < 60.0) {
        vec3 H = vSW + R * t; float bl = 0.1 + t * 0.03;
        for (int i = 0; i < ${WINS}; i++) {
          vec4 w = uWin[i];
          if (w.x > w.y) continue;
          float in1 = smoothstep(w.x - bl, w.x + bl, H.x) * (1.0 - smoothstep(w.y - bl, w.y + bl, H.x)) * smoothstep(w.z - bl, w.z + bl, H.y) * (1.0 - smoothstep(w.w - bl, w.w + bl, H.y));
          refl += uWinCol * in1 * exp(-t * 0.05) * mix(0.55, 1.0, smoothstep(w.z, w.w, H.y));
        }
      }
      for (int i = 0; i < ${SIGNS}; i++) {
        vec4 s = uSign[i];
        if (s.w < 0.5) continue;
        vec3 d = s.xyz - vSW; float al = dot(d, R);
        if (al > 0.0) { vec3 c = R * al - d; float s2 = 0.012 + al * al * 0.0011; refl += vec3(0.06, 0.62, 0.3) * exp(-(c.x * c.x + c.z * c.z + c.y * c.y * 0.35) / s2) * exp(-al * 0.05); }
      }
      reflectedLight.indirectSpecular += refl * F * gloss * uNightK * 1.25;
    }` : ''}
  }`;
export const LOOK_FN = /* glsl */ `
float a0r(vec3 p){ return texture2D(uAoMap, (p.xz - uAoRect.xy) * uAoRect.zw).r; }`;

/** 천장 텍스(0.6m 칸 + 바늘구멍) */
export const CEIL_TILES = /* glsl */ `
  vec2 ct = fract(sp.xz / 0.6); float ce = min(min(ct.x, 1.0 - ct.x), min(ct.y, 1.0 - ct.y));
  float pin = step(0.9, sh_hash2(floor(sp.xz / 0.016))) * (1.0 - smoothstep(2.0, 7.0, distance(cameraPosition, sp)));
  float pat = mix(0.42, 1.0, smoothstep(0.002, 0.016, ce)) * (1.0 - 0.16 * pin) * (0.97 + 0.05 * sh_hash2(floor(sp.xz / 0.6)));`;

type P = { patchColor: THREE.Color; hemiSky: THREE.Color; hemiGround: THREE.Color; fillColor: THREE.Color; fogColor: THREE.Color; liftColor: THREE.Color; moonColor: THREE.Color } & Record<string, unknown>;
const SKY = new THREE.Color('#6c7ea8'), GROUND = new THREE.Color('#454350'), FILL = new THREE.Color('#565a70'), LIFT = new THREE.Color('#22305a'), PATCH = new THREE.Color('#c9d8ea');
/** 밤 프리셋을 시안 색으로. 낮·노을·아침·불 켠 방·교무실은 그대로 */
export function lookNight(p: P, warm: boolean): void {
  if (!LOOK2 || warm) return;
  p.fogColor.multiplyScalar(0.62); p.patchColor.lerp(PATCH, 0.65);   // 갈색 바닥 위의 푸른 가산 빛이 보라로 뜨지 않게
  p.hemiSky.lerp(SKY, 0.5); p.hemiGround.lerp(GROUND, 0.62); p.fillColor.lerp(FILL, 0.5); p.liftColor.copy(LIFT);
  const m = (k: string, v: number) => { p[k] = (p[k] as number) * v; };
  m('hemiInt', 0.82); m('low_hemiInt', 0.68); m('fillHigh', 0.7); m('moonInt', 1.3); m('desatK', 0.45); m('shaftK', 2.6); m('lift', 0.9); m('flashInt', 1.0); m('exposure', 1.06);
}
/** 낮·아침: 색은 그대로, 조금 더 환하게(밤과의 대비, ART_SIGNATURE 2-1절) */
export function lookDay(p: Record<string, unknown>): void {
  if (!LOOK2) return;
  p.exposure = (p.exposure as number) * 1.1; p.hemiInt = (p.hemiInt as number) * 1.06; p.low_hemiInt = (p.low_hemiInt as number) * 1.06;
}
