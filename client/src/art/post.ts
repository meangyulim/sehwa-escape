// 후처리: 고품질 = 블룸(약하게) + 비네트 + 필름 그레인 + 색 분리(어둠 남색/밝음 호박) + ACES. 저품질 = ACES만(렌더러 직접).
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { Tier } from './quality';
import type { Preset } from './lighting';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uVignette: { value: 0.4 }, uGrain: { value: 0.03 }, uTime: { value: 0 },
    uShadowTint: { value: new THREE.Color(0x2a3a66) }, uLift: { value: 0.12 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uVignette, uGrain, uTime, uLift; uniform vec3 uShadowTint; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126,0.7152,0.0722));
      // 어둠을 순수 검정이 아닌 남색으로 들어 올림 (ART 3절: #000 금지)
      c.rgb += uShadowTint * uLift * (1.0 - smoothstep(0.0, 0.08, l));
      vec2 q = vUv - 0.5; q.x *= 1.25;
      float v = 1.0 - uVignette * smoothstep(0.25, 0.85, length(q));
      c.rgb *= v;
      // 그레인은 밝기에 비례(선형 공간에서 더하면 sRGB 변환 때 암부 노이즈가 크게 부풀어 질감을 뭉갠다)
      float g = h(vUv*vec2(1731.0, 977.0) + fract(uTime)*91.0) - 0.5;
      c.rgb *= 1.0 + g * uGrain * 3.0 * smoothstep(0.004, 0.08, l);
      gl_FragColor = c;
    }`,
};

export class Post {
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private grade: ShaderPass;
  private tier: Tier;

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private camera: THREE.Camera, tier: Tier) {
    this.tier = tier;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.5, 0.5, 0.85);
    const dbg = new URLSearchParams(location.search);
    this.bloom.enabled = !dbg.has('nobloom');
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.grade.enabled = !dbg.has('nograde');
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
  }

  setTier(t: Tier): void { this.tier = t; }

  /** 장면을 그리는 대상(셰이더 미리 컴파일용): 고품질 = 합성기 버퍼(선형·톤매핑 없음), 저품질 = 화면(null). 셰이더 키가 대상마다 다르다 */
  get sceneTarget(): THREE.WebGLRenderTarget | null { return this.tier === 'low' ? null : this.composer.renderTarget1; }

  /** 후처리 패스들이 쓰는 재질(미리 컴파일용, 저품질은 없음). 패스 안 재질을 찾아 모은다(블룸 내부 재질 이름에 기대지 않게) */
  get passMaterials(): THREE.Material[] {
    if (this.tier === 'low') return [];
    const out = new Set<THREE.Material>();
    for (const p of this.composer.passes) {
      for (const v of Object.values(p) as unknown[]) for (const m of Array.isArray(v) ? v : [v]) if (m instanceof THREE.Material) out.add(m);
    }
    return [...out];
  }

  setSize(w: number, h: number): void {
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.bloom.resolution.set(w / 2, h / 2);
  }

  render(p: Preset, time: number): void {
    if (this.tier === 'low') { this.renderer.render(this.scene, this.camera); return; }
    this.bloom.strength = p.bloomStrength; this.bloom.radius = p.bloomRadius; this.bloom.threshold = p.bloomThreshold;
    const u = this.grade.uniforms as typeof GradeShader.uniforms;
    u.uVignette.value = p.vignette; u.uGrain.value = p.grain; u.uTime.value = time;
    u.uShadowTint.value.copy(p.liftColor); u.uLift.value = p.lift;
    this.composer.render();
  }
}
