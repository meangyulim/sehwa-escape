// 중앙교무실 안의 실제 모습(T5-17 ⑨, SPACES office '중앙교무실 안' — 선생님 사진 5장을 글로 옮긴 것).
// 대기석·코코아·달력 자리와 호박빛(ART_SIGNATURE 1절)은 그대로 두고, 재질과 물건만 따른다:
// 유리문 안쪽 밤색 나무 살 기둥 둘 + 정면 가림벽(글자 없는 책 모양 둥근 표지 — 밤이라 꺼짐 · 생선 인형 · 학년별 제출함 책상),
// 입구·통로 위 짙은 회녹색 막대(배플) 천장 + 일자 줄조명, 통로 살림(냉장고·파쇄기·휴지통·복합기·낮은 긴 수납장·소화기),
// 책상 위 전자레인지, 초록 평판 손수레, 창 쪽 벽 높이 빨간 숫자 LED 시계(12:47 — 벽시계와 같은 시각).
// 교명·교표 없음. 새 점광 없음. 삼각형: 대기석 시점 30만 한도(STYLE 7절) — 전부 각진 상자, 그림자 안 드리움(대기 방 묶음).
import * as THREE from 'three';
import { box, paint, at } from '../art/geo';
import * as P from '../art/props';
import { CEIL_CLASS } from './dims';
import { sq, solid, blob, type Rm } from './furn';
import { copier } from './kit';
import { entryDoor, entryPanes, ENTRY_OPEN } from './floor2f';

const WALNUT = 0x4a3426, WALNUT_D = 0x33241a, BAFFLE = 0x3f4a44;

