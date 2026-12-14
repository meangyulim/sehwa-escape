// T5-22: 엘리베이터 문 위 빨간 LED 층 표시. 건물에 승강기 칸은 하나라 표시 상태도 하나 — 모든 층의 표시창이 이 재질 하나를 같이 쓴다(그리기·텍스처 1개).
// 평소 '1'. 호출되면 지금 숫자에서 그 층까지 한 층에 STEP_S초씩 바뀌고, 도착하면 BLINK_S초 깜빡인 뒤 그대로 둔다(문은 열리지 않는다).
import * as THREE from 'three';

const STEP_S = 0.8, BLINK_S = 2, BLINK_HZ = 3;
const ORDER = ['B1', '1F', '2F', '3F', '4F', '5F', '6F'];
const LABEL = (i: number) => (i === 0 ? 'B1' : String(i));   // ORDER 인덱스 → 표시 글자(1F = '1')
const DIM = 0.55, OFF = 0.12;                                 // 평소 은은한 밝기 / 깜빡임의 꺼진 쪽

let tex: THREE.CanvasTexture | null = null;
let mat: THREE.MeshBasicMaterial | null = null;
let cv: HTMLCanvasElement | null = null;
let pos = 1, target = 1, stepT = 0, blinkT = 0;

function draw(): void {
  if (!cv || !tex) return;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#110506'; g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = '#ff2b1c'; g.shadowColor = '#ff2b1c'; g.shadowBlur = 10;
  g.font = '700 54px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(LABEL(pos), cv.width / 2, cv.height / 2 + 3);
  tex.needsUpdate = true;
}

/** 모든 층 표시창이 쓰는 재질(처음 부를 때 만든다) */
export function elevatorLedMaterial(): THREE.MeshBasicMaterial {
  if (!mat) {
    cv = document.createElement('canvas'); cv.width = 128; cv.height = 64;
    tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false });
    mat.color.setScalar(DIM);
    draw();
  }
  return mat;
}

/** 호출: floorId 층까지 숫자를 한 층씩 옮긴다. 없는 층 이름은 무시 */
export function elevatorLedCall(floorId: string): void {
  const t = ORDER.indexOf(floorId);
  if (t < 0 || t > 5) return;   // 6층에는 엘리베이터가 없다
  elevatorLedMaterial();
  target = t; stepT = 0; blinkT = 0;
  if (target === pos) blinkT = BLINK_S;
}

export function elevatorLedUpdate(dt: number): void {
  if (!mat) return;
  if (pos !== target) {
    stepT += dt;
    while (stepT >= STEP_S && pos !== target) { stepT -= STEP_S; pos += Math.sign(target - pos); draw(); if (pos === target) { blinkT = BLINK_S; stepT = 0; } }
    mat.color.setScalar(DIM);
  } else if (blinkT > 0) {
    blinkT = Math.max(0, blinkT - dt);
    mat.color.setScalar(blinkT === 0 || Math.floor((BLINK_S - blinkT) * BLINK_HZ * 2) % 2 === 1 ? (blinkT === 0 ? DIM : OFF) : 1);
  }
}

/** 지금 표시 중인 글자(시험·캡처용) */
export function elevatorLedLabel(): string { return LABEL(pos); }
