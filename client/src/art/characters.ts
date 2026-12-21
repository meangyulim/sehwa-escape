// 캐릭터 2종: 학생, 교무부장님. 2.5등신, 둥근 형태, 약한 외곽선, 뼈대 없이 부위별 변환 + 이징 (ART 5절, SPACES 캐릭터 절).
// 연기는 ART 3-5절·STORY 3·5절: 교무부장님은 머리 위 아이콘 없이 빛과 소리로만 존재를 알린다.
import * as THREE from 'three';
import { PAL, TEAM_COLORS } from './palette';
import { rbox, cyl, sphere, capsule, paint, at } from './geo';
import { mergeColored, type Part } from './props';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { characterMaterial, contactShadowMaterial } from './materials';
import { STYLE_BIT } from '@sehwa/shared/protocol';

export type CharKind = 'student' | 'chaser';
/**
 * idle 서 있기 · walk/run 이동 · crouch 웅크림 · hide 웅크리고 입 막기(학생) · pray 합장(엔딩, 랜턴은 발치에)
 * chase 몸을 앞으로(달려들지 않는다) · peek 멈춰 서서 랜턴을 들어 올려 들여다보기 · sigh 놓쳤을 때 어깨가 내려감
 * catch 잡을 때 어깨에 손을 얹음(왼손을 앞으로)
 * open 은신처를 연다(Q-15, ART 3-5): 멈춰 서서 허리를 조금 숙이고 랜턴을 그쪽으로 내민다(일렁임 없이 고요하게)
 * openLow 문 없는 낮은 은신처(교탁·실험대 밑): 더 숙이고 랜턴을 내려 들여다본다
 * offer 다 열린 뒤: 랜턴은 허리 높이로 내리고 빈손(왼손)을 손바닥이 위로 오게 내민다(끌어내지 않는다)
 */
/** sit = 교무실 대기석 소파에 앉기(T3-5, 잡힌 학생). 엉덩이를 좌석 높이(약 0.42m)에 두고 짧은 다리를 앞으로 내민다. 캐릭터 원점 = 좌석 앞쪽 가운데 바닥 */
export type CharState = 'idle' | 'walk' | 'run' | 'crouch' | 'hide' | 'pray' | 'chase' | 'peek' | 'sigh' | 'catch' | 'sit' | 'open' | 'openLow' | 'offer';

/** lantern·folder = 교무부장님(밤·낮). mug = 학생이 두 손으로 감싸 든 코코아 머그(T3-5 대기석, GDD 4절 코코아). none = 빈손 */
export type Carry = 'lantern' | 'folder' | 'mug' | 'none';
/**
 * 교무부장님 상태를 랜턴 높이로 보인다(GDD 5절 표, P-23·Q-6: 머리 위 아이콘 대신 빛·몸).
 * patrol 허리 높이에 들고 걸음에 맞춰 일정하게 흔들림 · suspect 머리 위로 들어 비춤(벽의 빛이 위로 올라감, 고개를 좌우로)
 * chase 앞으로 내밀어 빛이 빠르게 일렁임(색은 그대로) · lost 아래로 늘어뜨리고 어깨가 내려감
 */
export type ChaserAlert = 'patrol' | 'suspect' | 'chase' | 'lost';
/** style = PlayerInfo.style 비트(STYLE_BIT: 틴트·사복 후드·귀걸이, GDD 4-2). hoodie = 후드 색 0~2(먼지 낀 장미·세이지·라벤더)
 *  gym = 처음부터 체육복 윗도리 차림(압수 뒤, setGym과 같음) */
export interface CharOpts { team?: number; hair?: 0 | 1 | 2; gym?: boolean; bag?: boolean; style?: number; hoodie?: number }

export interface Character {
  kind: CharKind;
  root: THREE.Group;
  /** 몸 재질(림 약하게) */
  material: THREE.MeshStandardMaterial;
  /** 얼굴(머리 피부) 재질: 림라이트는 여기만 (P-6 4) */
  faceMaterial: THREE.MeshStandardMaterial;
  /** 머리카락 재질(교무부장님만 따로, 학생은 material 과 같다). 저품질 림 맞춤용 */
  hairMaterial: THREE.MeshStandardMaterial;
  /** 교무부장님 랜턴의 호박색 점광 (ART 3-1절). 두 품질 모두 켜고 그림자는 없다(폰에서 점광 그림자가 천장에 톱니로 깨졌다, P-6 1) */
  warmLight: THREE.PointLight | null;
  /** 랜턴 아래 바닥 번짐(가산) */
  glowDecal: THREE.ShaderMaterial | null;
  setState(s: CharState): void;
  /** 교무부장님 상태 자세(ChaserAlert). setState(몸 동작)와 별개 층이라 둘 다 매 프레임 불러도 된다. 약 0.3초에 걸쳐 넘어간다.
   *  서버 상태 PATROL→patrol, SUSPECT→suspect, CHASE→chase, SEARCH→lost. 낮(서류철)에는 서류철 자세 그대로 몸만 따른다. 학생은 무시 */
  setAlert(a: ChaserAlert): void;
  /** 교무부장님 표정(학생은 무시). setState가 상태에 맞춰 자동으로 바꾸고, 이것으로 덮어쓸 수 있다. 바뀔 때 한 번 깜빡인 뒤 넘어간다 */
  setExpression(e: ChaserExpr): void;
  /** 0~1: 그 조가 모은 쪽지 비율. 랜턴 호박색의 채도·번짐을 아주 조금 키운다(ART 3-1절 뒤집힘) */
  setWarmth(w: number): void;
  /** 교무부장님이 드는 것: 밤 = 호박색 랜턴, 낮·아침 = 가슴에 안은 서류철(랜턴 빛 0, ART_SIGNATURE 2-1절). 광원 수는 그대로(세기만 0).
   *  학생: 'mug' = 코코아 머그를 두 손으로(대기석, setState('sit')과 함께), 그 밖 = 빈손. 시간대 API는 학생의 들 것을 바꾸지 않는다 */
  setCarry(c: Carry): void;
  /** 학생 멋 부리기(GDD 4-2): STYLE_BIT 비트를 켜고 끈다. 형상만 갈아 끼워 드로콜이 늘지 않는다. 교무부장님은 무시 */
  setStyle(bits: number): void;
  /** 사복 압수 뒤 차림(GDD 4-2 '걸리면', Q-14): true = 블레이저·후드 자리에 회색 긴팔 체육복 윗도리(셔츠 깃·조 색 리본·치마는 그대로).
   *  후드 비트보다 앞선다. 형상 갈아 끼우기라 드로콜 증가 0. 교무부장님은 무시. 동작 연결은 T4-7 */
  setGym(on: boolean): void;
  /** 틴트 닦기 연출(T4-7): 1 = 다 바른 색, 0 = 지워져 원래 입술. 틴트 비트가 켜져 있을 때만 보인다 */
  setTintAmount(k: number): void;
  /** 잡힌 뒤 물티슈 한 컷(T5-2a r3, T4-7에서 넘김): k = 닦은 정도 0~1(서버 wipe hold 진행). 0 < k < 1 동안 오른손이 흰 물티슈를 들고 입가를 좌우로 닦고,
   *  틴트는 1 − k 로 옅어진다. 0 또는 1 이면 손을 내린다(1 = 다 지워짐). 교무부장님은 무시. 물티슈 메시는 처음 부를 때 만든다(드로콜 +1, 닦는 동안만) */
  setWipe(k: number): void;
  /** speed = 실제 이동 속도(m/s). 걸음 주기를 맞춘다 */
  update(dt: number, speed: number): void;
  /** art 내부용(index.ts tierChar): 저품질이면 앉은 사람의 외곽선을 끈다(대기석 8명이 저품질 드로콜 150 안) */
  setLowTier(low: boolean): void;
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
function armParts(sleeve: number, skin: number, len: number, sleeveLen: number, r: number, cuff?: number, handR = r): Part[] {
  const parts: Part[] = [
    C(at(sphere(r * 1.12, 10, 8), 0, -r * 0.2, 0), sleeve),                                    // 어깨 둥근 이음새
    C(at(capsule(r, sleeveLen, 3, 8), 0, -sleeveLen / 2 - r * 0.3, 0), sleeve, dark(sleeve, 0.85)),
  ];
  if (cuff !== undefined) parts.push(C(at(cyl(r * 0.9, r * 0.95, 0.03, 10), 0, -sleeveLen - r * 0.55, 0), cuff));
  if (len > sleeveLen + 0.02) parts.push(C(at(capsule(r * 0.82, len - sleeveLen - r, 3, 8), 0, -sleeveLen - (len - sleeveLen) / 2, 0), skin));
  const hand = sphere(handR * 1.15, 10, 8); hand.scale(0.8, 1.05, 1.0);
  parts.push(C(at(hand, 0, -len - handR * 0.4, 0), skin));
  return parts;
}
function buildArm(sleeve: number, skin: number, len: number, sleeveLen: number, r: number, mat: THREE.Material, cuff?: number): THREE.Group {
  const g = new THREE.Group();
  g.add(partMesh(armParts(sleeve, skin, len, sleeveLen, r, cuff), mat));
  return g;
}
/** 형상 갈아 끼우기: 외곽선 껍질(자식)도 같은 형상을 쓴다 */
function swapGeo(mesh: THREE.Mesh, g: THREE.BufferGeometry): void {
  if (mesh.geometry === g) return;
  mesh.geometry = g;
  for (const c of mesh.children) if (c instanceof THREE.Mesh) c.geometry = g;
}

// ---- 학생 멋 부리기 부품 (GDD 4-2, T1-0m) ----
// 톤: 애정 어린 재현. 과장·희화화 없이 '요즘 학생이 실제로 하는 정도'만: 틴트는 입술만 물들이고, 후드는 교복 위에 연 지퍼 후드, 귀걸이는 작은 금 링.
/** 사복 후드 색: 밤 남색 빛에서도 흰 셔츠·조 색과 섞이지 않는 탁한 중간 톤 */
export const HOODIE_COLORS = [0xc49aa8, 0x93a58c, 0x9d93c2] as const;
const TINT_COLOR = 0xe2465e;     // 장밋빛 틴트(밤 파란 빛에서도 붉게 남는 채도)
const EARRING_GOLD = 0xe8c46a, EARRING_BEAD = 0xfbf1d6;
/** 학생 동복(Q-14, STYLE 3절): 금은 귀걸이와 같은 색. 순수 검정 없음. GYM = 압수 뒤 회색 긴팔 체육복 윗도리 */
const U = {
  BLAZER: 0x2a3a66, PIPING: 0xefe6cf, GOLD: EARRING_GOLD, SKIRT: 0xcdb892, LOAFER: 0x23262e, SHIRT: 0xf4f4f0, GYM: 0x9ea3aa,
} as const;

/** 교무부장님 표정: 기본 미소 / 살짝 놀람("어머") / 눈웃음(잡았을 때·엔딩). blink는 전환·눈 깜빡임용 */
export type ChaserExpr = 'smile' | 'surprised' | 'eyesmile';
type FaceFrame = ChaserExpr | 'blink';
interface ChaserFace { set(f: FaceFrame): void }

// 얼굴 그림 영역(머리 그룹 기준 m): x -0.2~0.2, y 0.085~0.485 를 512px 캔버스에 그린다
const FX0 = -0.2, FY0 = 0.085, FSZ = 0.4, FPX = 512;
const fx = (x: number) => ((x - FX0) / FSZ) * FPX, fy = (y: number) => (1 - (y - FY0) / FSZ) * FPX, fw = (w: number) => (w / FSZ) * FPX;

/** 평면 도형만으로 얼굴을 그린다(SPACES v0.3 3: 사진풍·그라디언트 음영 금지, 학생과 같은 굵기의 단순한 선과 점) */
function drawFace(f: FaceFrame): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = FPX;
  const g = c.getContext('2d')!;
  g.lineCap = 'round'; g.lineJoin = 'round';
  const INK = '#2a1d18', BROW = '#5b4232', LIP = '#c4535f';
  const EX = 0.092, EY = 0.302;
  // 홍조: 옅은 장밋빛 타원(평면)
  g.fillStyle = f === 'eyesmile' ? 'rgba(236,128,122,0.42)' : 'rgba(236,132,124,0.3)';
  for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(fx(sx * 0.15), fy(0.232), fw(0.032), fw(0.019), 0, 0, Math.PI * 2); g.fill(); }
  // 눈썹: 가늘고 완만한 호, 바깥쪽이 살짝 내려간다
  const lift = f === 'surprised' ? 0.016 : f === 'eyesmile' ? -0.004 : 0;
  g.strokeStyle = BROW; g.lineWidth = fw(0.0065);
  for (const sx of [-1, 1]) {
    g.beginPath(); g.moveTo(fx(sx * 0.056), fy(0.368 + lift));
    g.quadraticCurveTo(fx(sx * 0.094), fy(0.386 + lift * 1.4), fx(sx * 0.134), fy(0.357 + lift * 0.6)); g.stroke();
  }
  // 눈
  g.strokeStyle = INK; g.fillStyle = INK;
  for (const sx of [-1, 1]) {
    const ex = sx * EX;
    if (f === 'eyesmile') {           // 눈웃음: 위로 볼록한 호
      g.lineWidth = fw(0.0075);
      g.beginPath(); g.moveTo(fx(ex - 0.019), fy(EY - 0.004)); g.quadraticCurveTo(fx(ex), fy(EY + 0.021), fx(ex + 0.019), fy(EY - 0.004)); g.stroke();
      continue;
    }
    if (f === 'blink') {              // 감은 눈: 살짝 아래로 처진 선
      g.lineWidth = fw(0.007);
      g.beginPath(); g.moveTo(fx(ex - 0.018), fy(EY + 0.002)); g.quadraticCurveTo(fx(ex), fy(EY - 0.008), fx(ex + 0.018), fy(EY - 0.002)); g.stroke();
      continue;
    }
    const big = f === 'surprised';
    const rx = big ? 0.0175 : 0.0155, ry = big ? 0.023 : 0.0185;
    g.beginPath(); g.ellipse(fx(ex), fy(EY), fw(rx), fw(ry), 0, 0, Math.PI * 2); g.fill();
    // 처진 눈매: 눈 위 짧은 눈꺼풀 선, 바깥 끝이 아래로
    g.lineWidth = fw(0.0055);
    g.beginPath(); g.moveTo(fx(ex - sx * 0.021), fy(EY + ry * 0.75));
    g.quadraticCurveTo(fx(ex + sx * 0.002), fy(EY + ry + (big ? 0.012 : 0.008)), fx(ex + sx * 0.026), fy(EY + (big ? 0.008 : 0.001))); g.stroke();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(fx(ex - 0.0055), fy(EY + 0.0065), fw(0.0052), 0, Math.PI * 2); g.fill();
    g.fillStyle = INK;
  }
  // 입: 입꼬리가 올라간 잔잔한 미소(장밋빛 초승달). 놀람은 작은 동그라미
  g.fillStyle = LIP;
  if (f === 'surprised') {
    g.beginPath(); g.ellipse(fx(0), fy(0.205), fw(0.011), fw(0.013), 0, 0, Math.PI * 2); g.fill();
  } else {
    const w = f === 'eyesmile' ? 0.038 : 0.033, d = f === 'eyesmile' ? 0.032 : 0.027;
    g.beginPath(); g.moveTo(fx(-w), fy(0.213));
    g.quadraticCurveTo(fx(0), fy(0.213 - d), fx(w), fy(0.213));
    g.quadraticCurveTo(fx(0), fy(0.213 - d * 0.45), fx(-w), fy(0.213));
    g.fill();
  }
  return c;
}

