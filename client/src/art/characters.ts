// 캐릭터 2종: 학생, 교무부장님. 2.5등신, 둥근 형태, 약한 외곽선, 뼈대 없이 부위별 변환 + 이징 (ART 5절, SPACES 캐릭터 절).
// 연기는 ART 3-5절·STORY 3·5절: 교무부장님은 머리 위 아이콘 없이 빛과 소리로만 존재를 알린다.
import * as THREE from 'three';
import { PAL, TEAM_COLORS } from './palette';
import { rbox, cyl, sphere, capsule, paint, at } from './geo';
import { mergeColored, type Part } from './props';
import { HEAD_R, SKIN, faceMaterial, faceUv } from './studentFace';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { characterMaterial, contactShadowMaterial } from './materials';
import { hairShell, hairTail } from './hair';
import { chaserHair, strandTexture } from './chaserHair';
import { STYLE_BIT } from '@sehwa/shared/protocol';
import type { Look } from '@sehwa/shared/look';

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
 *  gym = 처음부터 체육복 윗도리 차림(압수 뒤, setGym과 같음). 머리 모양·색·소품·후드 색 = shared/look.ts(T5-118) */
export interface CharOpts extends Partial<Look> { /** 조 번호(1부터) */ team?: number; gym?: boolean; bag?: boolean; style?: number }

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
  /** 화면에서 떼고 이 캐릭터만의 형상·재질을 버린다(모습을 바꿔 새로 만들 때, T5-118). 나눠 쓰는 것(머리 형상·외곽선·얼굴 그림)은 남는다 */
  dispose(): void;
  /** art 내부용(index.ts tierChar): 저품질이면 앉은 사람의 외곽선을 끈다(대기석 8명이 저품질 드로콜 150 안) */
  setLowTier(low: boolean): void;
  /** 귀걸이 구슬이 지금 있는 자리(세계 좌표, T5-114 반짝임이 뜨는 곳). side 0 = 본인 오른쪽, 1 = 왼쪽 */
  earring(side: 0 | 1, out: THREE.Vector3): THREE.Vector3;
}

const OUTLINE_W = 0.011;

