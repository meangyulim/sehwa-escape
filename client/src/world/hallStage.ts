// 강당 무대(T5-102 '한 명 더'): 막·색 조명 넷·종이 달·빛을 받는 의자. 조명 조작대(devices.ts)에서 켜는 대로 막에 색 빛이 떨어지고,
// 넷이 맞으면 막이 갈라지며 피아노와 달이 드러난다. 진짜 점광은 쓰지 않는다: 더하기 섞기 판 몇 장뿐이라 태블릿에서도 가볍다.
import * as THREE from 'three';
import { box, cyl, paint, at, rbox } from '../art/geo';
import * as P from '../art/props';
import { STAGE_COLOR } from '../art/storyArt';
import { blk, clueLamp, sq, solid, spot, type Rm } from './furn';
import { uprightPiano } from './instruments';

/** 월드가 부르는 무대 손잡이. 조마다 다르게 보인다(내 조가 켠 것만) */
export interface HallStage {
  /** 조작대에서 켜 둔 색들(누른 순서). 다 풀린 뒤에는 무시 */
  lights(order: readonly string[]): void;
  /** 조명 퍼즐을 풀었는가. 처음 그리기 전이면 곧바로 그 모습으로, 아니면 천천히 바뀐다 */
  open(on: boolean): void;
  update(dt: number): void;
}

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
const POOL = 'varying vec2 vUv; uniform vec3 uColor; uniform float uK; uniform float uP; void main(){ float d = length(vUv-0.5)*2.0; gl_FragColor = vec4(uColor*uK*pow(max(0.0,1.0-d),uP), 1.0); }';
/** 빛줄기: 위(uv.y 1)가 진하고 아래로 옅어진다. 옆 가장자리는 원뿔이라 저절로 겹친다 */
const BEAM = 'varying vec2 vUv; uniform vec3 uColor; uniform float uK; void main(){ gl_FragColor = vec4(uColor*uK*(0.18+0.82*vUv.y*vUv.y), 1.0); }';
interface Glow { m: THREE.Mesh; set(k: number, color?: THREE.Color): void }
function glow(rm: Rm, geo: THREE.BufferGeometry, frag: string, color: number | string, pow = 1.8): Glow {
  const u = { uColor: { value: new THREE.Color(color) }, uK: { value: 0 }, uP: { value: pow } };
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: VERT, fragmentShader: frag, uniforms: u }));
  m.renderOrder = 3; m.frustumCulled = false; m.visible = false;
  rm.ch.innerGroup.add(m);
  return { m, set(k, c) { u.uK.value = k; if (c) u.uColor.value.copy(c); m.visible = k > 0.004; } };
}

const RED = [0xc8383a, 0x9e2628] as const;
/** 주름 막 한 폭(가운데 x 0 = 바깥쪽 끝, 안쪽으로 w). dir = 안쪽 방향 */
function drape(w: number, h: number, dir: 1 | -1): THREE.BufferGeometry {
  const parts: P.Part[] = [], n = Math.round(w / 0.42), step = w / n;
  for (let k = 0; k < n; k++) parts.push({ key: 'props', g: at(paint(box(step * 1.02, h, k % 2 ? 0.2 : 0.12), RED[k % 2]!, 0x6a1a1c), dir * (k + 0.5) * step, h / 2, 0) });
  return P.mergeColored(parts);
}

export interface HallDims { H: number; sd: number; screen: THREE.Mesh; screenGlow: readonly { uK: { value: number } }[] }