/** 얼굴 앞면에 감기는 그림 껍질: 피부 구의 앞쪽 삼각형만 복사해 정면 투영 UV를 준다. 표정마다 캔버스 한 장 */
function buildChaserFace(head: THREE.Group, skin: THREE.BufferGeometry, cy: number): ChaserFace {
  const src = skin.index ? skin.toNonIndexed() : skin.clone();
  const sp = src.getAttribute('position') as THREE.BufferAttribute;
  const pos: number[] = [], uv: number[] = [];
  for (let t = 0; t < sp.count; t += 3) {
    let ok = true;
    for (let k = 0; k < 3; k++) {
      const x = sp.getX(t + k), y = sp.getY(t + k), z = sp.getZ(t + k);
      if (z < 0.06 || x < FX0 - 0.02 || x > FX0 + FSZ + 0.02 || y < FY0 - 0.02 || y > FY0 + FSZ + 0.02) ok = false;
    }
    if (!ok) continue;
    for (let k = 0; k < 3; k++) {
      const x = sp.getX(t + k), y = sp.getY(t + k), z = sp.getZ(t + k);
      const k2 = 1.004;
      pos.push(x * k2, cy + (y - cy) * k2, z * k2);
      uv.push((x - FX0) / FSZ, (y - FY0) / FSZ);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const frames = new Map<FaceFrame, THREE.CanvasTexture>();
  for (const f of ['smile', 'surprised', 'eyesmile', 'blink'] as const) {
    const t = new THREE.CanvasTexture(drawFace(f));
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    frames.set(f, t);
  }
  const m = new THREE.MeshStandardMaterial({ map: frames.get('smile')!, transparent: true, depthWrite: false, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = 2;
  head.add(mesh);
  return { set(f) { const t = frames.get(f)!; if (m.map !== t) { m.map = t; } } };
}

/** 머리카락 윤기 띠(그림의 밝은 갈색 하이라이트): 정수리 둘레 한 줄을 밝게. 밤에 갈색 머리가 뒤에서 검은 공으로 보였다(12/12) */
function sheen(part: Part, cy: number, color: number): Part {
  const pos = part.g.getAttribute('position') as THREE.BufferAttribute, col = part.g.getAttribute('color') as THREE.BufferAttribute;
  const c = new THREE.Color(), hi = new THREE.Color(color), v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i), pos.getY(i) - cy, pos.getZ(i)).normalize();
    const k = Math.exp(-((v.y - 0.62) ** 2) / 0.018);
    c.setRGB(col.getX(i), col.getY(i), col.getZ(i)).lerp(hi, k * 0.75);
    col.setXYZ(i, c.r, c.g, c.b);
  }
  return part;
}

/** 학생 머리 결·윤기(T3-58): 정점색만 바꿔 삼각형·드로콜 0. 머리 중심(c)에서 본 방향으로
 *  ① 세로 결 = 둘레 각도의 물결로 홈을 조금 어둡게 ② 윤기 한 줄 = 정수리 아래 둘레 띠(결에 따라 끊기게). 뒤에서 검은 공으로 보이던 것을 머릿결로 */
function hairGrain(part: Part, c: THREE.Vector3, hi: number, ringY = 0.52): Part {
  const pos = part.g.getAttribute('position') as THREE.BufferAttribute, col = part.g.getAttribute('color') as THREE.BufferAttribute;
  const k = new THREE.Color(), h = new THREE.Color(hi), d = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    d.set(pos.getX(i) - c.x, pos.getY(i) - c.y, pos.getZ(i) - c.z).normalize();
    const a = Math.atan2(d.x, -d.z);                       // 0 = 뒤통수 한가운데
    const g = 0.5 + 0.5 * Math.cos(a * 7 + 0.7 * Math.sin(a * 3));   // 둘레 7결(28분할 구에서 결 하나 = 정점 4열, 계단 없이)
    k.setRGB(col.getX(i), col.getY(i), col.getZ(i)).multiplyScalar(1 - 0.24 * (1 - g) * (1 - THREE.MathUtils.smoothstep(d.y, 0.2, 0.75)));
    const ring = Math.exp(-((d.y - ringY) ** 2) / 0.016) * (0.3 + 0.7 * g);
    k.lerp(h, ring * 0.75);
    col.setXYZ(i, k.r, k.g, k.b);
  }
  return part;
}

