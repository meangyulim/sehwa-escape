// 거울 속의 내 모습(T5-118): 학생 한 명만 그리는 작은 그리개. 게임의 그리개는 그동안 대기실 뒤에서 건물을 짓고 있어(prepare.ts) 빌리지 않는다.
// 얼굴·머리·옷은 게임과 같은 모델(art/characters.ts)이라 보이는 그대로 친구들 화면에 나온다.
import * as THREE from 'three';
import { packLook, type Look } from '@sehwa/shared/look';
import { createCharacter, type Character } from '../art/characters';
import { SURFACE_UNIFORMS } from '../art/surface';

export interface MirrorView {
  readonly canvas: HTMLCanvasElement;
  /** 기기가 그리개를 거두어 갔다(아이폰이 뒤에 오래 있었다): 버리고 새로 만들어야 한다 */
  readonly lost: boolean;
  /** 거울이 열렸다 / 닫혔다. 닫힌 동안은 그리지 않는다 */
  wake(): void;
  rest(): void;
  /** 이 모습으로 세운다. 바뀐 것이 없으면 그대로 */
  show(o: { look: Look; style: number; team: number }): void;
  /** 손가락으로 민 만큼(px) 돌린다 */
  turn(dx: number): void;
  /** 캔버스 크기가 바뀌었다 */
  fit(): void;
  dispose(): void;
}

const FRAME_MS = 32, FOV = 26;
/** 처음 서는 방향: 왼쪽 앞을 비스듬히(옆머리의 리본과 귀걸이가 보인다) */
const REST = -0.42;
/** 거울에 늘 들어와야 하는 너비(m): 긴 머리와 두 팔 */
const WIDE = 0.88;

/** 이 기기에서 그릴 수 없으면(WebGL 없음) null.
 *  대기실 하나에 하나만 만들어 열 때마다 다시 쓴다: 게임과 나눠 쓰는 모양·그림(머리·얼굴·윤곽선)이 옛 그리개를 붙잡고 있어 버려도 사라지지 않는데,
 *  아이폰은 한 화면에 열여섯 개가 넘으면 가장 오래된 것 = 게임의 그리개를 꺼 버린다 */
export function createMirror(): MirrorView | null {
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { return null; }
  const canvas = renderer.domElement; canvas.setAttribute('aria-hidden', 'true');
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setClearAlpha(0);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 20);
  // 거울 앞 전등: 오른쪽 위 앞의 따뜻한 빛 + 고른 빛 + 왼쪽 뒤의 옅은 푸른 테두리
  const key = new THREE.DirectionalLight(0xfff0dc, 2.5), back = new THREE.DirectionalLight(0xbcd0ff, 0.9);
  key.position.set(1.3, 2.4, 2.8); back.position.set(-2, 1.8, -1.6);
  scene.add(key, back, new THREE.HemisphereLight(0xffffff, 0xd9cdbb, 2.3));
  let ch: Character | null = null, body = '', worn = -1, yaw = REST, want = REST, last = 0, raf = 0, gone = false, hop = 0;
  /** 갈아입은 뒤의 옛 몸: 새 몸을 한 번 그린 다음에 버린다. 먼저 버리면 셰이더도 같이 사라져, 누를 때마다 다시 만드느라 멈춘다(아이폰 0.3초) */
  const spent: Character[] = [];

  /** 게임과 나눠 쓰는 빛 값(밤의 채도·바닥 높이의 그늘)을 이 한 장 동안만 낮으로 바꾼다 */
  function draw(): void {
    const u = SURFACE_UNIFORMS, was = [u.uNightK.value, u.uDay.value, u.uFloorY.value];
    u.uNightK.value = 0; u.uDay.value = 1; u.uFloorY.value = -1000;
    try { renderer.render(scene, camera); } finally { [u.uNightK.value, u.uDay.value, u.uFloorY.value] = was as [number, number, number]; }
  }
  function fit(): void {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setSize(w, h, false);
    // 낮은 폰에서는 무릎 위까지만: 고르는 것은 머리와 윗옷이다. 거울이 좁으면 머리와 팔이 잘리지 않게 물러선다(위를 맞추고 아래가 더 보인다)
    const t = Math.tan(FOV * Math.PI / 360), top = 1.66, tall = Math.max(top - (h < 300 ? 0.34 : -0.16), WIDE * h / w), mid = top - tall / 2;
    camera.aspect = w / h; camera.position.set(0, mid + 0.12, tall / 2 / t); camera.lookAt(0, mid, 0); camera.updateProjectionMatrix();
  }
  function frame(now: number): void {
    raf = requestAnimationFrame(frame);
    if (!ch || now - last < FRAME_MS) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    yaw += (want - yaw) * (1 - Math.exp(-dt * 7)); hop = Math.max(0, hop - dt * 3.2);
    ch.root.rotation.y = yaw; ch.root.position.y = 0.045 * Math.sin(Math.PI * hop);
    ch.update(dt, 0);
    draw();
    for (const c of spent.splice(0)) c.dispose();
  }
  const rest = (): void => { cancelAnimationFrame(raf); raf = 0; };

  return {
    canvas,
    get lost() { return gone || renderer.getContext().isContextLost(); },
    wake() { if (gone) return; rest(); fit(); yaw = REST + 0.9; want = REST; hop = 0; last = performance.now(); raf = requestAnimationFrame(frame); },
    rest,
    show({ look, style, team }) {
      if (gone) return;
      const id = `${packLook(look)}|${team}`;
      if (id !== body) {
        const first = !ch;
        if (ch) { scene.remove(ch.root); spent.push(ch); }
        ch = createCharacter('student', { ...look, team, style }); ch.setState('idle'); scene.add(ch.root);
        body = id; worn = style; if (!first) hop = 1;
      } else if (style !== worn) { ch!.setStyle(style); worn = style; hop = 1; }
    },
    turn(dx) { want += dx * 0.011; },
    fit,
    dispose() {
      if (gone) return;
      const dead = renderer.getContext().isContextLost();
      gone = true; rest(); for (const c of [...spent.splice(0), ...(ch ? [ch] : [])]) c.dispose(); ch = null;
      renderer.dispose(); if (!dead) renderer.forceContextLoss();
    },
  };
}