export function buildHallStage(rm: Rm, o: HallDims): HallStage {
  const front = rm.z0 + o.sd, top = 1.1, zc = front - 0.55, HALF = 10.2, ch = o.H - top - 0.9;
  const M = rm.ctx.M.props;
  // 막은 번들거리지 않는 천: 손전등을 정면으로 비춰도 긁힌 자국 같은 반짝임이 없게 따로 둔다
  const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  // 고정된 옆 다리막·윗막
  for (const e of [-1, 1] as const) {
    const w = rm.w / 2 - HALF + 0.15, m = new THREE.Mesh(drape(w, ch, e < 0 ? 1 : -1), cloth);
    m.position.set(e < 0 ? rm.x0 : rm.x1, rm.base + top, zc - 0.12); m.receiveShadow = true; rm.ch.innerGroup.add(m);
  }
  const nv = Math.round(rm.w / 0.5);
  for (let k = 0; k < nv; k++) rm.b.add('props', at(paint(box(rm.w / nv, 0.95 + (k % 2) * 0.06, k % 2 ? 0.22 : 0.14), RED[k % 2]!, 0x6a1a1c), rm.x0 + (k + 0.5) * (rm.w / nv), rm.base + o.H - 0.5, zc + 0.12));
  // 갈라지는 막 두 폭(바깥 끝을 축으로 접힌다)
  const halves = ([-1, 1] as const).map((e) => {
    const m = new THREE.Mesh(drape(HALF, ch, e < 0 ? 1 : -1), cloth);
    m.position.set(rm.cx + e * HALF, rm.base + top, zc); m.castShadow = false; m.receiveShadow = true;
    rm.ch.innerGroup.add(m);
    return m;
  });
  // 무대 끝 발밑등: 막이 닫혀 있어도 무대가 어디인지 읽힌다
  for (let k = 0; k < 14; k++) rm.b.add('warmGlow', at(box(0.1, 0.035, 0.03), rm.cx - 9.1 + k * 1.4, rm.base + top + 0.05, front - 0.12));
  const foot = glow(rm, new THREE.PlaneGeometry(24, 3.4).translate(rm.cx, rm.base + top + 0.75, zc + 0.24), POOL, 0xffb870, 1.5);

  // 색 빛 넷: 막에 떨어지는 동그라미 → 막이 열리면 무대 바닥 웅덩이와 빛줄기
  const X = [-6.6, -2.2, 2.2, 6.6].map((d) => rm.cx + d);
  const pools = X.map((x) => glow(rm, new THREE.PlaneGeometry(4.6, 5.2).translate(x, rm.base + top + 2.5, zc + 0.26), POOL, 0xffffff, 1.1));
  const zs = front - 2.6, lampY = rm.base + o.H - 0.75, drop = lampY - rm.base - top;
  const beams = X.map((x) => glow(rm, new THREE.CylinderGeometry(0.12, 1.75, drop, 22, 1, true).translate(x * 0.86 + rm.cx * 0.14, lampY - drop / 2, zs), BEAM, 0xffffff));
  const floors = X.map((x) => glow(rm, new THREE.PlaneGeometry(5.4, 4.4).rotateX(-Math.PI / 2).translate(x * 0.86 + rm.cx * 0.14, rm.base + top + 0.012, zs), POOL, 0xffffff, 1.3));
  for (const x of X) rm.b.add('props', at(paint(cyl(0.14, 0.2, 0.3, 10), 0x2a2e35), x * 0.86 + rm.cx * 0.14, lampY + 0.12, zs));

  // 막 뒤: 피아노와 종이 달
  const pn = new THREE.Mesh(P.mergeColored(uprightPiano()), M);
  pn.position.set(rm.cx - 4.4, rm.base + top, front - 2.7); pn.rotation.y = -Math.PI / 2; pn.receiveShadow = true;
  rm.ch.innerGroup.add(pn);
  // 초승달 = 큰 원에서 오른쪽 위로 비껴 난 원을 뺀 모양(서명 표시·머그의 달과 같은 쪽으로 열린다)
  const R = 1.15, r2 = 0.98, off = 0.52, a = Math.acos((off * off + R * R - r2 * r2) / (2 * off * R)), b = Math.atan2(R * Math.sin(a), R * Math.cos(a) - off), pts: THREE.Vector2[] = [];
  for (let k = 0; k <= 40; k++) { const q = a + (2 * Math.PI - 2 * a) * k / 40; pts.push(new THREE.Vector2(Math.cos(q) * R, Math.sin(q) * R)); }
  for (let k = 0; k <= 30; k++) { const q = 2 * Math.PI - b - (2 * Math.PI - 2 * b) * k / 30; pts.push(new THREE.Vector2(off + Math.cos(q) * r2, Math.sin(q) * r2)); }
  const shape = new THREE.Shape(pts);
  const moonMat = new THREE.MeshBasicMaterial({ color: 0x6a5a30, side: THREE.DoubleSide });
  const moon = new THREE.Group(), disc = new THREE.Mesh(new THREE.ShapeGeometry(shape, 24), moonMat);
  disc.rotation.z = 0.6;
  for (const dx of [-0.6, 0.3]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.015, 4, 0.015), new THREE.MeshBasicMaterial({ color: 0x4a4436 })); s.position.set(dx, 2.6, -0.02); moon.add(s); }
  moon.add(disc); moon.position.set(rm.cx + 2.6, rm.base + 9, front - 2.9);
  rm.ch.innerGroup.add(moon);
  const back = glow(rm, new THREE.PlaneGeometry(5.6, 4.4).translate(rm.cx - 4.4, rm.base + top + 1.3, rm.z0 + 0.3), POOL, 0xffb46a, 1.4);      // 피아노 뒤 벽의 옅은 빛: 검은 피아노가 윤곽으로 읽히게
  const halo = glow(rm, new THREE.PlaneGeometry(7, 7).translate(rm.cx + 2.4, rm.base + 4.7, front - 3.0), POOL, 0xffe3a0, 2);

  // 통로에 혼자 나온 의자(괴담 '줄에서 나온 의자'): 풀면 이 자리에만 빛이 떨어지고 열쇠 조각이 놓여 있다
  const sx = rm.cx + 1.45, sz = front + 2.5;
  const seat = [
    at(paint(rbox(0.46, 0.04, 0.44, 0.01), 0x9aa0a8), 0, 0.46, 0), at(paint(rbox(0.46, 0.34, 0.03, 0.01), 0x9aa0a8, 0x70767e), 0, 0.76, 0.2),
    ...[-0.2, 0.2].flatMap((x) => [at(paint(cyl(0.012, 0.012, 0.98, 6), 0x3a3f47), x, 0.47, 0.17, 0, -0.1), at(paint(cyl(0.012, 0.012, 0.52, 6), 0x3a3f47), x, 0.24, -0.08, 0, 0.42)]),
  ].map((g): P.Part => ({ key: 'props', g }));
  const chair = new THREE.Mesh(P.mergeColored(seat), M); chair.position.set(sx, rm.base, sz); chair.rotation.y = 0.16; chair.receiveShadow = true;
  rm.ch.innerGroup.add(chair); solid(rm, sx, sz, 0.5, 0.5, 0.95);
  const gift = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: 0xe6b84e, emissive: 0x8a5f14, emissiveIntensity: 0.9, metalness: 0.5, roughness: 0.35 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.014, 8, 18).rotateX(Math.PI / 2), gold), stem = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.026), gold);
  stem.position.x = 0.1; gift.add(ring, stem);
  const letter = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.004, 0.14), new THREE.MeshStandardMaterial({ color: 0xfbf6e6, emissive: 0x6a6450, emissiveIntensity: 0.5 })); letter.position.set(0.02, -0.014, 0.07); letter.rotation.y = 0.3; gift.add(letter);
  gift.position.set(sx - 0.05, rm.base + 0.505, sz - 0.02); gift.visible = false; rm.ch.innerGroup.add(gift);
  const white = glow(rm, new THREE.PlaneGeometry(3.2, 3.2).rotateX(-Math.PI / 2).translate(sx, rm.base + 0.012, sz), POOL, 0xfff3da, 1.5);
  const shaft = glow(rm, new THREE.CylinderGeometry(0.1, 0.95, o.H - 0.6, 22, 1, true).translate(sx, rm.base + (o.H - 0.6) / 2, sz), BEAM, 0xfff3da);

  // 조명 조작대: 통로 가운데. 무대를 바라보고 선다
  const dx = rm.cx, dz = front + 5.1;
  blk(rm, 1.5, 0.86, 0.62, dx, 0, dz, 0x3a3f49, 0x24272d); blk(rm, 1.56, 0.05, 0.7, dx, 0.86, dz, 0x4a505b); solid(rm, dx, dz, 1.56, 0.72, 1.0);
  Object.values(STAGE_COLOR).forEach((c, k) => {
    const x = dx - 0.48 + k * 0.32, hue = new THREE.Color(c);
    sq(rm, 0.2, 0.02, 0.36, x, 0.91, dz - 0.02, 0x16181c);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.035, 14), new THREE.MeshBasicMaterial({ color: hue.multiplyScalar(0.75) })); b.position.set(x, rm.base + 0.945, dz - 0.1); rm.ch.innerGroup.add(b);
    sq(rm, 0.05, 0.03, 0.04, x, 0.93, dz + 0.1, 0xd8d4c8);
  });
  spot(rm, `p-4f-hall|${rm.r.id}`, dx, dz + 0.75, 2.3, [dx, 1.12, dz]);
  clueLamp(rm, 'p-4f-hall', dx, 1.7, dz + 0.2, 0.55, 3.2);

  // ---- 움직임 ----
  let order: readonly string[] = [], solved = false, seen = false, t = 0;
  const lv = [0, 0, 0, 0], color = new THREE.Color(), SHOW = ['노랑', '파랑', '분홍', '달'];
  const ease = (a: number, b: number, x: number): number => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  const scr = o.screen.material as THREE.MeshBasicMaterial, scr0 = scr.color.clone(), glow0 = o.screenGlow.map((u) => u.uK.value);
  /** 층의 물체는 다 지은 뒤 자리 계산을 멈춘다(FloorWorld.freeze): 움직인 것만 직접 다시 */
  const place = (m: THREE.Object3D): void => { m.updateMatrix(); m.updateMatrixWorld(true); };
  const paintAll = (): void => {
    const part = ease(0.8, 4.2, t), down = ease(3.2, 6.8, t), lit = ease(5.6, 7.4, t), chairLit = ease(6.8, 8.2, t);
    for (const m of halves) { m.scale.x = 1 - 0.86 * part; place(m); }
    const list = solved && !order.length ? SHOW : order;
    for (let i = 0; i < 4; i++) {
      const name = list[i] ?? '', k = lv[i]!;
      color.set(STAGE_COLOR[name] ?? '#ffffff');
      pools[i]!.set(k * 0.62 * (1 - part), color); beams[i]!.set(k * 0.1 * part, color); floors[i]!.set(k * 0.42 * part, color);
    }
    foot.set(0.11 * (1 - part * 0.6));
    const off = ease(0, 1.2, t);
    scr.color.copy(scr0).multiplyScalar(1 - off); o.screen.visible = off < 0.99; o.screenGlow.forEach((u, i) => { u.uK.value = glow0[i]! * (part * 0.25 + (1 - part) * 0.12) * (1 - off * 0.8); });
    moon.position.y = rm.base + 9.6 - 5.0 * down; place(moon); moonMat.color.setHex(0x6a5a30).lerp(MOON_ON, lit); halo.set(0.34 * lit); back.set(0.3 * part);
    white.set(0.75 * chairLit); shaft.set(0.12 * chairLit); gift.visible = chairLit > 0.3;
  };
  paintAll();
  return {
    lights(list) { if (!solved) order = [...list]; },
    open(on) { if (on === solved) return; solved = on; if (!seen) { t = on ? 99 : 0; lv.fill(on ? 1 : 0); paintAll(); } },
    update(dt) {
      seen = true;
      let move = false;
      for (let i = 0; i < 4; i++) { const want = solved || order[i] ? 1 : 0, d = want - lv[i]!; if (Math.abs(d) > 0.002) { lv[i]! += Math.sign(d) * Math.min(Math.abs(d), dt * 3.4); move = true; } }
      if (solved && t < 9) { t += dt; move = true; } else if (!solved && t > 0) { t = 0; move = true; }
      if (move) paintAll();
    },
  };
}
const MOON_ON = new THREE.Color(0xffe9ae);
