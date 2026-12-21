// 서쪽 동선 살림(T5-38, SPACES '서쪽 계단 5→6층·6층 스터디 카페'): 6층 계단 앞 홀 · 5→6층 계단 앞판 응원 띠 · 학생식당 로비 사선 띠 · 강당 입구 도어락.
// 성능 예산: 새 재질 0(기존 props 키 + 글자 한 장 재질 하나), 층당 새 그리기 ≤ 3, 새 점광·발광 없음. 글은 data/lines.json 의 stairCheer.
import * as THREE from 'three';
import lines from '../../../data/lines.json';
import { box, rbox, paint, at } from '../art/geo';
import * as P from '../art/props';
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
 *  입구(칸막이 hallGateX 14.4, z 0 트임)는 비워 두고 시트는 문 양옆 벽 토막(z ±0.55~1.4)에 붙인다.
 *  12/21(선생님 사진 s03·s04): 서쪽 계단이 뒤집혀 6층에는 서쪽 줄(x≈15.2)로 남쪽을 보며 올라선다 — 옥상 철문은 그 정면 남쪽 벽, 카페 입구는 바로 오른쪽.
 *  입구 안은 양쪽 창 통로(x 11~14.4, s05): 아래 베이지 벽 · 남쪽 벽 창(창밖 그림) · 북쪽 창 아래 4색 분리수거통 · 끝에 카페 젖빛 유리문(special.ts buildStudy) */
export function dressHall6F(ctx: FloorCtx): void {
  const { FY, Y } = ctx;
  const b = ctx.chunkAt(17).batch;
  // 배관: 남쪽 벽을 따라 굵은 파란 줄(통로까지 이어짐, s05) + 북쪽 벽 가는 줄
  b.add('props', at(paint(new THREE.CylinderGeometry(0.075, 0.075, 9.4, 10).rotateZ(Math.PI / 2), 0x3b79c4), 15.7, Y(CEIL_CORR - 0.22), FACE_S - 0.12));
  b.add('props', at(paint(new THREE.CylinderGeometry(0.04, 0.04, 6.0, 8).rotateZ(Math.PI / 2), 0xaeb4bc), 17.4, Y(CEIL_CORR - 0.14), -1.5 + T / 2 + 0.1));
  // 옥상 문: 회색 철 양문 + 문틀 + 낮은 철 발판 + 손잡이 막대(열리지 않는다 — 충돌은 벽). 계단을 올라서면 정면(서쪽 줄 x≈15.2 남쪽)
  const dx = 15.55, zf = FACE_S - 0.03;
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
    atlasQuad(1.3, 0.325, W, H, 0, 384, 512, 512).rotateY(ry).translate(x, Y(2.3), 0),
  ];
  const m = new THREE.Mesh(merge(gs), paperMat(new THREE.CanvasTexture(cv)));
  m.castShadow = false; m.receiveShadow = false;
  ctx.chunkAt(15).group.add(m);
  // 입구 문틀(흰 틀) + 트임 위 보(칸막이 벽은 shared walls 로 서 있다)
  const gx = 14.4, b2 = ctx.chunkAt(gx).batch;
  b2.add('wall', at(box(T, CEIL_CORR - DOOR_H, 1.0), gx, Y((CEIL_CORR + DOOR_H) / 2), 0));
  for (const e of [-1, 1]) b2.add('props', at(paint(box(T + 0.06, DOOR_H, 0.06), 0xe8e6e0), gx, Y(DOOR_H / 2), e * 0.5));
  b2.add('props', at(paint(box(T + 0.06, 0.06, 1.06), 0xe8e6e0), gx, Y(DOOR_H + 0.03), 0));
  dressPassage6F(ctx);
}

