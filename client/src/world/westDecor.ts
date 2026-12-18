// 서쪽 동선 살림(T5-38, SPACES '서쪽 계단 5→6층·6층 스터디 카페'): 6층 계단 앞 홀 · 5→6층 계단 앞판 응원 띠 · 학생식당 로비 사선 띠 · 강당 입구 도어락.
// 성능 예산: 새 재질 0(기존 props 키 + 글자 한 장 재질 하나), 층당 새 그리기 ≤ 3, 새 점광·발광 없음. 글은 data/lines.json 의 stairCheer.
import * as THREE from 'three';
import lines from '../../../data/lines.json';
import { box, rbox, paint, at } from '../art/geo';
import type { Chunk, FloorCtx } from './ctx';
import { T, CEIL_CORR, DOOR_H } from './dims';

const FACE_S = 1.5 - T / 2;
const FAM = "'Pretendard', 'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
const PASTEL = ['#f4b8c8', '#bfe3a8', '#a8d4f0', '#f6e08a'];

/** 한 장의 글자 그림(canvas)에서 사각형 영역(px)을 잘라 쓰는 평면. 위쪽이 v0 */
function atlasQuad(w: number, h: number, W: number, H: number, u0: number, v0: number, u1: number, v1: number): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(w, h), uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (u0 + uv.getX(i) * (u1 - u0)) / W, 1 - (v0 + (1 - uv.getY(i)) * (v1 - v0)) / H);
  return g;
}
function merge(gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const gl = gs.map((g) => g.toNonIndexed());
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv'] as const) {
    const n = gl.reduce((a, g) => a + g.getAttribute(name).array.length, 0), size = gl[0]!.getAttribute(name).itemSize;
    const arr = new Float32Array(n); let o = 0;
    for (const g of gl) { arr.set(g.getAttribute(name).array as Float32Array, o); o += g.getAttribute(name).array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  return out;
}
function paperMat(tex: THREE.CanvasTexture): THREE.MeshStandardMaterial {
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, color: 0xb8b6ae, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.16 });   // 밤에도 윤곽이 남게 아주 약한 자체광(계단 층 표시판과 같은 방식)
}

/** 5층→6층 계단(5층 월드의 올라가는 서쪽 계단) 앞판 응원 띠: 단마다 파스텔 띠 + 한 줄(최대 6단). 글자 한 장 + 메시 하나 */
export function cheerRisers(ch: Chunk, s: { xW: number; wTread: number; zE0: number; treadD: number; rise: number; steps: number; FY: number }): void {
  const texts = (lines as unknown as { stairCheer?: string[] }).stairCheer ?? [];
  const n = Math.min(6, texts.length);
  if (!n) return;
  const W = 512, RH = 64, H = RH * n;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let k = 0; k < n; k++) {
    g.fillStyle = PASTEL[k % PASTEL.length]!; g.fillRect(0, k * RH, W, RH);
    g.fillStyle = '#3a3a46'; g.font = `700 ${RH * 0.5}px ${FAM}`; g.fillText(texts[k]!, W / 2, k * RH + RH / 2);
  }
  const geos: THREE.BufferGeometry[] = [];
  const stepIdx = [1, 3, 5, 7, 9, 10].slice(0, n);
  stepIdx.forEach((i, k) => {
    // 올라가는 단(i)의 앞판: 남쪽 면 z = zE0 - treadD*i, 높이 rise*i ~ rise*(i+1)
    const q = atlasQuad(s.wTread * 0.96, s.rise * 0.86, W, H, 0, k * RH, W, (k + 1) * RH);
    q.translate(s.xW, s.FY + s.rise * (i + 0.5), s.zE0 - s.treadD * i + 0.006);
    geos.push(q);
  });
  const m = new THREE.Mesh(merge(geos), paperMat(new THREE.CanvasTexture(cv)));
  m.castShadow = false; m.receiveShadow = false;
  ch.group.add(m);
}

/** 6층 계단 앞 홀(복도 x 14.4~20.4): 굵은 파란 보온 배관 · 옥상으로 가는 회색 철 양문(잠긴 장식, 낮은 철 발판) · 스터디 카페 입구 간판과 양옆 그림 시트 둘.
 *  입구(서쪽 벽 z 0)는 비워 두고 시트는 문 양옆 벽 토막(z ±0.55~1.4)에 붙인다 */
