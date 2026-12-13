// 계단 통로(shaft): 한 층의 계단실을 만들고, 그 안에서 걷는 높이(groundAt)와 층 전환 지점을 계산한다.
//
// 구조(층 F 기준, 계단실 x0..x1 폭 3m, z -7.5..-1.5, 입구는 복도 쪽 z=-1.5):
//   입구 구역  z -2.5..-1.5  : 높이 0
//   계단 구역  z -5.58..-2.5 : 서쪽 W(F) = 올라가는 계단(0 → +dy), 동쪽 E(F-1) = 내려가는 계단(0 → -dy)   (dy = 층참 높이 = LAYOUT.MEZZ_DY 1.8)
//   층참 구역  z -7.5..-5.58 : 폭 전체. 위 층참(+dy)·아래 층참(-dy)
//   한 층참은 아래 층 F와 위 층 F+1이 같은 높이로 공유한다. 그래서 층 F의 월드에는 W(F)·E(F-1)(걷는 계단)와 함께
//   E(F)(위층 동쪽, 층참 +dy → +3.6)·W(F-1)(아래층 서쪽, -3.6 → 층참 -dy)도 그려, 계단 통로 전체가 이어져 보이게 한다.
// 층참의 주인(어느 층 월드가 그 층참 위를 걷게 하나) — shared nav 와 같다:
//   반층 방(급식실·강당)이 붙은 층참 = 아래 층(F)이 주인(CONTRACTS 2절: 반층 방 안은 아래 층). 그 밖 = 위 층(F+1)이 주인.
import * as THREE from 'three';
import { LAYOUT } from '@sehwa/shared/constants';
import { PAL } from '../art/palette';
import { box, rbox, paint, at, textTexture } from '../art/geo';
import * as P from '../art/props';
import type { Chunk, FloorCtx } from './ctx';
import { T, CEIL_SHAFT, STEPS, TREAD } from './dims';

export interface StairInfo {
  x0: number; x1: number; z0: number; z1: number;
  cx: number;
  /** 계단 구역 남쪽 끝(입구 구역 경계)과 북쪽 끝(층참 경계) z */
  zE0: number; zE1: number;
  rise: number; tread: number; steps: number;
  /** 층참 높이(층 바닥 기준 절댓값) */
  dy: number;
  hasUp: boolean; hasDown: boolean;
  /** 위(아래) 층참을 이 층의 월드가 주인으로 걷는가 */
  upSelf: boolean; downSelf: boolean;
}

export function makeStairInfo(rect: { x0: number; x1: number; z0: number; z1: number }, hasUp: boolean, hasDown: boolean, upSelf: boolean, downSelf: boolean): StairInfo {
  const dy = LAYOUT.MEZZ_DY;
  const zE0 = rect.z1 - LAYOUT.STAIR_ENTRY_D;
  return {
    ...rect, cx: (rect.x0 + rect.x1) / 2, zE0, zE1: zE0 - STEPS * TREAD,
    rise: dy / STEPS, tread: TREAD, steps: STEPS, dy, hasUp, hasDown, upSelf, downSelf,
  };
}

/** 계단 구역의 연속 경사 높이(0..dy). 단 윗면의 평균을 따라가게 반 단 보정 */
function ramp(s: StairInfo, z: number): number {
  const t = Math.min(s.steps, Math.max(0, (s.zE0 - z) / s.tread));
  return Math.min(s.dy, s.rise * (t + 0.5 * Math.min(1, t)));
}

/** 계단실 안 (x,z) 의 바닥 높이(층 바닥 기준). rel = 발 높이(층 바닥 기준), 층참 구역·갈림길에서 가까운 면을 고른다 */
export function stairGroundRel(s: StairInfo, x: number, z: number, rel = NaN): number {
  if (z >= s.zE0) return 0;
  const west = x < s.cx, dy = s.dy;
  if (z > s.zE1) {
    const h = ramp(s, z);
    if (west) return s.downSelf && s.hasDown && rel < -0.5 * dy ? -dy : s.hasUp ? h : 0;
    return s.upSelf && s.hasUp && rel > 0.5 * dy ? dy : s.hasDown ? -h : 0;
  }
  // 층참 구역
  // 맨 위층(올라가는 계단 없음): 서쪽 반쪽 입구는 벽으로 막혀 있지만, 혹시 층 바닥 높이로 들어와도 구덩이로 떨어지지 않게 한다(T3-51)
  if (!s.hasUp && s.hasDown && x < s.cx && rel > -0.5 * dy) return 0;
  if (s.hasUp && s.hasDown) return Number.isNaN(rel) || Math.abs(rel - dy) <= Math.abs(rel + dy) ? dy : -dy;
  return s.hasUp ? dy : s.hasDown ? -dy : 0;
}

