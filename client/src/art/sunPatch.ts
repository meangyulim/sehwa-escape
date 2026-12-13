// 아침 햇살 창틀 무늬 (T5-2a, P-27 지시 2 — 아침 5초 컷은 빛으로 읽힌다).
// 겨울 아침 해는 낮다(고도 약 9°, 남남동). 그래야 남쪽 창으로 든 빛이 교실 깊이 7m 너머 복도 쪽 통로까지 닿아
// 교무부장님 발치와 몸 한쪽을 비춘다. 대신 수평면(책상 윗면·바닥)에는 비스듬히 닿아(N·L 약 0.16) 진짜 해만으로는
// 창틀 무늬가 읽히지 않는다 → 이 가산 판으로 덧칠한다. 저품질은 해(방향광)가 꺼져 있으니 이것이 유일한 햇빛이다.
// 판 위 점마다 해 쪽으로 거슬러 올라가 창 면(z = 창)에서 창 안인지(창틀·가운데 창살·가로대 빼고) 본다(해석적, 텍스처 없음).
// 책상·의자 가림은 무시한다(낮은 해라 고품질에서는 진짜 그림자가 같은 자리에 겹친다). 방향은 SURFACE_UNIFORMS.uLightDir 를 따른다.
import * as THREE from 'three';
import { SURFACE_UNIFORMS } from './surface';

/** 창 하나(월드 좌표): x 구간, 창턱·위 높이(절대), 창 면 z. 창은 방의 +z 벽(남쪽)에 있다고 본다 */
export interface SunWindow { x0: number; x1: number; y0: number; y1: number; z: number }
/** 빛을 받을 수평 판: x·z 구간과 높이(절대) */
export interface SunPlane { x0: number; x1: number; z0: number; z1: number; y: number }

const MAX_WIN = 6;
/** 창살(STYLE 창: windowFrame 2칸 + 가로대 0.62) 폭. 그림자는 조금 더 굵게 읽힌다(틀 깊이 8cm) */
const BAR = 0.06;

/** mode 'mul' = 바탕 × (1 + 빛)(고품질: 진짜 해와 그림자 위에 얹는다), 'add' = 바탕 + 빛(저품질 바닥: 곱하면 주황 나무가 과포화됐다, Neon H-36 — 더하면 옅은 흰빛이라 채도가 오르지 않는다) */
export function sunPatchMaterial(wins: SunWindow[], color: THREE.ColorRepresentation, intensity: number, mode: 'mul' | 'add' = 'mul'): THREE.ShaderMaterial {
  const w = wins.slice(0, MAX_WIN);
  const uWin = Array.from({ length: MAX_WIN }, (_, i) => { const v = w[i]; return v ? new THREE.Vector4(v.x0, v.x1, v.y0, v.y1) : new THREE.Vector4(0, -1, 0, -1); });
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    // 결과 = 바탕 × (1 + 빛): 빛이 바탕 색(나무·연두·흰 상판)에 곱해져 밝아진다. 그냥 더하면 나무 바닥이 흰 안개처럼 바랬다
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: mode === 'mul' ? THREE.DstColorFactor : THREE.OneFactor, blendDst: THREE.OneFactor,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: {
      uLightDir: SURFACE_UNIFORMS.uLightDir, uWin: { value: uWin }, uWz: { value: w[0]?.z ?? 0 },
      uColor: { value: new THREE.Color(color) }, uInt: { value: intensity }, uBar: { value: BAR },
    },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec3 vW; uniform vec3 uLightDir; uniform vec4 uWin[${MAX_WIN}]; uniform float uWz; uniform vec3 uColor; uniform float uInt; uniform float uBar;
      // 부드러운 구간 안쪽(가장자리 폭 s)
      float inside(float v, float a, float b, float s){ return smoothstep(a - s, a + s, v) * (1.0 - smoothstep(b - s, b + s, v)); }
      float bar(float v, float c, float hw, float s){ return 1.0 - inside(v, c - hw, c + hw, s); }
      void main(){
        vec3 L = uLightDir;
        if (L.z > -0.05 || L.y > -0.02) discard;          // 해가 남쪽 창 쪽에서 들지 않으면 없음
        float t = (vW.z - uWz) / L.z;                       // 해 쪽으로 거슬러 간 거리(창까지)
        if (t <= 0.0) discard;
        vec2 q = vec2(vW.x - L.x * t, vW.y - L.y * t);      // 창 면 위 점
        float s = 0.012 + t * 0.009;                        // 반그림자: 해 지름(약 0.5°)만큼 멀수록 번진다
        float lit = 0.0;
        for (int i = 0; i < ${MAX_WIN}; i++) {
          vec4 W = uWin[i];
          if (W.y < W.x) continue;
          float a = inside(q.x, W.x + uBar * 0.5, W.y - uBar * 0.5, s) * inside(q.y, W.z + uBar * 0.5, W.w - uBar * 0.5, s);
          a *= bar(q.x, (W.x + W.y) * 0.5, uBar * 0.5, s);                 // 가운데 창살(미닫이 두 짝 맞닿는 곳)
          a *= bar(q.y, W.z + (W.w - W.z) * 0.62, uBar * 0.4, s);          // 가로대
          lit = max(lit, a);
        }
        if (lit < 0.003) discard;
        gl_FragColor = vec4(uColor * uInt * lit, 1.0);
      }`,
  });
}

/** 수평 판 여러 장을 한 메시로(드로콜 1) */
export function sunPatchMesh(wins: SunWindow[], planes: SunPlane[], color: THREE.ColorRepresentation, intensity: number, mode: 'mul' | 'add' = 'mul'): THREE.Mesh {
  const pos: number[] = [], idx: number[] = [];
  for (const p of planes) {
    const b = pos.length / 3;
    pos.push(p.x0, p.y, p.z0, p.x1, p.y, p.z0, p.x1, p.y, p.z1, p.x0, p.y, p.z1);
    idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, sunPatchMaterial(wins, color, intensity, mode));
  m.renderOrder = 2; m.frustumCulled = false; m.name = 'sunPatch';
  return m;
}