function buildRig(kind: CharKind, o: CharOpts, mat: THREE.Material, faceMat: THREE.Material, hairMat: THREE.Material = mat): Rig & { root: THREE.Group; face: ChaserFace | null; style: StyleRig | null } {
  const chaser = kind === 'chaser';
  const s = chaser ? 1 : 0.93;
  const root = new THREE.Group();
  const hips = new THREE.Group(); root.add(hips);
  const hipY = 0.42 * s;
  hips.position.y = hipY;

  // ---- 다리 ----
  const legCol = chaser ? 0xd6b49c : SKIN;   // 교무부장님: 살색 스타킹(피부보다 한 톤 짙고 덜 붉게). 학생은 체육복을 입어도 치마 그대로(Q-14)
  const legs: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(sx * 0.085 * s, 0, 0);
    const parts: Part[] = [C(at(capsule(0.072 * s, 0.24 * s, 3, 8), 0, -0.19 * s, 0), legCol)];
    if (!chaser) parts.push(C(at(cyl(0.068 * s, 0.07 * s, 0.1 * s, 8), 0, -0.34 * s, 0), 0xf4f4f0));       // 흰 양말
    if (chaser) {
      // 굽 낮은 구두: 앞코가 둥근 얕은 펌프스 + 뒤꿈치 낮은 굽(또각 소리의 주인)
      parts.push(C(at(rbox(0.115, 0.05, 0.2, 0.024, 2), 0, -0.392, 0.035), 0x141519));
      parts.push(C(at(rbox(0.06, 0.04, 0.05, 0.01), 0, -0.405, -0.045), 0x0e0f12));
    } else {
      const shoe = rbox(0.13 * s, 0.075 * s, 0.21 * s, 0.035 * s, 2);
      parts.push(C(at(shoe, 0, -0.39 * s, 0.03 * s), U.LOAFER));
    }
    leg.add(partMesh(parts, mat));
    hips.add(leg); legs.push(leg);
  }

  // ---- 몸통 ----
  const torso = new THREE.Group(); hips.add(torso);
  const tp: Part[] = [];
  let bag: THREE.Group | null = null;
  /** 학생: 블레이저를 벗어도 남는 것(셔츠 깃·리본·치마·목) + 후드·체육복 앞트임 안의 흰 셔츠 몸판 */
  let uniform: { common: Part[]; shirt: Part[] } | null = null;
  if (chaser) {
    const JK = 0x4a5266, JK_D = 0x363c4c;        // 진회색에 남색 기운 (P-6 4)
    // 몸에 부드럽게 맞는 테일러드 재킷(참고 그림 12/12): 허리가 살짝 들어가고 가슴·엉덩이 쪽이 둥근 회전체
    const prof: [number, number][] = [[0, -0.035], [0.236, -0.035], [0.24, 0.0], [0.222, 0.08], [0.192, 0.19], [0.2, 0.27], [0.212, 0.35], [0.198, 0.43], [0.16, 0.5], [0, 0.5]];
    const body = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 18); body.scale(1, 1, 0.82);
    tp.push(C(body, JK, JK_D));
    // 어깨 덮개: 몸통과 팔 사이 각진 단차를 둥글게 잇는다
    const yoke = sphere(0.2, 16, 8); yoke.scale(1.12, 0.42, 0.82);
    tp.push(C(at(yoke, 0, 0.47, 0), JK));
    // 흰 라운드넥 이너 + 노치드 라펠 한 쌍(라펠 위에 작은 윗깃, 사이에 V 홈) — r2: 조각이 많으면 어수선 → 부품 수를 늘리지 않고 모양만
    tp.push(C(at(rbox(0.14, 0.2, 0.02, 0.01), 0, 0.39, 0.148, 0, -0.2, 0), 0xc4c0b7));   // 흰 이너(회백: 바로 앞 랜턴에 타지 않게)
    const neckline = new THREE.TorusGeometry(0.068, 0.012, 5, 12, Math.PI); neckline.rotateX(Math.PI / 2 + 0.25); neckline.rotateY(Math.PI);
    tp.push(C(at(neckline, 0, 0.47, 0.03), 0xc4c0b7));                                              // 라운드넥 테두리
    for (const sx of [-1, 1]) {
      tp.push(C(at(rbox(0.06, 0.27, 0.022, 0.011), sx * 0.086, 0.345, 0.163, 0, -0.18, sx * 0.25), new THREE.Color(JK).multiplyScalar(1.25).getHex(), JK_D));   // 위가 밝은 그라데이션: 접힌 깃이 빛을 받아 평면 판으로 안 보이게(Neon H-36)   // T5-2a: 가운데서 겹쳐 넥타이처럼 뭉쳤다 → 벌려서 흰 이너·진주가 V 안에 보이게
      tp.push(C(at(rbox(0.06, 0.05, 0.02, 0.01), sx * 0.1, 0.475, 0.12, 0, -0.5, sx * -0.5), JK_D));   // 윗깃(노치)
    }
    // 진주 목걸이: 이너 위 목둘레를 따라 작은 진주 한 줄
    for (let k = 0; k <= 12; k++) {
      const a = (k / 12 - 0.5) * Math.PI * 1.15;
      tp.push(C(at(sphere(0.0105, 6, 4), Math.sin(a) * 0.082, 0.452 - Math.cos(a) * 0.03, Math.cos(a) * 0.082 * 0.92 + 0.045), 0xf4efe4));
    }
    // 작은 브로치: 왼쪽(본인 기준) 라펠 위 금색 테 + 진주
    tp.push(C(at(cyl(0.019, 0.019, 0.008, 10), 0.082, 0.33, 0.187, Math.PI / 2 - 0.2), 0xc8a45e));
    tp.push(C(at(sphere(0.01, 6, 4), 0.082, 0.33, 0.193), 0xf4efe4));
    tp.push(C(at(sphere(0.013, 6, 4), 0, 0.2, 0.192), 0x23262e));                                 // 단추
    tp.push(C(at(sphere(0.013, 6, 4), 0, 0.11, 0.196), 0x23262e));
    for (const sx of [-1, 1]) tp.push(C(at(rbox(0.1, 0.012, 0.02, 0.004), sx * 0.125, 0.1, 0.188, sx * 0.25), JK_D));   // 주머니 덮개
    // 무릎 아래 A라인 주름 치마(몸통이 아닌 골반에 붙여 추격 때 몸을 숙여도 치마는 아래로 떨어진다)
    const SK = 0x2e3341;
    const skirt = new THREE.CylinderGeometry(0.2, 0.262, 0.235, 24, 2);
    {
      const sp = skirt.getAttribute('position') as THREE.BufferAttribute;
      for (let k = 0; k < sp.count; k++) {
        const x = sp.getX(k), y = sp.getY(k), z = sp.getZ(k), rr = Math.hypot(x, z);
        if (rr < 1e-4) continue;
        const a = Math.atan2(z, x), tt = (0.1175 - y) / 0.235;
        const f = 1 + 0.045 * Math.max(0, Math.cos(a * 12)) * tt;      // 아래로 갈수록 깊어지는 부드러운 주름
        sp.setXYZ(k, x * f, y, z * f * 0.86);
      }
      skirt.computeVertexNormals();
    }
    const skirtMesh = partMesh([C(at(skirt, 0, -0.1, 0), SK, dark(SK, 0.8))], mat);
    hips.add(skirtMesh);
    tp.push(C(at(cyl(0.07, 0.08, 0.06, 10), 0, 0.5, 0), SKIN));                                   // 목
  } else {
    // 동복(Q-14, SPACES '학생 캐릭터'): 남색 블레이저(깃·앞섶 아이보리 테두리, 금 단추 2, 왼쪽 가슴 무늬 없는 금 테 원) + 흰 셔츠 깃
    //   + 조 색 넥타이식 리본 + 베이지 맞주름 치마. 블레이저 부품만 따로 모아 후드·체육복이 그 자리를 갈아 끼운다(드로콜 0)
    const team = TEAM_COLORS[(o.team ?? 4) % TEAM_COLORS.length]!;
    const common: Part[] = [], blazer: Part[] = [], shirt: Part[] = [];
    // 블레이저 몸판 겉면(타원 원뿔대) 위의 점: 앞판 부품을 이 면에 감아 붙인다(평판이면 가운데가 몸에 묻힌다)
    const yTop = 0.465 * s, yBot = 0.075 * s, rTop = 0.155 * s, rBot = 0.195 * s, ZS = 0.82;
    const surfZ = (x: number, y: number) => {
      const k = Math.min(1, Math.max(0, (y - yBot) / (yTop - yBot))), r = rBot + (rTop - rBot) * k;
      return ZS * Math.sqrt(Math.max(1e-6, r * r - x * x));
    };
    /** 앞판에 감기: 형상(z = 두께 방향, 0 중심)을 몸 겉면 + lift 로 옮긴다 */
    const wrap = (g: THREE.BufferGeometry, lift: number): THREE.BufferGeometry => {
      const p = g.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) p.setZ(i, surfZ(p.getX(i), p.getY(i)) + lift + p.getZ(i));
      g.computeVertexNormals();
      return g;
    };
    const blz = cyl(rTop, rBot, yTop - yBot, 14); blz.scale(1, 1, ZS);
    blazer.push(C(at(blz, 0, (yTop + yBot) / 2, 0), U.BLAZER, dark(U.BLAZER, 0.86)));
    // 블레이저 깃: 목 뒤·옆을 감싸고 앞이 열린 남색 고리
    const GC = 0.62;
    const bcol = new THREE.TorusGeometry(0.098 * s, 0.024 * s, 4, 12, Math.PI * 2 - 2 * GC);
    bcol.rotateX(Math.PI / 2); bcol.rotateY(-Math.PI / 2 - GC); bcol.scale(1, 1, 0.9);
    blazer.push(C(at(bcol, 0, 0.462 * s, -0.004), U.BLAZER));
    // 앞섶 V: 흰 셔츠 삼각형(격자, 몸에 감김) + 양쪽 남색 라펠 + 그 안쪽 가장자리의 아이보리 테두리
    const xT = 0.052 * s, yT = 0.458 * s, yV = 0.27 * s;
    {
      const v = new THREE.PlaneGeometry(1, 1, 3, 4);
      const p = v.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const y = yV + (p.getY(i) + 0.5) * (yT + 0.008 - yV);
        p.setXYZ(i, p.getX(i) * 2 * xT * 1.08 * ((y - yV) / (yT - yV)), y, 0);
      }
      blazer.push(C(wrap(v, 0.0015), U.SHIRT));
    }
    const th = Math.atan2(xT, yT - yV), eLen = Math.hypot(xT, yT - yV), PW = 0.011, LW = 0.04 * s;
    for (const sx of [-1, 1]) {
      const mx = sx * xT / 2, my = (yT + yV) / 2, nx = sx * Math.cos(th), ny = -Math.sin(th);
      const pipe = new THREE.BoxGeometry(PW, eLen + 0.012, 0.005, 1, 2, 1); pipe.rotateZ(-sx * th); pipe.translate(mx, my, 0);
      blazer.push(C(wrap(pipe, 0.0055), U.PIPING));
      const lap = new THREE.BoxGeometry(LW, eLen + 0.03, 0.006, 1, 2, 1); lap.rotateZ(-sx * th);
      lap.translate(mx + nx * (LW + PW) / 2, my + ny * (LW + PW) / 2 + 0.01, 0);
      blazer.push(C(wrap(lap, 0.003), U.BLAZER));
    }
    // 앞섶 아래로 이어지는 테두리(V 꼭짓점에서 밑단까지) + 금 단추 2개 + 왼쪽 가슴(+x) 무늬 없는 금 테 원
    const fr = new THREE.BoxGeometry(PW, yV - yBot, 0.005); fr.translate(0, (yV + yBot) / 2, 0);
    blazer.push(C(wrap(fr, 0.0055), U.PIPING));
    for (const by of [0.215 * s, 0.14 * s]) blazer.push(C(at(sphere(0.0125, 6, 4), 0.026 * s, by, surfZ(0.026 * s, by) + 0.006), U.GOLD));
    {
      const ex = 0.098 * s, ey = 0.36 * s, ez = surfZ(ex, ey);
      const ring = new THREE.TorusGeometry(0.02 * s, 0.0042, 3, 12);
      ring.rotateY(Math.atan2(ex, ez / (ZS * ZS)));   // 몸 겉면 법선 쪽으로
      blazer.push(C(at(ring, ex, ey, ez + 0.003), U.GOLD));
    }
    // 흰 셔츠 몸판(후드·체육복 앞트임 안으로 보이는 것) — 블레이저를 입으면 V 삼각형만 보인다
    const sh = cyl(0.15 * s, 0.19 * s, 0.38 * s, 14); sh.scale(1, 1, 0.82);
    shirt.push(C(at(sh, 0, 0.27 * s, 0), U.SHIRT, dark(U.SHIRT, 0.9)));
    // 흰 셔츠 깃(목둘레)
    const scol = new THREE.TorusGeometry(0.071 * s, 0.017 * s, 3, 12); scol.rotateX(Math.PI / 2);
    common.push(C(at(scol, 0, 0.468 * s, 0.004), U.SHIRT));
    // 조 색 넥타이식 리본: 매듭 + 양옆 고리 + 아래로 엇갈린 두 꼬리. 2.5등신 10m에서 색 면으로 읽히도록 크게(폭 약 20cm·길이 17cm) —
    //   고리가 V 밖 남색 라펠 위까지 나온다(남색 위의 조 색이 흰 셔츠 위보다 잘 읽힌다, Q-14)
    {
      const ky = 0.43 * s, kz = surfZ(0, ky) + 0.016;
      common.push(C(at(new THREE.BoxGeometry(0.042, 0.036, 0.026), 0, ky, kz), team));
      for (const sx of [-1, 1]) {
        const loop = sphere(0.04, 7, 4); loop.scale(1.3, 0.8, 0.42); loop.rotateZ(sx * 0.22);
        common.push(C(at(loop, sx * 0.054, ky + 0.004, kz - 0.008), team, dark(team, 0.85)));
        const tail = new THREE.BoxGeometry(0.04, 0.135, 0.009); tail.translate(0, -0.0675, 0); tail.rotateZ(sx * 0.2); tail.rotateX(-0.12);
        common.push(C(at(tail, sx * 0.004, ky - 0.012, kz - 0.003 + (sx > 0 ? 0.004 : 0)), team, dark(team, 0.82)));
      }
    }
    // 베이지 맞주름 치마(무릎 길이): 넓은 판과 접힌 골이 번갈아 — 골은 안으로 들어가고 조금 어둡게
    {
      const SH = 0.27 * s, PLEATS = 8, SEG = PLEATS * 4;
      const sk = new THREE.CylinderGeometry(0.188 * s, 0.27 * s, SH, SEG, 1);
      const p = sk.getAttribute('position') as THREE.BufferAttribute;
      const fold: number[] = [];
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), rr = Math.hypot(x, z);
        if (rr < 1e-4) { fold.push(0); continue; }
        const a = Math.atan2(z, x), tt = (SH / 2 - y) / SH;
        const sq = Math.tanh(2.6 * Math.cos(a * PLEATS));                 // 둥근 사각파 = 맞주름의 평평한 판
        const f = 1 + 0.032 * sq * (0.35 + 0.65 * tt);
        p.setXYZ(i, x * f, y, z * f * 0.86);
        fold.push((1 - sq) / 2);
      }
      sk.computeVertexNormals();
      paint(sk, U.SKIRT, dark(U.SKIRT, 0.86));
      const col = sk.getAttribute('color') as THREE.BufferAttribute;
      for (let i = 0; i < col.count; i++) { const k = 1 - 0.14 * fold[i]!; col.setXYZ(i, col.getX(i) * k, col.getY(i) * k, col.getZ(i) * k); }
      common.push({ key: 'c', g: at(sk, 0, -0.015 * s, 0) });
    }
    common.push(C(at(cyl(0.06 * s, 0.07 * s, 0.06 * s, 10), 0, 0.49 * s, 0), SKIN));
    tp.push(...common, ...blazer);
    uniform = { common, shirt };
    if (o.bag !== false) {
      // 백팩: 둥근 몸판 + 덮개 + 앞주머니 + 어깨끈. 뛰면 흔들린다(ART 3-5절)
      bag = new THREE.Group(); bag.position.set(0, 0.42 * s, -0.13 * s);
      const BC = 0x2e3a52;
      const bp: Part[] = [
        C(at(rbox(0.27 * s, 0.32 * s, 0.13 * s, 0.05, 2), 0, -0.16 * s, -0.06 * s), BC, dark(BC, 0.75)),
        C(at(rbox(0.25 * s, 0.11 * s, 0.14 * s, 0.04, 2), 0, -0.04 * s, -0.065 * s), dark(BC, 0.85)),
        C(at(rbox(0.18 * s, 0.1 * s, 0.05 * s, 0.025, 1), 0, -0.23 * s, -0.135 * s), dark(BC, 0.9)),   // 앞주머니: 작아서 베벨 1단(교복 부품만큼 삼각형을 돌려받음)
        C(at(capsule(0.012, 0.05, 2, 6), 0, 0.02 * s, -0.04 * s, 0, 0, Math.PI / 2), 0x1a1f2c),    // 손잡이 고리
        // 조 색 뒤 표식(Q-14): 덮개를 가로로 감은 띠 한 줄(폭 6cm — 4cm는 10m에서 2px 선이었다). 쫓길 때 조원은 등으로 보인다
        C(at(new THREE.BoxGeometry(0.25 * s + 0.006, 0.06, 0.14 * s + 0.006), 0, -0.05 * s, -0.065 * s), team, dark(team, 0.88)),
      ];
      for (const sx of [-1, 1]) bp.push(C(at(rbox(0.035 * s, 0.3 * s, 0.02, 0.008), sx * 0.09 * s, -0.08 * s, 0.03 * s, 0, 0.12), 0x1e2536));
      bag.add(partMesh(bp, mat));
      torso.add(bag);
    }
  }
  const torsoBody = partMesh(tp, mat);
  torso.add(torsoBody);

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
  const skin = chaser ? sphere(hr, 56, 40) : sphere(hr, 32, 22); skin.translate(0, cy, 0);   // 교무부장님은 1.5m 근접 검수: 머리카락과 만나는 선이 계단처럼 깨지지 않게 촘촘히
  if (chaser) {
    // 둥근 달걀형(SPACES v0.3 4): 눈 아래로 볼·턱을 조금 좁히고 턱선을 완만하게 늘인다
    const sp = skin.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < sp.count; i++) {
      const y = sp.getY(i); if (y >= cy) continue;
      const t = (cy - y) / hr;
      sp.setXYZ(i, sp.getX(i) * (1 - 0.075 * t), cy - (cy - y) * 1.05, sp.getZ(i) * (1 - 0.03 * t));
    }
    skin.computeVertexNormals();
  }
  paint(skin, chaser ? 0xeeccb2 : SKIN);
  {
    const pos = skin.getAttribute('position') as THREE.BufferAttribute, col = skin.getAttribute('color') as THREE.BufferAttribute;
    const blushC = new THREE.Color(0xf2a08a), base = new THREE.Color(SKIN), c = new THREE.Color();
    const bx = chaser ? 0.17 : 0.16, by = hr * (chaser ? 0.76 : 0.74);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (z < 0 || chaser) continue;   // 교무부장님 홍조는 얼굴 그림(평면)에서
      const d = Math.min(Math.hypot(x - bx, (y - by) * 1.5), Math.hypot(x + bx, (y - by) * 1.5));
      const k = 1 - THREE.MathUtils.smoothstep(d, 0.015, 0.065);
      c.copy(base).lerp(blushC, k * 0.75);
      col.setXYZ(i, c.r, c.g, c.b);
    }
  }
  head.add(partMesh([{ key: 'c', g: skin }], faceMat));
  const chaserFace = chaser ? buildChaserFace(head, skin, cy) : null;
  const hp: Part[] = [], hpNoOutline: Part[] = [];   // hpNoOutline: 앞머리 가닥처럼 가는 관 — 외곽선(뒤집힌 껍질)을 붙이면 검은 빗금 두 줄로 떴다(T5-2a, Neon H-36)
  const hairCol = chaser ? 0x94705a : [0x3c3842, 0x4c3c36, 0x34313d][o.hair ?? 0]!;   // T3-58: 푸른 밤빛에서 갈색은 검게 죽는다 → 차가운 흑회색 쪽으로 한 톤 올림(묶음만 흑갈색)
  const hairDark = chaser ? 0x5c4334 : dark(hairCol);   // 밤의 푸른 빛에서 갈색이 검게 죽어 실제보다 밝게(12/12)
  if (chaser) {
    // 옆 가르마의 볼륨 있는 짧은 머리 (P-6 4: 정수리 위 덩어리=상투 없음). 윤곽은 둥근 헬멧 한 덩어리 + 이마로 쓸어 넘긴 앞머리 + 귀 덮는 옆 볼륨
    const cap = sphere(hr * 1.1, 56, 36); cap.scale(1.06, 0.94, 1.02);
    hp.push(sheen(C(at(cap, 0, hr * 1.02, -0.055), hairCol, hairDark), hr * 1.02, 0xc29a7a));
    const back = sphere(hr * 1.02, 20, 14); back.scale(1.06, 0.9, 0.9);
    hp.push(C(at(back, 0, hr * 0.78, -0.1), hairCol, hairDark));
    // 앞머리(참고 그림 12/12): 가르마는 본인 왼쪽(+x, 그림 오른쪽). 이마 위로 볼륨 있게 넘어가 본인 오른쪽 관자놀이로 비스듬히 흘러내린다. 수평 띠로 두면 모자 챙처럼 읽혀서 기울기를 크게 준다
    const sweep = sphere(0.2, 32, 20); sweep.scale(1.25, 0.46, 0.6); sweep.rotateZ(0.55);
    hp.push(C(at(sweep, -0.07, hr * 1.36, 0.165), hairCol));
    const tip = sphere(0.09, 22, 14); tip.scale(0.9, 1.3, 0.8);
    hp.push(C(at(tip, -0.2, hr * 1.1, 0.16), hairCol));           // 본인 오른쪽 관자놀이로 내려온 끝
    // 밝은 갈색 가닥 몇 줄(SPACES v0.3 1): 앞머리 덩어리 표면을 따라 흐르는 가는 관
    {
      const rz = new THREE.Matrix4().makeRotationZ(0.55), tr = new THREE.Vector3(-0.07, hr * 1.36, 0.165);
      const onSweep = (u: number, c1: number, c2: number) => {
        const d = new THREE.Vector3(Math.sin(u), c1, c2).normalize();
        return d.set(d.x * 0.25, d.y * 0.092, d.z * 0.12).multiplyScalar(1.0).applyMatrix4(rz).add(tr);   // T5-2a: 표면에 반쯤 묻는다 — 3% 띄우면 가는 관마다 외곽선이 붙어 검은 빗금 두 줄로 떴다(Neon 1단계)
      };
      for (const [c1, c2, u0, u1] of [[0.7, 0.6, -0.8, 0.7], [0.95, 0.3, -0.4, 1.0]] as const) {
        const pts = Array.from({ length: 7 }, (_, k) => onSweep(u0 + ((u1 - u0) * k) / 6, c1, c2));
        hpNoOutline.push(C(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.0052, 4, false), 0x9a755e));
      }
    }
    // 가르마 쪽 볼륨: 정수리 왼쪽이 살짝 솟아 윤곽이 비대칭이 된다(상투처럼 위로 뾰족하지 않게 넓고 낮게)
    const part = sphere(0.15, 36, 20); part.scale(1.15, 0.55, 1.25);
    hp.push(C(at(part, 0.13, hr * 1.62, 0.0), hairCol, hairDark));
    for (const sx of [-1, 1]) {
      const side = sphere(0.135, 36, 24); side.scale(0.72, 0.95, 1.05);
      hp.push(C(at(side, sx * 0.272, hr * 1.0, 0.02), hairCol, hairDark));      // 귀를 덮고 귓불 위에서 끝나는 옆 볼륨
      hp.push(C(at(sphere(0.022, 10, 8), sx * 0.302, hr * 0.53, 0.03), 0xf7f3ea));   // 진주 드롭 귀걸이 (옆머리 바로 아래, 작게)
      hp.push(C(at(sphere(0.008, 6, 4), sx * 0.3, hr * 0.62, 0.03), 0xc8a45e));     // 고리
    }
  } else {
    // 머리카락과 얼굴 면 분리(T1-0k): 구 두 개가 얼굴 구와 교차하면 이마에 톱니 얼룩이 생겼다.
    //   뒤통수 덩어리는 얼굴 구 안쪽(뒤)으로 밀어 앞면이 닿지 않게 하고, 앞머리는 얼굴보다 1cm 큰 구면 모자 한 장으로 덮는다
    //   → 헤어라인이 교차선이 아니라 모자 가장자리(깨끗한 곡선)가 된다. 약간 기울여 가르마 느낌.
    // T3-58: 세 머리 모양이 등에서 갈리게(원격 학생이 모두 같은 검은 공이었다). 형상 분할 수는 그대로라 삼각형 0 증가.
    //   결·윤기 한 줄은 정점색(hairGrain). 묶음 = 뒤통수를 당겨 작게 + 머리끈이 표면에 보이고 꼬리가 목덜미 아래로.
    //   긴머리 = 어깨까지 내려와 끝이 살짝 퍼지는 장막(가방의 조 색 띠는 가리지 않는다)
    const hs = o.hair ?? 0;
    const hc = new THREE.Vector3(0, cy, -0.04);
    const hi = new THREE.Color(hairCol).multiplyScalar(2.6).lerp(new THREE.Color(0xaab2d4), 0.45).getHex();
    const G = (p: Part) => { hp.push(hairGrain(p, hc, hi)); };
    const skull = sphere(hr * 1.06, 28, 18);
    if (hs === 1) skull.scale(0.96, 0.9, 0.86);
    G(C(at(skull, 0, hr * (hs === 1 ? 1.04 : 0.98), hs === 1 ? -0.07 : -0.11), hairCol, hairDark));
    const fringe = new THREE.SphereGeometry(hr * 1.035, 44, 26, 0, Math.PI * 2, 0, 1.75);
    G(C(at(fringe, 0, cy, 0, 0, -0.5, 0.07), hairCol, hairDark));
    if (hs === 0) {
      // 단발: 열린 면 없이 닫힌 덩어리(양옆 + 뒤)로 만든다. 열린 원통은 외곽선이 안쪽에서 비쳐 검은 고리가 생겼다
      for (const sx of [-1, 1]) {
        const lock = capsule(hr * 0.3, hr * 0.62, 3, 10); lock.scale(0.85, 1, 1.25);
        G(C(at(lock, sx * hr * 0.86, hr * 0.78, -hr * 0.12, 0, 0, sx * 0.08), hairCol, hairDark));
      }
      const back = sphere(hr * 1.06, 16, 10); back.scale(1.02, 0.78, 0.72);
      G(C(at(back, 0, hr * 0.78, -hr * 0.42), hairCol, hairDark));
    } else if (hs === 1) {
      // 꼬리: 머리끈에서 매달려 아래로 가늘어지고 끝이 살짝 뒤로 휜다
      const tail = capsule(0.068, 0.26, 3, 8); tail.translate(0, -0.17, 0);
      const tp = tail.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < tp.count; i++) {
        const t = THREE.MathUtils.clamp(-tp.getY(i) / 0.37, 0, 1);
        tp.setXYZ(i, tp.getX(i) * (1 - 0.45 * t), tp.getY(i), tp.getZ(i) * (1 - 0.4 * t) - 0.05 * t * t);
      }
      tail.computeVertexNormals();
      const ty = hr * 1.15;
      G(C(at(tail, 0, ty, -0.335, 0, 0.16), hairCol, hairDark));
      hp.push(C(at(sphere(0.045, 8, 6), 0, ty, -0.325), 0x3a3f4c));   // 머리끈: 조 색은 리본·가방 띠 두 곳만(Q-14)
    } else {
      const long = rbox(hr * 1.8, hr * 1.75, hr * 0.75, 0.12, 2);
      const lp = long.getAttribute('position') as THREE.BufferAttribute, hw = hr * 0.9, hh = hr * 0.875;
      for (let i = 0; i < lp.count; i++) {
        const x = lp.getX(i), y = lp.getY(i), t = THREE.MathUtils.clamp((hh - y) / (2 * hh), 0, 1);   // 0 위 → 1 끝
        const z = lp.getZ(i), bulge = z < 0 ? (0.55 + 0.45 * t) * (1 + 0.12 * (1 - (x / hw) ** 2)) : 1;   // 위는 뒤통수 안으로 숨기고(턱 없이) 등은 둥글게
        lp.setXYZ(i, x * (0.86 + 0.2 * t), y - 0.025 * t * (1 - (x / hw) ** 2), z * bulge);          // 끝이 살짝 퍼지고 가운데가 조금 더 내려온다
      }
      long.computeVertexNormals();
      G(C(at(long, 0, hr * 0.74, -0.26), hairCol, hairDark));
      // 앞에서도 갈리게: 귀 앞으로 내려와 가슴께에서 끝나는 가는 옆머리 두 가닥(단발 옆 덩어리보다 가늘고 길다. 단발보다 삼각형 적음)
      for (const sx of [-1, 1]) {
        const strand = capsule(hr * 0.17, hr * 1.05, 2, 8); strand.scale(1, 1, 1.35);
        G(C(at(strand, sx * hr * 0.9, hr * 0.5, -hr * 0.06, 0, 0.05, sx * 0.07), hairCol, hairDark));
      }
    }
  }
  // 학생 머리카락만 달빛 림을 조금 더(T3-58): 어두운 머리가 등 뒤에서 윤곽 없이 검은 공이 되던 것. 머리는 원래 따로 그리는 메시라 드로콜 그대로
  head.add(partMesh(hp, chaser ? hairMat : characterMaterial(PAL.moon, 0.15, 2.4)));
  if (hpNoOutline.length) head.add(partMesh(hpNoOutline, chaser ? hairMat : characterMaterial(PAL.moon, 0.15, 2.4), false));

  // 얼굴: 점 눈 + 입 (표면에 접한 납작한 원·관). 외곽선 없이 별도 메시
  // 교무부장님의 눈·눈썹·입·홍조는 얼굴 앞면에 감긴 평면 그림(buildChaserFace). 학생은 점 눈 + 입
  const ey = hr * (chaser ? 0.98 : 0.95);
  const faceParts: Part[] = [];
  let studentFace: THREE.Mesh | null = null;
  if (!chaser) {
    for (const sx of [-1, 1]) faceParts.push(tangentDisc(sx * 0.095, ey, 0.023, 1.25, 0.002, 0x1a1410));
    faceParts.push(surfaceTube([[-0.018, hr * 0.685], [0, hr * 0.672], [0.018, hr * 0.685]], 0.006, 0.003, 0x7a3a2a));
    studentFace = new THREE.Mesh(mergeColored(faceParts), faceMat);
    head.add(studentFace);
  }

  if (chaser) {
    // 안경(SPACES v0.3 2): 가로로 긴 타원형 얇은 검은 테. 테는 얼굴 표면을 따라 기울고 다리는 머리 옆면을 따라 귀까지.
    //   10m에서도 실루엣에 남게 테는 너무 가늘게 하지 않는다. 렌즈는 거의 투명(희미한 반사만)
    const gp: Part[] = [];
    const GL = 0x15161b, RX = 0.083, RY = 0.043, EX = 0.093, EY = ey;
    const lens: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1]) {
      const { p, n } = onHead(sx * EX, EY, 0.026);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
      const ell = Array.from({ length: 24 }, (_, k) => { const a = (k / 24) * Math.PI * 2; return new THREE.Vector3(Math.cos(a) * RX, Math.sin(a) * RY, 0); });
      const ring = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ell, true), 48, 0.0075, 6, true);
      ring.applyQuaternion(q); ring.translate(p.x, p.y, p.z);
      gp.push(C(ring, GL));
      const lg = new THREE.CircleGeometry(1, 24); lg.scale(RX, RY, 1); lg.applyQuaternion(q); lg.translate(p.x, p.y, p.z);
      lens.push(lg);
      const a = onHead(sx * (EX + RX * 0.97), EY + 0.004, 0.022).p;
      const b = onHead(sx * hr * 0.97, EY + 0.012, 0.016).p; b.z = Math.min(b.z, -0.02);
      gp.push(C(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, onHead(sx * hr * 0.86, EY + 0.009, 0.02).p, b]), 8, 0.0065, 4, false), GL));
    }
    gp.push(C(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      onHead(-EX + RX * 0.98, EY + 0.012, 0.028).p, onHead(0, EY + 0.02, 0.032).p, onHead(EX - RX * 0.98, EY + 0.012, 0.028).p]), 6, 0.0065, 4, false), GL));
    head.add(new THREE.Mesh(mergeColored(gp), faceMat));
    const lensMesh = new THREE.Mesh(mergeGeometries(lens), new THREE.MeshStandardMaterial({ color: 0xdfe8f2, transparent: true, opacity: 0.1, roughness: 0.08, metalness: 0.2, depthWrite: false }));
    lensMesh.renderOrder = 3;
    head.add(lensMesh);
  }

  // ---- 팔 ----
  const shoulderX = chaser ? 0.21 : 0.18 * s, shoulderY = chaser ? 0.43 : 0.4 * s;
  const armLen = chaser ? 0.36 : 0.32 * s;
  // 학생: 남색 긴소매(손목까지) + 소매 끝에 흰 셔츠 커프스. 후드·체육복은 같은 형태로 색만 다른 팔을 갈아 끼운다
  const sleeveArm = (c: number, cuffC: number, k: number) => armParts(c, SKIN, armLen, armLen - 0.012, 0.058 * s * k, cuffC, 0.058 * s);
  const mkArm = () => {
    if (chaser) return buildArm(0x4a5266, 0xe8c6aa, armLen, armLen - 0.02, 0.058 * s, mat, 0xc2beb5);
    const g = new THREE.Group(); g.add(partMesh(sleeveArm(U.BLAZER, U.SHIRT, 1.08), mat)); return g;
  };
  const armL = mkArm(), armR = mkArm();
  armL.position.set(-shoulderX, shoulderY, 0); armR.position.set(shoulderX, shoulderY, 0);
  torso.add(armL, armR);

  // ---- 멋 부리기 (학생만). 형상은 처음 켤 때 한 번 만들어 둔다 ----
  let style: StyleRig | null = null;
  if (!chaser) {
    const torsoMesh = torsoBody, faceMesh = studentFace!;
    const armMeshes = [armL.children[0] as THREE.Mesh, armR.children[0] as THREE.Mesh];
    const base = { torso: torsoMesh.geometry, arm: armMeshes[0]!.geometry, face: faceMesh.geometry };
    const hc = HOODIE_COLORS[Math.abs(o.hoodie ?? 0) % HOODIE_COLORS.length]!, hd = dark(hc, 0.78);
    let hoodTorso: THREE.BufferGeometry | null = null, hoodArm: THREE.BufferGeometry | null = null;
    let gymTorso: THREE.BufferGeometry | null = null, gymArm: THREE.BufferGeometry | null = null, gymOn = !!o.gym;
    const faces = new Map<number, { g: THREE.BufferGeometry; lips: number }>();
    const lipsY = hr * 0.678;
    /** 교복 위에 연 지퍼 윗도리: 앞이 열려 흰 셔츠 깃과 조 색 리본이 그대로 보인다(조 식별 유지, Q-14).
     *  hood = 사복 후드(등에 접힌 모자 + 끈) / 아니면 압수 뒤 체육복 윗도리(같은 형상에서 모자·끈을 뺀 것) */
    const buildZip = (c: number, hood: boolean): Part[] => {
      const G = 0.52, out: Part[] = [], cd = dark(c, 0.78);
      const body = new THREE.CylinderGeometry(0.163 * s, 0.204 * s, 0.35 * s, 18, 1, true, G, Math.PI * 2 - 2 * G); body.scale(1, 1, 0.845);
      out.push(C(at(body, 0, 0.285 * s, 0), c, dark(c, 0.9)));
      const hem = new THREE.CylinderGeometry(0.208 * s, 0.208 * s, 0.045 * s, 18, 1, true, G, Math.PI * 2 - 2 * G); hem.scale(1, 1, 0.85);
      out.push(C(at(hem, 0, 0.128 * s, 0), cd));
      for (const sx of [-1, 1]) {   // 지퍼 단: 열린 가장자리를 두께 있는 띠로 닫는다(열린 원통 안쪽이 외곽선으로 비치지 않게)
        const th = sx * G, rm = 0.184 * s;
        out.push(C(at(rbox(0.02 * s, 0.355 * s, 0.018 * s, 0.006), Math.sin(th) * rm, 0.285 * s, Math.cos(th) * rm * 0.845, th, -0.1), cd));
      }
      out.push(C(at(rbox(0.012, 0.026, 0.006, 0.003), Math.sin(G) * 0.172 * s, 0.4 * s, Math.cos(G) * 0.172 * s * 0.845 + 0.012, G), 0xb9bec6));   // 지퍼 손잡이
      // 목 둘레 깃(앞 트임). 체육복은 낮게 선 깃
      const GC = 0.78;
      const collar = new THREE.TorusGeometry(0.118 * s, (hood ? 0.042 : 0.03) * s, 8, 22, Math.PI * 2 - 2 * GC);
      collar.rotateX(Math.PI / 2); collar.rotateY(-Math.PI / 2 - GC); collar.scale(1, 1, 0.9);
      out.push(C(at(collar, 0, 0.452 * s, -0.004), c));
      if (!hood) return out;
      // 후드는 백팩 덮개 위로 넘어와 머리카락 아래로 비죽 나온다: 뒤에서 봤을 때 머리 바로 밑 색 띠가 '후드'로 읽혀야 한다
      const hd2 = sphere(0.15 * s, 18, 12); hd2.scale(1.1, 0.5, 0.8);
      out.push(C(at(hd2, 0, 0.445 * s, -0.215 * s, 0, -0.25), c, cd));
      const mouth = new THREE.CircleGeometry(0.078 * s, 16); mouth.scale(1.25, 0.5, 1); mouth.rotateX(-Math.PI / 2 - 0.25);
      out.push(C(at(mouth, 0, 0.445 * s + 0.15 * s * 0.5 - 0.004, -0.2 * s), dark(c, 0.42)));   // 후드 안쪽 그늘
      for (const sx of [-1, 1]) {   // 끈: 짧고 굵게(가늘면 외곽선에 묻혀 검은 고리로 보였다). 리본 고리 바깥, 지퍼 단 가까이
        out.push(C(at(capsule(0.0095, 0.045 * s, 2, 6), sx * 0.09 * s, 0.405 * s, 0.145 * s, 0, -0.15), 0xf0ece2));
        out.push(C(at(cyl(0.011, 0.011, 0.016, 8), sx * 0.09 * s, 0.37 * s, 0.15 * s, 0, -0.15), 0xb9bec6));
      }
      return out;
    };
    const buildFace = (bits: number): { g: THREE.BufferGeometry; lips: number } => {
      const parts: Part[] = [];
      let lips = 0;
      if (bits & STYLE_BIT.TINT) {
        // 입술 전체를 물들인 작은 장밋빛 타원. 입선(미소)은 그 위에 그대로 남아 윗입술·아랫입술 경계가 된다
        const lp = tangentDisc(0, lipsY, 0.022, 0.52, 0.0024, TINT_COLOR);
        lips = lp.g.index ? lp.g.index.count : lp.g.getAttribute('position').count;
        parts.push(lp);
      }
      parts.push(...faceParts);
      if (bits & STYLE_BIT.EARRING) {
        // 작은 금 링 + 구슬 하나. 단발 앞쪽 끝 아래(턱선 옆)에서 살짝 보이게. 링은 비스듬히 돌려 정면에서도 원으로 읽힌다
        for (const sx of [-1, 1]) {
          const { p } = onHead(sx * hr * 0.84, hr * 0.5, 0.012);
          parts.push(C(at(sphere(0.0065, 8, 6), p.x, p.y, p.z), EARRING_GOLD));
          const ring = new THREE.TorusGeometry(0.0175, 0.0042, 6, 18); ring.rotateY(sx * 0.75);
          parts.push(C(at(ring, p.x, p.y - 0.0185, p.z), EARRING_GOLD));
          parts.push(C(at(sphere(0.0085, 10, 8), p.x, p.y - 0.038, p.z), EARRING_BEAD));
        }
      }
      return { g: mergeColored(parts), lips };
    };
    let bitsNow = 0, tintK = 1;
    const tintC = new THREE.Color(TINT_COLOR), skinC = new THREE.Color(SKIN), c = new THREE.Color();
    const paintLips = () => {
      const f = faces.get(bitsNow & (STYLE_BIT.TINT | STYLE_BIT.EARRING));
      if (!f || !f.lips) return;
      const col = f.g.getAttribute('color') as THREE.BufferAttribute;
      c.copy(skinC).lerp(tintC, tintK);
      for (let i = 0; i < f.lips; i++) col.setXYZ(i, c.r, c.g, c.b);
      col.needsUpdate = true;
    };
    style = {
      apply(bits) {
        bitsNow = bits & 7;
        // 체육복(압수 뒤)이 후드보다 앞선다: 후드 비트가 남아 있어도 체육복 차림(GDD 4-2 '걸리면')
        const top = gymOn ? 'gym' : bitsNow & STYLE_BIT.HOOD ? 'hood' : 'blazer';
        const uni = uniform!;
        if (top === 'hood') { hoodTorso ??= mergeColored([...uni.common, ...uni.shirt, ...buildZip(hc, true)]); hoodArm ??= mergeColored(sleeveArm(hc, hd, 1.16)); }
        if (top === 'gym') { gymTorso ??= mergeColored([...uni.common, ...uni.shirt, ...buildZip(U.GYM, false)]); gymArm ??= mergeColored(sleeveArm(U.GYM, dark(U.GYM, 0.8), 1.12)); }
        swapGeo(torsoMesh, top === 'hood' ? hoodTorso! : top === 'gym' ? gymTorso! : base.torso);
        for (const m of armMeshes) swapGeo(m, top === 'hood' ? hoodArm! : top === 'gym' ? gymArm! : base.arm);
        const fk = bitsNow & (STYLE_BIT.TINT | STYLE_BIT.EARRING);
        if (fk === 0) swapGeo(faceMesh, base.face);
        else {
          let f = faces.get(fk);
          if (!f) { f = buildFace(fk); faces.set(fk, f); }
          swapGeo(faceMesh, f.g);
          paintLips();
        }
      },
      tint(k) { tintK = Math.min(1, Math.max(0, k)); paintLips(); },
      gym(on) { gymOn = on; this.apply(bitsNow); },
    };
  }

  return { root, hips, torso, head, legL: legs[0]!, legR: legs[1]!, armL, armR, bag, shoulderX, shoulderY, armLen, hipY, face: chaserFace, style };
}
interface StyleRig { apply(bits: number): void; tint(k: number): void; gym(on: boolean): void }