/** 6층 카페 입구 통로(x 11~14.4, 12/21 사진 s05). 복도 바깥 창 생성기는 북쪽 강당 건물 앞이라 창을 내지 않으므로 양쪽 창을 여기서 단다(창밖 그림 skyWin) */
function dressPassage6F(ctx: FloorCtx): void {
  const { FY, Y } = ctx;
  const x0 = 11.0, x1 = 14.4 - T / 2, b = ctx.chunkAt(12.7).batch;
  const zN = -1.5 + T / 2, zS = FACE_S;
  // 아래 벽 베이지(양쪽) + 위 흰 벽과 가르는 가는 띠
  for (const [z, e] of [[zN, 1], [zS, -1]] as const) {
    b.add('props', at(paint(box(x1 - x0, 0.95, 0.012), 0xd9cdb0, 0xc9bc9c), (x0 + x1) / 2, Y(0.475), z + e * 0.008));
    b.add('props', at(paint(box(x1 - x0, 0.03, 0.02), 0xc2b490), (x0 + x1) / 2, Y(0.95), z + e * 0.012));
  }
  // 양쪽 벽 창 둘씩: 창밖 그림(skyWin) + 흰 바깥 틀 + 원목 안쪽 틀 + 창턱. e = 벽에서 통로 쪽 방향
  for (const [z, e] of [[zN, 1], [zS, -1]] as const) for (const cx of [11.85, 13.45]) {
    const w = 1.3, h = 1.2, y0 = 1.05;
    b.add('skyWin', at(box(w, h, 0.02), cx, Y(y0 + h / 2), z + e * 0.012));
    P.place(b, P.windowFrame(w, h, 2, [], 0.06), cx, Y(y0), z + e * 0.03, e > 0 ? 0 : Math.PI);
    const WD = 0x8a5a32;
    for (const [bw, bh, yy] of [[w + 0.08, 0.05, y0 - 0.02], [w + 0.08, 0.05, y0 + h + 0.02], [0.05, h + 0.08, y0 + h / 2]] as const) {
      if (bw > 0.1) b.add('props', at(paint(box(bw, bh, 0.05), WD), cx, Y(yy), z + e * 0.07));
      else for (const k of [-1, 1]) b.add('props', at(paint(box(bw, bh, 0.05), WD), cx + k * (w / 2 + 0.02), Y(yy), z + e * 0.07));
    }
    b.add('props', at(paint(rbox(w + 0.12, 0.035, 0.16, 0.01), 0xe4e0d6), cx, Y(y0 - 0.06), z + e * 0.08));
  }
  // 4색 분리수거통(회색·주황·파랑·보라 뚜껑) + 주황 쓰레받기 — 북쪽 벽 창 아래, 카페 문 쪽
  const LIDS = [0x8a8f96, 0xe8742c, 0x2f6fc4, 0x7a5ab8], bz = zN + 0.24, bx0 = 11.55;
  LIDS.forEach((c, i) => {
    const x = bx0 + i * 0.47;
    b.add('props', at(paint(rbox(0.42, 0.7, 0.42, 0.03), 0xdfe1e2, 0xbfc2c4), x, FY + 0.35, bz));
    b.add('props', at(paint(rbox(0.44, 0.07, 0.45, 0.02), c), x, FY + 0.735, bz));
    b.add('props', at(paint(box(0.2, 0.02, 0.06), 0x2a2e35), x, FY + 0.775, bz + 0.12));
  });
  b.add('props', at(paint(box(0.26, 0.34, 0.03), 0xe8742c), bx0 + 4 * 0.47 - 0.05, FY + 0.2, bz - 0.12));
  ctx.boxes.push(new THREE.Box3(new THREE.Vector3(bx0 - 0.24, FY, zN), new THREE.Vector3(bx0 + 3 * 0.47 + 0.24, FY + 0.8, bz + 0.24)));
  // 벽 종이 둘(낙서 금지·소음 안녕 — 글자 없이 흰 종이 + 색 머리띠)
  for (const [x, c] of [[12.65, 0x3a78d8], [14.2, 0x5aa05a]] as const) {
    b.add('props', at(paint(box(0.21, 0.3, 0.004), 0xf4f2ec), x, Y(1.55), zN + 0.004));
    b.add('props', at(paint(box(0.21, 0.05, 0.005), c), x, Y(1.67), zN + 0.006));
  }
  // 바닥: 회색 테라초(점박이 돌) 타일 — 복도 바닥 위 얇은 판
  b.add('floorCorr2', at(box(x1 - x0, 0.01, 2.82), (x0 + x1) / 2, FY + 0.006, 0));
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
