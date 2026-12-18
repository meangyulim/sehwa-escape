// 층 전체에 한 번씩만 그리는 바닥·빛 데칼(STYLE 1·3절): 접지 그림자, 벽 밑동 어둠, 창틀 달빛 바닥 빛, 빛줄기,
// 복도에 새는 달빛 웅덩이, 북쪽 창 아래 바닥 반사(northWindow), 유도등 초록 번짐, 계단실 하늘빛.
// 달빛 그림자 범위는 카메라가 있는 청크 주변뿐이라, 범위 안의 교실은 실제 빛 + 빛줄기, 밖의 교실은 바닥 데칼로 대신한다.
import * as THREE from 'three';
import { PAL } from '../art/palette';
import { contactShadowMaterial, lightPatchMaterial, shaftMaterial } from '../art/materials';
import { SURFACE_UNIFORMS } from '../art/surface';
import type { FloorCtx } from './ctx';
import { DOOR_H, IWIN, T } from './dims';
import { isHoldRoom } from './hold';
import { mergeAll } from './util';

export interface Decals {
  group: THREE.Group;
  /** 달빛 그림자 범위(x 구간)가 바뀌었을 때 */
  setShadowRange(x0: number, x1: number): void;
  /** 밤 달빛 방향으로 투영한 창틀 바닥 빛·빛줄기 켜고 끄기(아침 컷은 art/sunPatch 로 해 방향을 따로 그린다) */
  setMoonPatches(on: boolean): void;
  update(time: number, high: boolean): void;
  /** 전등 켠 방에서 복도로 새는 차가운 흰빛(T3-63): lv 0~1(깜빡임 포함), dist = 카메라와 방 문까지 거리 */
  setLit(roomId: string, lv: number, high: boolean, camX: number): void;
}

/** 켠 방 빛샘(T3-63) 세기: 창 앞 바닥 · 문 앞 바닥 · 창 안 공기 · 문 안 공기 · 맞은편 벽 띠. 색 #D8E4FF. 저품질 ×1.8(후처리·블룸이 없고 복도 바탕이 밝다) */
const LIT_SPILL = { color: 0xd8e4ff, winFloor: 0.12, doorFloor: 0.16, winAir: 0.045, doorAir: 0.08, wall: 0.06, low: 1.8 } as const;

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }';

/** 창 달빛 바닥 무늬(평행사변형 c0..c3, uv 0,0 / 1,0 / 1,1 / 0,1)를 그 방 안쪽(벽 두께 반 안)으로 자른다(T3-41).
 *  달이 서쪽·북쪽으로 비춰 창 끝의 무늬가 옆 방·복도 바닥까지 나가, 그쪽에서 벽 밑에 흰 띠·사각형으로 보였다.
 *  평행사변형이라 uv는 xz에 대해 1차식: 자른 꼭짓점의 uv는 선형 보간으로 정확하다 */
