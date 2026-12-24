// 계단 통로(shaft): 한 층의 계단실을 만들고, 그 안에서 걷는 높이(groundAt)와 층 전환 지점을 계산한다.
//
// 구조(층 F 기준, 계단실 x0..x1 폭 3m, z -7.5..-1.5, 입구는 복도 쪽 z=-1.5):
//   입구 구역  z -2.5..-1.5  : 높이 0
//   계단 구역  z -5.58..-2.5 : 서쪽 W(F) = 올라가는 계단(0 → +dy), 동쪽 E(F-1) = 내려가는 계단(0 → -dy)   (dy = 층참 높이 = LAYOUT.MEZZ_DY 1.8)
//   upEast 계단(12/21 서쪽 계단 사진)은 좌우가 반대다: 아래 설명의 '서쪽 W'·'동쪽 E'를 '올라가는 쪽'·'내려가는 쪽'으로 읽는다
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
import { floorExtent } from '@sehwa/shared/layout';
import { themeOf, type FloorTheme } from './floorTheme';
import { cheerRisers } from './westDecor';

/** 중앙계단(층 가운데에 가장 가까운 계단): 계단참 청록 사선 칠 + 큰 흰 층 숫자 + 베이지 디딤판·남색 모서리 + 돌기 고무 타일(T5-17, SPACES '중앙계단 2층 계단참').
 *  모든 층이 같은 방식으로 그 층 숫자를 단다(가정 — REVIEW_QUEUE R-11) */
function isCentral(ctx: FloorCtx, s: StairInfo): boolean {
  const mid = floorExtent(ctx.floor) / 2;
  const best = [...ctx.floor.stairs].sort((a, c) => Math.abs((a.x0 + a.x1) / 2 - mid) - Math.abs((c.x0 + c.x1) / 2 - mid))[0];
  return !!best && Math.abs((best.x0 + best.x1) / 2 - s.cx) < 0.01;
}
const BEIGE = 0xd9ccb0, BEIGE_D = 0xb9ab8e, NAVY = 0x22305a;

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
  /** 올라가는 계단이 동쪽(shared StairRect.upEast) — 좌우 반대 */
  upEast: boolean;
}

