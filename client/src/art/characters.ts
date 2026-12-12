// 캐릭터 2종: 학생, 교무부장님. 2.5등신, 둥근 형태, 약한 외곽선, 뼈대 없이 부위별 변환 + 이징 (ART 5절, SPACES 캐릭터 절).
// 연기는 ART 3-5절·STORY 3·5절: 교무부장님은 머리 위 아이콘 없이 빛과 소리로만 존재를 알린다.
import * as THREE from 'three';
import { PAL, TEAM_COLORS } from './palette';
import { rbox, cyl, sphere, capsule, paint, at } from './geo';
import { mergeColored, type Part } from './props';
import { characterMaterial, contactShadowMaterial } from './materials';

export type CharKind = 'student' | 'chaser';
/**
 * idle 서 있기 · walk/run 이동 · crouch 웅크림 · hide 웅크리고 입 막기(학생) · pray 합장(엔딩, 랜턴은 발치에)
 * chase 몸을 앞으로(달려들지 않는다) · peek 멈춰 서서 랜턴을 들어 올려 들여다보기 · sigh 놓쳤을 때 어깨가 내려감
 * catch 잡을 때 어깨에 손을 얹음(왼손을 앞으로)
 */
export type CharState = 'idle' | 'walk' | 'run' | 'crouch' | 'hide' | 'pray' | 'chase' | 'peek' | 'sigh' | 'catch';

export interface CharOpts { team?: number; hair?: 0 | 1 | 2; gym?: boolean; bag?: boolean }

export interface Character {
  kind: CharKind;
  root: THREE.Group;
  material: THREE.MeshStandardMaterial;
  /** 교무부장님 랜턴의 호박색 점광 (ART 3-1절). 두 품질 모두 켜고, 그림자는 고품질만 */
  warmLight: THREE.PointLight | null;
  /** 랜턴 아래 바닥 번짐(가산) */
  glowDecal: THREE.ShaderMaterial | null;
  setState(s: CharState): void;
  /** 0~1: 그 조가 모은 쪽지 비율. 랜턴 호박색의 채도·번짐을 아주 조금 키운다(ART 3-1절 뒤집힘) */
  setWarmth(w: number): void;
  /** 교무부장님 몸이 자기 랜턴 그림자를 드리울지 (모퉁이 연출에서 켠다) */
  setSelfShadow(on: boolean): void;
  /** speed = 실제 이동 속도(m/s). 걸음 주기를 맞춘다 */
  update(dt: number, speed: number): void;
}

const SKIN = 0xf3d3b8;
/** 랜턴(점광) 그림자를 드리우는 물체의 레이어. 벽·천장·학생에 켠다 */
export const LANTERN_SHADOW_LAYER = 2;
const OUTLINE_W = 0.011;