const DOWN = new THREE.Vector3(0, -1, 0);
function aimArm(arm: THREE.Group, from: THREE.Vector3, to: THREE.Vector3): void {
  const d = to.clone().sub(from).normalize();
  arm.quaternion.setFromUnitVectors(DOWN, d);
}
const ease = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };

const RAISE = new THREE.Vector3(), THRUST = new THREE.Vector3(), LOWER = new THREE.Vector3(), WIPE = new THREE.Vector3();
/** 코코아 김: 두 줄기 물결(캔버스 한 장, 모든 머그 공용) */
let steamM: THREE.MeshBasicMaterial | null = null;
function steamMat(): THREE.MeshBasicMaterial {
  if (steamM) return steamM;
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128;
  const g = cv.getContext('2d')!;
  g.lineCap = 'round';
  for (const [x0, ph] of [[24, 0], [40, 1.8]] as const) {
    for (let y = 120; y > 8; y -= 2) {
      const k = 1 - y / 128, a = Math.sin(k * Math.PI) * 0.9;
      g.strokeStyle = `rgba(255,255,255,${a.toFixed(3)})`; g.lineWidth = 5 - 3 * (1 - k);
      g.beginPath();
      g.moveTo(x0 + Math.sin(k * 7 + ph) * 7, y); g.lineTo(x0 + Math.sin((k + 0.016) * 7 + ph) * 7, y - 2.2); g.stroke();
    }
  }
  steamM = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  return steamM;
}
const WARM_COOL = new THREE.Color(0xffd6a0), WARM_HOT = new THREE.Color(0xffbb5c);
// T5-65 시간대 색 맞춤(원화 기준). tint = 지각 밝기 곱(16진 색, 0xffffff = 그대로), fill = 낮 보충광
const CHASER_TOD = {
  body: { dayFill: 0.55, tintDay: 0xffeed6 },                        // 낮 재킷이 남색으로 뜨지 않고 진회색으로
  face: { dayFill: 0.4, tintDay: 0xfff0dc, tintNight: 0xfff0d8 },    // 낮 잿빛·밤 라벤더 → 복숭아빛
  hair: { dayFill: 0.55, tintDay: 0x8c8c8c, tintNight: 0xd4d4d4 },   // 짙은 흑갈색(밤은 랜턴이 밑에서 밝혀 조금만)
} as const;