export function makeStairInfo(rect: { x0: number; x1: number; z0: number; z1: number; upEast?: boolean }, hasUp: boolean, hasDown: boolean, upSelf: boolean, downSelf: boolean): StairInfo {
  const dy = LAYOUT.MEZZ_DY;
  const zE0 = rect.z1 - LAYOUT.STAIR_ENTRY_D;
  return {
    x0: rect.x0, x1: rect.x1, z0: rect.z0, z1: rect.z1, upEast: !!rect.upEast, cx: (rect.x0 + rect.x1) / 2, zE0, zE1: zE0 - STEPS * TREAD,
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
  const west = (x < s.cx) !== s.upEast, dy = s.dy;   // west = 올라가는 쪽
  if (z > s.zE1) {
    const h = ramp(s, z);
    if (west) return s.downSelf && s.hasDown && rel < -0.5 * dy ? -dy : s.hasUp ? h : 0;
    return s.upSelf && s.hasUp && rel > 0.5 * dy ? dy : s.hasDown ? -h : 0;
  }
  // 층참 구역
  // 맨 위층(올라가는 계단 없음): 서쪽 반쪽 입구는 벽으로 막혀 있지만, 혹시 층 바닥 높이로 들어와도 구덩이로 떨어지지 않게 한다(T3-51)
  if (!s.hasUp && s.hasDown && west && rel > -0.5 * dy) return 0;
  if (s.hasUp && s.hasDown) {
    // 발 높이를 모를 때(방금 이 층에 나타난 다른 학생, T5-106): 이 층 몫의 층참이 하나면 그것, 둘 다(2층)면 어느 쪽 계단에서 올라섰는가로 안다
    if (Number.isNaN(rel)) return s.upSelf !== !!s.downSelf ? (s.upSelf ? dy : -dy) : west ? -dy : dy;
    return Math.abs(rel - dy) <= Math.abs(rel + dy) ? dy : -dy;
  }
  return s.hasUp ? dy : s.hasDown ? -dy : 0;
}

/** 이 자리에서 층을 바꿔야 하나. 'up' = 위 층 월드로, 'down' = 아래 층 월드로(절대 높이는 그대로, 층 바닥 기준 rel 만 ∓3.6) */
export function stairLinkRel(s: StairInfo, x: number, z: number, rel: number): 'up' | 'down' | null {
  const west = (x < s.cx) !== s.upEast, lim = 0.9 * s.dy;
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

/** 층참 뒷벽에 난 반층 방(급식실·강당) 문의 x. own = 이 층 위 층참, down = 아래 층참(아래층 소속) */
export interface LobbyDoors { own: readonly number[]; down: readonly number[] }

/** 계단실 하나를 만든다. 벽(옆·뒤·앞)은 층 공통 벽 생성기가 y 0..CEIL_SHAFT 로 세우고, 여기서는 그 아래(구덩이)와 계단·층참·중앙 벽·천장을 그린다 */
export function buildShaft(ctx: FloorCtx, ch: Chunk, info: StairInfo, floorLabel: string, up: string, down: string, hasMezz: boolean, lobby: LobbyDoors = { own: [], down: [] }): void {
  const { FY, Y } = ctx;
  const b = ch.batch;
  const { x0, x1, cx, zE0, zE1, rise, steps, dy } = info;
  const treadD = info.tread;
  const zN = info.z0, zS = info.z1;
  const hw = (x1 - x0) / 2 - 0.06;                  // 한쪽 계단 폭
  /** 좌우 반전(upEast): 서쪽 기준으로 적은 x 를 cx 축으로 뒤집는다 */
  const mx = (x: number): number => (info.upEast ? 2 * cx - x : x);
  const xW = mx(x0 + hw / 2), xE = mx(x1 - hw / 2);   // xW = 올라가는 계단 줄, xE = 내려가는 계단 줄(upEast 면 서로 바뀐다)
  const zMid = (zE0 + zE1) / 2, runL = zE0 - zE1;
  const pitTop = -2 * dy;                            // 구덩이 바닥(아래 층 바닥) 높이
  const central = isCentral(ctx, info);
  const fk = ['2F', '3F', '4F'].includes(ctx.floor.id) ? 'floorCorr2' : 'floorCorr';   // 2~4층 = 회색 점박이 윤 타일(T5-17·T5-36)   // 입구 바닥 = 그 층 복도 바닥
  const landKey = central ? 'rubber' : 'floorCorr', entryKey = central ? 'rubber' : fk;
  /** 디딤판·챌판: 중앙계단은 밝은 베이지(정점색), 그 밖은 복도 바닥 재질 */
  const tread = (g: THREE.BufferGeometry, top = true) => central ? b.add('props', paint(g, top ? BEIGE : BEIGE_D, BEIGE_D)) : b.add('floorCorr', g);

  // 천장 · 입구 구역 바닥
  b.add('ceiling', at(box(x1 - x0, 0.12, zS - zN), cx, Y(CEIL_SHAFT) + 0.06, (zN + zS) / 2));
  b.add(entryKey, at(box(x1 - x0, 0.1, zS - zE0), cx, FY - 0.05, (zS + zE0) / 2));

  // 중앙 벽(두 계단 사이): 구덩이 바닥부터 천장까지
  const wallBot = info.hasDown ? FY + pitTop : FY - 0.3;
  b.add('wall', at(box(0.16, Y(CEIL_SHAFT) + 0.06 - wallBot, runL + 0.04), cx, (wallBot + Y(CEIL_SHAFT) + 0.06) / 2, zMid));   // 충돌·시야 선분은 shared layout walls(T3-1c)

  // 구덩이(아래 층 높이까지): 옆벽·뒷벽·앞벽 연장
  if (info.hasDown) {
    const d = -pitTop - 0.01;   // 윗면을 바닥보다 1cm 낮게: 입구 바닥과 같은 높이로 겹쳐 띠가 우글거렸다(T5-84)
    for (const wx of [x0, x1]) b.add('wall', at(box(T, d, zS - zN), wx, FY - 0.01 - d / 2, (zN + zS) / 2));
    b.add('wall', at(box(x1 - x0 + T, d, T), cx, FY - 0.01 - d / 2, zN));
    b.add('wall', at(box(x1 - x0, d, T), cx, FY - 0.01 - d / 2, zE0));
  }

  // ---- 계단 ----
  const wTread = hw;
  /** 올라가는 쪽(북쪽으로 갈수록 높아짐)과 내려가는 쪽 얇은 계단. y0 = 계단이 시작하는 바닥 높이(층 바닥 기준), dir +1 = 북쪽으로 오르막 */
  const thinFlight = (xc: number, y0: number, dir: 1 | -1): void => {
    for (let i = 0; i < steps; i++) {
      const top = y0 + dir * rise * (i + 1), zc = zE0 - treadD * (i + 0.5);
      tread(at(box(wTread, 0.1, treadD), xc, FY + top - 0.05, zc));
      const zf = dir > 0 ? zE0 - treadD * i : zE0 - treadD * (i + 1);   // 올라가는 쪽은 남쪽 끝, 내려가는 쪽은 북쪽 끝에 챌판
      tread(at(box(wTread, rise, 0.03), xc, FY + top + (dir > 0 ? -rise / 2 : rise / 2), zf), false);
      // 내려가는 계단은 위에서 보면 윗면만 보여 평평한 어두운 바닥 같다 — 단 모서리에 밝은 미끄럼 방지 띠를 둬 읽히게 한다(T3-37). 중앙계단은 남색 논슬립
      if (dir < 0) b.add('props', at(paint(box(wTread, 0.02, 0.05), central ? NAVY : 0x9aa0a8), xc, FY + top + 0.005, zf + 0.03));
      else if (central) b.add('props', at(paint(box(wTread, 0.02, 0.05), NAVY), xc, FY + top + 0.005, zf - 0.025));
    }
  };
  // 올라가는 서쪽 W(F): 속이 찬 계단(걷는 계단)
  if (info.hasUp) {
    for (let i = 0; i < steps; i++) {
      const z = zE0 - treadD * (i + 0.5), top = rise * (i + 1);
      tread(at(box(wTread, top, treadD), xW, FY + top / 2, z));
      b.add('props', at(paint(box(wTread, 0.02, 0.04), central ? NAVY : 0x4a5058), xW, FY + top + 0.005, z + treadD / 2 - 0.015));
    }
    if (ctx.floor.id === '5F') cheerRisers(ch, { xW, wTread, zE0, treadD, rise, steps, FY });                          // T5-38: 5→6층 앞판 응원 띠
    b.add(landKey, at(box(x1 - x0, 0.12, zE1 - zN), cx, FY + dy - 0.06, (zE1 + zN) / 2));                          // 위 층참(폭 전체)
    thinFlight(xE, 2 * dy, -1);                                                                                         // E(F): 위층 입구(+3.6)로 내려가는 쪽
    b.add(entryKey, at(box(x1 - x0, 0.1, zS - zE0), cx, FY + 2 * dy - 0.05, (zS + zE0) / 2));                       // 위층 입구 바닥
  } else {
    // 올라가는 계단 없음(맨 위층, T3-51): 서쪽 반쪽 입구를 천장까지 벽으로 막는다 — 밟고 들어가 떨어지는 길도, 위로 가는 계단도 없다
    b.add('wall', at(box(cx - x0, Y(CEIL_SHAFT) + 0.06 - FY, T), mx((x0 + cx) / 2), (FY + Y(CEIL_SHAFT) + 0.06) / 2, zE0 - T / 2));
    ctx.extraWalls.push({ a: { x: mx(x0 - 0.1), z: zE0 - T / 2 }, b: { x: cx, z: zE0 - T / 2 } });
  }
  // 내려가는 동쪽 E(F-1)
  if (info.hasDown) {
    thinFlight(xE, 0, -1);
    b.add(landKey, at(box(x1 - x0, 0.12, zE1 - zN), cx, FY - dy - 0.06, (zE1 + zN) / 2));                          // 아래 층참(폭 전체)
    thinFlight(xW, -2 * dy, 1);                                                                                         // W(F-1)
    b.add(entryKey, at(box(x1 - x0, 0.1, zS - zE0), cx, FY + pitTop - 0.05, (zS + zE0) / 2));                        // 아래층 입구 바닥
  } else {
    b.add(landKey, at(box(wTread, 0.1, zE0 - zN), xE, FY - 0.05, (zE0 + zN) / 2));                                  // 내려가는 계단 없음: 평평
  }

  // 난간: 중앙 벽 양쪽과 바깥벽 쪽에 경사를 따라가는 손잡이
  const ang = Math.atan2(rise, treadD), len = Math.hypot(runL, rise * steps);
  const rail = (x: number, y0: number, dir: 1 | -1): void => {
    const g = rbox(0.05, 0.045, len, 0.012); g.rotateX(dir > 0 ? ang : -ang);
    b.add('metal', g.translate(x, FY + y0 + dir * dy / 2 + 0.92, zMid));
    // 공중에 떠 보이지 않게 난간 기둥(3칸마다)
    for (let i = 1; i < steps; i += 3) b.add('metal', at(box(0.04, 1.0, 0.04), x, FY + y0 + dir * rise * (i + 0.5) + 0.42, zE0 - treadD * (i + 0.5)));
  };
  if (info.hasUp) { rail(mx(cx - 0.1), 0, 1); rail(mx(x0 + 0.06), 0, 1); rail(mx(cx + 0.1), 2 * dy, -1); rail(mx(x1 - 0.06), 2 * dy, -1); }
  if (info.hasDown) { rail(mx(cx + 0.1), 0, -1); rail(mx(x1 - 0.06), 0, -1); rail(mx(cx - 0.1), -2 * dy, 1); rail(mx(x0 + 0.06), -2 * dy, 1); }

  // 층참 창(하늘빛): 반층 방이 붙은 계단은 뒷벽에 문이 있어 창이 없다. 층참(+dy)에서 눈높이에 맞춘다
  if (!hasMezz && ctx.floor.id !== 'B1') {
    const wy = Math.min(2.9, dy + 1.1);
    b.add('skyWin', at(box(1.6, 1.0, 0.02), mx(x0 + hw / 2 + 0.2), Y(wy), zN + T / 2 + 0.01));   // 하늘 + 먼 지붕선(T5-2a r3: 단색 발광 판이었다)
    P.place(b, P.windowFrame(1.6, 1.0, 2, [], 0.06), mx(x0 + hw / 2 + 0.2), Y(wy - 0.5), zN + T / 2 + 0.03);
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
      b.add('skyWin', at(box(1.6, 1.0, 0.02), mx(x0 + hw / 2 + 0.2), Y(wy), zN + T / 2 + 0.01));   // 하늘 + 먼 지붕선(T5-2a r3: 단색 발광 판이었다)
      P.place(b, P.windowFrame(1.6, 1.0, 2, [], 0.06), mx(x0 + hw / 2 + 0.2), Y(wy - 0.5), zN + T / 2 + 0.03);
      glowWall(-dy, Math.min(2.9, dy + 1.1) - dy + 0.5);
    }
    // 내려가는 단 윗면: 아래 층참 빛이 단 끝(모서리)에 맺힌다. 아래로 갈수록 밝고, 단마다 모서리가 밝아 톱니처럼 읽힌다
    for (let i = 0; i < steps; i++) {
      const k = 0.35 + 0.65 * ((i + 1) / steps), top = -rise * (i + 1), zc = zE0 - treadD * (i + 0.5);
      const g = new THREE.PlaneGeometry(hw - 0.1, treadD - 0.02).rotateX(-Math.PI / 2);
      const uv = g.getAttribute('uv');
      for (let j = 0; j < uv.count; j++) uv.setY(j, uv.getY(j) > 0.5 ? k : 0.3 * k);   // v 1 = 북쪽(아래 단 쪽) 모서리
      ctx.stairGlow.push(g.translate(xE, Y(top) + 0.006, zc));
    }
  }

  centralStairPaint(ctx, ch, info, floorLabel, up, down, lobby);   // T5-36: 계단마다 그 층 색(중앙계단만이던 것을 모든 계단으로)

  // 층 표시판(복도 쪽 벽면)
  const t = textTexture([{ text: floorLabel, x: 128, y: 70, size: 96, color: '#2a2e35' }, { text: info.hasUp ? `↑ ${up}   ↓ ${down}` : `↓ ${down}`, x: 128, y: 170, size: 38, color: '#4a5058' }], 256, 220, '#ecebe6');
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.36), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, color: 0x74726c, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.22 }));
  plate.position.set(cx + 1.0 + 0.35, Y(1.6), zS + T / 2 + 0.01);
  ch.group.add(plate);

  ctx.stairs.push(info);
  void PAL;
}