function clipPatch(c: THREE.Vector3[], r: { x0: number; x1: number; z0: number; z1: number }): THREE.BufferGeometry {
  const e = T / 2 + 0.005;
  type V = [number, number, number, number, number];   // x, y, z, u, v
  let poly: V[] = c.map((p, i) => [p.x, p.y, p.z, i === 1 || i === 2 ? 1 : 0, i >= 2 ? 1 : 0]);
  const planes: [0 | 2, number, 1 | -1][] = [[0, r.x0 + e, 1], [0, r.x1 - e, -1], [2, r.z0 + e, 1], [2, r.z1 - e, -1]];
  for (const [k, lim, s] of planes) {
    const out: V[] = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!, b = poly[(i + 1) % poly.length]!;
      const da = (a[k] - lim) * s, db = (b[k] - lim) * s;
      if (da >= 0) out.push(a);
      if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); out.push(a.map((v, j) => v + (b[j]! - v) * t) as V); }
    }
    poly = out;
    if (poly.length < 3) break;
  }
  const g = new THREE.BufferGeometry();
  if (poly.length < 3) { g.setAttribute('position', new THREE.Float32BufferAttribute([], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([], 2)); return g; }
  g.setAttribute('position', new THREE.Float32BufferAttribute(poly.flatMap((p) => [p[0], p[1], p[2]]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(poly.flatMap((p) => [p[3], p[4]]), 2));
  const idx: number[] = [];
  for (let i = 1; i < poly.length - 1; i++) idx.push(0, i, i + 1);
  g.setIndex(idx);
  return g;
}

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
    return { patch: clipPatch(c, w.room.rect), shaft, x0: w.room.rect.x0, x1: w.room.rect.x1 };
  });
  // B1 의 유일한 띠창(지구과학실)은 학생식당(0.7 / 0.12)의 절반 세기
  const base = ctx.floor.id === 'B1' ? 0.35 : 0.55, shaftBase = ctx.floor.id === 'B1' ? 0.06 : 0.05;
  const patchIn = lightPatchMaterial(PAL.moon, base, 2, 2, 0.03), patchOut = lightPatchMaterial(PAL.moon, base, 2, 2, 0.03);
  for (const [m, hs] of [[patchIn, 0], [patchOut, 0.8]] as const) { m.userData.base = base; m.userData.highScale = hs; art.rig.registerPatch(m); }
  const shaftMat = shaftMaterial(PAL.moon, shaftBase);
  const patchInMesh = add(new THREE.Mesh(new THREE.BufferGeometry(), patchIn), 2);
  const patchOutMesh = add(new THREE.Mesh(new THREE.BufferGeometry(), patchOut), 2);
  const shaftMesh = add(new THREE.Mesh(new THREE.BufferGeometry(), shaftMat), 3);
  let moonOn = true;
  let exitMat: THREE.ShaderMaterial | null = null;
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

  // ---- 대기 방(중앙교무실)에서 복도로 새는 따뜻한 빛 (T3-5, P-24 ①) ----
  //   ① 복도 바닥: 창·문 앞에서 벽 쪽이 밝고 멀어질수록 옅어지는 번짐(문 앞은 더 진하게 = 문틈)
  //   ② 맞은편 벽: 창 윗단(맑은 유리)을 지난 빛이 창살 모양으로 0.85~1.8m 높이에 맺힌다. 맞은편 문·창·계단 입구는 비운다
  //   세기는 rig.registerWarm(밤 1, 낮 0)
  if (ctx.warmSpill) {
    const ws = ctx.warmSpill, s = ws.side;
    const face = ws.wallZ - s * (T / 2 + 0.002), oppZ = -ws.wallZ + s * (T / 2 + 0.012);
    const quadF = (x0: number, x1: number, len: number): THREE.BufferGeometry => {
      const g = new THREE.BufferGeometry(), z1 = face - s * len, y = FY + 0.006;
      g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, face, x1, y, face, x1, y, z1, x0, y, z1], 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
      g.setIndex(s > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]);
      return g;
    };
    const spillMat = (base: number, pw: number, side: number) => {
      const m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: VERT,
        uniforms: { uColor: { value: new THREE.Color(0xffb862) }, uInt: { value: base } },
        fragmentShader: `varying vec2 vUv; uniform vec3 uColor; uniform float uInt; void main(){ float sx = smoothstep(0.0, ${side.toFixed(2)}, vUv.x) * smoothstep(1.0, ${(1 - side).toFixed(2)}, vUv.x); float a = pow(clamp(1.0 - vUv.y, 0.0, 1.0), ${pw.toFixed(2)}); gl_FragColor = vec4(uColor*uInt*sx*a, 1.0); }`,
      });
      m.userData.lowScale = 1.5;   // 저품질은 복도 바탕이 밝아 번짐이 묻힌다
      art.rig.registerWarm(m);
      return m;
    };
    const winG = mergeAll(ws.wins.map((w) => quadF(w.x0 - 0.35, w.x1 + 0.35, 2.7)));
    if (winG) add(new THREE.Mesh(winG, spillMat(0.16, 1.5, 0.08)), 2);
    const doorG = mergeAll(ws.doors.map((x) => quadF(x - 0.62, x + 0.62, 2.4)));
    if (doorG) add(new THREE.Mesh(doorG, spillMat(0.26, 2.2, 0.3)), 2);
    // 문 안쪽의 빛 머금은 공기: 닫힌 문 유리·열린 문 너머가 호박색으로 차 보이게(복도 쪽에서만 보이는 한 면, 방 안 0.35m)
    {
      const hz = ws.wallZ + s * (T / 2 + 0.35);
      const geos = ws.doors.map((x) => {
        const g = new THREE.PlaneGeometry(1.05, 1.95);
        if (s > 0) g.rotateY(Math.PI);   // 복도 쪽(-s)을 본다
        return g.translate(x, FY + 0.12 + 1.95 / 2, hz);
      });
      const g = mergeAll(geos);
      if (g) {
        const m = new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: VERT,
          uniforms: { uColor: { value: new THREE.Color(0xffa84c) }, uInt: { value: 0.5 } },
          fragmentShader: 'varying vec2 vUv; uniform vec3 uColor; uniform float uInt; void main(){ float sx = smoothstep(0.0,0.3,vUv.x)*smoothstep(1.0,0.7,vUv.x); float sy = smoothstep(0.0,0.25,vUv.y)*smoothstep(1.0,0.75,vUv.y); gl_FragColor = vec4(uColor*uInt*sx*sy, 1.0); }',
        });
        art.rig.registerWarm(m);
        add(new THREE.Mesh(g, m), 3);
      }
    }
    // 맞은편 벽의 창살 무늬: 열린 곳(문·창·계단)을 뺀 구간만, uv 는 창 전체 기준으로 이어지게
    const open: [number, number][] = [];
    for (const r of floor.rooms) for (const d of r.doors) if (Math.abs(d.pos.z + ws.wallZ) < 0.05) open.push([d.pos.x - 0.6, d.pos.x + 0.6]);
    for (const h of ctx.holes.get(Math.round(-ws.wallZ * 100)) ?? []) open.push([h.x0 - 0.05, h.x1 + 0.05]);
    for (const st of floor.stairs) if (Math.abs(st.z1 + ws.wallZ) < 0.3 || Math.abs(st.z0 + ws.wallZ) < 0.3) open.push([st.x0, st.x1]);
    const wallGeos: THREE.BufferGeometry[] = [];
    const Y0 = FY + 0.85, Y1 = FY + 1.8;
    for (const w of ws.wins) {
      const X0 = w.x0 - 0.2, X1 = w.x1 + 0.2;
      let segs: [number, number][] = [[X0, X1]];
      for (const [a0, a1] of open) segs = segs.flatMap(([b0, b1]) => (a1 <= b0 || a0 >= b1 ? [[b0, b1]] : [[b0, Math.max(b0, a0)], [Math.min(b1, a1), b1]].filter(([p, q]) => q! - p! > 0.05)) as [number, number][]);
      for (const [a0, a1] of segs) {
        const g = new THREE.BufferGeometry(), u0 = (a0 - X0) / (X1 - X0), u1 = (a1 - X0) / (X1 - X0);
        g.setAttribute('position', new THREE.Float32BufferAttribute([a0, Y0, oppZ, a1, Y0, oppZ, a1, Y1, oppZ, a0, Y1, oppZ], 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute([u0, 0, u1, 0, u1, 1, u0, 1], 2));
        g.setIndex(s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
        wallGeos.push(g);
      }
    }
    const wg = mergeAll(wallGeos);
    if (wg) {
      const n = ws.wins[0]?.n ?? 3;
      const m = lightPatchMaterial(0xff9a3c, 0.13, n, 1, 0.1); m.userData.lowScale = 1.2;
      art.rig.registerWarm(m);
      add(new THREE.Mesh(wg, m), 2);
    }
  }

  // ---- 유도등 아래 초록 번짐 (바닥, 점광 없이) ----
  {
    const geos = ctx.exitGlows.map((p) => new THREE.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2).translate(p.x, FY + 0.007, Math.max(-1.2, Math.min(1.2, p.z))));
    const g = mergeAll(geos);
    if (g) {
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: VERT,
        // T5-2a: 낮에는 거의 끈다(낮 바닥에 초록 웅덩이가 뚜렷했다, Neon 1단계), 저품질은 후처리가 없어 1.7배(바닥이 단색 평면이 되지 않게)
        uniforms: { uColor: { value: new THREE.Color(PAL.exitGlow) }, uK: { value: 1 }, uDay: SURFACE_UNIFORMS.uDay },
        fragmentShader: 'varying vec2 vUv; uniform vec3 uColor; uniform float uK; uniform float uDay; void main(){ float d = length(vUv-0.5)*2.0; gl_FragColor = vec4(uColor*0.07*uK*(1.0-0.88*uDay)*pow(max(0.0,1.0-d),2.2), 1.0); }',
      });
      exitMat = mat;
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
        fragmentShader: 'varying vec2 vUv; uniform vec3 uColor; uniform float uInt; void main(){ float sx = smoothstep(0.0,0.35,vUv.x)*smoothstep(1.0,0.65,vUv.x); float v = pow(clamp(vUv.y,0.0,1.0),1.3) * smoothstep(1.0,0.78,vUv.y); gl_FragColor = vec4(uColor*uInt*sx*v, 1.0); }',
      });
      add(new THREE.Mesh(g, mat), 3);
    }
  }

  // ---- 전등 켠 방 → 복도로 새는 차가운 흰빛 (T3-63): 방마다 한 메시(켰을 때만 보임). 문 유리·창 안쪽 공기가 빛나고 복도 바닥에 번진다 ----
  //   점광은 가까운 켠 방 하나뿐이라, 멀리서도 '불 켠 방'이 읽히게 하는 몫은 이것이 맡는다(교무부장님이 불빛을 보고 온다, GDD 사물 표 '시야')
  const litSpill = new Map<string, { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; x: number }>();
  {
    const switched = new Set(floor.objects.filter((o) => o.kind === 'lightSwitch').map((o) => o.roomId));
    for (const r of floor.rooms) {
      if (!switched.has(r.id) || isHoldRoom(r.id)) continue;
      const onSouth = Math.abs(r.rect.z0 - 1.5) < 0.01, onNorth = Math.abs(r.rect.z1 + 1.5) < 0.01;
      if (!onSouth && !onNorth) continue;
      const wallZ = onSouth ? 1.5 : -1.5, s = onSouth ? 1 : -1;   // s = 방 쪽 부호
      const doors = r.doors.filter((q) => Math.abs(q.pos.z - wallZ) < 0.05 && !q.isExit).map((q) => q.pos.x);
      if (!doors.length) continue;
      const pos: number[] = [], uv: number[] = [], prm: number[] = [], idx: number[] = [];
      const quad = (v: number[][], p: [number, number, number, number]) => {
        const b = pos.length / 3;
        v.forEach((q, i) => { pos.push(q[0]!, q[1]!, q[2]!); uv.push(i === 1 || i === 2 ? 1 : 0, i >= 2 ? 1 : 0); prm.push(...p); });
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      };
      const face = wallZ - s * (T / 2 + 0.002), y = FY + 0.0065;
      // 바닥(복도 쪽을 위에서 본다): 벽 → 복도 가운데로 옅어짐. p = 세기, 감쇠 지수, 옆 흐림, 종류 0
      const floorQ = (x0: number, x1: number, len: number, p: [number, number, number, number]) => {
        const z1 = face - s * len;
        quad(s > 0 ? [[x0, y, face], [x1, y, face], [x1, y, z1], [x0, y, z1]] : [[x1, y, face], [x0, y, face], [x0, y, z1], [x1, y, z1]], p);
      };
      // 방 안 공기(복도 쪽에서만 보이는 세운 판): 종류 1
      const airQ = (x0: number, x1: number, y0: number, y1: number, inset: number, k: number) => {
        const z = wallZ + s * (T / 2 + inset);
        const a = s > 0 ? [x1, x0] : [x0, x1];
        quad([[a[0]!, y0, z], [a[1]!, y0, z], [a[1]!, y1, z], [a[0]!, y1, z]], [k, 0, 0, 1]);
      };
      const win = ctx.blindWins.get(r.id);
      if (win) {
        floorQ(win.x0 - 0.3, win.x1 + 0.3, 2.5, [LIT_SPILL.winFloor, 1.6, 0.1, 0]);
        airQ(win.x0, win.x1, FY + IWIN[0] + 0.02, FY + IWIN[1] - 0.02, 0.3, LIT_SPILL.winAir);
      }
      for (const x of doors) {
        floorQ(x - 0.66, x + 0.66, 2.2, [LIT_SPILL.doorFloor, 2.0, 0.3, 0]);
        airQ(x - 0.52, x + 0.52, FY + 0.12, FY + DOOR_H - 0.1, 0.35, LIT_SPILL.doorAir);
      }
      // 맞은편 벽(복도 건너편)에 맺힌 옅은 띠: 문·창·계단 입구는 비운다. 멀리서 복도를 볼 때 '저 방 불 켜졌다'가 이 띠로 읽힌다
      {
        const oz = -wallZ + s * (T / 2 + 0.012), X0 = Math.min(win?.x0 ?? Infinity, ...doors) - 0.7, X1 = Math.max(win?.x1 ?? -Infinity, ...doors) + 0.7;
        const open: [number, number][] = [];
        for (const q of floor.rooms) for (const d of q.doors) if (Math.abs(d.pos.z + wallZ) < 0.05) open.push([d.pos.x - 0.6, d.pos.x + 0.6]);
        for (const h of ctx.holes.get(Math.round(-wallZ * 100)) ?? []) open.push([h.x0 - 0.05, h.x1 + 0.05]);
        for (const st of floor.stairs) if (Math.abs(st.z1 + wallZ) < 0.3 || Math.abs(st.z0 + wallZ) < 0.3) open.push([st.x0, st.x1]);
        let segs: [number, number][] = [[X0, X1]];
        for (const [a0, a1] of open) segs = segs.flatMap(([b0, b1]) => (a1 <= b0 || a0 >= b1 ? [[b0, b1]] : [[b0, Math.max(b0, a0)], [Math.min(b1, a1), b1]].filter(([p, q]) => q! - p! > 0.3)) as [number, number][]);
        for (const [a0, a1] of segs) {
          const a = s > 0 ? [a0, a1] : [a1, a0];
          quad([[a[0]!, FY + 0.35, oz], [a[1]!, FY + 0.35, oz], [a[1]!, FY + 2.2, oz], [a[0]!, FY + 2.2, oz]], [LIT_SPILL.wall, 0, 0, 1]);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('aP', new THREE.Float32BufferAttribute(prm, 4));
      g.setIndex(idx);
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uColor: { value: new THREE.Color(LIT_SPILL.color) }, uInt: { value: 0 } },
        vertexShader: 'attribute vec4 aP; varying vec2 vUv; varying vec4 vP; void main(){ vUv = uv; vP = aP; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: `varying vec2 vUv; varying vec4 vP; uniform vec3 uColor; uniform float uInt;
          void main(){
            float a;
            if (vP.w < 0.5) { float sd = max(vP.z, 0.01); a = smoothstep(0.0, sd, vUv.x) * smoothstep(1.0, 1.0 - sd, vUv.x) * pow(clamp(1.0 - vUv.y, 0.0, 1.0), vP.y); }
            else a = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x) * smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.8, vUv.y);
            gl_FragColor = vec4(uColor * uInt * vP.x * a, 1.0);
          }`,
      });
      mat.customProgramCacheKey = () => 'litSpill';
      const mesh = add(new THREE.Mesh(g, mat), 3);
      mesh.visible = false; mesh.name = `${r.id}-litspill`;
      litSpill.set(r.id, { mesh, mat, x: (r.rect.x0 + r.rect.x1) / 2 });
    }
  }

  let lastHigh: boolean | null = null;
  return {
    group,
    setLit(roomId, lv, high, camX) {
      const e = litSpill.get(roomId);
      if (!e) return;
      // 아주 멀면(복도 45m 너머) 끈다. 24m 부터 옅어짐
      const far = Math.min(1, Math.max(0, 1 - (Math.abs(e.x - camX) - 24) / 21));
      const k = lv * far * (high ? 1 : LIT_SPILL.low);
      e.mesh.visible = k > 0.01;
      e.mat.uniforms.uInt!.value = k;
    },
    setMoonPatches(on) {
      moonOn = on;
      for (const m of [patchInMesh, patchOutMesh, shaftMesh]) m.visible = on && (m.geometry.index?.count ?? 0) > 0;
    },
    setShadowRange(x0, x1) {
      const inn = pws.filter((p) => p.x0 >= x0 - 0.5 && p.x1 <= x1 + 0.5);
      const out = pws.filter((p) => !(p.x0 >= x0 - 0.5 && p.x1 <= x1 + 0.5));
      const has = (g: THREE.BufferGeometry) => (g.index?.count ?? 0) > 0;
      swap(patchInMesh, inn.map((p) => p.patch).filter(has));
      swap(patchOutMesh, out.map((p) => p.patch).filter(has));
      swap(shaftMesh, inn.flatMap((p) => p.shaft));
      if (!moonOn) patchInMesh.visible = patchOutMesh.visible = shaftMesh.visible = false;
    },
    update(time, high) {
      shaftMat.uniforms.uTime!.value = time;
      if (high !== lastHigh) {
        lastHigh = high;
        roundMat.uniforms.uStr!.value = (roundMat.userData.base as number) * (high ? 1 : 1.45);
        if (exitMat) exitMat.uniforms.uK!.value = high ? 1 : 1.7;
      }
    },
  };
}