/** 대기 방 안쪽 꾸밈. 돌려주는 것 = 배플 천장 일자 줄조명(officeGlow 로 합칠 형상) */
export function officeInterior2F(rm: Rm, o: { isl: number[]; zs: number[]; lounge0: number }): THREE.BufferGeometry[] {
  const glow: THREE.BufferGeometry[] = [];
  const CY = rm.base + CEIL_CLASS;
  const ent = entryDoor(rm.r);
  const dx = ent?.x ?? rm.x1 - 5.5;
  const ep = entryPanes(dx);
  const zIn = rm.z0;   // 복도 쪽 벽 안쪽 면
  const add = (g: THREE.BufferGeometry, c: number, bottom?: number) => rm.b.add('props', paint(g, c, bottom));

  // ---- 입구·통로 위 배플 천장(복도 쪽 벽을 따라 폭 1.3m, 서쪽 끝 ~ 입구 동쪽 끝) ----
  {
    const xa = rm.x0, xb = Math.min(rm.x1 - 0.1, ep.x1 + 0.3), L = xb - xa, cx = (xa + xb) / 2;
    for (let k = 0; k < 13; k++) add(at(box(L, 0.09, 0.05), cx, CY - 0.13, zIn + 0.05 + k * 0.1), BAFFLE);
    // 막대 사이 긴 일자 LED 한 줄(가늘게 — 호박빛 방의 주인공은 대기석 스탠드다)
    add(at(box(L, 0.02, 0.04), cx, CY - 0.19, zIn + 0.65), 0xe8e6e0);
    glow.push(box(L - 0.02, 0.006, 0.014).translate(cx, CY - 0.203, zIn + 0.65));
  }

  // ---- 유리문 안쪽: 나무 살 기둥 둘(문틀처럼) + 정면 가림벽 ----
  const slats = (x0: number, x1: number, z: number, h: number, y0 = 0) => {
    for (let x = x0 + 0.03; x < x1 - 0.02; x += 0.1) add(at(box(0.06, h, 0.06), x, rm.base + y0 + h / 2, z), WALNUT, WALNUT_D);
  };
  // 살 기둥은 자동문 열린 폭(ENTRY_OPEN 1.6m)의 양옆 — 열린 문 너머로 문틀처럼 보인다(T5-21)
  const hw = ENTRY_OPEN / 2 + 0.06;
  const pW: [number, number] = [dx - hw - 1.15, dx - hw], pE: [number, number] = [dx + hw, dx + hw + 1.15];
  for (const [a, c] of [pW, pE]) {
    slats(a, c, zIn + 0.1, CEIL_CLASS - 0.25);
    add(at(box(c - a, 0.05, 0.14), (a + c) / 2, CY - 0.27, zIn + 0.1), WALNUT_D);
    add(at(box(c - a, 0.05, 0.14), (a + c) / 2, rm.base + 0.025, zIn + 0.1), WALNUT_D);
    solid(rm, (a + c) / 2, zIn + 0.1, c - a, 0.14, 2.5);
  }
  // 기둥에 자석으로 붙인 시간표 종이 한 장, 살 틈 작은 인형 고리
  sq(rm, 0.3, 0.4, 0.008, pE[0] + 0.4, 1.25, zIn + 0.17, 0xf2efe6);
  add(at(new THREE.SphereGeometry(0.035, 6, 4), pW[1] - 0.25, rm.base + 1.35, zIn + 0.17), 0xf0b8c8);
  // 가림벽(폭 1.6, 문에서 약 1.9m 안)
  const sz = zIn + 1.9, sx0 = dx - 0.8, sx1 = dx + 0.8;
  add(at(box(sx1 - sx0, CEIL_CLASS - 0.25, 0.04), dx, rm.base + (CEIL_CLASS - 0.25) / 2, sz + 0.05), WALNUT_D);   // 뒤판
  slats(sx0, sx1, sz, CEIL_CLASS - 0.25);
  add(at(box(sx1 - sx0, 0.05, 0.12), dx, CY - 0.27, sz + 0.02), WALNUT_D);
  solid(rm, dx, sz + 0.02, sx1 - sx0, 0.14, 2.5); blob(rm, dx, sz + 0.02, 1.9, 0.5);
  // 둥근 표지(흰 테 + 파란 판 + 사람·펼친 책 기호, 글자 없음). 밤에는 꺼져 있다(호박빛 방에 차가운 빛을 더하지 않는다)
  {
    const y = rm.base + 1.72, z = sz - 0.045;
    add(at(new THREE.CylinderGeometry(0.31, 0.31, 0.02, 24).rotateX(Math.PI / 2), dx, y, z), 0xe8ecf0);
    add(at(new THREE.CylinderGeometry(0.27, 0.27, 0.022, 24).rotateX(Math.PI / 2), dx, y, z - 0.002), 0x2d5fae);
    for (const s of [-1, 1]) add(at(box(0.16, 0.012, 0.01).rotateZ(s * -0.32), dx + s * 0.085, y - 0.07, z - 0.014), 0xf4f6fa);   // 펼친 책
    add(at(new THREE.CylinderGeometry(0.035, 0.035, 0.01, 10).rotateX(Math.PI / 2), dx, y + 0.11, z - 0.014), 0xf4f6fa);           // 사람 머리
    add(at(box(0.05, 0.09, 0.01), dx, y + 0.02, z - 0.014), 0xf4f6fa);                                                              // 사람 몸
  }
  // 밧줄에 매단 생선 모양 봉제 인형(가림벽 위)
  {
    const y = rm.base + 2.32, z = sz - 0.12;
    add(at(box(0.006, 0.3, 0.006), dx - 0.2, y + 0.2, z), 0xcab48a);
    add(at(new THREE.SphereGeometry(0.1, 8, 6).scale(2.3, 0.75, 0.6), dx - 0.2, y, z), 0x7fb0d8, 0xe8eef4);
    add(at(new THREE.ConeGeometry(0.08, 0.14, 4).rotateZ(Math.PI / 2), dx + 0.08, y, z), 0x6a9cc8);
    add(at(new THREE.SphereGeometry(0.018, 6, 4), dx - 0.38, y + 0.02, z - 0.05), 0x1e2026);
  }
  // 가림벽 앞 학생용 책상 둘(흰 상판·회색 다리·연두 앞판) + 노란 복사지 상자 뚜껑 = 학년별 제출함
  for (const s of [-1, 1]) {
    const x = dx + s * 0.33, z = sz - 0.42;
    sq(rm, 0.64, 0.03, 0.46, x, 0.72, z, 0xeeeae0);
    sq(rm, 0.6, 0.28, 0.02, x, 0.42, z - 0.22, 0xa8c64a);
    for (const lx of [-0.28, 0.28]) for (const lz of [-0.19, 0.19]) sq(rm, 0.025, 0.72, 0.025, x + lx, 0, z + lz, 0x8a9098);
    for (let k = 0; k < 2; k++) {
      const lx = x + (k ? 0.15 : -0.15);
      sq(rm, 0.27, 0.07, 0.36, lx, 0.75, z, 0xf2c94c, 0xd8ad30);
      sq(rm, 0.2, 0.025, 0.28, lx, 0.82, z + 0.02, 0xf4f1e8);   // 제출물
    }
  }
  solid(rm, dx, sz - 0.42, 1.3, 0.5, 0.75);

  // ---- 통로 살림(서쪽 끝, 복도 쪽 벽): 흰 냉장고 · 베이지 파쇄기 · 파랑·초록 휴지통 · 검은 대형 복합기 ----
  {
    const z = (d: number) => zIn + d / 2 + 0.03;
    let x = rm.x0 + 0.45;
    sq(rm, 0.66, 1.72, 0.62, x, 0, z(0.62), 0xeceeee, 0xd6d9da); sq(rm, 0.004, 0.02, 0.5, x, 1.2, z(0.62) + 0.312, 0xaab0b6);
    sq(rm, 0.03, 0.5, 0.03, x + 0.26, 0.95, z(0.62) + 0.32, 0xb4b9c0);
    solid(rm, x, z(0.62), 0.66, 0.62, 1.72); x += 0.75;
    P.place(rm.b, copier(0.95), x + 0.22, rm.base, z(0.7), -Math.PI / 2);
    sq(rm, 0.96, 0.04, 0.72, x + 0.22, 0.98, z(0.7), 0x1e2126);   // 검은 덮개(대형 복합기)
    solid(rm, x + 0.22, z(0.7), 0.95, 0.72, 1.0); x += 1.15;
    sq(rm, 0.42, 0.72, 0.36, x, 0, z(0.36), 0xd8ccb0, 0xc0b498); sq(rm, 0.3, 0.012, 0.03, x, 0.66, z(0.36) + 0.18, 0x3a3f47);
    solid(rm, x, z(0.36), 0.42, 0.36, 0.72); x += 0.42;
    sq(rm, 0.3, 0.5, 0.3, x, 0, z(0.3), 0x3a78d8, 0x2c5cae); x += 0.34;
    sq(rm, 0.3, 0.5, 0.3, x, 0, z(0.3), 0x3fae5a, 0x2e8a46);
    solid(rm, x - 0.17, z(0.3), 0.66, 0.3, 0.5);
  }
  // 낮은 긴 수납장(콘크리트 무늬 문 + 밝은 상판) — 교무실 복도 창 아래, 위에 흰 종이 가방·서류 봉투 더미
  {
    const a = rm.x0 + 7.4, L = 4.4, z = zIn + 0.24;
    sq(rm, L, 0.7, 0.44, a + L / 2, 0, z, 0x8f9294, 0x76797c);
    sq(rm, L + 0.02, 0.03, 0.46, a + L / 2, 0.7, z, 0xe6e1d4);
    for (let k = 1; k < 4; k++) sq(rm, 0.006, 0.6, 0.004, a + (L * k) / 4, 0.05, z + 0.222, 0x5e6164);
    sq(rm, 0.32, 0.34, 0.16, a + 0.6, 0.73, z, 0xf4f2ec); sq(rm, 0.34, 0.05, 0.25, a + 1.5, 0.73, z, 0xc9a77a);
    sq(rm, 0.34, 0.05, 0.25, a + 1.52, 0.78, z, 0xd8b88a); sq(rm, 0.28, 0.3, 0.14, a + 3.4, 0.73, z, 0xeeeae2);
    solid(rm, a + L / 2, z, L, 0.46, 0.72);
  }
  // 빨간 소화기(입구 안쪽 서쪽 기둥 옆)
  rm.b.add('props', paint(at(new THREE.CylinderGeometry(0.07, 0.075, 0.48, 10), pW[0] - 0.2, rm.base + 0.24, zIn + 0.12), 0xc8302a, 0x9c2420));

  // ---- 책상 사이: 전자레인지(섬 둘째 줄 책상 위), 초록 평판 손수레 둘(섬 사이 창 쪽 통로) ----
  if (o.isl.length >= 3) {
    const x = o.isl[1]! - 0.35 - 0.05, z = o.zs[2]! + 0.42;
    P.place(rm.b, microwaveParts(), x, rm.base + 0.74, z, Math.PI);
    for (const k of [1, 3]) {
      if (k >= o.isl.length) continue;
      const cx = (o.isl[k - 1]! + o.isl[k]!) / 2, cz = rm.z1 - 0.75 - (k === 3 ? 0.5 : 0);
      sq(rm, 0.48, 0.05, 0.72, cx, 0.09, cz, 0x3f9a52, 0x2f7a40);
      for (const lx of [-0.18, 0.18]) for (const lz of [-0.3, 0.3]) sq(rm, 0.05, 0.09, 0.05, cx + lx, 0, cz + lz, 0x30343a);
      sq(rm, 0.42, 0.03, 0.03, cx, 0.86, cz - 0.36, 0xeeeeea);
      for (const lx of [-0.2, 0.2]) sq(rm, 0.03, 0.8, 0.03, cx + lx, 0.1, cz - 0.36, 0xeeeeea);
      solid(rm, cx, cz, 0.5, 0.74, 0.9);
    }
  }

  // ---- 창 쪽 벽 높이 빨간 숫자 LED 디지털 시계(가로 0.5m, 12:47) ----
  {
    const x = rm.x0 + rm.w * 0.36, y = rm.base + 2.38, z = rm.z1 - 0.04;
    sq(rm, 0.54, 0.2, 0.05, x, 2.28, z, 0x121316);
    const seg = (sx: number, sy: number, w: number, h: number) => rm.b.add('ledRed', at(box(w, h, 0.006), sx, y + sy, z - 0.028));
    // 7획 숫자: 0 위 1 오른위 2 오른아래 3 아래 4 왼아래 5 왼위 6 가운데
    const D: Record<string, number[]> = { 1: [1, 2], 2: [0, 1, 6, 4, 3], 4: [5, 6, 1, 2], 7: [0, 1, 2] };
    const W = 0.06, Hh = 0.055, t = 0.011;
    const digit = (ch: string, cx: number) => {
      for (const s of D[ch] ?? []) {
        if (s === 0) seg(cx, Hh, W, t); else if (s === 3) seg(cx, -Hh, W, t); else if (s === 6) seg(cx, 0, W, t);
        else seg(cx + (s === 1 || s === 2 ? -1 : 1) * W / 2, (s === 1 || s === 5 ? 1 : -1) * Hh / 2, t, Hh);
      }
    };
    // 시계는 방 안쪽(북쪽, −z)을 본다: 보는 사람 기준 왼쪽부터 = +x 쪽부터
    [['1', 0.17], ['2', 0.08], ['4', -0.08], ['7', -0.17]].forEach(([c, ox]) => digit(c as string, x + (ox as number)));
    seg(x, 0.022, t, t); seg(x, -0.022, t, t);
  }
  return glow;
}

function microwaveParts(): P.Part[] {
  const pp = (g: THREE.BufferGeometry, c: number): P.Part => ({ key: 'props', g: paint(g, c) });
  return [
    pp(at(box(0.36, 0.26, 0.5), 0, 0.13, 0), 0xdadcde),
    pp(at(box(0.01, 0.2, 0.32), -0.182, 0.13, -0.05), 0x24282e),
    pp(at(box(0.01, 0.2, 0.1), -0.182, 0.13, 0.19), 0xb6bac0),
  ];
}