export function dressHall6F(ctx: FloorCtx): void {
  const { FY, Y } = ctx;
  const b = ctx.chunkAt(17).batch;
  // 배관: 남쪽 벽을 따라 굵은 파란 줄 + 북쪽 벽 가는 줄
  b.add('props', at(paint(new THREE.CylinderGeometry(0.075, 0.075, 6.0, 10).rotateZ(Math.PI / 2), 0x3b79c4), 17.4, Y(CEIL_CORR - 0.22), FACE_S - 0.12));
  b.add('props', at(paint(new THREE.CylinderGeometry(0.04, 0.04, 6.0, 8).rotateZ(Math.PI / 2), 0xaeb4bc), 17.4, Y(CEIL_CORR - 0.14), -1.5 + T / 2 + 0.1));
  // 옥상 문: 회색 철 양문 + 문틀 + 낮은 철 발판 + 손잡이 막대(열리지 않는다 — 충돌은 벽)
  const dx = 18.1, zf = FACE_S - 0.03;
  b.add('props', at(paint(box(1.9, 0.08, 0.1), 0x5e646c), dx, Y(DOOR_H + 0.04), zf));
  for (const e of [-1, 1]) {
    b.add('props', at(paint(rbox(0.8, DOOR_H - 0.02, 0.05, 0.008), 0x8d939b, 0x6f757d), dx + e * 0.41, Y(DOOR_H / 2), zf - 0.02));
    b.add('props', at(paint(box(0.03, 0.5, 0.04), 0xc9ced4), dx + e * 0.06, Y(1.0), zf - 0.07));
  }
  b.add('props', at(paint(box(1.9, 0.14, 0.5), 0x6b7078), dx, FY + 0.07, zf - 0.3));
  ctx.boxes.push(new THREE.Box3(new THREE.Vector3(dx - 0.95, FY, zf - 0.55), new THREE.Vector3(dx + 0.95, FY + 0.14, zf - 0.05)));
  // 스터디 카페 입구 간판 + 그림 시트 둘(한 장의 그림에서 잘라 메시 하나)
  const W = 512, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  // 밤하늘 시트(왼쪽 위): 초승달 · 모닥불 · 텐트
  g.fillStyle = '#2c2a5a'; g.fillRect(0, 0, 256, 384);
  g.fillStyle = '#f4e6a0'; g.beginPath(); g.arc(170, 90, 34, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#2c2a5a'; g.beginPath(); g.arc(186, 80, 30, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#e8923a'; g.beginPath(); g.moveTo(60, 340); g.lineTo(120, 220); g.lineTo(180, 340); g.closePath(); g.fill();
  g.fillStyle = '#5a3a28'; g.beginPath(); g.moveTo(120, 220); g.lineTo(150, 340); g.lineTo(90, 340); g.closePath(); g.fill();
  g.fillStyle = '#f6c84a'; g.beginPath(); g.moveTo(205, 345); g.lineTo(226, 300); g.lineTo(247, 345); g.closePath(); g.fill();
  // 낮 하늘 시트(오른쪽 위): 구름 · 초록 산
  g.fillStyle = '#7fb8ec'; g.fillRect(256, 0, 256, 384);
  g.fillStyle = '#ffffff'; for (const [x, y, r] of [[340, 80, 30], [372, 70, 38], [410, 82, 30], [440, 150, 26], [470, 144, 22]] as const) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = '#5aa05a'; g.beginPath(); g.moveTo(256, 384); g.lineTo(340, 230); g.lineTo(420, 384); g.closePath(); g.fill();
  g.fillStyle = '#3f8a4a'; g.beginPath(); g.moveTo(380, 384); g.lineTo(450, 260); g.lineTo(512, 384); g.closePath(); g.fill();
  // 간판(아래 줄): 남색 바탕 + 노랑 글자(교명 없이 'STUDY CAFE')
  g.fillStyle = '#1c2a55'; g.fillRect(0, 384, W, 128);
  g.fillStyle = '#f6d84a'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `800 ${60}px ${FAM}`; g.fillText('STUDY CAFE', W / 2, 384 + 46);
  g.fillStyle = '#e9e6dc'; g.font = `600 ${30}px ${FAM}`; g.fillText('스터디 카페', W / 2, 384 + 98);
  const x = 14.4 + T / 2 + 0.014, ry = Math.PI / 2;
  const gs = [
    atlasQuad(0.7, 1.05, W, H, 0, 0, 256, 384).rotateY(ry).translate(x, Y(1.45), -0.98),
    atlasQuad(0.7, 1.05, W, H, 256, 0, 512, 384).rotateY(ry).translate(x, Y(1.45), 0.98),
    atlasQuad(1.3, 0.325, W, H, 0, 384, 512, 512).rotateY(ry).translate(x, Y(2.18), 0),
  ];
  const m = new THREE.Mesh(merge(gs), paperMat(new THREE.CanvasTexture(cv)));
  m.castShadow = false; m.receiveShadow = false;
  ctx.chunkAt(15).group.add(m);
}

/** 학생식당 로비(층참 쪽 벽, 급식실 숫자 판 위): 사선 띠 한 장 — 2층 쪽 주황, 3층 쪽 연두(SPACES '학생식당 2F/3F'). 삼각 사선 모양 한 조각, 기존 청크 묶음에 합쳐진다 */
export function lobbyDiagonal(ctx: FloorCtx, cx: number, wz: number, base: number, color: number): void {
  const sh = new THREE.Shape();
  sh.moveTo(-0.95, 0); sh.lineTo(0.95, 0); sh.lineTo(0.95, 0.3); sh.lineTo(-0.95, 0.08); sh.closePath();
  ctx.chunkAt(cx).batch.add('props', paint(new THREE.ShapeGeometry(sh).translate(cx, base + DOOR_H + 0.78, wz + 0.013), color));
}

/** 강당 입구(4층 위 4.5층): 층참 쪽 문 옆 번호키 도어락(어두운 판 + 키 점 셋) + 문 위 크림 철 보 한 줄 */
export function hallDoorLock(ctx: FloorCtx, xs: number[], wz: number, base: number): void {
  const b = ctx.chunkAt(xs[0] ?? 0).batch;
  for (const x of xs) {
    b.add('props', at(paint(rbox(0.12, 0.26, 0.03, 0.008), 0x24282e), x - 0.78, base + 1.1, wz + 0.02));
    for (let r = 0; r < 3; r++) b.add('props', at(paint(box(0.07, 0.03, 0.01), 0xb6bac0), x - 0.78, base + 1.17 - r * 0.045, wz + 0.04));
    b.add('props', at(paint(box(0.018, 0.018, 0.01), 0x4aa86a), x - 0.78, base + 1.25, wz + 0.04));
  }
  const x0 = Math.min(...xs) - 0.7, x1 = Math.max(...xs) + 0.7;
  b.add('props', at(paint(box(x1 - x0, 0.14, 0.04), 0xe6dcc0, 0xc9bf9c), (x0 + x1) / 2, base + DOOR_H + 0.22, wz + 0.02));
}