/** 이 자리에서 층을 바꿔야 하나. 'up' = 위 층 월드로, 'down' = 아래 층 월드로(절대 높이는 그대로, 층 바닥 기준 rel 만 ∓3.6) */
export function stairLinkRel(s: StairInfo, x: number, z: number, rel: number): 'up' | 'down' | null {
  const west = x < s.cx, lim = 0.9 * s.dy;
  if (s.hasUp) {
    if (!s.upSelf && west && z <= s.zE1 && rel >= lim) return 'up';
    if (s.upSelf && !west && z > s.zE1 && rel >= lim) return 'up';
  }
  if (s.hasDown) {
    if (!s.downSelf && !west && z <= s.zE1 && rel <= -lim) return 'down';
    if (s.downSelf && west && z > s.zE1 && rel <= -lim) return 'down';
  }
  return null;
}

/** 계단실 하나를 만든다. 벽(옆·뒤·앞)은 층 공통 벽 생성기가 y 0..CEIL_SHAFT 로 세우고, 여기서는 그 아래(구덩이)와 계단·층참·중앙 벽·천장을 그린다 */
export function buildShaft(ctx: FloorCtx, ch: Chunk, info: StairInfo, floorLabel: string, up: string, down: string, hasMezz: boolean): void {
  const { FY, Y } = ctx;
  const b = ch.batch;
  const { x0, x1, cx, zE0, zE1, rise, tread, steps, dy } = info;
  const zN = info.z0, zS = info.z1;
  const hw = (x1 - x0) / 2 - 0.06;                  // 한쪽 계단 폭
  const xW = x0 + hw / 2, xE = x1 - hw / 2;
  const zMid = (zE0 + zE1) / 2, runL = zE0 - zE1;
  const pitTop = -2 * dy;                            // 구덩이 바닥(아래 층 바닥) 높이

  // 천장 · 입구 구역 바닥
  b.add('ceiling', at(box(x1 - x0, 0.12, zS - zN), cx, Y(CEIL_SHAFT) + 0.06, (zN + zS) / 2));
  b.add('floorCorr', at(box(x1 - x0, 0.1, zS - zE0), cx, FY - 0.05, (zS + zE0) / 2));

  // 중앙 벽(두 계단 사이): 구덩이 바닥부터 천장까지
  const wallBot = info.hasDown ? FY + pitTop : FY - 0.3;
  b.add('wall', at(box(0.16, Y(CEIL_SHAFT) + 0.06 - wallBot, runL + 0.04), cx, (wallBot + Y(CEIL_SHAFT) + 0.06) / 2, zMid));   // 충돌·시야 선분은 shared layout walls(T3-1c)

  // 구덩이(아래 층 높이까지): 옆벽·뒷벽·앞벽 연장
  if (info.hasDown) {
    const d = -pitTop;
    for (const wx of [x0, x1]) b.add('wall', at(box(T, d, zS - zN), wx, FY - d / 2, (zN + zS) / 2));
    b.add('wall', at(box(x1 - x0 + T, d, T), cx, FY - d / 2, zN));
    b.add('wall', at(box(x1 - x0, d, T), cx, FY - d / 2, zE0));
  }

  // ---- 계단 ----
  const wTread = hw;
  /** 올라가는 쪽(북쪽으로 갈수록 높아짐)과 내려가는 쪽 얇은 계단. y0 = 계단이 시작하는 바닥 높이(층 바닥 기준), dir +1 = 북쪽으로 오르막 */
  const thinFlight = (xc: number, y0: number, dir: 1 | -1): void => {
    for (let i = 0; i < steps; i++) {
      const top = y0 + dir * rise * (i + 1), zc = zE0 - tread * (i + 0.5);
      b.add('floorCorr', at(box(wTread, 0.1, tread), xc, FY + top - 0.05, zc));
      const zf = dir > 0 ? zE0 - tread * i : zE0 - tread * (i + 1);   // 올라가는 쪽은 남쪽 끝, 내려가는 쪽은 북쪽 끝에 챌판
      b.add('floorCorr', at(box(wTread, rise, 0.03), xc, FY + top + (dir > 0 ? -rise / 2 : rise / 2), zf));
      // 내려가는 계단은 위에서 보면 윗면만 보여 평평한 어두운 바닥 같다 — 단 모서리에 밝은 미끄럼 방지 띠를 둬 읽히게 한다(T3-37)
      if (dir < 0) b.add('props', at(paint(box(wTread, 0.02, 0.05), 0x9aa0a8), xc, FY + top + 0.005, zf + 0.03));
    }
  };
  // 올라가는 서쪽 W(F): 속이 찬 계단(걷는 계단)
  if (info.hasUp) {
    for (let i = 0; i < steps; i++) {
      const z = zE0 - tread * (i + 0.5), top = rise * (i + 1);
      b.add('floorCorr', at(box(wTread, top, tread), xW, FY + top / 2, z));
      b.add('props', at(paint(box(wTread, 0.02, 0.04), 0x4a5058), xW, FY + top + 0.005, z + tread / 2 - 0.02));
    }
    b.add('floorCorr', at(box(x1 - x0, 0.12, zE1 - zN), cx, FY + dy - 0.06, (zE1 + zN) / 2));                          // 위 층참(폭 전체)
    thinFlight(xE, 2 * dy, -1);                                                                                         // E(F): 위층 입구(+3.6)로 내려가는 쪽
    b.add('floorCorr', at(box(x1 - x0, 0.1, zS - zE0), cx, FY + 2 * dy - 0.05, (zS + zE0) / 2));                       // 위층 입구 바닥
  } else {
    // 올라가는 계단 없음(맨 위층, T3-51): 서쪽 반쪽 입구를 천장까지 벽으로 막는다 — 밟고 들어가 떨어지는 길도, 위로 가는 계단도 없다
    b.add('wall', at(box(cx - x0, Y(CEIL_SHAFT) + 0.06 - FY, T), (x0 + cx) / 2, (FY + Y(CEIL_SHAFT) + 0.06) / 2, zE0 - T / 2));
    ctx.extraWalls.push({ a: { x: x0 - 0.1, z: zE0 - T / 2 }, b: { x: cx, z: zE0 - T / 2 } });
  }
  // 내려가는 동쪽 E(F-1)
  if (info.hasDown) {
    thinFlight(xE, 0, -1);
    b.add('floorCorr', at(box(x1 - x0, 0.12, zE1 - zN), cx, FY - dy - 0.06, (zE1 + zN) / 2));                          // 아래 층참(폭 전체)
    thinFlight(xW, -2 * dy, 1);                                                                                         // W(F-1)
    b.add('floorCorr', at(box(x1 - x0, 0.1, zS - zE0), cx, FY + pitTop - 0.05, (zS + zE0) / 2));                        // 아래층 입구 바닥
  } else {
    b.add('floorCorr', at(box(wTread, 0.1, zE0 - zN), xE, FY - 0.05, (zE0 + zN) / 2));                                  // 내려가는 계단 없음: 평평
  }

  // 난간: 중앙 벽 양쪽과 바깥벽 쪽에 경사를 따라가는 손잡이
  const ang = Math.atan2(rise, tread), len = Math.hypot(runL, rise * steps);
  const rail = (x: number, y0: number, dir: 1 | -1): void => {
    const g = rbox(0.05, 0.045, len, 0.012); g.rotateX(dir > 0 ? ang : -ang);
    b.add('metal', g.translate(x, FY + y0 + dir * dy / 2 + 0.92, zMid));
    // 공중에 떠 보이지 않게 난간 기둥(3칸마다)
    for (let i = 1; i < steps; i += 3) b.add('metal', at(box(0.04, 1.0, 0.04), x, FY + y0 + dir * rise * (i + 0.5) + 0.42, zE0 - tread * (i + 0.5)));
  };
  if (info.hasUp) { rail(cx - 0.1, 0, 1); rail(x0 + 0.06, 0, 1); rail(cx + 0.1, 2 * dy, -1); rail(x1 - 0.06, 2 * dy, -1); }
  if (info.hasDown) { rail(cx + 0.1, 0, -1); rail(x1 - 0.06, 0, -1); rail(cx - 0.1, -2 * dy, 1); rail(x0 + 0.06, -2 * dy, 1); }

  // 층참 창(하늘빛): 반층 방이 붙은 계단은 뒷벽에 문이 있어 창이 없다. 층참(+dy)에서 눈높이에 맞춘다
  if (!hasMezz && ctx.floor.id !== 'B1') {
    const wy = Math.min(2.9, dy + 1.1);
    b.add('skyWin', at(box(1.6, 1.0, 0.02), x0 + hw / 2 + 0.2, Y(wy), zN + T / 2 + 0.01));   // 하늘 + 먼 지붕선(T5-2a r3: 단색 발광 판이었다)
    P.place(b, P.windowFrame(1.6, 1.0, 2, [], 0.06), x0 + hw / 2 + 0.2, Y(wy - 0.5), zN + T / 2 + 0.03);
  }
  // 옅은 하늘빛(복도 끝 '빛의 문' 구도)
  if (ctx.floor.id !== 'B1') for (const dz of [1.4, 2.6, 3.8]) ctx.stairGlow.push(new THREE.PlaneGeometry(x1 - x0 - 0.2, 3.4).translate(cx, Y(1.7), -1.5 - dz));

  // ---- 아래 층참이 보이게(T3-41): 내려가는 계단은 위에서 윗면만 보여 어두운 구덩이 같았다 ----
  // 아래 층참(−dy)에도 그 층참의 빛을 그린다: 지상 층참 = 창(아래층 월드와 같은 자리), B1 층참(창 없음) = 벽 비상등.
  // B1 월드에서는 위 층참(+dy)이 같은 B1 층참이므로 비상등을 단다. 점광 없이 발광면 + 가산 번짐(stairGlow)만
  const glowWall = (land: number, peak: number) => {   // 층참 뒷벽 번짐(빛 높이 peak에서 가장 밝고 위아래로 옅어짐) + 층참 바닥 번짐(뒷벽 쪽이 밝음)
    const wz = zN + T / 2 + 0.02, up = 0.6;   // 층참 위 머리 공간은 3m 넘게 비어 있다
    ctx.stairGlow.push(new THREE.PlaneGeometry(x1 - x0 - 0.2, peak).translate(cx, Y(land + peak / 2), wz));
    const g = new THREE.PlaneGeometry(x1 - x0 - 0.2, up), uv = g.getAttribute('uv');
    for (let j = 0; j < uv.count; j++) uv.setY(j, 1 - uv.getY(j));   // 위로 갈수록 옅게
    ctx.stairGlow.push(g.translate(cx, Y(land + peak + up / 2), wz));
    ctx.stairGlow.push(new THREE.PlaneGeometry(x1 - x0 - 0.2, zE1 - zN - 0.2).rotateX(-Math.PI / 2).translate(cx, Y(land) + 0.008, (zE1 + zN) / 2));
  };
  const emergencyLamp = (land: number) => {
    const y = Y(land + 2.15), z = zN + T / 2;
    b.add('props', at(paint(rbox(0.36, 0.12, 0.08, 0.015), 0xe4e2da), cx, y, z + 0.04));
    for (const e of [-1, 1]) b.add('moonGlow', at(box(0.09, 0.05, 0.02), cx + e * 0.1, y - 0.02, z + 0.085));
    glowWall(land, 2.1);
  };
  if (ctx.floor.id === 'B1' && info.hasUp) emergencyLamp(dy);
  if (info.hasDown) {
    if (down === 'B1') emergencyLamp(-dy);
    else if (info.downSelf) {
      const wy = Math.min(2.9, dy + 1.1) - 2 * dy;
      b.add('skyWin', at(box(1.6, 1.0, 0.02), x0 + hw / 2 + 0.2, Y(wy), zN + T / 2 + 0.01));   // 하늘 + 먼 지붕선(T5-2a r3: 단색 발광 판이었다)
      P.place(b, P.windowFrame(1.6, 1.0, 2, [], 0.06), x0 + hw / 2 + 0.2, Y(wy - 0.5), zN + T / 2 + 0.03);
      glowWall(-dy, Math.min(2.9, dy + 1.1) - dy + 0.5);
    }
    // 내려가는 단 윗면: 아래 층참 빛이 단 끝(모서리)에 맺힌다. 아래로 갈수록 밝고, 단마다 모서리가 밝아 톱니처럼 읽힌다
    for (let i = 0; i < steps; i++) {
      const k = 0.35 + 0.65 * ((i + 1) / steps), top = -rise * (i + 1), zc = zE0 - tread * (i + 0.5);
      const g = new THREE.PlaneGeometry(hw - 0.1, tread - 0.02).rotateX(-Math.PI / 2);
      const uv = g.getAttribute('uv');
      for (let j = 0; j < uv.count; j++) uv.setY(j, uv.getY(j) > 0.5 ? k : 0.3 * k);   // v 1 = 북쪽(아래 단 쪽) 모서리
      ctx.stairGlow.push(g.translate(xE, Y(top) + 0.006, zc));
    }
  }

  // 층 표시판(복도 쪽 벽면)
  const t = textTexture([{ text: floorLabel, x: 128, y: 70, size: 96, color: '#2a2e35' }, { text: info.hasUp ? `↑ ${up}   ↓ ${down}` : `↓ ${down}`, x: 128, y: 170, size: 38, color: '#4a5058' }], 256, 220, '#ecebe6');
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.36), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, color: 0x74726c, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.22 }));
  plate.position.set(cx + 1.0 + 0.35, Y(1.6), zS + T / 2 + 0.01);
  ch.group.add(plate);

  ctx.stairs.push(info);
  void PAL;
}