let outlineMat: THREE.MeshBasicMaterial | null = null, hairOutlineMat: THREE.MeshBasicMaterial | null = null;
/** 뒤집힌 껍질 외곽선. 멀수록 얇아지다 7~12m에서 사라진다(원거리 점선·깜박임 방지) */
function getOutlineMat(hair = false): THREE.MeshBasicMaterial {
  const had = hair ? hairOutlineMat : outlineMat; if (had) return had;
  const W = hair ? 0.0045 : OUTLINE_W, m = new THREE.MeshBasicMaterial({ color: hair ? 0x120b09 : 0x0a0f1c, side: THREE.BackSide, fog: true });   // 교무부장님 머리: 겹가닥 사이 선이 남색으로 굵게 뜨지 않게 가늘고 갈색으로
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying float vOlFade;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float olD = -(modelViewMatrix * vec4(transformed, 1.0)).z;
      vOlFade = 1.0 - smoothstep(7.0, 12.0, olD);
      transformed += normalize(normal) * ${W.toFixed(4)} * (0.55 + 0.45 * clamp(olD / 4.0, 0.0, 1.0)) * vOlFade;`);
    sh.fragmentShader = 'varying float vOlFade;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n  if (vOlFade < 0.03) discard;');
  };
  m.customProgramCacheKey = () => (hair ? 'outline-hair' : 'outline-v2');
  if (hair) hairOutlineMat = m; else outlineMat = m;
  return m;
}

function partMesh(parts: Part[], mat: THREE.Material, outline = true): THREE.Mesh { return geoMesh(mergeColored(parts), mat, outline); }
function geoMesh(g: THREE.BufferGeometry, mat: THREE.Material, outline = true, hair = false): THREE.Mesh {
  const mesh = new THREE.Mesh(g, mat);
  mesh.castShadow = true; mesh.receiveShadow = true;
  if (outline) {
    const ol = new THREE.Mesh(g, getOutlineMat(hair));
    ol.raycast = () => {};
    ol.castShadow = false;
    mesh.add(ol);
  }
  return mesh;
}
const C = (g: THREE.BufferGeometry, color: number, bottom?: number): Part => {
  if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));   // 직접 만든 띠도 다른 부품과 합쳐지게
  return { key: 'c', g: paint(g, color, bottom) };
};
const dark = (c: number, k = 0.75) => new THREE.Color(c).multiplyScalar(k).getHex();

interface Rig {
  hips: THREE.Group; torso: THREE.Group; head: THREE.Group;
  legL: THREE.Group; legR: THREE.Group; armL: THREE.Group; armR: THREE.Group;
  bag: THREE.Group | null;
  shoulderX: number; shoulderY: number; armLen: number; hipY: number;
}

/** 팔: 어깨에서 -y 방향으로 매달린 형상. 손 위치를 목표로 회전시킨다. */
function armParts(sleeve: number, skin: number, len: number, sleeveLen: number, r: number, cuff?: number, handR = r): Part[] {
  // 소매 = 끝이 평평한 원뿔대, 그 아래 커프스 고리, 그 아래 손(엄지 하나). 겹치는 면이 없어야 손목이 톱니로 깨지지 않는다(T5-80)
  const bot = -sleeveLen + 0.03 - r * 0.2, parts: Part[] = [
    C(at(sphere(r * 1.1, 12, 8), 0, -r * 0.2, 0), sleeve),
    C(at(cyl(r * 0.98, r * 1.03, -bot - r * 0.2, 12), 0, (bot - r * 0.2) / 2, 0), sleeve, dark(sleeve, 0.85)),
  ];
  let y = bot;
  if (cuff !== undefined) { parts.push(C(at(cyl(r * 0.92, r * 0.94, 0.03, 12), 0, y - 0.013, 0), cuff)); y -= 0.028; }
  if (len > sleeveLen + 0.02) parts.push(C(at(capsule(r * 0.82, len - sleeveLen - r, 3, 8), 0, -sleeveLen - (len - sleeveLen) / 2, 0), skin));
  const palm = sphere(handR * 0.98, 12, 9); palm.scale(0.74, 1.12, 0.92);
  parts.push(C(at(palm, 0, y - handR * 0.72, 0), skin), C(at(capsule(handR * 0.24, handR * 0.42, 2, 6), 0, y - handR * 0.62, handR * 0.78, 0, -0.45), skin));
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
/** 귀걸이 고리가 걸리는 자리 [x, y, z](머리 그룹 기준 m, 머리 모양 0~2): 묶은 머리는 드러난 귓불, 단발·긴 머리는 옆머리 바깥.
 *  전에는 볼 옆이라 옆머리에 덮였다. 긴 머리는 하나도 안 보였다(T5-114, 12/25 선생님: "귀걸이 반짝거림이 잘 안보이는듯") */
const LOBE: readonly (readonly [number, number, number])[] = [[0.316, 0.165, 0.075], [0.29, 0.176, 0.004], [0.302, 0.165, 0.085]];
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

// 교무부장님 얼굴(T5-87, 12/23 선생님: "기존 일러스트대로, 얼굴도" → 사실적 비율로 옮긴 첫 판은 "너무 괴물같이"). 일러스트에서는 알아볼 특징(갈색 쓸어 넘긴 머리·검은 테 안경·진주 귀걸이·
//  옅은 눈썹·장밋빛 입술·다정한 미소)만 가져오고, 비율은 귀여운 캐릭터로: 둥근 얼굴, 아래쪽에 놓인 큰 눈, 아주 작은 코와 입. 오려 붙이지 않는다(P-16)
/** 얼굴형: 가로 비율 · 턱 쪽 길이 · 앞면의 편평함(2 = 공) */
const CHASER_KX = 0.87, FLOW = 1.05, FFLAT = 2.25;
/** 높이에 따른 가로 폭(t = 머리 중심에서 아래로, 반지름 단위): 볼이 통통하고 턱은 둥글게만 좁아진다 */
const cheek = (t: number) => 1 + 0.045 * Math.exp(-(((t - 0.38) / 0.3) ** 2)) - 0.13 * Math.max(0, t) ** 3;
/** 얼굴 부품의 자: 가로는 코 가운데가 0, 세로는 눈높이가 0(아래로 +), 단위 mm */
const FEY = 0.212;
const ux = (u: number) => u / 1000, uy = (v: number) => FEY - v / 1000;
// 얼굴 그림 영역(머리 그룹 기준 m) → 캔버스
const FX0 = -0.24, FY0 = 0, FSW = 0.48, FSH = 0.42, FPM = 1700;

type Pt = readonly [number, number];
/** 얼굴을 그린다(단위 mm, 오른쪽 절반을 그리고 뒤집는다). 부드러운 그늘은 작은 캔버스에 그려 키운 번짐이다(Safari 는 ctx.filter 가 없다) */
function drawFace(f: FaceFrame): HTMLCanvasElement {
  const W = Math.round(FSW * FPM), H = Math.round(FSH * FPM), K = FPM / 1000;
  const mk = (div: number) => { const c = document.createElement('canvas'); c.width = Math.ceil(W / div); c.height = Math.ceil(H / div); const g = c.getContext('2d')!; g.setTransform(K / div, 0, 0, K / div, (-FX0 * FPM) / div, ((FY0 + FSH - FEY) * FPM) / div); g.lineCap = 'round'; g.lineJoin = 'round'; return { c, g }; };
  const main = mk(1), g = main.g;
  const soft = (div: number, fn: (q: CanvasRenderingContext2D) => void) => { const s = mk(div); fn(s.g); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(s.c, 0, 0, s.c.width * div, s.c.height * div); g.restore(); };
  const both = (q: CanvasRenderingContext2D, fn: (q: CanvasRenderingContext2D, side: 1 | -1) => void) => { fn(q, 1); q.save(); q.scale(-1, 1); fn(q, -1); q.restore(); };
  /** 점을 지나는 매끈한 선 */
  const curve = (q: CanvasRenderingContext2D, P: readonly Pt[], start = true) => { if (start) q.moveTo(P[0]![0], P[0]![1]); else q.lineTo(P[0]![0], P[0]![1]); for (let i = 0; i < P.length - 1; i++) { const p0 = P[Math.max(0, i - 1)]!, p1 = P[i]!, p2 = P[i + 1]!, p3 = P[Math.min(P.length - 1, i + 2)]!; q.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]); } };
  const shape = (q: CanvasRenderingContext2D, top: readonly Pt[], bot: readonly Pt[], col: string | CanvasGradient) => { q.fillStyle = col; q.beginPath(); curve(q, top); curve(q, bot, false); q.closePath(); q.fill(); };
  const line = (q: CanvasRenderingContext2D, P: readonly Pt[], w: number, col: string) => { q.strokeStyle = col; q.lineWidth = w; q.beginPath(); curve(q, P); q.stroke(); };
  const oval = (q: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, col: string | CanvasGradient) => { q.fillStyle = col; q.beginPath(); q.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); q.fill(); };
  const wow = f === 'surprised', grin = f === 'eyesmile', shut = f === 'blink' || grin;
  const EX = 103, INK = '#2b1a15';

  // 볼의 온기와 코 밑의 옅은 그늘
  soft(12, (q) => { both(q, (s) => oval(s, 156, 84, 29, 18, grin ? 'rgba(248,122,112,0.5)' : 'rgba(248,130,118,0.36)')); oval(q, 0, 78, 15, 5, 'rgba(214,132,104,0.3)'); });

  // 눈썹: 옅은 갈색의 짧고 둥근 호(가운데가 살짝 올라가 순해 보인다)
  const lift = wow ? -13 : grin ? -4 : 0;
  both(g, (s) => shape(s, [[62, -87 + lift], [76, -97 + lift], [100, -102.5 + lift], [124, -99 + lift], [147, -86 + lift]], [[147, -83.5 + lift], [124, -90 + lift], [100, -91.5 + lift], [79, -86.5 + lift], [65, -79 + lift]], 'rgba(126,99,84,0.92)'));

  // 눈: 세로로 큰 둥근 눈동자, 부드러운 윗속눈썹
  both(g, (s, side) => {
    s.save(); s.translate(EX, 0); s.scale(1.13, 1.13); s.translate(-EX, 0);
    if (grin) { shape(s, [[EX - 34, 10], [EX - 20, -12], [EX, -20], [EX + 20, -12], [EX + 34, 10]], [[EX + 34, 13], [EX + 18, -3], [EX, -10], [EX - 18, -3], [EX - 34, 13]], INK); line(s, [[EX + 33, 9], [EX + 43, 6]], 4, INK); line(s, [[EX + 29, 0], [EX + 38, -6]], 3.4, INK); s.restore(); return; }
    if (shut) { shape(s, [[EX - 33, 4], [EX - 16, 13], [EX, 16], [EX + 16, 13], [EX + 33, 3]], [[EX + 34, 7], [EX + 17, 20], [EX, 23], [EX - 17, 20], [EX - 33, 7]], INK); s.restore(); return; }
    const o = wow ? 4 : 0;
    const top: Pt[] = [[EX - 34, 8], [EX - 28, -13 - o], [EX - 12, -27.5 - o], [EX + 6, -29 - o], [EX + 25, -16 - o], [EX + 36, 7]], bot: Pt[] = [[EX + 34, 12], [EX + 22, 23.5 + o], [EX, 28 + o], [EX - 22, 24.5 + o], [EX - 33, 12]];
    const eye = () => { s.beginPath(); curve(s, top); curve(s, bot, false); s.closePath(); };
    s.fillStyle = '#fffaf5'; eye(); s.fill();
    s.save(); eye(); s.clip();
    const ix = EX - 1, iy = -1, rx = wow ? 23 : 27, ry = wow ? 26 : 30.5;
    oval(s, ix, iy, rx, ry, '#33201a');
    const ig = s.createLinearGradient(0, iy - ry, 0, iy + ry); ig.addColorStop(0, 'rgba(24,13,10,0.9)'); ig.addColorStop(0.5, 'rgba(66,40,29,0.75)'); ig.addColorStop(1, 'rgba(150,98,66,0.95)'); oval(s, ix, iy, rx - 2.4, ry - 2.4, ig);
    oval(s, ix, iy + 1, 13.5, 16, '#170d0a');
    const lg = s.createLinearGradient(0, -31 - o, 0, -8 - o); lg.addColorStop(0, 'rgba(40,20,14,0.5)'); lg.addColorStop(1, 'rgba(40,20,14,0)'); s.fillStyle = lg; s.fillRect(EX - 40, -40 - o, 80, 30);
    s.restore();
    oval(s, ix - 9 * side, iy - 9.5, 7.6, 8.8, '#ffffff'); oval(s, ix + 10 * side, iy + 12, 4, 4.4, 'rgba(255,255,255,0.8)');
    shape(s, [[EX - 37, 10], [EX - 31, -14 - o], [EX - 14, -32.5 - o], [EX + 7, -35.5 - o], [EX + 28, -22 - o], [EX + 41, 6]], [[EX + 38, 11], [EX + 25, -11.5 - o], [EX + 6, -26 - o], [EX - 12, -24.5 - o], [EX - 27, -11 - o], [EX - 34, 10]], INK);
    line(s, [[EX - 26, -31 - o], [EX - 4, -42 - o], [EX + 20, -38.5 - o]], 2, 'rgba(150,96,74,0.5)');      // 쌍꺼풀
    line(s, [[EX - 21, 27 + o], [EX, 31 + o], [EX + 22, 26 + o]], 1.8, 'rgba(150,92,72,0.45)'); s.restore();
  });

  // 코: 작은 그늘 한 점과 콧등의 빛
  line(g, [[-8.5, 72], [0, 76.5], [8.5, 72]], 3.4, 'rgba(186,104,78,0.62)'); soft(6, (q) => oval(q, 0, 60, 7, 5, 'rgba(255,244,230,0.6)'));

  // 입: 작고 도톰한 장밋빛 입술에 살짝 올라간 입꼬리
  if (wow) { oval(g, 0, 122, 16, 17, '#d98380'); oval(g, 0, 123, 10, 11, '#7a2f34'); return main.c; }
  const w = grin ? 1.36 : 1.14, y = 115;
  shape(g, [[-30 * w, y], [-14 * w, y + 6], [0, y + 8], [14 * w, y + 6], [30 * w, y]], [[30 * w, y + 1], [17 * w, y + 16], [0, y + 21], [-17 * w, y + 16], [-30 * w, y + 1]], '#e59a96');
  shape(g, [[-31 * w, y], [-17 * w, y - 4], [-6 * w, y - 5.5], [0, y - 2.5], [6 * w, y - 5.5], [17 * w, y - 4], [31 * w, y]], [[31 * w, y + 1], [14 * w, y + 7], [0, y + 9], [-14 * w, y + 7], [-31 * w, y + 1]], '#d57d7c');
  line(g, [[-41 * w, y - 9], [-32 * w, y - 1], [-15 * w, y + 6], [0, y + 8], [15 * w, y + 6], [32 * w, y - 1], [41 * w, y - 9]], 2.9, '#a2504e');
  soft(4, (q) => oval(q, -4, y + 14, 9, 2.4, 'rgba(255,236,230,0.75)'));
  return main.c;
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
      if (z < 0.05 || Math.abs(x) > FSW / 2 || y < FY0 || y > FY0 + FSH) ok = false;
    }
    if (!ok) continue;
    for (let k = 0; k < 3; k++) {
      const x = sp.getX(t + k), y = sp.getY(t + k), z = sp.getZ(t + k);
      const k2 = 1.004;
      pos.push(x * k2, cy + (y - cy) * k2, z * k2);
      uv.push((x - FX0) / FSW, (y - FY0) / FSH);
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
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(1), 3));
  // 피부와 같은 재질(시간대 색 맞춤·조도 상한까지) 위에 그림만 얹는다: 다른 재질이면 낮에 눈썹·눈매가 피부보다 바래 보였다(T5-80)
  const m = characterMaterial(PAL.warm, 0, 2.6, 0.5, CHASER_TOD.face);
  m.map = frames.get('smile')!; m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2;
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;     // 피부처럼 건물 그늘을 받는다: 안 받으면 실내에서도 달빛이 닿아 눈썹·눈매 한쪽이 보랏빛으로 떴다(T5-86)
  mesh.renderOrder = 2;
  head.add(mesh);
  return { set(f) { const t = frames.get(f)!; if (m.map !== t) { m.map = t; } } };
}

const hairCache = new Map<string, THREE.BufferGeometry>();
/** 머리 색 넷 [바탕, 그늘, 윤기](shared/look.ts tone): 검정 · 짙은 갈색 · 밝은 갈색 · 자두색. 밤의 푸른 빛에서도 서로 갈린다 */
export const HAIR_TONES = [[0x3f3a4a, 0x1d1a26, 0x8a86a6], [0x5e473c, 0x33251f, 0xa58270], [0x8d6549, 0x54382a, 0xd3a681], [0x6d3d4d, 0x3c1f2a, 0xbb7f93]] as const;
/** 코: 작고 둥근 코끝(머리 그룹 기준 m, 앞으로 솟는 높이) */
const noseAt = (x: number, y: number): number => 0.011 * Math.exp(-((x / 0.017) ** 2) - ((y - uy(65)) / 0.015) ** 2);
function buildRig(kind: CharKind, o: CharOpts, mat: THREE.Material, faceMat: THREE.Material, hairMat: THREE.Material = mat): Rig & { root: THREE.Group; face: ChaserFace | null; style: StyleRig | null; ears: THREE.Vector3[] } {
  const chaser = kind === 'chaser';
  const s = chaser ? 1 : 0.93;
  const root = new THREE.Group();
  const hips = new THREE.Group(); root.add(hips);
  // T5-80: 머리를 조금 작게, 다리를 조금 길게(2.5 → 약 2.8등신). 원점·키는 거의 그대로라 충돌·카메라는 바뀌지 않는다
  const LEG = chaser ? 1.13 : 1.1, HEAD = chaser ? 0.92 : 0.91;
  const hipY = 0.42 * s * LEG;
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
    const lm = partMesh(parts, mat); lm.scale.y = LEG; leg.add(lm);
    hips.add(leg); legs.push(leg);
  }

  // ---- 몸통 ----
  const torso = new THREE.Group(); hips.add(torso);
  const tp: Part[] = [];
  let bag: THREE.Group | null = null;
  /** 학생: 블레이저를 벗어도 남는 것(셔츠 깃·리본·치마·목) + 후드·체육복 앞트임 안의 흰 셔츠 몸판 */
  let uniform: { common: Part[]; shirt: Part[] } | null = null;
  let front: Part[] | null = null;
  if (chaser) {
    const JK = 0x50535f, JK_D = 0x3a3c46;        // 원화의 진회색 재킷(T5-80: 남색 기운을 덜었다)
    // 몸에 부드럽게 맞는 테일러드 재킷(참고 그림 12/12): 허리가 살짝 들어가고 가슴·엉덩이 쪽이 둥근 회전체
    const prof: [number, number][] = [[0, -0.035], [0.236, -0.035], [0.24, 0.0], [0.222, 0.08], [0.192, 0.19], [0.2, 0.27], [0.212, 0.35], [0.198, 0.43], [0.16, 0.5], [0, 0.5]];
    const body = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 18); body.scale(1, 1, 0.82);
    tp.push(C(body, JK, JK_D));
    // 어깨 덮개: 몸통과 팔 사이 각진 단차를 둥글게 잇는다
    const yoke = sphere(0.2, 16, 8); yoke.scale(1.12, 0.42, 0.82);
    tp.push(C(at(yoke, 0, 0.47, 0), JK));
    // 앞판(T5-80, 원화): 재킷 겉면(회전체 ∪ 어깨 덮개)에 감기는 띠로 만든다 — 깊은 V 안에 목·가슴 살색과 둥근 목선의 흰 이너, 노치가 있는 넓은 라펠 한 쌍과 짙은 이음선
    const vp: Part[] = [];   // 앞판은 외곽선 없는 메시로(열린 띠에 뒤집힌 껍질을 붙이면 검은 톱니가 생긴다)
    const surfC = (x: number, y: number): number => {
      let R = 0.16; for (let k = 1; k + 1 < prof.length; k++) { const [r0, y0] = prof[k]!, [r1, y1] = prof[k + 1]!; if (y >= y0 && y <= y1 && y1 > y0) R = r0 + (r1 - r0) * ((y - y0) / (y1 - y0)); }
      const a = 0.82 * Math.sqrt(Math.max(0, R * R - x * x)), yy = (y - 0.47) / 0.084, xx = x / 0.224, b = yy * yy + xx * xx < 1 ? 0.164 * Math.sqrt(1 - yy * yy - xx * xx) : 0;
      return Math.max(a, b);
    };
    /** 두 선(안·바깥, 같은 점 수) 사이를 채워 겉면에서 lift 만큼 띄운 띠 */
    const band = (inner: [number, number][], outer: [number, number][], lift: number, color: number, bottom?: number, out = 0): Part => {
      const n = inner.length, m = 4, pos: number[] = [], idx: number[] = [];
      for (let i = 0; i < n; i++) for (let j = 0; j <= m; j++) { const t = j / m, x = inner[i]![0] + (outer[i]![0] - inner[i]![0]) * t, y = inner[i]![1] + (outer[i]![1] - inner[i]![1]) * t; pos.push(x, y, surfC(x, y) + lift + out * t); }
      for (let i = 0; i + 1 < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      if ((g.getAttribute('normal') as THREE.BufferAttribute).getZ(Math.floor(n / 2) * (m + 1) + 2) < 0) { for (let i = 0; i < idx.length; i += 3) { const q = idx[i + 1]!; idx[i + 1] = idx[i + 2]!; idx[i + 2] = q; } g.setIndex(idx); g.computeVertexNormals(); }
      return C(g, color, bottom);
    };
    const seam = (pts: [number, number][], lift: number, r = 0.0026): Part => C(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, surfC(x, y) + lift))), pts.length * 4, r, 4, false), 0x22242b);
    const V0 = 0.205, V1 = 0.515, hw = (y: number) => 0.078 * Math.max(0, (y - V0) / (V1 - V0)) ** 0.8, ys = (a: number, b: number, n: number) => Array.from({ length: n }, (_, k) => a + ((b - a) * k) / (n - 1));
    const sideOf = (sx: number, list: number[], grow = 1): [number, number][] => list.map((y) => [sx * hw(y) * grow, y]);
    vp.push(band(sideOf(-1, ys(V0, V1, 9), 1.06), sideOf(1, ys(V0, V1, 9), 1.06), 0.003, 0xf6d6c0));                                               // V 안쪽 살
    { const L = ys(V0, 0.385, 6); vp.push(band(sideOf(-1, L, 1.05), sideOf(1, L, 1.05), 0.0055, 0xf2eee4, 0xd6d1c4)); }                    // 흰 이너
    vp.push(C(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([-1, -0.5, 0, 0.5, 1].map((t) => { const x = t * hw(0.392) * 1.02, y = 0.392 - 0.012 * (1 - t * t); return new THREE.Vector3(x, y, surfC(x, y) + 0.007); })), 12, 0.0048, 5, false), 0xf7f3ea));   // 둥근 목선
    for (const sx of [-1, 1]) {
      const lap: [number, number][] = [[0.014, 0.2], [0.06, 0.262], [0.103, 0.325], [0.136, 0.385], [0.1, 0.405]].map(([x, y]) => [sx * x!, y!]), li: [number, number][] = [0.198, 0.25, 0.305, 0.36, 0.41].map((y) => [sx * hw(y), y]);
      const col: [number, number][] = [[0.118, 0.418], [0.134, 0.452], [0.128, 0.492], [0.112, 0.52]].map(([x, y]) => [sx * x!, y!]), ci: [number, number][] = [0.412, 0.45, 0.488, 0.522].map((y) => [sx * hw(Math.min(V1, y)), y]);
      vp.push(band(ci, col, 0.0105, 0x565965, JK, 0.004), band(li, lap, 0.0125, 0x5b5e6b, 0x4a4d58, 0.005));
      vp.push(seam([...lap], 0.0175), seam([[sx * hw(0.41), 0.41], [sx * 0.1, 0.405]], 0.0145), seam([...col], 0.0145), seam([lap[4]!, col[0]!], 0.0155));
    }
    vp.push(seam([[0.012, 0.2], [0.02, 0.12], [0.018, 0.02], [0.03, -0.03]], 0.002));                                                              // 앞섶 여밈선
    // 가는 금 목걸이 + 왼쪽 라펠 위 작은 브로치(금 테 + 진주)
    vp.push(C(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.062, 0.5], [-0.036, 0.455], [0, 0.436], [0.036, 0.455], [0.062, 0.5]].map(([x, y]) => new THREE.Vector3(x, y, surfC(x!, y!) + 0.006))), 16, 0.0022, 4, false), 0xd8b468));
    vp.push(C(at(sphere(0.0075, 8, 6), 0, 0.43, surfC(0, 0.43) + 0.009), 0xf4efe4));
    vp.push(C(at(cyl(0.016, 0.016, 0.007, 14), 0.09, 0.335, surfC(0.09, 0.335) + 0.021, Math.PI / 2 - 0.2), 0xc8a45e), C(at(sphere(0.0095, 8, 6), 0.09, 0.335, surfC(0.09, 0.335) + 0.027), 0xf4efe4));
    for (const y of [0.185, 0.095]) vp.push(C(at(cyl(0.0125, 0.0125, 0.007, 12).rotateX(Math.PI / 2), 0.004, y, surfC(0, y) + 0.004), 0x22242b));   // 단추
    for (const sx of [-1, 1]) tp.push(C(at(rbox(0.1, 0.012, 0.02, 0.004), sx * 0.125, 0.1, 0.188, sx * 0.25), JK_D));   // 주머니 덮개
    front = vp;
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
    tp.push(C(at(cyl(0.066, 0.082, 0.09, 16), 0, 0.505, 0.004), SKIN));                             // 목
  } else {
    // 동복(Q-14, SPACES '학생 캐릭터'): 남색 블레이저(깃·앞섶 아이보리 테두리, 금 단추 2, 왼쪽 가슴 무늬 없는 금 테 원) + 흰 셔츠 깃
    //   + 조 색 넥타이식 리본 + 베이지 맞주름 치마. 블레이저 부품만 따로 모아 후드·체육복이 그 자리를 갈아 끼운다(드로콜 0)
    const team = TEAM_COLORS[((o.team ?? 5) + TEAM_COLORS.length - 1) % TEAM_COLORS.length]!;      // 조 번호는 1부터: 1조 = 빨강. 전에는 한 칸 밀려, 빨간 카드의 1조가 주황 리본을 맸다(T5-118 거울 옆에서 보임)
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
  if (front) torso.add(partMesh(front, mat, false));

  // ---- 머리 ----
  const head = new THREE.Group();
  const neckY = chaser ? 0.5 : 0.5 * s;
  head.position.y = neckY;
  torso.add(head);
  const hr = chaser ? 0.31 : 0.3 * s;
  const cy = hr * 0.92;                                   // 머리 구 중심 높이(머리 그룹 기준)
  // 얼굴 부품은 머리 구 표면에 감아 붙인다(P-6 5): 표면 위 점·법선을 구해 접하게 놓는다. 구에 박아 넣으면 경계가 톱니로 깨진다
  /** 얼굴형(T5-80): 눈 아래로 볼이 살짝 부풀었다가 턱으로 부드럽게 좁아진다. 피부 구와 얼굴 부품이 같은 식을 쓴다 */
  //  교무부장님(T5-87): 볼이 통통한 둥근 얼굴(턱을 뾰족하게 깎지 않는다), 앞면은 공보다 조금 편평하고 작은 코가 살짝 솟는다
  const KX = chaser ? CHASER_KX : 1;
  const shape = (v: THREE.Vector3): THREE.Vector3 => {
    const dy = cy - v.y, t = dy / hr;
    if (chaser) {
      const q = Math.min(1, Math.hypot(v.x, dy) / hr), k = KX * cheek(t);
      v.set(v.x * k, cy - dy * (t > 0 ? FLOW : 1), v.z > 0 ? hr * (1 - q ** FFLAT) ** (1 / FFLAT) : v.z * (1 - 0.1 * Math.max(0, t) ** 2));
      return v.z > 0.05 ? v.setZ(v.z + noseAt(v.x, v.y)) : v;
    }
    if (t <= 0) return v;
    return v.set(v.x * (1 + 0.018 * Math.exp(-(((t - 0.32) / 0.2) ** 2)) - 0.15 * t ** 2.1), cy - dy * (1 + 0.015 * t), v.z * (1 - 0.05 * t ** 2));
  };
  const onHead = (x: number, y: number, lift: number): { p: THREE.Vector3; n: THREE.Vector3 } => {
    if (chaser) {     // 앞면 식을 바로 푼다: 높이 z(x, y) 와 기울기
      const zAt = (px: number, py: number) => { const dy = cy - py, dn = dy > 0 ? dy / FLOW : dy, t = dn / hr, k = KX * cheek(t), q = Math.min(0.9995, Math.hypot(px / k, dn) / hr); return hr * (1 - q ** FFLAT) ** (1 / FFLAT); };
      const e = 0.004, z = zAt(x, y), nn = new THREE.Vector3((zAt(x - e, y) - zAt(x + e, y)) / (2 * e), (zAt(x, y - e) - zAt(x, y + e)) / (2 * e), 1).normalize();
      return { p: new THREE.Vector3(x, y, z).addScaledVector(nn, lift), n: nn };
    }
    const n = new THREE.Vector3(), p = new THREE.Vector3(); let a = x, b = y;
    for (let k = 0; k < 1; k++) {   // 얼굴형을 바꾼 뒤의 자리가 (x, y) 가 되게 거꾸로 찾는다
      n.set(a, b - cy, Math.sqrt(Math.max(1e-4, hr * hr - a * a - (b - cy) ** 2))).normalize(); shape(p.set(0, cy, 0).addScaledVector(n, hr)); a += x - p.x; b += y - p.y;
    }
    n.x /= KX; n.normalize();
    return { p: p.addScaledVector(n, lift), n };
  };
  /** 겉면에 감기는 타원 조각(눈동자·반짝임) */
  const patch = (x: number, y: number, rx: number, ry: number, lift: number, color: number, rot = 0): Part => {
    const g = new THREE.CircleGeometry(1, 20), p = g.getAttribute('position') as THREE.BufferAttribute, c = Math.cos(rot), q = Math.sin(rot);
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) * rx, v = p.getY(i) * ry, w = onHead(x + u * c - v * q, y + u * q + v * c, lift).p; p.setXYZ(i, w.x, w.y, w.z); }
    g.computeVertexNormals(); return C(g, color);
  };
  /** 겉면에 감기는 띠: 위 선과 아래 선 사이(속눈썹·눈썹처럼 끝이 가늘어지는 획). 점은 왼쪽(−x) → 오른쪽 */
  const stroke = (top: [number, number][], bot: [number, number][], lift: number, color: number): Part => {
    const pos: number[] = [], idx: number[] = []; top.forEach(([x, y], i) => { const a = onHead(x, y, lift).p, b = onHead(bot[i]![0], bot[i]![1], lift).p; pos.push(a.x, a.y, a.z, b.x, b.y, b.z); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return C(g, color);
  };
  // 피부 구: 볼터치는 정점색으로 스며들게(경계 없음)
  const skin = chaser ? sphere(hr, 88, 64) : sphere(hr, 36, 26); skin.translate(0, cy, 0);   // 교무부장님은 1.5m 근접 검수: 얼굴 그림이 매끈하게 감기도록 촘촘히
  {
    const sp = skin.getAttribute('position') as THREE.BufferAttribute, v = new THREE.Vector3();
    for (let i = 0; i < sp.count; i++) { shape(v.fromBufferAttribute(sp, i)); sp.setXYZ(i, v.x, v.y, v.z); }
    skin.computeVertexNormals();
  }
  paint(skin, chaser ? 0xffe6d8 : 0xffffff); if (!chaser) faceUv(skin, cy);      // 학생의 살색·볼·눈·입은 얼굴 그림(studentFace.ts)에
  const hp: Part[] = [], skinParts: Part[] = [{ key: 'c', g: skin }];
  const ear = (to: Part[], sx: number, y: number, k: number): void => {   // 귀: 납작한 타원 + 안쪽 그늘
    const e = sphere(0.046 * k, 14, 10); e.scale(0.42, 1.12, 0.78);
    to.push(C(at(e, sx * hr * KX * 0.985, y, -0.004, 0, 0, sx * 0.12), chaser ? 0xfbdcc8 : 0xeec7aa, chaser ? 0xf0bfa6 : 0xdfa88e));
  };
  head.add(partMesh(skinParts, faceMat));
  if (chaser) {     // 귀·진주 드롭 귀걸이(얼굴 재질: 머리 재질은 어두워 귀가 갈색으로 보였다). 앞은 얼굴에 붙고 뒤로 갈수록 벌어진다. 두꺼운 검은 외곽선 대신 가는 갈색 선
    const ep: Part[] = [], EK = 0.8, EY = uy(17), X0 = hr * KX * 1.02 + 0.002;
    const OUT: readonly [number, number][] = [[-0.024, 0.04], [-0.014, 0.07], [0.01, 0.083], [0.036, 0.072], [0.047, 0.043], [0.043, 0.008], [0.031, -0.024], [0.022, -0.05], [0.004, -0.068], [-0.016, -0.062], [-0.026, -0.036], [-0.026, 0.006]];     // [뒤로 z, 위로 y]
    for (const sx of [-1, 1]) {
      const pl = (z: number, y: number, o = 0) => new THREE.Vector3(sx * (X0 + o * EK + (z + 0.023) * 0.5 * EK), EY + y * EK, -0.004 - z * EK);
      const rim = new THREE.CatmullRomCurve3(OUT.map(([z, y]) => pl(z, y)), true), pts = rim.getPoints(48), pos: number[] = [], idx: number[] = [], cen = pl(0.004, 0.004, -0.004);
      pos.push(cen.x, cen.y, cen.z); pts.forEach((v) => pos.push(v.x, v.y, v.z)); for (let i = 1; i < pts.length; i++) idx.push(0, sx > 0 ? i + 1 : i, sx > 0 ? i : i + 1);
      const plate = new THREE.BufferGeometry(); plate.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); plate.setIndex(idx); plate.computeVertexNormals();
      const tube = (P: THREE.Vector3[], r: number, col: number, closed = false, n = 24) => ep.push(C(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P, closed), n, r, 7, closed), col));
      ep.push(C(plate, 0xeec0a4)); tube(OUT.map(([z, y]) => pl(z, y)), 0.0066, 0xffe2d0, true, 48);      // 안쪽 판 + 도톰한 귓바퀴
      tube(OUT.slice(1, 10).map(([z, y]) => { const m = Math.hypot(z - 0.004, y - 0.004), k = 1 + 0.0078 / m; return pl(0.004 + (z - 0.004) * k, 0.004 + (y - 0.004) * k, -0.002); }), 0.0019, 0x8a5a44, false, 36);      // 바깥 선
      tube([pl(-0.004, 0.043, 0.004), pl(0.018, 0.05, 0.005), pl(0.027, 0.03, 0.005), pl(0.018, 0.0, 0.005), pl(0.003, -0.02, 0.004)], 0.0042, 0xdfa588); tube([pl(-0.013, 0.014, 0.003), pl(-0.004, -0.002, 0.004), pl(-0.007, -0.02, 0.003)], 0.005, 0xf6cdb4);      // 귓속 연골 · 귀구슬
      const lob = pl(-0.004, -0.058, 0.011), y1 = lob.y - 0.027;
      ep.push(C(at(sphere(0.008, 14, 10), lob.x, lob.y, lob.z), 0xfffaf2, 0xe6dccf), C(at(sphere(0.0162, 20, 14), lob.x + sx * 0.003, y1, lob.z + 0.002), 0xfffdf8, 0xddd2c4), C(at(sphere(0.0036, 8, 6), lob.x + sx * 0.0015, lob.y - 0.0098, lob.z), 0xc89f5a));
    }
    head.add(partMesh(ep, faceMat, false));
  }
  const chaserFace = chaser ? buildChaserFace(head, skin, cy) : null;
  const hairStyle = o.hair ?? 0, tone = o.tone ?? 0, hairKey = `${hairStyle}|${tone}`, cached = chaser ? undefined : hairCache.get(hairKey);   // 학생 머리는 세 모양 × 네 색이라 형상을 나눠 쓴다(30명 입장 때 한 번만 만든다)
  const mir = (k: [number, number][]): [number, number][] => [...k, ...k.filter(([a]) => a !== 0 && a !== 180).map(([a, e]) => [-a, e] as [number, number]), ...(k.some(([a]) => a === 180) ? [[-180, k.find(([a]) => a === 180)![1]] as [number, number]] : [])];
  const gauss = (x: number, m: number, w: number) => Math.exp(-(((x - m) / w) ** 2)), ramp = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b), azOf = (d: THREE.Vector3) => (Math.atan2(d.x, d.z) * 180) / Math.PI;
  if (chaser) {
    // 원화의 머리(T5-83, chaserHair.ts): 본인 왼쪽(+x) 가르마에서 이마를 비스듬히 지나 오른쪽 관자놀이로 쓸어 넘긴 볼륨 있는 짧은 커트. 결은 그림(strandTexture)
    for (const g of chaserHair(cy, (x, y, z) => { const dn = y < 0 ? y / FLOW : y, q = Math.hypot(x / (KX * cheek(-y / hr)), dn) / hr; return z > 0 ? q ** FFLAT + (z / hr) ** FFLAT - 1 : q * q + (z / hr) ** 2 - 1; })) hp.push({ key: 'c', g });
  } else if (!cached) {
    // 학생 머리 셋(T5-80): 단발 + 가지런한 앞머리 / 하나로 묶고 옆으로 넘긴 앞머리 / 가운데 가르마 긴머리. 등에서도 갈린다(T3-58)
    const hs = hairStyle, [base, dk, hi] = HAIR_TONES[tone]!;
    const shell = (p: Partial<Parameters<typeof hairShell>[0]> & Pick<Parameters<typeof hairShell>[0], 'pole' | 'hem' | 'locks'>): void => { hp.push({ key: 'c', g: hairShell({ c: [0, cy + 0.006, -0.012], r: [hr * 1.075, hr * 1.09, hr * 1.09], skin: { c: [0, cy, 0], r: hr }, groove: 0.0105, tip: 0.1, hang: 1, thick: 0.03, base, dark: dk, hi, streak: [0.2, 0.3], sheen: [50, 0.34], seed: 3 + hs * 7, seg: 5, rows: 11, ...p }) }); };
    if (hs === 0) {
      shell({ pole: [150, 80], locks: 24, hem: mir([[0, 17], [22, 16], [38, 12], [48, 2], [57, -26], [70, -42], [100, -46], [180, -44]]), tip: 0.085,
        lift: (d, u) => 0.022 * ramp(0.5, 0.95, d.y) + 0.018 * gauss(Math.abs(azOf(d)), 90, 50) * ramp(0.25, 0.7, u) - 0.03 * ramp(0.8, 1, u) * ramp(50, 75, Math.abs(azOf(d))) });
    } else if (hs === 1) {
      // 뒤로 모아 묶음: 묶은 자리에서 가닥이 퍼져 이마선까지 간다
      shell({ pole: [180, 20], locks: 19, seg: 4, rows: 9, hang: 0, groove: 0.0085, tip: 0.02, thick: 0.026, hem: mir([[0, 40], [24, 36], [42, 24], [58, 6], [72, -8], [86, -4], [102, -8], [128, -30], [180, -40]]), sheen: [44, 0.36], lift: (d) => 0.014 * ramp(0.4, 0.9, d.y) });
      // 앞머리: 정수리 앞에서 내려오는 한 겹(가지런한 앞머리 + 볼 옆 애교머리). 옆·뒤로는 금세 끝나 묶은 머리 위에 얹힌다
      shell({ pole: [0, 74], locks: 15, seg: 5, rows: 8, hang: 0.9, tip: 0.1, c: [0, cy + 0.008, -0.004], hem: mir([[0, 17], [20, 16], [35, 12], [45, 0], [53, -26], [61, -36], [67, -18], [73, 16], [82, 46], [98, 63], [180, 70]]), lift: (d, u) => 0.012 * ramp(0.05, 0.4, u) + 0.016 * ramp(0.4, 0.9, d.y) });
      const ty = cy + 0.1, tz = -hr * 1.08;
      hp.push({ key: 'c', g: hairTail([[0, ty + 0.005, tz + 0.03], [0, ty + 0.035, tz - 0.045], [0, ty - 0.03, tz - 0.105], [0, ty - 0.16, tz - 0.1], [0, ty - 0.29, tz - 0.05], [0, ty - 0.37, tz - 0.055]], (t) => 0.03 + 0.042 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.62) * (1 - 0.92 * ramp(0.62, 1, t)) - 0.026 * ramp(0.75, 1, t), 7, 0.009, base, dk, hi, 10, 0.85) });
      const tie = new THREE.TorusGeometry(0.034, 0.0145, 7, 18); hp.push(C(at(tie, 0, ty + 0.022, tz - 0.012, 0, 0.35), 0x4a4f60, 0x2c303c));   // 머리끈: 조 색은 리본·가방 띠 두 곳만(Q-14)
      for (const sx of [-1, 1]) ear(hp, sx, cy - 0.03, 0.92);
    } else {
      // 긴머리: 가운데 가르마에서 양옆으로 커튼처럼. 등은 가방의 조 색 띠를 가리지 않는 길이까지만
      shell({ pole: [0, 70], locks: 26, rows: 13, hem: mir([[0, 50], [9, 43], [20, 32], [32, 17], [42, -2], [50, -28], [60, -50], [92, -55], [122, -51], [150, -45], [180, -44]]), tip: 0.075,
        lift: (d, u) => 0.02 * ramp(0.5, 0.95, d.y) + 0.02 * gauss(Math.abs(azOf(d)), 38, 20) * ramp(0.1, 0.5, u) - 0.012 * ramp(0.75, 1, u) });
    }
  }
  // 학생 머리카락만 달빛 림을 조금 더(T3-58): 어두운 머리가 등 뒤에서 윤곽 없이 검은 공이 되던 것. 머리는 원래 따로 그리는 메시라 드로콜 그대로
  const hairGeo = cached ?? mergeColored(hp);
  if (!chaser && !cached) {
    const twin = [...hairCache].find(([k]) => k.startsWith(`${hairStyle}|`))?.[1];      // 같은 모양의 다른 색: 색만 따로 두고 나머지는 나눠 쓴다
    if (twin) for (const k of ['position', 'normal', 'uv']) hairGeo.setAttribute(k, twin.getAttribute(k));
    hairCache.set(hairKey, hairGeo);
  }
  head.add(geoMesh(hairGeo, chaser ? hairMat : characterMaterial(PAL.moon, 0.15, 2.4), true, chaser));
  if (!chaser && o.deco) head.add(partMesh(decoParts(o.deco, cy, onHead), mat, o.deco !== 2));      // 안경 테는 가늘어서 외곽선을 두르면 검은 고리가 된다
  head.scale.setScalar(HEAD);

  // 얼굴: 교무부장님은 얼굴 앞면에 감긴 평면 그림(buildChaserFace), 학생은 살에 입힌 그림(studentFace.ts). 여기는 멋 부린 학생에게만 얹는 것(틴트 바른 입술·귀걸이). 외곽선 없이 별도 메시
  let studentFace: THREE.Mesh | null = null;
  if (!chaser) {
    studentFace = new THREE.Mesh(new THREE.BufferGeometry(), mat); studentFace.visible = false;
    head.add(studentFace);
  }

  if (chaser) {
    // 안경(T5-87): 일러스트의 가는 검은 테를 캐릭터에 맞게 둥글고 크게(윗테가 조금 두껍다). 정면에서 본 자리가 그대로 맞게 렌즈 평면 위에 놓는다. 다리는 머리 옆면을 따라 귀까지
    const gp: Part[] = [];
    const GL = 0x1d1a1c, LX = 107, LY = 2, RIM: readonly [number, number][] = Array.from({ length: 28 }, (_, k) => { const t = (k / 28) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), e = 2 / 2.5; return [LX + 85 * Math.sign(c) * Math.abs(c) ** e * (1 - 0.05 * Math.max(0, s)), LY + 66 * Math.sign(s) * Math.abs(s) ** e]; });      // 0 = 바깥, 시계 방향(아래가 +)
    const lens: THREE.BufferGeometry[] = [], inner: THREE.Vector3[] = [];
    for (const sx of [-1, 1]) {
      const { p, n } = onHead(sx * ux(LX), uy(LY), 0.03); n.lerp(new THREE.Vector3(0, 0, 1), 0.5).normalize();
      const on = (u: number, v: number, lift = 0) => { const x = sx * ux(u), y = uy(v); return new THREE.Vector3(x, y, p.z - (n.x * (x - p.x) + n.y * (y - p.y)) / n.z + lift); };
      const ell = RIM.map(([u, v]) => on(u, v));
      gp.push(C(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ell, true), 64, 0.0046, 6, true), GL), C(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ell.slice(16, 28).map((v) => v.clone().setY(v.y + 0.0012))), 24, 0.0054, 6, false), GL));
      const sh = new THREE.ShapeGeometry(new THREE.Shape(new THREE.CatmullRomCurve3(ell, true).getPoints(40).map((v) => new THREE.Vector2(v.x, v.y)))), sp = sh.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < sp.count; i++) sp.setZ(i, p.z - (n.x * (sp.getX(i) - p.x) + n.y * (sp.getY(i) - p.y)) / n.z);
      if (sx < 0) sh.setIndex([...sh.getIndex()!.array].reverse()); sh.computeVertexNormals(); lens.push(sh);
      const h = on(LX + 84, -15), b = new THREE.Vector3(sx * (hr * KX + 0.014), uy(-24), -0.02);
      gp.push(C(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([h, on(LX + 97, -16, -0.014), onHead(sx * hr * KX * 0.9, uy(-18), 0.018).p, onHead(sx * hr * KX * 0.975, uy(-21), 0.014).p, b]), 14, 0.0056, 5, false), GL));
      inner.push(on(LX - 84, -11));
    }
    { const [l, r] = [inner[0]!, inner[1]!], mid = l.clone().add(r).multiplyScalar(0.5); mid.y += 0.004; mid.z += 0.006; gp.push(C(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([l, mid, r]), 8, 0.0046, 6, false), GL)); }
    head.add(new THREE.Mesh(mergeColored(gp), faceMat));
    const lensMesh = new THREE.Mesh(mergeGeometries(lens), new THREE.MeshStandardMaterial({ color: 0xdfe8f2, transparent: true, opacity: 0.055, roughness: 0.08, metalness: 0.2, depthWrite: false }));
    lensMesh.renderOrder = 3;
    head.add(lensMesh);
  }

  // ---- 팔 ----
  const shoulderX = chaser ? 0.21 : 0.18 * s, shoulderY = chaser ? 0.43 : 0.4 * s;
  const armLen = chaser ? 0.36 : 0.32 * s;
  // 학생: 남색 긴소매(손목까지) + 소매 끝에 흰 셔츠 커프스. 후드·체육복은 같은 형태로 색만 다른 팔을 갈아 끼운다
  const sleeveArm = (c: number, cuffC: number, k: number) => armParts(c, SKIN, armLen, armLen - 0.012, 0.058 * s * k, cuffC, 0.058 * s);
  const mkArm = () => {
    if (chaser) return buildArm(0x50535f, 0xf0cdb6, armLen, armLen - 0.02, 0.058 * s, mat, 0xc2beb5);
    const g = new THREE.Group(); g.add(partMesh(sleeveArm(U.BLAZER, U.SHIRT, 1.08), mat)); return g;
  };
  const armL = mkArm(), armR = mkArm();
  armL.position.set(-shoulderX, shoulderY, 0); armR.position.set(shoulderX, shoulderY, 0);
  torso.add(armL, armR);

  // ---- 멋 부리기 (학생만). 형상은 처음 켤 때 한 번 만들어 둔다 ----
  let style: StyleRig | null = null, ears: THREE.Vector3[] = [];
  if (!chaser) {
    const torsoMesh = torsoBody, faceMesh = studentFace!;
    const armMeshes = [armL.children[0] as THREE.Mesh, armR.children[0] as THREE.Mesh];
    const base = { torso: torsoMesh.geometry, arm: armMeshes[0]!.geometry, face: faceMesh.geometry };
    const hc = HOODIE_COLORS[Math.abs(o.hoodie ?? 0) % HOODIE_COLORS.length]!, hd = dark(hc, 0.78);
    let hoodTorso: THREE.BufferGeometry | null = null, hoodArm: THREE.BufferGeometry | null = null;
    let gymTorso: THREE.BufferGeometry | null = null, gymArm: THREE.BufferGeometry | null = null, gymOn = !!o.gym;
    const faces = new Map<number, { g: THREE.BufferGeometry; lips: number }>();
    const lipsY = hr * 0.603;
    /** 틴트 위의 입선 한 줄(얼굴 그림의 입은 물든 입술에 덮인다) */
    const lipLine = (o2: number): [number, number][] => [-1, -0.6, 0, 0.6, 1].map((t) => [t * 0.0225, hr * 0.6 + t * t * 0.0075 + o2 * (1 - t * t * 0.8)]), smile = stroke(lipLine(0.0026), lipLine(-0.003), 0.0026, 0x8f3f38);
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
    /** 귀걸이 고리가 걸린 자리 */
    const lobe = (sx: number): THREE.Vector3 => { const [x, y, z] = LOBE[hairStyle]!; return new THREE.Vector3(sx * x, y, z); };
    ears = [lobe(-1), lobe(1)];
    const buildFace = (bits: number): { g: THREE.BufferGeometry; lips: number } => {
      const parts: Part[] = [];
      let lips = 0;
      if (bits & STYLE_BIT.TINT) {
        // 입술 전체를 물들인 작은 장밋빛 타원. 입선(미소)은 그 위에 그대로 남아 윗입술·아랫입술 경계가 된다
        const lp = patch(0, lipsY, 0.0215, 0.0098, 0.002, TINT_COLOR);
        lips = lp.g.index ? lp.g.index.count : lp.g.getAttribute('position').count;
        parts.push(lp, smile);
      }
      if (bits & STYLE_BIT.EARRING) {
        // 금 링 + 구슬 하나. 링은 비스듬히 돌려 정면에서도 옆에서도 원으로 읽힌다
        for (const sx of [-1, 1]) {
          const p = lobe(sx), ring = new THREE.TorusGeometry(0.0205, 0.0052, 7, 20); ring.rotateY(sx * 0.6);
          parts.push(C(at(sphere(0.0085, 10, 8), p.x, p.y, p.z), EARRING_GOLD), C(at(ring, p.x, p.y - 0.0225, p.z), EARRING_GOLD), C(at(sphere(0.0125, 12, 9), p.x, p.y - 0.049, p.z), EARRING_BEAD));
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
        faceMesh.visible = fk !== 0;
        if (fk === 0) swapGeo(faceMesh, base.face);
        else {
          let f = faces.get(fk);
          if (!f) { f = buildFace(fk); faces.set(fk, f); }
          swapGeo(faceMesh, f.g);
          paintLips();
        }
      },
      tint(k) { tintK = Math.min(1, Math.max(0, k)); paintLips(); },
      dispose() { for (const g of [base.torso, base.arm, base.face, hoodTorso, hoodArm, gymTorso, gymArm, ...[...faces.values()].map((f) => f.g)]) g?.dispose(); },
      gym(on) { gymOn = on; this.apply(bitsNow); },
    };
  }

  return { root, hips, torso, head, legL: legs[0]!, legR: legs[1]!, armL, armR, bag, shoulderX, shoulderY, armLen, hipY, face: chaserFace, style, ears };
}
interface StyleRig { apply(bits: number): void; tint(k: number): void; gym(on: boolean): void; dispose(): void }

/** 소품(T5-118, shared/look.ts deco): 1 리본 · 2 둥근 안경 · 3 머리띠. 조 색은 목의 리본과 가방 띠 두 곳뿐이라(Q-14) 흰색·남색·먹색만 쓴다. onHead = 얼굴 겉면의 (x, y) 자리 */
function decoParts(deco: 1 | 2 | 3, cy: number, onHead: (x: number, y: number, lift: number) => { p: THREE.Vector3; n: THREE.Vector3 }): Part[] {
  const out: Part[] = [], hr = HEAD_R, front = new THREE.Vector3(0, 0, 1);
  const tube = (pts: THREE.Vector3[], r: number, col: number, seg = 12): void => { out.push(C(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 7, false), col)); };
  if (deco === 1) {
    const w = 0xf4efe6, wd = 0xc9bda9, n = new THREE.Vector3(0.66, 0.6, 0.45).normalize(), q = new THREE.Quaternion().setFromUnitVectors(front, n), o = new THREE.Vector3(0, cy, 0).addScaledVector(n, hr * 1.2);
    const put = (g: THREE.BufferGeometry, x: number, y: number, z: number, rz: number, col: number, low?: number): void => { g.rotateZ(rz); g.translate(x, y, z); g.applyQuaternion(q); g.translate(o.x, o.y, o.z); out.push(C(g, col, low)); };
    for (const k of [-1, 1]) {
      const loop = new THREE.TorusGeometry(0.036, 0.0185, 8, 20); loop.scale(1.35, 0.92, 0.8);
      put(loop, k * 0.062, 0.008, 0, k * 0.22, w, wd); put(rbox(0.03, 0.085, 0.012, 0.005), k * 0.03, -0.055, -0.002, k * 0.42, w, wd);
    }
    put(rbox(0.036, 0.042, 0.034, 0.012), 0, 0, 0.012, 0, wd);
  } else if (deco === 2) {
    const col = 0x2a2630, y = hr * 0.9;
    for (const sx of [-1, 1]) {
      const { p, n } = onHead(sx * 0.093, y, 0.022), ring = new THREE.TorusGeometry(0.053, 0.0052, 7, 30);
      ring.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(front, n.clone().lerp(front, 0.35).normalize())); out.push(C(ring.translate(p.x, p.y, p.z), col));
      tube([onHead(sx * 0.146, y + 0.006, 0.02).p, onHead(sx * 0.225, y + 0.008, 0.02).p, new THREE.Vector3(sx * hr * 1.06, y + 0.008, 0)], 0.005, col);
    }
    tube([onHead(-0.04, y + 0.011, 0.024).p, onHead(0, y + 0.018, 0.026).p, onHead(0.04, y + 0.011, 0.024).p], 0.005, col, 8);
  } else {
    const R = hr * 1.165;
    const arc = Array.from({ length: 25 }, (_, k) => { const a = Math.PI * (0.07 + 0.86 * k / 24); return new THREE.Vector3(Math.cos(a) * R, cy + Math.sin(a) * R * 1.015, 0.075 * Math.sin(a)); });
    out.push(C(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arc), 48, 0.0135, 8, false), 0x3a4f8a, 0x2c3d6e));
  }
  return out;
}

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
  face: { dayFill: 0.36, tintDay: 0xfde2d0, tintNight: 0xfff6ea },    // 낮 잿빛·밤 라벤더 → 복숭아빛
  hair: { dayFill: 0.55, tintDay: 0x9a9a9a, tintNight: 0xffffff },   // 짙은 흑갈색(밤은 랜턴이 밑에서 밝혀 조금만)
} as const;

export function createCharacter(kind: CharKind, o: CharOpts = {}): Character {
  const chaser = kind === 'chaser';
  // 림라이트: 몸은 아주 약하게(금색 스티커 외곽 금지), 얼굴(머리 피부)만 또렷하게 (P-6 4)
  // T5-65 교무부장님 = 원화(진회색 재킷·복숭아빛 피부·짙은 흑갈색 머리)에 시간대마다 맞춘다.
  //  낮: 실내 낮빛만으로는 앞면이 칙칙하게 죽어(재킷 남흑색·피부 잿빛) 보충광을 넣고, 머리는 밤용으로 올려 둔 밝기를 낮에 되돌린다(×0.55).
  //  밤: 랜턴 아래 얼굴이 푸른 반구광과 섞여 라벤더빛으로 바래 → 얼굴 알베도만 청색을 덜어 복숭아빛으로(밤 조명 규칙은 그대로)
  const mat = chaser ? characterMaterial(PAL.warm, 0.06, 3.0, 1.0, CHASER_TOD.body) : characterMaterial(PAL.moon, 0.06, 3.5);
  const faceMat = chaser ? characterMaterial(PAL.warm, 0.14, 2.6, 0.5, CHASER_TOD.face) : faceMaterial(characterMaterial(PAL.moon, 0.1, 3.0));   // 랜턴이 턱 바로 아래라 얼굴은 상한을 더 낮게(r2)
  const hairMat = chaser ? characterMaterial(PAL.warm, 0.012, 3.0, 1.0, CHASER_TOD.hair) : mat; if (chaser) hairMat.map = strandTexture();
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
    dispose() {
      const shared = new Set<unknown>([...hairCache.values(), outlineMat, hairOutlineMat, steamM]);
      root.removeFromParent(); r.style?.dispose();
      root.traverse((o3) => { const m = o3 as THREE.Mesh; if (!m.isMesh) return; if (!shared.has(m.geometry)) m.geometry.dispose(); for (const q of [m.material].flat()) if (!shared.has(q)) q.dispose(); });
    },
    earring(side, out) { const e = r.ears[side]; if (!e) return out.setFromMatrixPosition(root.matrixWorld); out.copy(e); out.y -= 0.04; return r.head.localToWorld(out); },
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