let outlineMat: THREE.MeshBasicMaterial | null = null;
/** 뒤집힌 껍질 외곽선. 멀수록 얇아지다 7~12m에서 사라진다(원거리 점선·깜박임 방지) */
function getOutlineMat(): THREE.MeshBasicMaterial {
  if (outlineMat) return outlineMat;
  const m = new THREE.MeshBasicMaterial({ color: 0x0a0f1c, side: THREE.BackSide, fog: true });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying float vOlFade;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float olD = -(modelViewMatrix * vec4(transformed, 1.0)).z;
      vOlFade = 1.0 - smoothstep(7.0, 12.0, olD);
      transformed += normalize(normal) * ${OUTLINE_W.toFixed(4)} * (0.55 + 0.45 * clamp(olD / 4.0, 0.0, 1.0)) * vOlFade;`);
    sh.fragmentShader = 'varying float vOlFade;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n  if (vOlFade < 0.03) discard;');
  };
  m.customProgramCacheKey = () => 'outline-v2';
  outlineMat = m;
  return m;
}

function partMesh(parts: Part[], mat: THREE.Material, outline = true): THREE.Mesh {
  const g = mergeColored(parts);
  const mesh = new THREE.Mesh(g, mat);
  mesh.castShadow = true; mesh.receiveShadow = true;
  if (outline) {
    const ol = new THREE.Mesh(g, getOutlineMat());
    ol.raycast = () => {};
    ol.castShadow = false;
    mesh.add(ol);
  }
  return mesh;
}
const C = (g: THREE.BufferGeometry, color: number, bottom?: number): Part => ({ key: 'c', g: paint(g, color, bottom) });
const dark = (c: number, k = 0.75) => new THREE.Color(c).multiplyScalar(k).getHex();

interface Rig {
  hips: THREE.Group; torso: THREE.Group; head: THREE.Group;
  legL: THREE.Group; legR: THREE.Group; armL: THREE.Group; armR: THREE.Group;
  bag: THREE.Group | null;
  shoulderX: number; shoulderY: number; armLen: number; hipY: number;
}

/** 팔: 어깨에서 -y 방향으로 매달린 형상. 손 위치를 목표로 회전시킨다. */
function buildArm(sleeve: number, skin: number, len: number, sleeveLen: number, r: number, mat: THREE.Material, cuff?: number): THREE.Group {
  const g = new THREE.Group();
  const parts: Part[] = [
    C(at(sphere(r * 1.12, 10, 8), 0, -r * 0.2, 0), sleeve),                                    // 어깨 둥근 이음새
    C(at(capsule(r, sleeveLen, 3, 8), 0, -sleeveLen / 2 - r * 0.3, 0), sleeve, dark(sleeve, 0.85)),
  ];
  if (cuff !== undefined) parts.push(C(at(cyl(r * 0.9, r * 0.95, 0.03, 10), 0, -sleeveLen - r * 0.55, 0), cuff));
  if (len > sleeveLen + 0.02) parts.push(C(at(capsule(r * 0.82, len - sleeveLen - r, 3, 8), 0, -sleeveLen - (len - sleeveLen) / 2, 0), skin));
  const hand = sphere(r * 1.15, 10, 8); hand.scale(0.8, 1.05, 1.0);
  parts.push(C(at(hand, 0, -len - r * 0.4, 0), skin));
  g.add(partMesh(parts, mat));
  return g;
}

function buildRig(kind: CharKind, o: CharOpts, mat: THREE.Material): Rig & { root: THREE.Group; faceParts: THREE.Object3D[] } {
  const chaser = kind === 'chaser';
  const s = chaser ? 1 : 0.93;
  const root = new THREE.Group();
  const hips = new THREE.Group(); root.add(hips);
  const hipY = 0.42 * s;
  hips.position.y = hipY;

  // ---- 다리 ----
  const legCol = chaser ? 0x2b2e35 : (o.gym ? 0x1f2a4a : SKIN);
  const legs: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(sx * 0.085 * s, 0, 0);
    const parts: Part[] = [C(at(capsule(0.072 * s, 0.24 * s, 3, 8), 0, -0.19 * s, 0), legCol)];
    if (!chaser && !o.gym) parts.push(C(at(cyl(0.068 * s, 0.07 * s, 0.1 * s, 8), 0, -0.34 * s, 0), 0xf4f4f0));       // 흰 양말
    const shoe = rbox(0.13 * s, 0.075 * s, 0.21 * s, 0.035 * s, 2);
    parts.push(C(at(shoe, 0, -0.39 * s, 0.03 * s), chaser ? 0x121318 : 0x2a2622));
    leg.add(partMesh(parts, mat));
    hips.add(leg); legs.push(leg);
  }

  // ---- 몸통 ----
  const torso = new THREE.Group(); hips.add(torso);
  const tp: Part[] = [];
  let bag: THREE.Group | null = null;
  if (chaser) {
    const JK = 0x3b3f47, JK_D = 0x2c3037;
    const body = cyl(0.17, 0.23, 0.5, 16); body.scale(1, 1, 0.82);
    tp.push(C(at(body, 0, 0.25, 0), JK, JK_D));
    const hem = cyl(0.235, 0.245, 0.08, 16); hem.scale(1, 1, 0.84);
    tp.push(C(at(hem, 0, 0.02, 0), JK_D));
    // 어깨 덮개: 몸통과 팔 사이 각진 단차를 둥글게 잇는다
    const yoke = sphere(0.2, 16, 8); yoke.scale(1.12, 0.42, 0.82);
    tp.push(C(at(yoke, 0, 0.47, 0), JK));
    // 흰 이너(블라우스): V 자로 보이게 두 장 + 셔츠 깃
    for (const sx of [-1, 1]) {
      tp.push(C(at(rbox(0.07, 0.2, 0.04, 0.015), sx * 0.032, 0.38, 0.13, 0, -0.2, sx * -0.25), 0xf2f0ea));
      tp.push(C(at(rbox(0.07, 0.04, 0.05, 0.015), sx * 0.06, 0.5, 0.11, sx * 0.4, -0.3, sx * 0.5), 0xf7f5ef));    // 깃
    }
    // 재킷 라펠: 두께와 꺾임이 있는 입체 (몸통에서 살짝 들뜸)
    for (const sx of [-1, 1]) {
      tp.push(C(at(rbox(0.065, 0.28, 0.035, 0.014), sx * 0.085, 0.32, 0.158, sx * 0.12, -0.12, sx * 0.3), JK_D, dark(JK_D, 0.8)));
      tp.push(C(at(rbox(0.05, 0.08, 0.03, 0.012), sx * 0.12, 0.45, 0.13, sx * 0.3, -0.25, sx * 0.9), JK_D));   // 위 깃
    }
    tp.push(C(at(sphere(0.013, 6, 4), 0, 0.17, 0.19), 0x1a1c20));                                 // 단추
    tp.push(C(at(sphere(0.013, 6, 4), 0, 0.09, 0.195), 0x1a1c20));
    for (const sx of [-1, 1]) tp.push(C(at(rbox(0.1, 0.012, 0.02, 0.004), sx * 0.12, 0.13, 0.19, sx * 0.25), JK_D));   // 주머니 덮개
    tp.push(C(at(cyl(0.07, 0.08, 0.06, 10), 0, 0.5, 0), SKIN));                                   // 목
  } else {
    const shirt = o.gym ? 0x8d9298 : 0xf4f4f0;
    const body = cyl(0.15 * s, 0.19 * s, 0.38 * s, 14); body.scale(1, 1, 0.82);
    tp.push(C(at(body, 0, 0.27 * s, 0), shirt, dark(shirt, 0.9)));
    if (o.gym) {
      tp.push(C(at(cyl(0.2 * s, 0.2 * s, 0.1 * s, 14).scale(1, 1, 0.84), 0, 0.05 * s, 0), 0x1f2a4a));
    } else {
      const skirt = cyl(0.19 * s, 0.26 * s, 0.2 * s, 16); skirt.scale(1, 1, 0.86);
      tp.push(C(at(skirt, 0, 0.02 * s, 0), 0x1f2a4a, 0x18213b));
    }
    const team = TEAM_COLORS[(o.team ?? 4) % TEAM_COLORS.length]!;
    const scarf = new THREE.TorusGeometry(0.1 * s, 0.035 * s, 6, 14); scarf.rotateX(Math.PI / 2); scarf.scale(1, 1, 0.9);
    tp.push(C(at(scarf, 0, 0.45 * s, 0.01), team));
    tp.push(C(at(rbox(0.06 * s, 0.16 * s, 0.03 * s, 0.012), 0.05 * s, 0.37 * s, 0.14 * s, 0, -0.15, 0.15), team));
    tp.push(C(at(rbox(0.08 * s, 0.05 * s, 0.012, 0.006), -0.07 * s, 0.34 * s, 0.135 * s, 0, -0.18), 0xffffff));   // 이름표
    tp.push(C(at(cyl(0.06 * s, 0.07 * s, 0.06 * s, 10), 0, 0.49 * s, 0), SKIN));
    if (o.bag !== false) {
      // 백팩: 둥근 몸판 + 덮개 + 앞주머니 + 어깨끈. 뛰면 흔들린다(ART 3-5절)
      bag = new THREE.Group(); bag.position.set(0, 0.42 * s, -0.13 * s);
      const BC = 0x2e3a52;
      const bp: Part[] = [
        C(at(rbox(0.27 * s, 0.32 * s, 0.13 * s, 0.05, 2), 0, -0.16 * s, -0.06 * s), BC, dark(BC, 0.75)),
        C(at(rbox(0.25 * s, 0.11 * s, 0.14 * s, 0.04, 2), 0, -0.04 * s, -0.065 * s), dark(BC, 0.85)),
        C(at(rbox(0.18 * s, 0.1 * s, 0.05 * s, 0.025, 2), 0, -0.23 * s, -0.135 * s), dark(BC, 0.9)),
        C(at(capsule(0.012, 0.05, 2, 6), 0, 0.02 * s, -0.04 * s, 0, 0, Math.PI / 2), 0x1a1f2c),    // 손잡이 고리
      ];
      for (const sx of [-1, 1]) bp.push(C(at(rbox(0.035 * s, 0.3 * s, 0.02, 0.008), sx * 0.09 * s, -0.08 * s, 0.03 * s, 0, 0.12), 0x1e2536));
      bag.add(partMesh(bp, mat));
      torso.add(bag);
    }
  }
  torso.add(partMesh(tp, mat));

  // ---- 머리 ----
  const head = new THREE.Group();
  const neckY = chaser ? 0.5 : 0.5 * s;
  head.position.y = neckY;
  torso.add(head);
  const hr = chaser ? 0.31 : 0.3 * s;
  const hp: Part[] = [C(at(sphere(hr, 20, 14), 0, hr * 0.92, 0), SKIN)];
  const hairCol = chaser ? 0x5a3a26 : [0x2a211c, 0x3a2a20, 0x1e1a18][o.hair ?? 0]!;
  const hairDark = dark(hairCol);
  const cap = sphere(hr * 1.07, 20, 14);
  hp.push(C(at(cap, 0, hr * 1.0, -0.06), hairCol, hairDark));
  const faceParts: THREE.Object3D[] = [];
  if (chaser) {
    // 옆 가르마 + 볼륨: 앞머리 한쪽으로 쓸어 넘김
    const swoop = sphere(0.2, 14, 10); swoop.scale(1.35, 0.55, 0.85); swoop.rotateZ(-0.35);
    hp.push(C(at(swoop, 0.07, hr * 1.55, 0.13), hairCol));
    const vol = sphere(0.17, 12, 10); vol.scale(1, 0.8, 1.1);
    hp.push(C(at(vol, -0.2, hr * 1.42, 0.02), hairCol));
    const side = sphere(0.13, 10, 8); side.scale(0.7, 1.2, 1);
    hp.push(C(at(side, -0.28, hr * 0.95, 0.07), hairCol, hairDark));
    hp.push(C(at(side.clone(), 0.28, hr * 0.95, 0.04), hairCol, hairDark));
    // 진주 귀걸이
    for (const sx of [-1, 1]) hp.push(C(at(sphere(0.024, 8, 6), sx * 0.3, hr * 0.62, 0.02), 0xf7f3ea));
  } else {
    const bang = sphere(hr * 0.9, 14, 10); bang.scale(1.05, 0.5, 0.75);
    hp.push(C(at(bang, 0.0, hr * 1.5, 0.1), hairCol));
    if ((o.hair ?? 0) === 0) {
      // 단발: 열린 면 없이 닫힌 덩어리(양옆 + 뒤)로 만든다. 열린 원통은 외곽선이 안쪽에서 비쳐 검은 고리가 생겼다
      for (const sx of [-1, 1]) {
        const lock = capsule(hr * 0.3, hr * 0.62, 3, 10); lock.scale(0.85, 1, 1.25);
        hp.push(C(at(lock, sx * hr * 0.86, hr * 0.78, -hr * 0.12, 0, 0, sx * 0.08), hairCol, hairDark));
      }
      const back = sphere(hr * 1.06, 16, 10); back.scale(1.02, 0.78, 0.72);
      hp.push(C(at(back, 0, hr * 0.78, -hr * 0.42), hairCol, hairDark));
    } else if (o.hair === 1) {
      hp.push(C(at(capsule(0.07, 0.22, 3, 8), 0, hr * 0.85, -hr * 1.12, 0, 0.5), hairCol, hairDark));
      hp.push(C(at(sphere(0.045, 8, 6), 0, hr * 1.25, -hr * 0.98), TEAM_COLORS[(o.team ?? 4) % 6]!));
    } else {
      const long = rbox(hr * 2.1, hr * 1.6, hr * 0.9, 0.12, 2); hp.push(C(at(long, 0, hr * 0.45, -0.12), hairCol, hairDark));
    }
  }
  head.add(partMesh(hp, mat));

  if (!chaser) {
    // 학생 얼굴: 점 눈 + 작은 입 + 볼터치 (교무부장님과 같은 문법, 안경 없음). 외곽선 없이 별도 메시
    const fp: Part[] = [];
    const ey = hr * 0.95, ez = hr * 0.965;
    for (const sx of [-1, 1]) fp.push(C(at(sphere(0.024, 8, 6), sx * 0.095, ey, ez), 0x1a1410));
    fp.push(C(at(rbox(0.04, 0.009, 0.01, 0.003), 0, hr * 0.68, hr * 0.985), 0x7a3a2a));
    for (const sx of [-1, 1]) {
      const blush = sphere(0.04, 8, 6); blush.scale(1.2, 0.6, 0.4);
      fp.push(C(at(blush, sx * 0.16, hr * 0.76, hr * 0.84, sx * 0.5), 0xf2a08a));
    }
    head.add(new THREE.Mesh(mergeColored(fp), mat));
  }

  if (chaser) {
    // 기본 얼굴(점 눈 + 미소) + 둥근 검은테 안경. 외곽선 없이 별도 메시
    const fp: Part[] = [];
    const ey = hr * 0.98, ez = hr * 0.975;
    for (const sx of [-1, 1]) fp.push(C(at(sphere(0.026, 8, 6), sx * 0.1, ey, ez), 0x1a1410));
    const smile = new THREE.TorusGeometry(0.055, 0.011, 5, 12, Math.PI); smile.rotateZ(Math.PI);
    fp.push(C(at(smile, 0, hr * 0.7, hr * 0.99), 0x7a3a2a));
    for (const sx of [-1, 1]) {
      const blush = sphere(0.045, 8, 6); blush.scale(1.2, 0.6, 0.4);
      fp.push(C(at(blush, sx * 0.17, hr * 0.78, hr * 0.84, sx * 0.5), 0xf2a08a));
    }
    const face = new THREE.Mesh(mergeColored(fp), mat);
    head.add(face); faceParts.push(face);
    // 안경: 얼굴에서 충분히 띄우고(겹침 깨짐 방지) 테를 조금 굵게(멀리서도 끊기지 않게)
    const gp: Part[] = [];
    for (const sx of [-1, 1]) {
      const ring = new THREE.TorusGeometry(0.07, 0.013, 6, 20);
      gp.push(C(at(ring, sx * 0.1, ey, ez + 0.045), 0x16171c));
      // 다리: 머리 옆면을 따라 귀 쪽으로 (머리 표면 밖)
      gp.push(C(at(rbox(0.014, 0.014, 0.2, 0.005), sx * 0.205, ey + 0.012, ez - 0.07, sx * -0.42), 0x16171c));
    }
    gp.push(C(at(rbox(0.06, 0.014, 0.014, 0.005), 0, ey + 0.02, ez + 0.05), 0x16171c));
    head.add(new THREE.Mesh(mergeColored(gp), mat));
  }

  // ---- 팔 ----
  const shoulderX = chaser ? 0.21 : 0.18 * s, shoulderY = chaser ? 0.43 : 0.4 * s;
  const sleeve = chaser ? 0x3b3f47 : (o.gym ? 0x8d9298 : 0xf4f4f0);
  const armLen = chaser ? 0.36 : 0.32 * s;
  const cuff = chaser ? 0xf2f0ea : undefined;
  const armL = buildArm(sleeve, SKIN, armLen, chaser ? armLen - 0.02 : 0.12 * s, 0.058 * s, mat, cuff);
  const armR = buildArm(sleeve, SKIN, armLen, chaser ? armLen - 0.02 : 0.12 * s, 0.058 * s, mat, cuff);
  armL.position.set(-shoulderX, shoulderY, 0); armR.position.set(shoulderX, shoulderY, 0);
  torso.add(armL, armR);

  return { root, hips, torso, head, legL: legs[0]!, legR: legs[1]!, armL, armR, bag, shoulderX, shoulderY, armLen, hipY, faceParts };
}

const DOWN = new THREE.Vector3(0, -1, 0);
function aimArm(arm: THREE.Group, from: THREE.Vector3, to: THREE.Vector3): void {
  const d = to.clone().sub(from).normalize();
  arm.quaternion.setFromUnitVectors(DOWN, d);
}
const ease = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };

const WARM_COOL = new THREE.Color(0xffd6a0), WARM_HOT = new THREE.Color(0xffbb5c);

export function createCharacter(kind: CharKind, o: CharOpts = {}): Character {
  const chaser = kind === 'chaser';
  const mat = chaser ? characterMaterial(PAL.warm, 0.22, 3.0) : characterMaterial(PAL.moon, 0.08, 3.5);
  const r = buildRig(kind, o, mat);
  const root = r.root;
  root.name = kind;
  // 학생은 랜턴 그림자를 드리운다(벽에 길게). 교무부장님 자신은 기본 제외(setSelfShadow로 켠다)
  const shadowMeshes: THREE.Mesh[] = [];
  root.traverse((ob) => {
    const m = ob as THREE.Mesh;
    if (m.isMesh && m.material === mat) { shadowMeshes.push(m); if (!chaser) m.layers.enable(LANTERN_SHADOW_LAYER); }
  });

  // 발밑 접지 그림자 (두 품질 공통: 저품질에서 뜬 느낌 방지)
  const foot = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.6).rotateX(-Math.PI / 2), contactShadowMaterial(true, chaser ? 0.45 : 0.55));
  foot.position.y = 0.006; foot.renderOrder = 1;
  root.add(foot);

  let warmLight: THREE.PointLight | null = null;
  let glowDecal: THREE.ShaderMaterial | null = null;
  let lantern: THREE.Group | null = null, floorGlow: THREE.Mesh | null = null, coreMat: THREE.MeshBasicMaterial | null = null;
  const BASE_INT = 1.7;
  if (chaser) {
    // 호박색 랜턴: 화면에서 움직이는 유일한 따뜻한 광원. 모퉁이를 돌기 전에 빛이 먼저 온다
    lantern = new THREE.Group();
    const lp: Part[] = [
      C(at(rbox(0.15, 0.03, 0.15, 0.01), 0, 0.075, 0), 0x2e2620),
      C(at(rbox(0.16, 0.035, 0.16, 0.012), 0, -0.085, 0), 0x2e2620),
      C(at(cyl(0.03, 0.05, 0.04, 8), 0, 0.105, 0), 0x2e2620),
      ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => C(at(rbox(0.016, 0.15, 0.016, 0.005), a! * 0.064, 0, b! * 0.064), 0x3a3028)),
    ];
    const handle = new THREE.TorusGeometry(0.055, 0.008, 5, 12, Math.PI);
    lp.push(C(at(handle, 0, 0.125, 0), 0x3a3028));
    const frame = new THREE.Mesh(mergeColored(lp), mat); frame.castShadow = false;
    lantern.add(frame);
    coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(PAL.warm).multiplyScalar(2.2) });
    const core = new THREE.Mesh(rbox(0.11, 0.13, 0.11, 0.02), coreMat);
    lantern.add(core);
    // 감쇠 1.0(완만): 발밑이 하얗게 타지 않으면서 7m 밖 모퉁이까지 빛이 먼저 닿는다
    warmLight = new THREE.PointLight(PAL.warm, BASE_INT, 7.5, 1.0);
    warmLight.position.y = 0.2;           // 빛 중심을 랜턴 위쪽에: 발밑 바닥이 하얗게 타지 않게
    warmLight.castShadow = true;
    warmLight.shadow.mapSize.set(512, 512);
    warmLight.shadow.camera.layers.set(LANTERN_SHADOW_LAYER);   // 벽·천장·학생만 그림자를 드리운다(가구 제외: 6면 렌더 비용)
    warmLight.shadow.camera.near = 0.15; warmLight.shadow.camera.far = 8;
    warmLight.shadow.bias = -0.004; warmLight.shadow.radius = 3.5;
    lantern.add(warmLight);
    root.add(lantern);
    glowDecal = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true,
      uniforms: { uColor: { value: new THREE.Color(PAL.warm) }, uInt: { value: 0.04 }, ...THREE.UniformsLib.fog },
      vertexShader: '#include <fog_pars_vertex>\nvarying vec2 vUv; void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
      fragmentShader: '#include <fog_pars_fragment>\nvarying vec2 vUv; uniform vec3 uColor; uniform float uInt; void main(){ float d = length(vUv-0.5)*2.0; gl_FragColor = vec4(uColor*uInt*pow(max(0.0,1.0-d),2.2), 1.0);\n#include <fog_fragment>\n}',
    });
    floorGlow = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 4.5).rotateX(-Math.PI / 2), glowDecal);
    floorGlow.position.y = 0.012; floorGlow.renderOrder = 2;
    root.add(floorGlow);
    // 선생님 제공 얼굴 그림(private, 허락 전 커밋 금지)이 있으면 기본 얼굴 대신 쓴다
    new THREE.TextureLoader().load('private/chaser-face.png', (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
      plane.position.set(0, 0.3, 0.31);
      r.head.add(plane);
      for (const f of r.faceParts) f.visible = false;
    }, undefined, () => { /* 파일 없음: 기본 얼굴 유지 */ });
  }

  let phase = Math.random() * 10, t = 0, lanSwing = 0, bagSwing = 0, warmth = 0;
  // 부드러운 가중치 (이징)
  const w = { move: 0, run: 0, crouch: 0, pray: 0, lean: 0, hide: 0, peek: 0, sigh: 0, catch: 0 };
  const target = { ...w };

  const ch: Character = {
    kind, root, warmLight, glowDecal, material: mat,
    setState(s) {
      target.crouch = s === 'crouch' || s === 'hide' ? 1 : 0;
      target.hide = s === 'hide' ? 1 : 0;
      target.pray = s === 'pray' ? 1 : 0;
      target.run = s === 'run' || s === 'chase' ? 1 : 0;
      target.lean = s === 'chase' ? 1 : s === 'run' ? 0.5 : 0;
      target.peek = s === 'peek' ? 1 : 0;
      target.sigh = s === 'sigh' ? 1 : 0;
      target.catch = s === 'catch' ? 1 : 0;
    },
    setWarmth(v) {
      warmth = Math.min(1, Math.max(0, v));
      if (warmLight) {
        warmLight.color.copy(WARM_COOL).lerp(new THREE.Color(PAL.warm), Math.min(1, warmth * 2)).lerp(WARM_HOT, Math.max(0, warmth * 2 - 1) * 0.6);
        warmLight.intensity = BASE_INT * (1 + 0.12 * warmth);
        warmLight.distance = 7.5 + 0.6 * warmth;
      }
      if (glowDecal) glowDecal.uniforms.uColor!.value.copy(warmLight ? warmLight.color : new THREE.Color(PAL.warm));
    },
    setSelfShadow(on) {
      if (!chaser) return;
      for (const m of shadowMeshes) { if (on) m.layers.enable(LANTERN_SHADOW_LAYER); else m.layers.disable(LANTERN_SHADOW_LAYER); }
    },
    update(dt, speed) {
      t += dt;
      target.move = Math.min(1, speed / 1.2);
      const k = 1 - Math.exp(-dt * 8);
      for (const key of Object.keys(w) as (keyof typeof w)[]) w[key] += (target[key] - w[key]) * k;
      // 걸음 주기: 보폭 약 0.55m(걷기)~0.9m(달리기). 교무부장님은 메트로놈처럼 일정한 리듬
      const stride = 0.55 + 0.35 * w.run;
      phase += dt * (speed / stride) * Math.PI;
      const sw = Math.sin(phase), bob = Math.abs(Math.cos(phase));
      const amp = w.move * (0.45 + 0.35 * w.run) * (1 - 0.6 * w.crouch);
      // 서 있을 때 체중 이동(정지 자세가 굳어 보이지 않게)
      const idle = (1 - w.move) * (1 - w.crouch);
      const shift = Math.sin(t * 0.8) * idle;
      r.legL.rotation.x = sw * amp - w.crouch * 1.1;
      r.legR.rotation.x = -sw * amp - w.crouch * 1.1;
      r.legL.rotation.z = -0.03 * shift; r.legR.rotation.z = -0.03 * shift;
      r.hips.position.y = r.hipY - w.crouch * 0.2 + w.move * bob * (0.025 + 0.03 * w.run) + Math.sin(t * 2.1) * 0.006 * idle - w.sigh * 0.015;
      r.hips.position.x = shift * 0.018;
      r.hips.rotation.y = sw * 0.06 * w.move;
      r.hips.rotation.z = shift * 0.03;
      r.torso.rotation.x = w.lean * 0.32 + w.crouch * 0.35 + w.move * 0.04 + w.peek * 0.12 + w.sigh * 0.12 + w.hide * 0.1;
      r.torso.rotation.z = Math.sin(phase) * 0.035 * w.move - shift * 0.045;
      r.torso.rotation.y = w.peek * -0.12;
      r.head.rotation.x = -w.lean * 0.2 - w.crouch * 0.15 + Math.sin(t * 1.3) * 0.02 + w.sigh * 0.3 - w.peek * 0.05 + w.hide * 0.05;
      r.head.rotation.z = Math.sin(phase + 0.6) * 0.04 * w.move + (chaser ? Math.sin(t * 0.9) * 0.05 * (1 - w.run) : 0) + shift * 0.04;
      r.head.rotation.y = w.peek * 0.25 + (w.hide ? Math.sin(t * 0.7) * 0.25 * w.hide : 0);
      // 손 목표 위치 (몸통 로컬)
      const handR = new THREE.Vector3();
      const sy = r.shoulderY - w.sigh * 0.04, sx = r.shoulderX, L = r.armLen + 0.05;
      for (const [arm, side] of [[r.armL, -1], [r.armR, 1]] as const) {
        const from = new THREE.Vector3(side * sx, sy, 0);
        const swing = -side * sw * amp * 0.8;
        const hang = new THREE.Vector3(side * (sx + 0.05), sy - L * Math.cos(swing), L * Math.sin(swing) * 0.9);
        if (lantern && side === 1) hang.set(sx + 0.06, sy - L * 0.86, 0.17 + sw * 0.03 * w.move);   // 랜턴 든 손은 살짝 앞으로
        if (lantern && side === -1) hang.set(-sx - 0.01, sy - L * 0.8, 0.12);                        // 빈손은 몸 앞쪽으로 가볍게
        const pump = new THREE.Vector3(side * (sx * 0.8), sy - L * 0.55, 0.15 + side * sw * 0.2 * w.run);
        const pray = new THREE.Vector3(side * 0.03, sy - 0.16, 0.25 + Math.sin(t * 1.7) * 0.01);
        const crouchHug = new THREE.Vector3(side * 0.12, sy - 0.3, 0.22);
        // 숨기: 왼손으로 입을 막는다(STORY 3절의 긴장), 오른손은 무릎
        const mouth = side === -1 ? new THREE.Vector3(0.0, sy + 0.34, 0.3) : crouchHug.clone();
        // 들여다보기: 랜턴을 얼굴 높이 앞으로 들어 올린다
        const lift = side === 1 && lantern ? new THREE.Vector3(sx + 0.02, sy + 0.08, 0.36) : hang.clone();
        // 잡기: 빈손(왼손)을 앞사람 어깨 높이로 얹는다
        const reach = side === -1 ? new THREE.Vector3(-0.1, sy - 0.08, 0.42) : hang.clone();
        const p = hang.clone()
          .lerp(pump, ease(w.run)).lerp(pray, ease(w.pray * (1 - w.run))).lerp(crouchHug, ease(w.crouch))
          .lerp(mouth, ease(w.hide)).lerp(lift, ease(w.peek)).lerp(reach, ease(w.catch));
        if (w.sigh > 0.01) p.y -= 0.03 * w.sigh;
        aimArm(arm, from, p);
        if (lantern && side === 1) handR.copy(p);
      }
      if (r.bag) {
        bagSwing += ((-sw * 0.18 * w.move * (0.4 + w.run)) - bagSwing) * Math.min(1, dt * 7);
        r.bag.rotation.x = -0.05 + Math.abs(bagSwing) * 0.6 + w.run * 0.08;
        r.bag.rotation.z = bagSwing;
      }
      if (lantern && floorGlow) {
        // 랜턴은 오른손 아래에 매달려 흔들린다. 합장할 때는 발치 바닥에 내려놓는다
        root.updateMatrixWorld(true);
        const hand = root.worldToLocal(r.torso.localToWorld(handR.clone()));
        const onFloor = new THREE.Vector3(0.3, 0.1, 0.25);
        lantern.position.copy(hand.add(new THREE.Vector3(0, -0.19 + 0.1 * w.peek, 0.02))).lerp(onFloor, ease(w.pray));
        lanSwing += ((-sw * 0.25 * w.move - w.lean * 0.35) - lanSwing) * Math.min(1, dt * 5);
        lantern.rotation.x = lanSwing * (1 - w.pray);
        floorGlow.position.x = lantern.position.x; floorGlow.position.z = lantern.position.z;
        if (coreMat) coreMat.color.set(PAL.warm).multiplyScalar(2.2 * (1 + 0.1 * warmth));
      }
    },
  };
  ch.setState('idle');
  return ch;
}