/** 계단 벽 칠(T5-17 중앙계단 → T5-36 모든 계단·층마다 색): 계단 기울기를 따라가는 연한 판 + 그 위 진한 띠, 층참 뒷벽의 큰 사선 면, 큰 층 숫자(판 위).
 *  한 층 월드가 보여 주는 계단 통로(아래층 입구 ~ 위층 입구)를 모두 칠한다 — 위·아래 층 월드와 같은 높이에 같은 무늬가 오도록 높이 L(층 바닥) 기준 반복.
 *  각 높이의 색은 그 높이의 층 색(아래 = down, 위 = up) */
function centralStairPaint(ctx: FloorCtx, ch: Chunk, s: StairInfo, own: string, up: string, down: string, lobby: LobbyDoors): void {
  const b = ch.batch, { x0, x1, zE0, zE1, dy } = s, zN = s.z0, zS = s.z1;
  const FY = ctx.FY, H = 3.6;
  const xW0 = x0 + T / 2 + 0.004, xE0 = x1 - T / 2 - 0.004, zB = zN + T / 2 + 0.004;
  // xW·nW = 올라가는 계단 옆벽 면과 그 벽이 보는 방향, xE·nE = 내려가는 쪽(upEast 면 좌우가 바뀐다)
  const xW = s.upEast ? xE0 : xW0, xE = s.upEast ? xW0 : xE0, nW: 1 | -1 = s.upEast ? -1 : 1, nE: 1 | -1 = s.upEast ? 1 : -1;
  const mx = (x: number): number => (s.upEast ? x0 + x1 - x : x);
  const thDown = themeOf(down), thOwn = themeOf(own), thUp = themeOf(up);
  const thAt = (k: number): FloorTheme => (k < 0 ? thDown : k > 0 ? thUp : thOwn);
  /** 옆벽 판(벽 면 x, 벽 안쪽을 보는 방향 nx): (z, y) 꼭짓점 다각형 */
  const sidePoly = (x: number, nx: 1 | -1, pts: [number, number][], col: number) => {
    const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))));
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) { const u = pos.getX(i), v = pos.getY(i); pos.setXYZ(i, x, v, u); }
    b.add('props', paint(fixWinding(g, nx), col));
  };
  /** 계단 한 줄(입구 L → 층참 Lz)을 따라가는 연한 판(높이 1.0) + 진한 띠(0.14) */
  const flight = (x: number, nx: 1 | -1, L: number, Lz: number, th: FloorTheme) => {
    const top = (z: number) => (z >= zE0 ? L : z <= zE1 ? Lz : L + (Lz - L) * (zE0 - z) / (zE0 - zE1)) + 1.0;
    const zs = [zS - T / 2, zE0, zE1, zN + T / 2];
    const bottom = zs.map((z) => [z, top(z) - 1.1] as [number, number]).reverse();
    sidePoly(x, nx, [...zs.map((z) => [z, top(z)] as [number, number]), ...bottom], th.stairPale);
    sidePoly(x + nx * 0.001, nx, [...zs.map((z) => [z, top(z) + 0.14] as [number, number]), ...zs.map((z) => [z, top(z)] as [number, number]).reverse()], th.strong);
  };
  for (const k of [-1, 0, 1]) {
    const L = FY + k * H, th = thAt(k);
    flight(xW, nW, L, L + dy, th);   // 올라가는 계단 쪽 벽
    flight(xE, nE, L, L - dy, th);   // 내려가는 계단 쪽 벽
  }
  // 층참 뒷벽(북쪽 벽 안쪽 면, 문이 없는 벽만): 아래 연한 판(창 아래까지) + 동쪽 큰 사선 면(창을 피해). landFull(4층) = 뒷벽을 진한 색으로 통으로
  const lands: [number, FloorTheme][] = [[FY - dy, thDown], [FY + dy, thOwn], [FY - dy - H, thDown], [FY + dy + H, thUp]];
  for (const [land, th] of lands) {
    const back = (pts: [number, number][], col: number, dz = 0) => {
      const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))));
      b.add('props', paint(g.translate(0, 0, zB + dz), col));
    };
    // 문이 난 벽(급식실·강당 앞 로비)은 칠하지 않는다: 흰 벽 + 걸레받이만(SPACES '학생식당 2F·3F', '강당입구 4F').
    //   전에는 벽을 통째로 칠해 강당 문이 붉은 면 뒤로 사라지고 급식실 문은 사선 면에 반쯤 가렸다(12/23 선생님 제보)
    const doors = land === FY + dy ? lobby.own : land === FY - dy ? lobby.down : [];
    if (doors.length) {
      const hall = land === FY + dy ? own === '4F' : down === '4F', xs = [x0 + T / 2, ...[...doors].sort((p, q) => p - q).flatMap((x) => [x - 0.56, x + 0.56]), x1 - T / 2];
      for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1]! - xs[i]! > 0.03) back([[xs[i]!, land], [xs[i + 1]!, land], [xs[i + 1]!, land + 0.12], [xs[i]!, land + 0.12]], hall ? (i === 0 ? themeOf('5F').strong : themeOf('4F').strong) : themeOf('3F').strong);
      continue;
    }
    back([[x0, land - 0.1], [x1, land - 0.1], [x1, land + 0.55], [x0, land + 0.55]], th.stairPale);
    back([[x0, land + 0.55], [x1, land + 0.55], [x1, land + 0.69], [x0, land + 0.69]], th.strong, 0.001);
    if (th.landFull) back([[x0, land + 0.69], [x1, land + 0.69], [x1, land + 2.9], [x0, land + 2.9]], th.strong, 0.001);
    else back([[mx(x1 - 1.15), land + 0.69], [mx(x1 - T / 2), land + 0.69], [mx(x1 - T / 2), land + 2.9]], th.strong, 0.001);
  }
  // 가운데 기둥(두 계단 사이 벽의 남쪽 끝 면): 이 층 진한 색
  {
    const yb = s.hasDown ? FY - 2 * dy : FY - 0.3;
    b.add('props', paint(at(box(0.17, FY + CEIL_SHAFT - yb, 0.006), s.cx, (yb + FY + CEIL_SHAFT) / 2, zE0 + 0.024), thOwn.strong));
  }
  // 큰 층 숫자(높이 0.8m, 굵은 고딕): 층마다 입구 동쪽 벽 + 오르는 계단 위 서쪽 벽. 위·아래 층 것도 그 높이에 같이 그린다. 2층 외에는 그 층 색 판 위
  const num = (l: string) => (l === '옥상' || !l ? '' : l.replace('F', ''));
  const levels = [{ k: -1, t: num(down), id: down }, { k: 0, t: num(own), id: own }, { k: 1, t: s.hasUp ? num(up) : '', id: up }].filter((q) => q.t);
  const texts = [...new Set(levels.map((q) => q.t))];
  if (!texts.length) return;
  let tex: THREE.Texture | null = null;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas'); cv.width = 128 * texts.length; cv.height = 152;
    const g = cv.getContext('2d') as CanvasRenderingContext2D;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    texts.forEach((t, i) => {
      const th = themeOf(levels.find((q) => q.t === t)!.id);
      if (th.plate !== null) { g.fillStyle = '#' + th.plate.toString(16).padStart(6, '0'); g.fillRect(128 * i + 2, 2, 124, 148); }
      g.fillStyle = th.ink;
      g.font = `900 ${t.length > 1 ? 104 : 136}px 'Pretendard', 'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif`; g.fillText(t, 64 + 128 * i, 82);
    });
    const ct = new THREE.CanvasTexture(cv); ct.colorSpace = THREE.SRGBColorSpace; ct.anisotropy = 4; tex = ct;
  }
  const geos: THREE.BufferGeometry[] = [];
  const quad = (i: number, w: number, h: number) => {
    const g = new THREE.PlaneGeometry(w, h), uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let j = 0; j < uv.count; j++) uv.setX(j, (i + uv.getX(j)) / texts.length);
    return g;
  };
  for (const q of levels) {
    const L = FY + q.k * H, i = texts.indexOf(q.t);
    geos.push(quad(i, 0.62, 0.74).rotateY(nE * Math.PI / 2).translate(xE + nE * 0.003, L + 1.45, (zS - T / 2 + zE0) / 2));   // 입구 옆 내려가는 쪽 벽(계단실 안을 본다)
    geos.push(quad(i, 0.62, 0.74).rotateY(nW * Math.PI / 2).translate(xW + nW * 0.003, L + 2.25, zE0 - 0.85));             // 오르는 계단 위 벽
  }
  const merged = geos.length ? mergeGeo(geos) : null;
  if (!merged) return;
  const m = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.3, roughness: 0.9, color: 0xdcdcd6, depthWrite: false }));
  m.name = `stair-numbers-${own}`; m.renderOrder = 2;
  ch.group.add(m);
}

/** ShapeGeometry 를 옆벽에 세웠을 때 앞면이 계단 쪽을 보도록 감기 방향을 맞춘다 */
function fixWinding(g: THREE.BufferGeometry, n: 1 | -1): THREE.BufferGeometry {
  g.computeVertexNormals();
  const nr = g.getAttribute('normal') as THREE.BufferAttribute;
  if (Math.sign(nr.getX(0)) !== n && g.index) {
    const ix = g.index.array as Uint16Array | Uint32Array;
    for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]!; ix[i + 1] = ix[i + 2]!; ix[i + 2] = t; }
    g.index.needsUpdate = true;
    g.computeVertexNormals();
  }
  return g;
}

function mergeGeo(gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [];
  for (const g of gs) {
    const base = pos.length / 3, gi = g.index!;
    pos.push(...(g.getAttribute('position').array as Float32Array));
    uv.push(...(g.getAttribute('uv').array as Float32Array));
    nor.push(...(g.getAttribute('normal').array as Float32Array));
    for (let i = 0; i < gi.count; i++) idx.push(base + gi.getX(i));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setIndex(idx);
  out.computeBoundingSphere();
  return out;
}
