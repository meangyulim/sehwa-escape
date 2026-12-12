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
  /** 몸 재질(림 약하게) */
  material: THREE.MeshStandardMaterial;
  /** 얼굴(머리 피부) 재질: 림라이트는 여기만 (P-6 4) */
  faceMaterial: THREE.MeshStandardMaterial;
  /** 교무부장님 랜턴의 호박색 점광 (ART 3-1절). 두 품질 모두 켜고 그림자는 없다(폰에서 점광 그림자가 천장에 톱니로 깨졌다, P-6 1) */
  warmLight: THREE.PointLight | null;
  /** 랜턴 아래 바닥 번짐(가산) */
  glowDecal: THREE.ShaderMaterial | null;
  setState(s: CharState): void;
  /** 0~1: 그 조가 모은 쪽지 비율. 랜턴 호박색의 채도·번짐을 아주 조금 키운다(ART 3-1절 뒤집힘) */
  setWarmth(w: number): void;
  /** speed = 실제 이동 속도(m/s). 걸음 주기를 맞춘다 */
  update(dt: number, speed: number): void;
}

const SKIN = 0xf3d3b8;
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

function buildRig(kind: CharKind, o: CharOpts, mat: THREE.Material, faceMat: THREE.Material): Rig & { root: THREE.Group; faceParts: THREE.Object3D[] } {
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
    const JK = 0x4a5266, JK_D = 0x363c4c;        // 진회색에 남색 기운 (P-6 4)
    const body = cyl(0.17, 0.23, 0.5, 16); body.scale(1, 1, 0.82);
    tp.push(C(at(body, 0, 0.25, 0), JK, JK_D));
    const hem = cyl(0.235, 0.245, 0.08, 16); hem.scale(1, 1, 0.84);
    tp.push(C(at(hem, 0, 0.02, 0), JK_D));
    // 어깨 덮개: 몸통과 팔 사이 각진 단차를 둥글게 잇는다
    const yoke = sphere(0.2, 16, 8); yoke.scale(1.12, 0.42, 0.82);
    tp.push(C(at(yoke, 0, 0.47, 0), JK));
    // 흰 이너 + 라펠 (r2: 조각 여러 개가 외곽선과 겹쳐 어수선했다) → 이너 한 장 + 매끈한 라펠 한 쌍만. 깃 조각 없음
    tp.push(C(at(rbox(0.11, 0.2, 0.02, 0.01), 0, 0.39, 0.148, 0, -0.2, 0), 0xb8b4ab));   // 흰 이너(회백: 바로 앞 랜턴에 타지 않게)
    for (const sx of [-1, 1]) {
      tp.push(C(at(rbox(0.06, 0.3, 0.022, 0.011), sx * 0.062, 0.355, 0.162, 0, -0.18, sx * 0.34), JK_D));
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
  const cy = hr * 0.92;                                   // 머리 구 중심 높이(머리 그룹 기준)
  // 얼굴 부품은 머리 구 표면에 감아 붙인다(P-6 5): 표면 위 점·법선을 구해 접하게 놓는다. 구에 박아 넣으면 경계가 톱니로 깨진다
  const onHead = (x: number, y: number, lift: number): { p: THREE.Vector3; n: THREE.Vector3 } => {
    const dy = y - cy, z = Math.sqrt(Math.max(1e-4, hr * hr - x * x - dy * dy));
    const n = new THREE.Vector3(x, dy, z).normalize();
    return { p: new THREE.Vector3(0, cy, 0).addScaledVector(n, hr + lift), n };
  };
  const tangentDisc = (x: number, y: number, r: number, sy: number, lift: number, color: number): Part => {
    const g = new THREE.CircleGeometry(r, 16); g.scale(1, sy, 1);
    const { p, n } = onHead(x, y, lift);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n));
    g.translate(p.x, p.y, p.z);
    return C(g, color);
  };
  const surfaceTube = (pts: [number, number][], r: number, lift: number, color: number): Part => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y]) => onHead(x, y, lift).p));
    return C(new THREE.TubeGeometry(curve, 14, r, 5, false), color);
  };
  // 피부 구: 볼터치는 정점색으로 스며들게(경계 없음)
  const skin = sphere(hr, 32, 22); skin.translate(0, cy, 0);
  paint(skin, SKIN);
  {
    const pos = skin.getAttribute('position') as THREE.BufferAttribute, col = skin.getAttribute('color') as THREE.BufferAttribute;
    const blushC = new THREE.Color(0xf2a08a), base = new THREE.Color(SKIN), c = new THREE.Color();
    const bx = chaser ? 0.17 : 0.16, by = hr * (chaser ? 0.76 : 0.74);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (z < 0) continue;
      const d = Math.min(Math.hypot(x - bx, (y - by) * 1.5), Math.hypot(x + bx, (y - by) * 1.5));
      const k = 1 - THREE.MathUtils.smoothstep(d, 0.015, 0.065);
      c.copy(base).lerp(blushC, k * 0.75);
      col.setXYZ(i, c.r, c.g, c.b);
    }
  }
  head.add(partMesh([{ key: 'c', g: skin }], faceMat));
  const hp: Part[] = [];
  const hairCol = chaser ? 0x684430 : [0x2a211c, 0x3a2a20, 0x1e1a18][o.hair ?? 0]!;
  const hairDark = dark(hairCol);
  const faceParts: THREE.Object3D[] = [];
  if (chaser) {
    // 옆 가르마의 볼륨 있는 짧은 머리 (P-6 4: 정수리 위 덩어리=상투 없음). 윤곽은 둥근 헬멧 한 덩어리 + 이마로 쓸어 넘긴 앞머리 + 귀 덮는 옆 볼륨
    const cap = sphere(hr * 1.1, 28, 18); cap.scale(1.06, 0.94, 1.02);
    hp.push(C(at(cap, 0, hr * 1.02, -0.055), hairCol, hairDark));
    const back = sphere(hr * 1.02, 20, 14); back.scale(1.06, 0.9, 0.9);
    hp.push(C(at(back, 0, hr * 0.78, -0.1), hairCol, hairDark));
    // 앞머리: 가르마(왼쪽 위)에서 오른쪽 관자놀이로 비스듬히 흘러내린다. 수평 띠로 두면 모자 챙처럼 읽혀서 기울기를 크게 준다
    const sweep = sphere(0.2, 18, 12); sweep.scale(1.25, 0.46, 0.6); sweep.rotateZ(-0.55);
    hp.push(C(at(sweep, 0.07, hr * 1.36, 0.15), hairCol));
    const tip = sphere(0.09, 12, 8); tip.scale(0.9, 1.3, 0.8);
    hp.push(C(at(tip, 0.2, hr * 1.1, 0.16), hairCol));            // 오른쪽 관자놀이로 내려온 끝
    // 가르마 쪽 볼륨: 정수리 왼쪽이 살짝 솟아 윤곽이 비대칭이 된다(상투처럼 위로 뾰족하지 않게 넓고 낮게)
    const part = sphere(0.15, 14, 10); part.scale(1.15, 0.55, 1.25);
    hp.push(C(at(part, -0.13, hr * 1.62, 0.0), hairCol, hairDark));
    for (const sx of [-1, 1]) {
      const side = sphere(0.135, 14, 10); side.scale(0.72, 0.95, 1.05);
      hp.push(C(at(side, sx * 0.272, hr * 1.0, 0.02), hairCol, hairDark));      // 귀를 덮고 귓불 위에서 끝나는 옆 볼륨
      hp.push(C(at(sphere(0.022, 10, 8), sx * 0.302, hr * 0.56, 0.03), 0xf7f3ea));   // 진주 귀걸이 (옆머리 바로 아래)
    }
  } else {
    hp.push(C(at(sphere(hr * 1.07, 20, 14), 0, hr * 1.0, -0.06), hairCol, hairDark));
    // 앞머리: 이마 곡면을 따라 내려오게(r2: 선반처럼 튀어나왔다) — 얇게, 뒤로 넣고, 앞쪽을 아래로 기울인다
    const bang = sphere(hr * 0.92, 16, 10); bang.scale(1.06, 0.44, 0.68); bang.rotateX(0.32);
    hp.push(C(at(bang, 0.0, hr * 1.42, 0.05), hairCol));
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

  // 얼굴: 점 눈 + 입 (표면에 접한 납작한 원·관). 외곽선 없이 별도 메시
  const fp: Part[] = [];
  const ey = hr * (chaser ? 0.98 : 0.95);
  const ex = chaser ? 0.1 : 0.095;
  for (const sx of [-1, 1]) fp.push(tangentDisc(sx * ex, ey, chaser ? 0.025 : 0.023, 1.25, 0.002, 0x1a1410));
  if (chaser) fp.push(surfaceTube([[-0.05, hr * 0.72], [-0.025, hr * 0.68], [0, hr * 0.665], [0.025, hr * 0.68], [0.05, hr * 0.72]], 0.008, 0.004, 0x7a3a2a));
  else fp.push(surfaceTube([[-0.018, hr * 0.685], [0, hr * 0.672], [0.018, hr * 0.685]], 0.006, 0.003, 0x7a3a2a));
  const face = new THREE.Mesh(mergeColored(fp), faceMat);
  head.add(face); faceParts.push(face);

  if (chaser) {
    // 둥근 검은테 안경: 테는 얼굴 표면을 따라 기울고(뜬 것처럼 보이지 않게) 다리는 머리 옆면을 따라 귀까지
    const gp: Part[] = [];
    const GL = 0x16171c, ringR = 0.068;
    const centers: THREE.Vector3[] = [];
    for (const sx of [-1, 1]) {
      const { p, n } = onHead(sx * 0.1, ey, 0.024);
      centers.push(p);
      const ring = new THREE.TorusGeometry(ringR, 0.011, 6, 24);
      ring.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n));
      ring.translate(p.x, p.y, p.z);
      gp.push(C(ring, GL));
      // 다리: 테 바깥 끝 → 귀 위 (머리 표면 바로 바깥)
      const a = onHead(sx * (0.1 + ringR * 0.95), ey + 0.005, 0.02).p;
      const b = onHead(sx * hr * 0.97, ey + 0.01, 0.016).p; b.z = Math.min(b.z, -0.02);
      gp.push(C(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, onHead(sx * hr * 0.86, ey + 0.008, 0.02).p, b]), 8, 0.007, 4, false), GL));
    }
    gp.push(C(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      onHead(-0.1 + ringR, ey + 0.012, 0.026).p, onHead(0, ey + 0.02, 0.03).p, onHead(0.1 - ringR, ey + 0.012, 0.026).p]), 6, 0.007, 4, false), GL));
    head.add(new THREE.Mesh(mergeColored(gp), faceMat));
  }

  // ---- 팔 ----
  const shoulderX = chaser ? 0.21 : 0.18 * s, shoulderY = chaser ? 0.43 : 0.4 * s;
  const sleeve = chaser ? 0x4a5266 : (o.gym ? 0x8d9298 : 0xf4f4f0);
  const armLen = chaser ? 0.36 : 0.32 * s;
  const cuff = chaser ? 0xc2beb5 : undefined;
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
  // 림라이트: 몸은 아주 약하게(금색 스티커 외곽 금지), 얼굴(머리 피부)만 또렷하게 (P-6 4)
  const mat = chaser ? characterMaterial(PAL.warm, 0.06, 3.0, 1.0) : characterMaterial(PAL.moon, 0.06, 3.5);
  const faceMat = chaser ? characterMaterial(PAL.warm, 0.18, 2.6, 0.85) : characterMaterial(PAL.moon, 0.1, 3.0);   // 랜턴이 턱 바로 아래라 얼굴은 상한을 더 낮게(r2)
  const r = buildRig(kind, o, mat, faceMat);
  const root = r.root;
  root.name = kind;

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
    warmLight.position.set(0, 0.2, 0.12);   // 빛 중심을 랜턴 위·앞쪽에: 발밑 바닥과 몸 앞(턱·손)이 하얗게 타지 않게(r2)
    warmLight.castShadow = false;         // 점광 그림자 없음: 폰 GPU에서 큐브 그림자가 천장에 톱니로 깨졌다(P-6 1). 바닥 번짐 + 접지 그림자로 대신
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
    kind, root, warmLight, glowDecal, material: mat, faceMaterial: faceMat,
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
      // 숨기(hide)는 무릎 꿇고 웅크린다(다리를 뒤로 접음). r2: 앞으로 뻗으면 바닥에 퍼질러 앉은 것처럼 보였다
      const kneel = w.hide;
      r.legL.rotation.x = sw * amp - w.crouch * 1.1 * (1 - kneel) + kneel * 1.2;
      r.legR.rotation.x = -sw * amp - w.crouch * 1.1 * (1 - kneel) + kneel * 1.3;
      r.legL.rotation.z = -0.03 * shift; r.legR.rotation.z = -0.03 * shift;
      r.hips.position.y = r.hipY - w.crouch * 0.2 + w.move * bob * (0.025 + 0.03 * w.run) + Math.sin(t * 2.1) * 0.006 * idle - w.sigh * 0.015;
      r.hips.position.x = shift * 0.018;
      r.hips.rotation.y = sw * 0.06 * w.move;
      r.hips.rotation.z = shift * 0.03;
      r.torso.rotation.x = w.lean * 0.32 + w.crouch * 0.35 + w.move * 0.04 + w.peek * 0.12 + w.sigh * 0.12 + w.hide * 0.1;
      r.torso.rotation.z = Math.sin(phase) * 0.035 * w.move - shift * 0.045;
      r.torso.rotation.y = w.peek * -0.12;
      r.head.rotation.x = -w.lean * 0.2 - w.crouch * 0.15 + Math.sin(t * 1.3) * 0.02 + w.sigh * 0.3 - w.peek * 0.05 + w.hide * 0.2;
      r.head.rotation.z = Math.sin(phase + 0.6) * 0.04 * w.move + (chaser ? Math.sin(t * 0.9) * 0.05 * (1 - w.run) : 0) + shift * 0.04;
      r.head.rotation.y = w.peek * 0.25 + (w.hide ? Math.sin(t * 0.7) * 0.08 * w.hide : 0);   // 손이 입에서 떨어지지 않을 만큼만 살핀다
      // 손 목표 위치 (몸통 로컬)
      const handR = new THREE.Vector3();
      // 교무부장님 대기 자세: 두 손을 앞에 모은다(합장, P-6 4). 랜턴은 오른손에 건 채 앞에 매달린다
      const clasp = chaser ? (1 - w.move) * (1 - w.peek) * (1 - w.sigh) * (1 - w.catch) * (1 - w.pray) * (1 - w.crouch) * (1 - w.run) : 0;
      const sy = r.shoulderY - w.sigh * 0.04, sx = r.shoulderX, L = r.armLen + 0.05;
      for (const [arm, side] of [[r.armL, -1], [r.armR, 1]] as const) {
        const from = new THREE.Vector3(side * sx, sy, 0);
        const swing = -side * sw * amp * 0.8;
        const hang = new THREE.Vector3(side * (sx + 0.05), sy - L * Math.cos(swing), L * Math.sin(swing) * 0.9);
        if (lantern && side === 1) hang.set(sx + 0.06, sy - L * 0.86, 0.17 + sw * 0.03 * w.move);   // 랜턴 든 손은 살짝 앞으로
        if (lantern && side === -1) hang.set(-sx - 0.01, sy - L * 0.8, 0.12);                        // 빈손은 몸 앞쪽으로 가볍게
        const fold = new THREE.Vector3(side * 0.035, sy - 0.2 + Math.sin(t * 1.1) * 0.004, 0.21);
        const pump = new THREE.Vector3(side * (sx * 0.8), sy - L * 0.55, 0.15 + side * sw * 0.2 * w.run);
        const pray = new THREE.Vector3(side * 0.03, sy - 0.16, 0.25 + Math.sin(t * 1.7) * 0.01);
        const crouchHug = new THREE.Vector3(side * 0.12, sy - 0.3, 0.22);
        // 숨기: 왼손으로 입을 막는다(STORY 3절의 긴장), 오른손은 무릎
        //   오른손은 왼손 위에 겹쳐 입을 같이 누른다(두 손). 팔이 짧은 2.5등신이라 숨을 때만 팔을 조금 늘린다(아래 stretch)
        const mouth = side === -1 ? new THREE.Vector3(-0.015, sy + 0.25, 0.31) : new THREE.Vector3(0.03, sy + 0.2, 0.3);
        // 들여다보기: 랜턴을 얼굴 높이 앞으로 들어 올린다
        const lift = side === 1 && lantern ? new THREE.Vector3(sx + 0.02, sy - 0.06, 0.34) : hang.clone();   // r2: 수평으로 뻗으면 뻣뻣해 보였다 → 조금 낮고 몸 가까이
        // 잡기: 빈손(왼손)을 앞사람 어깨 높이로 얹는다
        const reach = side === -1 ? new THREE.Vector3(-0.1, sy - 0.08, 0.42) : hang.clone();
        const p = hang.clone().lerp(fold, ease(clasp))
          .lerp(pump, ease(w.run)).lerp(pray, ease(w.pray * (1 - w.run))).lerp(crouchHug, ease(w.crouch))
          .lerp(mouth, ease(w.hide)).lerp(lift, ease(w.peek)).lerp(reach, ease(w.catch));
        if (w.sigh > 0.01) p.y -= 0.03 * w.sigh;
        aimArm(arm, from, p);
        arm.scale.y = 1 + Math.max(0, Math.min(0.45, p.distanceTo(from) / L - 1)) * ease(w.hide);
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
        lantern.position.copy(hand.add(new THREE.Vector3(0.03 * clasp, -0.19 + 0.1 * w.peek, 0.02 + 0.04 * clasp))).lerp(onFloor, ease(w.pray));
        lanSwing += ((-sw * 0.25 * w.move - w.lean * 0.35) - lanSwing) * Math.min(1, dt * 5);
        lantern.rotation.x = lanSwing * (1 - w.pray);
        floorGlow.position.x = lantern.position.x; floorGlow.position.z = lantern.position.z;
        // 들어 올리면 빛 중심을 랜턴 몸통으로 내려 얼굴이 하얗게 타지 않게
        if (warmLight) warmLight.position.y = 0.2 - 0.16 * w.peek;
        if (coreMat) coreMat.color.set(PAL.warm).multiplyScalar(2.2 * (1 + 0.1 * warmth));
      }
    },
  };
  ch.setState('idle');
  return ch;
}
