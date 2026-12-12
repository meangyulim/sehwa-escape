// 층 전체에 한 번씩만 그리는 바닥·빛 데칼(STYLE 1·3절): 접지 그림자, 벽 밑동 어둠, 창틀 달빛 바닥 빛, 빛줄기,
// 복도에 새는 달빛 웅덩이, 북쪽 창 아래 바닥 반사(northWindow), 유도등 초록 번짐, 계단실 하늘빛.
// 달빛 그림자 범위는 카메라가 있는 청크 주변뿐이라, 범위 안의 교실은 실제 빛 + 빛줄기, 밖의 교실은 바닥 데칼로 대신한다.
import * as THREE from 'three';
import { PAL } from '../art/palette';
import { contactShadowMaterial, lightPatchMaterial, shaftMaterial } from '../art/materials';
import type { FloorCtx } from './ctx';
import { T } from './dims';
import { mergeAll } from './util';

export interface Decals {
  group: THREE.Group;
  /** 달빛 그림자 범위(x 구간)가 바뀌었을 때 */
  setShadowRange(x0: number, x1: number): void;
  update(time: number, high: boolean): void;
}

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }';

export function buildDecals(ctx: FloorCtx): Decals {
  const { art, FY, floor } = ctx;
  const group = new THREE.Group(); group.name = 'decals';
  const add = (m: THREE.Mesh, order: number) => { m.renderOrder = order; m.frustumCulled = false; group.add(m); return m; };

  // ---- 접지 그림자: 가구 아래 원형(인스턴스) ----
  const roundMat = contactShadowMaterial(true, 0.5); roundMat.userData.base = 0.5;
  const round = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), roundMat, Math.max(1, ctx.blobs.length));
  const m4 = new THREE.Matrix4();
  ctx.blobs.forEach((b, i) => { m4.makeScale(b.sx, 1, b.sz).setPosition(b.x, FY + 0.004, b.z); round.setMatrixAt(i, m4); });
  round.count = ctx.blobs.length;
  round.computeBoundingSphere();
  add(round, 1);

  // ---- 벽 밑동 어둠 띠(0.45m, 벽 쪽이 진함): 모든 벽의 양쪽 ----
  {
    const strips: THREE.BufferGeometry[] = [];
    const e = T / 2, wd = 0.45;
    const strip = (x0: number, z0: number, x1: number, z1: number, nx: number, nz: number) => {
      const g = new THREE.BufferGeometry();
      const p = [x0, FY + 0.003, z0, x1, FY + 0.003, z1, x1 + nx * wd, FY + 0.003, z1 + nz * wd, x0 + nx * wd, FY + 0.003, z0 + nz * wd];
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
      g.setIndex([0, 2, 1, 0, 3, 2]);
      strips.push(g);
    };
    for (const w of [...floor.walls, ...ctx.extraWalls]) {
      if (Math.abs(w.a.z - w.b.z) < 1e-6) for (const s of [-1, 1]) strip(w.a.x, w.a.z + s * e, w.b.x, w.b.z + s * e, 0, s);
      else if (Math.abs(w.a.x - w.b.x) < 1e-6) for (const s of [-1, 1]) strip(w.a.x + s * e, w.a.z, w.b.x + s * e, w.b.z, s, 0);
    }
    const g = mergeAll(strips);
    if (g) {
      const sm = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: VERT,
        fragmentShader: 'varying vec2 vUv; void main(){ float a = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 2.2) * 0.55; gl_FragColor = vec4(0.012,0.02,0.04,a); }',
      });
      add(new THREE.Mesh(g, sm), 1);
    }
  }

  // ---- 창틀 달빛 바닥 빛 + 빛줄기 (달 방향으로 창을 바닥에 투영) ----
  const d = art.rig.moonDir;
  interface Pw { patch: THREE.BufferGeometry; shaft: THREE.BufferGeometry[]; x0: number; x1: number }
  const pws: Pw[] = ctx.moonWindows.map((w) => {
    const proj = (x: number, y: number) => { const t = (FY + 0.006 - y) / d.y; return new THREE.Vector3(x + t * d.x, FY + 0.006, w.wz + t * d.z); };
    const c = [proj(w.wx0, w.wy0), proj(w.wx1, w.wy0), proj(w.wx1, w.wy1), proj(w.wx0, w.wy1)];
    const quad = (vs: THREE.Vector3[]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(vs.flatMap((v) => [v.x, v.y, v.z]), 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      return g;
    };
    const top = [new THREE.Vector3(w.wx0, w.wy0, w.wz), new THREE.Vector3(w.wx1, w.wy0, w.wz), new THREE.Vector3(w.wx1, w.wy1, w.wz), new THREE.Vector3(w.wx0, w.wy1, w.wz)];
    const shaft = ([[0, 1], [1, 2], [2, 3], [3, 0]] as const).map(([a, b]) => quad([top[a]!, top[b]!, c[b]!, c[a]!]));
    return { patch: quad(c), shaft, x0: w.room.rect.x0, x1: w.room.rect.x1 };
  });
  // B1 의 유일한 띠창(지구과학실)은 급식실(0.7 / 0.12)의 절반 세기
  const base = ctx.floor.id === 'B1' ? 0.35 : 0.55, shaftBase = ctx.floor.id === 'B1' ? 0.06 : 0.05;
  const patchIn = lightPatchMaterial(PAL.moon, base, 2, 2, 0.03), patchOut = lightPatchMaterial(PAL.moon, base, 2, 2, 0.03);
  for (const [m, hs] of [[patchIn, 0], [patchOut, 0.8]] as const) { m.userData.base = base; m.userData.highScale = hs; art.rig.registerPatch(m); }
  const shaftMat = shaftMaterial(PAL.moon, shaftBase);
  const patchInMesh = add(new THREE.Mesh(new THREE.BufferGeometry(), patchIn), 2);
  const patchOutMesh = add(new THREE.Mesh(new THREE.BufferGeometry(), patchOut), 2);
  const shaftMesh = add(new THREE.Mesh(new THREE.BufferGeometry(), shaftMat), 3);
  const swap = (mesh: THREE.Mesh, geos: THREE.BufferGeometry[]) => {
    mesh.geometry.dispose();
    const g = mergeAll(geos.map((x) => x.clone()));
    mesh.geometry = g ?? new THREE.BufferGeometry();
    mesh.visible = !!g;
  };

  // ---- 복도: 교실에서 새어 나온 달빛 웅덩이 + 북쪽 창 아래 바닥 반사(northWindow) ----
  const floorQuads = (list: [number, number, number, number][]) => mergeAll(list.map(([x0, x1, z0, z1]) => new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, FY + 0.005, (z0 + z1) / 2)));
  const spillG = floorQuads(ctx.spill);
  if (spillG) {
    const mat = lightPatchMaterial(PAL.moon, 0.055, 3, 1, 0.24); mat.userData.base = 0.055; mat.userData.highScale = 1; art.rig.registerPatch(mat);
    add(new THREE.Mesh(spillG, mat), 2);
  }
  const nwG = floorQuads(ctx.northWin.map(([a, b]) => [a + 0.1, b - 0.1, -1.45, -0.25] as [number, number, number, number]));
  if (nwG) {
    const mat = lightPatchMaterial(0xc8d6ff, 0.04, 3, 1, 0.2); mat.userData.base = 0.04; mat.userData.highScale = 1; art.rig.registerPatch(mat);
    add(new THREE.Mesh(nwG, mat), 2);
  }

  // ---- 유도등 아래 초록 번짐 (바닥, 점광 없이) ----
  {
    const geos = ctx.exitGlows.map((p) => new THREE.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2).translate(p.x, FY + 0.007, Math.max(-1.2, Math.min(1.2, p.z))));
    const g = mergeAll(geos);
    if (g) {
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: VERT,
        uniforms: { uColor: { value: new THREE.Color(PAL.exitGlow) } },
        fragmentShader: 'varying vec2 vUv; uniform vec3 uColor; void main(){ float d = length(vUv-0.5)*2.0; gl_FragColor = vec4(uColor*0.07*pow(max(0.0,1.0-d),2.2), 1.0); }',
      });
      add(new THREE.Mesh(g, mat), 2);
    }
  }
  // ---- 계단실 하늘빛(복도 끝 '빛의 문') ----
  {
    const g = mergeAll(ctx.stairGlow);
    if (g) {
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, vertexShader: VERT,
        uniforms: { uColor: { value: new THREE.Color(PAL.moon) }, uInt: { value: 0.16 } },
        fragmentShader: 'varying vec2 vUv; uniform vec3 uColor; uniform float uInt; void main(){ float sx = smoothstep(0.0,0.35,vUv.x)*smoothstep(1.0,0.65,vUv.x); float v = pow(clamp(vUv.y,0.0,1.0),1.3); gl_FragColor = vec4(uColor*uInt*sx*v, 1.0); }',
      });
      add(new THREE.Mesh(g, mat), 3);
    }
  }

  let lastHigh: boolean | null = null;
  return {
    group,
    setShadowRange(x0, x1) {
      const inn = pws.filter((p) => p.x0 >= x0 - 0.5 && p.x1 <= x1 + 0.5);
      const out = pws.filter((p) => !(p.x0 >= x0 - 0.5 && p.x1 <= x1 + 0.5));
      swap(patchInMesh, inn.map((p) => p.patch));
      swap(patchOutMesh, out.map((p) => p.patch));
      swap(shaftMesh, inn.flatMap((p) => p.shaft));
    },
    update(time, high) {
      shaftMat.uniforms.uTime!.value = time;
      if (high !== lastHigh) {
        lastHigh = high;
        roundMat.uniforms.uStr!.value = (roundMat.userData.base as number) * (high ? 1 : 1.45);
      }
    },
  };
}