export function createCharacter(kind: CharKind, o: CharOpts = {}): Character {
  const chaser = kind === 'chaser';
  // 림라이트: 몸은 아주 약하게(금색 스티커 외곽 금지), 얼굴(머리 피부)만 또렷하게 (P-6 4)
  // T5-65 교무부장님 = 원화(진회색 재킷·복숭아빛 피부·짙은 흑갈색 머리)에 시간대마다 맞춘다.
  //  낮: 실내 낮빛만으로는 앞면이 칙칙하게 죽어(재킷 남흑색·피부 잿빛) 보충광을 넣고, 머리는 밤용으로 올려 둔 밝기를 낮에 되돌린다(×0.55).
  //  밤: 랜턴 아래 얼굴이 푸른 반구광과 섞여 라벤더빛으로 바래 → 얼굴 알베도만 청색을 덜어 복숭아빛으로(밤 조명 규칙은 그대로)
  const mat = chaser ? characterMaterial(PAL.warm, 0.06, 3.0, 1.0, CHASER_TOD.body) : characterMaterial(PAL.moon, 0.06, 3.5);
  const faceMat = chaser ? characterMaterial(PAL.warm, 0.14, 2.6, 0.5, CHASER_TOD.face) : characterMaterial(PAL.moon, 0.1, 3.0);   // 랜턴이 턱 바로 아래라 얼굴은 상한을 더 낮게(r2)
  const hairMat = chaser ? characterMaterial(PAL.warm, 0.06, 3.0, 1.0, CHASER_TOD.hair) : mat;
  const r = buildRig(kind, o, mat, faceMat, hairMat);
  const root = r.root;
  root.name = kind;

  // 발밑 접지 그림자 (두 품질 공통: 저품질에서 뜬 느낌 방지)
  const foot = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.6).rotateX(-Math.PI / 2), contactShadowMaterial(true, chaser ? 0.45 : 0.55));
  foot.position.y = 0.006; foot.renderOrder = 1;
  root.add(foot);

  let warmLight: THREE.PointLight | null = null;
  let glowDecal: THREE.ShaderMaterial | null = null;
  let lantern: THREE.Group | null = null, floorGlow: THREE.Mesh | null = null, coreMat: THREE.MeshBasicMaterial | null = null;
  let lanternFrame: THREE.Mesh | null = null, lanternCore: THREE.Mesh | null = null, folder: THREE.Mesh | null = null;
  let carry: Carry = 'lantern';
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
    lanternFrame = new THREE.Mesh(mergeColored(lp), mat); lanternFrame.castShadow = false;
    lantern.add(lanternFrame);
    coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(PAL.warm).multiplyScalar(2.2) });
    lanternCore = new THREE.Mesh(rbox(0.11, 0.13, 0.11, 0.02), coreMat);
    lantern.add(lanternCore);
    // 감쇠 1.0(완만): 발밑이 하얗게 타지 않으면서 7m 밖 모퉁이까지 빛이 먼저 닿는다
    warmLight = new THREE.PointLight(PAL.warm, BASE_INT, 7.5, 1.0);
    warmLight.position.set(0, 0.2, 0.12);   // 빛 중심을 랜턴 위·앞쪽에: 발밑 바닥과 몸 앞(턱·손)이 하얗게 타지 않게(r2)
    warmLight.castShadow = false;         // 점광 그림자 없음: 폰 GPU에서 큐브 그림자가 천장에 톱니로 깨졌다(P-6 1). 바닥 번짐 + 접지 그림자로 대신
    lantern.add(warmLight);
    root.add(lantern);
    glowDecal = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true,
      uniforms: { uColor: { value: new THREE.Color(PAL.warm) }, uInt: { value: 0.04 }, uK: { value: 1 }, ...THREE.UniformsLib.fog },
      vertexShader: '#include <fog_pars_vertex>\nvarying vec2 vUv; void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
      fragmentShader: '#include <fog_pars_fragment>\nvarying vec2 vUv; uniform vec3 uColor; uniform float uInt; uniform float uK; void main(){ float d = length(vUv-0.5)*2.0; gl_FragColor = vec4(uColor*uInt*uK*pow(max(0.0,1.0-d),2.2), 1.0);\n#include <fog_fragment>\n}',
    });
    floorGlow = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 4.5).rotateX(-Math.PI / 2), glowDecal);
    floorGlow.position.y = 0.012; floorGlow.renderOrder = 2;
    root.add(floorGlow);
    // 낮의 서류철: 남색 표지 + 비죽 나온 종이 몇 장 + 금속 집게. 가슴에 비스듬히 안는다(몸통에 붙임)
    const fp: Part[] = [
      C(at(rbox(0.235, 0.31, 0.012, 0.006), 0, 0, 0.016), 0x2f4a78),
      C(at(rbox(0.235, 0.31, 0.012, 0.006), 0, 0, -0.016), 0x2a4270),
      C(at(rbox(0.022, 0.31, 0.044, 0.008), -0.118, 0, 0), 0x263c66),
      C(at(rbox(0.22, 0.3, 0.02, 0.003), 0.01, 0.006, 0), 0xf1ede2),
      C(at(rbox(0.07, 0.02, 0.03, 0.006), -0.06, 0.15, 0.0), 0x9aa0a8),
      C(at(rbox(0.06, 0.08, 0.003, 0.001), 0.06, 0.17, 0.004, 0, 0, 0.08), 0xe8e2d2),
    ];
    folder = new THREE.Mesh(mergeColored(fp), mat); folder.castShadow = false;
    folder.position.set(-0.01, 0.27, 0.215); folder.rotation.set(-0.16, 0.12, 0.2);
    folder.visible = false;
    r.torso.add(folder);
  }

  // 코코아 머그(학생): 크림색 도자기 + 코코아 + 손잡이. 몸통에 붙여 두 손 사이 가슴 앞에 둔다. 처음 들 때 한 번 만든다
  let mug: THREE.Mesh | null = null, studentCarry: Carry = 'none';
  // 2.5등신 손에 맞춰 실제보다 크게(화면에서 '머그'로 읽히게). 흰 도자기 + 빨간 띠 + 코코아
  const mugY = r.shoulderY - 0.25, mugZ = 0.29;
  const makeMug = (): THREE.Mesh => {
    const mp: Part[] = [
      C(at(cyl(0.066, 0.058, 0.13, 14), 0, 0, 0), 0xf4efe6, 0xd8cfc0),
      C(at(cyl(0.0675, 0.0655, 0.03, 14), 0, 0.02, 0), 0xc4452f),
      C(at(cyl(0.057, 0.057, 0.006, 14), 0, 0.062, 0), 0x5e3520),
      C(at(new THREE.TorusGeometry(0.034, 0.011, 5, 10, Math.PI), 0.066, -0.006, 0, 0, 0, -Math.PI / 2), 0xf4efe6),
    ];
    const m = partMesh(mp, mat, false);   // 외곽선 없음: 대기석 8명이 드로콜 한도 안(빨간 띠·김으로 충분히 읽힌다)
    m.castShadow = false;
    m.position.set(0, mugY, mugZ); m.rotation.y = -1.1;
    // 김: 엇갈린 두 장(가산, 위로 갈수록 옅게). 따뜻한 것을 마시고 있다는 신호
    const steam = new THREE.Mesh(mergeGeometries([new THREE.PlaneGeometry(0.1, 0.2), new THREE.PlaneGeometry(0.1, 0.2).rotateY(Math.PI / 2)]), steamMat());
    steam.position.set(0, 0.17, 0); steam.renderOrder = 3; steam.castShadow = false;
    m.add(steam);
    r.torso.add(m);
    return m;
  };

  let phase = Math.random() * 10, t = 0, lanSwing = 0, bagSwing = 0, warmth = 0;
  // 표정 전환: 새 표정 전에 0.09초 눈 감은 그림을 끼운다(딱 바뀌는 느낌 없이). 평소에는 3~5초마다 깜빡인다
  let expr: ChaserExpr = 'smile', blinkT = 0, nextBlink = 2 + Math.random() * 3;
  const setExpr = (e: ChaserExpr) => { if (!r.face || e === expr) return; expr = e; blinkT = 0.09; r.face.set('blink'); };
  // 부드러운 가중치 (이징)
  const w = { move: 0, run: 0, crouch: 0, pray: 0, lean: 0, hide: 0, peek: 0, sigh: 0, catch: 0, sit: 0, open: 0, low: 0, offer: 0 };
  const target = { ...w };
  // 상태 자세 층(P-23): 랜턴 높이. patrol은 셋 다 0
  const wa = { raise: 0, thrust: 0, lower: 0 };
  const ta = { ...wa };
  let lightBase = BASE_INT;
  let wasSit = false, lowTier = false;
  let wipeT = 0, wipeW = 0, tissue: THREE.Mesh | null = null;
  const refreshOutline = () => { const off = lowTier && wasSit; root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.material === outlineMat) m.visible = !off; }); };

  const ch: Character = {
    kind, root, warmLight, glowDecal, material: mat, faceMaterial: faceMat, hairMaterial: hairMat,
    setState(s) {
      target.crouch = s === 'crouch' || s === 'hide' ? 1 : 0;
      target.hide = s === 'hide' ? 1 : 0;
      target.pray = s === 'pray' ? 1 : 0;
      target.run = s === 'run' || s === 'chase' ? 1 : 0;
      target.lean = s === 'chase' ? 1 : s === 'run' ? 0.5 : 0;
      target.peek = s === 'peek' ? 1 : 0;
      target.sigh = s === 'sigh' ? 1 : 0;
      target.catch = s === 'catch' ? 1 : 0;
      target.sit = s === 'sit' ? 1 : 0;
      target.open = s === 'open' || s === 'openLow' ? 1 : 0;
      if (s === 'open' || s === 'openLow') target.low = s === 'openLow' ? 1 : 0;   // offer 는 직전 높이를 그대로 이어 받는다
      target.offer = s === 'offer' ? 1 : 0;
      // 앉은 사람(교무실 대기석)은 달빛 그림자를 드리우지 않는다: 8명이 앉아도 드로콜 한도 안(STYLE 7절)
      const sitting = s === 'sit';
      if (sitting !== wasSit) {
        // 앉으면 가방(등받이에 묻힘)·발밑 접지 그림자(소파 밑에 뜸)를 숨긴다
        if (r.bag) r.bag.visible = !sitting;
        foot.visible = !sitting;
        wasSit = sitting; refreshOutline(); root.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; if (sitting) { m.userData.cast = m.castShadow; m.castShadow = false; } else if (m.userData.cast !== undefined) m.castShadow = m.userData.cast as boolean; }); }
      setExpr(s === 'chase' ? 'surprised' : s === 'catch' || s === 'pray' || s === 'offer' ? 'eyesmile' : 'smile');
    },
    setAlert(a) {
      ta.raise = a === 'suspect' ? 1 : 0;
      ta.thrust = a === 'chase' ? 1 : 0;
      ta.lower = a === 'lost' ? 1 : 0;
    },
    setExpression(e) { setExpr(e); },
    setStyle(bits) { r.style?.apply(bits); },
    setLowTier(low) { if (low !== lowTier) { lowTier = low; refreshOutline(); } },
    setTintAmount(k) { r.style?.tint(k); },
    setGym(on) { r.style?.gym(on); },
    setWipe(k) {
      if (chaser) return;
      const v = Math.max(0, Math.min(1, k));
      wipeT = v > 0 && v < 1 ? 1 : 0;
      r.style?.tint(1 - v);
      if (wipeT && !tissue) {
        const g = new THREE.BoxGeometry(0.07, 0.05, 0.012); g.rotateX(0.3);
        tissue = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xf6f4ee, roughness: 0.9 }));
        tissue.visible = false; r.torso.add(tissue);
      }
    },
    setWarmth(v) {
      warmth = Math.min(1, Math.max(0, v));
      if (warmLight) {
        warmLight.color.copy(WARM_COOL).lerp(new THREE.Color(PAL.warm), Math.min(1, warmth * 2)).lerp(WARM_HOT, Math.max(0, warmth * 2 - 1) * 0.6);
        lightBase = carry === 'lantern' ? BASE_INT * (1 + 0.12 * warmth) : 0;
        warmLight.intensity = lightBase;
        warmLight.distance = 7.5 + 0.6 * warmth;
      }
      if (glowDecal) glowDecal.uniforms.uColor!.value.copy(warmLight ? warmLight.color : new THREE.Color(PAL.warm));
    },
    setCarry(c) {
      if (!lantern) {
        studentCarry = c === 'mug' ? 'mug' : 'none';
        if (studentCarry === 'mug' && !mug) mug = makeMug();
        if (mug) mug.visible = studentCarry === 'mug';
        return;
      }
      carry = c;
      const lit = c === 'lantern';
      if (lanternFrame) lanternFrame.visible = lit;
      if (lanternCore) lanternCore.visible = lit;
      if (floorGlow) floorGlow.visible = lit;
      if (folder) folder.visible = !lit;
      lightBase = lit ? BASE_INT * (1 + 0.12 * warmth) : 0;
      if (warmLight) warmLight.intensity = lightBase;
      // 조도 상한은 바로 앞 랜턴에 타지 않게 하려는 것: 랜턴이 없으면 풀어 준다(낮 햇빛에 얼굴이 칙칙해지지 않게)
      for (const m of new Set([mat, faceMat, hairMat])) {
        const u = m.userData.surface as { uLightCap: { value: number } } | undefined;
        if (!u) continue;
        m.userData.lightCap ??= u.uLightCap.value;
        u.uLightCap.value = lit ? m.userData.lightCap as number : 0;
      }
    },
    update(dt, speed) {
      t += dt;
      if (r.face) {
        if (blinkT > 0) { blinkT -= dt; if (blinkT <= 0) r.face.set(expr); }
        else if (expr !== 'eyesmile' && (nextBlink -= dt) <= 0) { blinkT = 0.11; nextBlink = 3 + Math.random() * 2.5; r.face.set('blink'); }
      }
      target.move = Math.min(1, speed / 1.2);
      const k = 1 - Math.exp(-dt * 8);
      wipeW += (wipeT - wipeW) * k;
      for (const key of Object.keys(w) as (keyof typeof w)[]) w[key] += (target[key] - w[key]) * k;
      // 상태 자세는 조금 더 천천히(약 0.3~0.4초): 랜턴이 '휙' 순간이동하지 않고 들려 올라가는 게 보이게
      const ka = 1 - Math.exp(-dt * 6.5);
      for (const key of Object.keys(wa) as (keyof typeof wa)[]) wa[key] += ((chaser ? ta[key] : 0) - wa[key]) * ka;
      const eR = ease(wa.raise), eT = ease(wa.thrust), eL = ease(wa.lower);
      // 추격 일렁임: 서로 맞지 않는 세 주기를 섞어 규칙적으로 깜박이지 않게(촛불처럼). 색은 그대로, 세기·흔들림만
      const flick = (Math.sin(t * 23.1) * 0.5 + Math.sin(t * 37.7 + 1.3) * 0.3 + Math.sin(t * 13.3 + 0.7) * 0.2) * eT;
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
      // 앉기: 허벅지(통다리)를 앞으로 거의 수평. 2.5등신이라 소파 끝에 발이 뜨는 아이처럼 보인다(의도). 발끝을 가끔 까딱인다
      const sitK = ease(w.sit), dangle = Math.sin(t * 1.7) * 0.06 * sitK;
      // 여는 연기(Q-15): 낮은 은신처(교탁·실험대 밑)는 한쪽 무릎을 꿇고 앉아 들여다본다(왼다리 앞, 오른다리 뒤)
      const opK = ease(w.open), ofK = ease(w.offer), lowK = w.low, squat = Math.max(opK, ofK) * lowK;
      r.legL.rotation.x = (sw * amp - w.crouch * 1.1 * (1 - kneel) + kneel * 1.2) * (1 - sitK) - sitK * 1.32 + dangle - squat * 1.0;
      r.legR.rotation.x = (-sw * amp - w.crouch * 1.1 * (1 - kneel) + kneel * 1.3) * (1 - sitK) - sitK * 1.36 - dangle + squat * 1.15;
      r.legL.rotation.z = -0.03 * shift; r.legR.rotation.z = -0.03 * shift;
      r.hips.position.y = (r.hipY - w.crouch * 0.2 - squat * 0.32 + w.move * bob * (0.025 + 0.03 * w.run) + Math.sin(t * 2.1) * 0.006 * idle - w.sigh * 0.015) * (1 - sitK)
        + sitK * (0.47 + Math.sin(t * 1.4) * 0.004);   // 좌석 0.42m + 허벅지 두께. 숨 쉬듯 아주 조금
      r.hips.position.z = -0.16 * sitK;                 // 엉덩이는 좌석 깊숙이(원점 = 좌석 앞쪽)
      r.hips.position.x = shift * 0.018;
      r.hips.rotation.y = sw * 0.06 * w.move;
      r.hips.rotation.z = shift * 0.03;
      // 여는 연기(Q-15): 허리를 조금 숙인다(낮은 은신처는 더) → 손을 내밀 때는 조금 펴서 얼굴이 은신처 쪽으로 보이게
      r.torso.rotation.x = w.lean * 0.32 + w.crouch * 0.35 + w.move * 0.04 + w.peek * 0.12 + w.sigh * 0.12 + w.hide * 0.1 - sitK * 0.12   // 앉으면 등받이에 살짝 기댄다
        + opK * (0.14 + 0.36 * lowK) + ofK * (0.08 + 0.26 * lowK);
      r.torso.rotation.z = Math.sin(phase) * 0.035 * w.move - shift * 0.045;
      r.torso.rotation.y = w.peek * -0.12;
      // 의심: 살짝 뒤로 젖혀 올려다보며 고개를 좌우로 돌린다 / 놓침: 고개를 떨군다
      r.torso.rotation.x += -eR * 0.06 + eL * 0.08 + eT * 0.1 * (1 - w.crouch);   // 추격: 몸을 조금 더 앞으로
      r.head.rotation.x = sitK * (0.16 + Math.sin(t * 0.6) * 0.03) - w.lean * 0.2 - w.crouch * 0.15 + Math.sin(t * 1.3) * 0.02 + w.sigh * 0.3 - w.peek * 0.05 + w.hide * 0.2 - eR * 0.12 + eL * 0.22
        - opK * (0.32 + 0.12 * lowK) - ofK * (0.36 + 0.14 * lowK);   // 숙여도 고개는 들어 은신처 안(학생 눈)을 올려다본다: 얼굴이 안쪽을 향하게
      r.head.rotation.z = Math.sin(phase + 0.6) * 0.04 * w.move + (chaser ? Math.sin(t * 0.9) * 0.05 * (1 - w.run) : 0) + shift * 0.04;
      r.head.rotation.y = w.peek * 0.25 * (1 - eR) + (w.hide ? Math.sin(t * 0.7) * 0.08 * w.hide : 0)   // 손이 입에서 떨어지지 않을 만큼만 살핀다
        + eR * Math.sin(t * 1.6) * 0.45;
      // 손 목표 위치 (몸통 로컬)
      const handR = new THREE.Vector3();
      // 교무부장님 대기 자세: 두 손을 앞에 모은다(합장, P-6 4). 랜턴은 오른손에 건 채 앞에 매달린다
      const clasp = chaser ? (1 - w.move) * (1 - w.peek) * (1 - w.sigh) * (1 - w.catch) * (1 - w.pray) * (1 - w.crouch) * (1 - w.run) * (1 - eR) * (1 - eT) * (1 - eL) * (1 - w.open) * (1 - w.offer) : 0;
      // 상태 자세는 합장·숨기·웅크림이 이긴다(엔딩 합장 때 랜턴은 발치)
      // 여는 동안·손 내밀 때는 상태 층(추격 일렁임·내밂)을 끈다: 은신처 안에서 보는 빛이 흔들리지 않게(ART 3-5)
      const ga = (1 - w.pray) * (1 - w.hide) * (1 - w.crouch) * (1 - w.open) * (1 - w.offer);
      const aR = eR * ga, aT = eT * ga, aL = eL * ga;
      const sy = r.shoulderY - w.sigh * 0.04 - aL * 0.035, sx = r.shoulderX, L = r.armLen + 0.05;
      const hasLantern = !!lantern && carry === 'lantern', hasFolder = !!folder && carry === 'folder';
      for (const [arm, side] of [[r.armL, -1], [r.armR, 1]] as const) {
        const from = new THREE.Vector3(side * sx, sy, 0);
        const swing = -side * sw * amp * 0.8;
        const hang = new THREE.Vector3(side * (sx + 0.05), sy - L * Math.cos(swing), L * Math.sin(swing) * 0.9);
        if (hasLantern && side === 1) hang.set(sx + 0.05, sy - 0.2, 0.35 + sw * 0.03 * w.move);   // 순찰: 랜턴을 허리 높이 몸 앞에 들고 걷는다(P-23)
        if (hasLantern && side === -1) hang.set(-sx - 0.01, sy - L * 0.8, 0.12);                        // 빈손은 몸 앞쪽으로 가볍게
        // 서류철: 왼팔로 아래를 받쳐 가슴에 안고(걸어도 흔들리지 않음), 오른손은 대기 때 표지 위에 얹는다
        if (hasFolder && side === -1) hang.set(0.07, sy - 0.33, 0.25);
        const fold = hasFolder
          ? (side === -1 ? new THREE.Vector3(0.07, sy - 0.33, 0.25) : new THREE.Vector3(0.02, sy - 0.2 + Math.sin(t * 1.1) * 0.004, 0.27))
          : new THREE.Vector3(side * 0.035, sy - 0.2 + Math.sin(t * 1.1) * 0.004, 0.21);
        const pump = new THREE.Vector3(side * (sx * 0.8), sy - L * 0.55, 0.15 + side * sw * 0.2 * w.run);
        const pray = new THREE.Vector3(side * 0.03, sy - 0.16, 0.25 + Math.sin(t * 1.7) * 0.01);
        const crouchHug = new THREE.Vector3(side * 0.12, sy - 0.3, 0.22);
        // 숨기: 왼손으로 입을 막는다(STORY 3절의 긴장), 오른손은 무릎
        //   오른손은 왼손 위에 겹쳐 입을 같이 누른다(두 손). 팔이 짧은 2.5등신이라 숨을 때만 팔을 조금 늘린다(아래 stretch)
        const mouth = side === -1 ? new THREE.Vector3(-0.015, sy + 0.25, 0.31) : new THREE.Vector3(0.03, sy + 0.2, 0.3);
        // 들여다보기: 랜턴을 얼굴 높이 앞으로 들어 올린다
        const lift = side === 1 && hasLantern ? new THREE.Vector3(sx + 0.02, sy - 0.06, 0.34) : hang.clone();   // r2: 수평으로 뻗으면 뻣뻣해 보였다 → 조금 낮고 몸 가까이
        // 잡기: 빈손(왼손)을 앞사람 어깨 높이로 얹는다
        const reach = side === -1 ? new THREE.Vector3(-0.1, sy - 0.08, 0.42) : hang.clone();
        // 열기: 랜턴(오른손)을 은신처 쪽으로 내민다 — 문 있는 곳은 가슴 앞, 낮은 곳은 무릎 높이 앞. 빈손은 몸 옆에 가볍게
        //  랜턴은 얼굴 옆으로 비껴 든다: 은신처 안(위)에서 보면 큰 머리에 가리지 않고 얼굴 옆에서 빛이 든다(옆에서 비추는 따뜻한 키 라이트)
        const opening = side === 1 && hasLantern ? new THREE.Vector3(sx + 0.24, sy - 0.02 - 0.06 * lowK, 0.3 + 0.1 * lowK) : new THREE.Vector3(-sx - 0.02, sy - L * 0.78, 0.1);
        // 내밀기: 랜턴은 허리 높이(순찰 자세), 빈손(왼손)은 손바닥이 위로 가슴 아래 앞으로
        //  안에 숨은 학생 쪽(위)으로 — 문 있는 곳은 어깨 높이 앞, 낮은 곳은 무릎 앞. 팔이 짧은 2.5등신이라 팔을 조금 늘린다(아래 stretch)
        const offer = side === -1 ? new THREE.Vector3(-sx - 0.14, sy + 0.36 - 0.36 * lowK, 0.24 + 0.12 * lowK) : hang.clone();   // 위로(숨은 학생 쪽), 머리에 가리지 않게 얼굴 옆으로
        // 머그: 두 손으로 감싸 가슴 앞에(대기석의 코코아). 빈손으로 앉으면 무릎 위에
        const hasMug = studentCarry === 'mug';
        const cup = hasMug ? new THREE.Vector3(side * 0.085, mugY - 0.025 + Math.sin(t * 0.9) * 0.004, mugZ - 0.03) : new THREE.Vector3(side * 0.1, sy - 0.3, 0.24);
        const p = hang.clone().lerp(fold, ease(clasp))
          .lerp(pump, ease(w.run)).lerp(pray, ease(w.pray * (1 - w.run))).lerp(crouchHug, ease(w.crouch))
          .lerp(mouth, ease(w.hide)).lerp(lift, ease(w.peek)).lerp(reach, ease(w.catch)).lerp(opening, opK).lerp(offer, ofK)
          .lerp(cup, Math.max(sitK, hasMug ? 1 - w.move : 0));
        // 물티슈(setWipe): 오른손이 입가로 올라와 좌우로 문지른다. 물티슈는 손끝 바로 앞
        if (side === 1 && wipeW > 0.001) {
          p.lerp(WIPE.set(0.03 + Math.sin(t * 9) * 0.03, sy + 0.2, 0.3), ease(wipeW));
          if (tissue) { tissue.visible = wipeW > 0.3; tissue.position.set(p.x - 0.01, p.y + 0.015, p.z + 0.035); }
        }
        if (hasLantern && side === 1) {
          // 의심: 머리 위로 들어 비춘다. 팔이 짧은 2.5등신이라 팔을 늘리고, 랜턴은 손 위에 받쳐 든다(아래 오프셋)
          p.lerp(RAISE.set(sx + 0.2, sy + 0.56, 0.08), aR);   // 옆으로 비껴 올려야 팔이 머리에 가리지 않는다
          // 추격: 앞으로 내민다 / 놓침: 아래로 늘어뜨린다
          p.lerp(THRUST.set(sx * 0.3, sy + 0.14, 0.37), aT).lerp(LOWER.set(sx + 0.04, sy - L, 0.05), aL);
        }
        if (w.sigh > 0.01) p.y -= 0.03 * w.sigh;
        aimArm(arm, from, p);
        arm.scale.y = 1 + Math.max(0, Math.min(0.5, p.distanceTo(from) / L - 1)) * Math.max(ease(w.hide), side === 1 && hasLantern ? aR : 0, side === -1 ? ofK : opK, side === 1 ? ease(wipeW) : 0);
        if (hasLantern && side === 1) handR.copy(p);
      }
      if (r.bag) {
        bagSwing += ((-sw * 0.18 * w.move * (0.4 + w.run)) - bagSwing) * Math.min(1, dt * 7);
        r.bag.rotation.x = -0.05 + Math.abs(bagSwing) * 0.6 + w.run * 0.08;
        r.bag.rotation.z = bagSwing;
      }
      if (lantern && floorGlow && hasLantern) {
        // 랜턴은 오른손 아래에 매달려 흔들린다. 합장할 때는 발치 바닥에 내려놓는다
        root.updateMatrixWorld(true);
        const hand = root.worldToLocal(r.torso.localToWorld(handR.clone()));
        const onFloor = new THREE.Vector3(0.3, 0.1, 0.25);
        const peekOnly = w.peek * (1 - aR);
        // 매달림(손잡이 = 손) → 머리 위에서는 손 위에 받쳐 든다
        lantern.position.copy(hand.add(new THREE.Vector3(0.03 * clasp, -0.19 + 0.1 * peekOnly + 0.23 * aR + 0.08 * aT, 0.02 + 0.04 * clasp))).lerp(onFloor, ease(w.pray));
        // 흔들림: 순찰은 걸음에 맞춘 일정한 진자, 머리 위에서는 거의 멈춤, 추격은 빠르고 불규칙하게 일렁임
        lanSwing += ((-sw * 0.25 * w.move * (1 - 0.7 * aR) - w.lean * 0.35 * (1 - aT)) - lanSwing) * Math.min(1, dt * 5);
        lantern.rotation.x = (lanSwing + flick * 0.22 * ga) * (1 - w.pray);
        lantern.rotation.z = flick * 0.16 * ga * (1 - w.pray);
        floorGlow.position.x = lantern.position.x; floorGlow.position.z = lantern.position.z;
        // 바닥 번짐: 높이 들면 넓고 옅게, 내리면 좁고 진하게, 추격은 같이 일렁인다
        const gs = 1 + 0.35 * aR - 0.2 * aL;
        floorGlow.scale.set(gs, 1, gs);
        if (glowDecal) glowDecal.uniforms.uK!.value = (1 - 0.5 * aR + 0.25 * aL) * (1 + 0.35 * flick * ga);
        if (warmLight) {
          // 들어 올리면 빛 중심을 랜턴 몸통으로 내려 얼굴이 하얗게 타지 않게. 합장 때 랜턴이 손 바로 아래라 손이 하얗게 타지 않게
          // 여는 연기: 빛 중심을 얼굴 앞 높이로 올린다 — 아래에서 올려 비추는 '공포 조명'이 되지 않게, 은신처 안에서 표정이 읽히게(ART 3-5)
          const faceLit = Math.max(opK, ofK);
          warmLight.position.y = 0.2 - 0.16 * peekOnly - 0.1 * clasp - 0.15 * aR + faceLit * (0.3 + 0.15 * ofK);
          warmLight.position.z = 0.12 + 0.1 * aT + 0.12 * faceLit;
          warmLight.intensity = lightBase * (1 + 0.15 * aT) * (1 + 0.22 * flick * ga);   // 추격: 다가오는 빛이 조금 더 세다(색은 그대로)
        }
        // 여는 동안 랜턴 몸통은 눈앞이라 덜 빛나게(호박색이 하얗게 날아가지 않게)
        if (coreMat) coreMat.color.set(PAL.warm).multiplyScalar(2.2 * (1 + 0.1 * warmth) * (1 + 0.25 * flick * ga) * (1 - 0.45 * Math.max(opK, ofK)));
      }
    },
  };
  ch.setState('idle');
  if (o.style || o.gym) ch.setStyle(o.style ?? 0);
  return ch;
}
