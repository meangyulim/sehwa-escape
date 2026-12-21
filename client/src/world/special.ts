// 특별실 꾸미기(SPACES 문서 대로): 교무실·실험실·음악실·도서관·컴퓨터실·방송실·매점·시청각실·자습실·에듀테크실·미술실·보건실·휴게실·창고·현관.
// 교실·화장실·이름 없는 방은 rooms.ts. 모든 모양은 art 의 박스·원기둥 조합(새 화풍 없음), 반복 가구는 InstancedMesh(furn.inst).
import * as THREE from 'three';
import { PAL } from '../art/palette';
import { Batch, box, rbox, cyl, sphere, paint, at, textTexture, holedWall } from '../art/geo';
import * as P from '../art/props';
import type { RoomLayout } from '@sehwa/shared/types';
import { WORLD } from '@sehwa/shared/constants';
import type { Chunk, FloorCtx } from './ctx';
import { CEIL_CLASS, DOOR_H, T, WIN_S } from './dims';
import { blk, sq, solid, blob, inst, face, lights, glowPlane, glowSpot, clueLamp, makeRm, type Rm, type Xf } from './furn';
import { holdCenter, holdSeatsIn, isHoldRoom, seatFacing } from './hold';
import { partitionGeom } from './partition';
import { B1_BUILDERS } from './roomsB1';
import { mergeAll } from './util';
import { officeInterior2F } from './holdOffice2f';
import {
  a4Tower, anatomyModel, attendanceRack, binderCabinet, boxStack, paperBundle, coatStand, confTable, copier, doorLockSign, emotionPoster, keyHooks, microwave, miniFridge, mugTray,
  paperCutter, plasterBust, reagentCabinet, roundTableSet, safeBox, waterPurifier, wallTV, whiteboard, circuitDemo,
  balloonBag, dialNote, dropperSign, musicNote, pianoKeyTag, coffeeMachine, cupTower, rolledBanners, simpleChair, tissueAndCups,
} from './kit';

const part = (key: string, g: THREE.BufferGeometry): P.Part => ({ key, g });
const pp = (g: THREE.BufferGeometry, c: number, bottom?: number): P.Part => part('props', paint(g, c, bottom));
const BOOKS = [0xd8c8a8, 0x8aa4c8, 0xc87a6a, 0xa8c08a, 0x6a7a9a, 0xe8dcc8, 0xb88a5a, 0x7a9a8a];

/** 사무용 메시 의자(앞 = -x, 등받이 +x) */
function meshChair(color = 0x2f343c): P.Part[] {
  return [
    at0(pp(rbox(0.46, 0.06, 0.46, 0.02), color), 0, 0.46, 0),
    at0(pp(rbox(0.05, 0.5, 0.44, 0.02), color), 0.22, 0.72, 0),
    at0(pp(cyl(0.025, 0.025, 0.4, 6), 0x6b7078), 0, 0.22, 0),
    at0(pp(cyl(0.26, 0.26, 0.03, 8), 0x3a3f47), 0, 0.03, 0),
  ];
}
function at0(p: P.Part, x: number, y: number, z: number): P.Part { return { key: p.key, g: at(p.g, x, y, z) }; }

/** 교무실 의자: 회색 방석·등판 + 흰 등판 테두리 + 팔걸이(기둥 + 받침)(앞 = -x, 등받이 +x). 각진 상자 위주(삼각형 절약) */
function officeChair(): P.Part[] {
  const G = 0x868c94, W = 0xe2e4e6, D = 0x4a4f57;
  return [
    at0(pp(box(0.46, 0.07, 0.46), 0x7c828a), 0, 0.47, 0),
    at0r(pp(box(0.05, 0.46, 0.42), G, 0x737981), 0.22, 0.8, 0, 0, 0, -0.12),              // 등판(살짝 뒤로 기움)
    at0r(pp(box(0.03, 0.42, 0.03), W), 0.25, 0.79, -0.215, 0, 0, -0.12),                 // 흰 테두리(양옆)
    at0r(pp(box(0.03, 0.42, 0.03), W), 0.25, 0.79, 0.215, 0, 0, -0.12),
    at0(pp(box(0.03, 0.3, 0.05), W), 0.22, 0.58, 0),                                       // 등판 받침
    ...[-1, 1].flatMap((sz) => [
      at0(pp(box(0.03, 0.2, 0.03), D), 0.06, 0.58, sz * 0.235),                             // 팔걸이 기둥
      at0(pp(box(0.24, 0.025, 0.055), D), 0.02, 0.69, sz * 0.235),                          // 팔걸이 받침
    ]),
    at0(pp(cyl(0.025, 0.025, 0.4, 6), 0xb8bcc2), 0, 0.23, 0),
    at0(pp(cyl(0.27, 0.27, 0.03, 5), D), 0, 0.04, 0),
  ];
}

/** 교무실 칸막이 책상 한 자리(T3-43, SPACES office '실제 모습'): 1.4(z)×0.7(x) 흰 상판, 앞(-x)과 한쪽 옆(-z)에 낮은 청회색 천 칸막이
 *  (흰 알루미늄 테두리·윗면, 바닥에서 1.2m), 칸막이에 메모·작은 화이트보드·시간표, 모니터(v = 1: 한 대는 세로), 키보드·전화·서류 꽂이·탁상 달력.
 *  앉는 사람은 +x 쪽에서 -x 를 본다. 섬에서는 마주 보는 두 자리의 앞 칸막이가 등을 맞댄다 */
function deskUnit(chair = true, v = 0): P.Part[] {
  const FAB = PAL.screenFab, TRIM = PAL.trimWhite, top = 0.74;
  const p: P.Part[] = [
    at0(pp(box(0.66, 0.03, 1.38), PAL.deskWhite), 0.02, top - 0.015, 0),                   // 흰 상판
    at0(pp(box(0.6, 0.71, 0.03), 0xd5d7da), 0.03, 0.355, 0.67),                            // 옆 다리판
    at0(pp(box(0.42, 0.58, 0.42), 0xdcdee1, 0xb4b8bd), -0.02, 0.29, -0.43),                // 이동 서랍
    // 앞 칸막이(바닥~1.2m): 천 판(아래로 갈수록 짙게) + 흰 윗면 + 양 끝 기둥
    at0(pp(box(0.03, 1.12, 1.34), FAB, 0x7f8b98), -0.335, 0.62, 0),
    at0(pp(box(0.045, 0.025, 1.42), TRIM), -0.335, 1.19, 0),
    at0(pp(box(0.045, 1.2, 0.025), TRIM), -0.335, 0.6, 0.7),
    at0(pp(box(0.045, 1.2, 0.025), TRIM), -0.335, 0.6, -0.7),
    // 옆 칸막이(-z, 상판 위만, 앉는 쪽 끝은 열림)
    at0(pp(box(0.5, 0.4, 0.025), FAB, 0x8c98a5), -0.08, top + 0.2, -0.7),
    at0(pp(box(0.52, 0.025, 0.04), TRIM), -0.08, top + 0.41, -0.7),
    // 칸막이에 붙은 것: 작은 화이트보드 · 시간표 · 자석 메모
    at0(pp(box(0.006, 0.22, 0.34), 0xf6f6f2), -0.318, 1.0, 0.36),
    at0(pp(box(0.006, 0.2, 0.15), 0xf1ede2), -0.318, 1.02, -0.05),
    at0(pp(box(0.006, 0.07, 0.07), 0xf2d86a), -0.317, 0.9, -0.22),
    at0(pp(box(0.006, 0.07, 0.07), 0xf0b8c8), -0.317, 1.05, -0.31),
    // 키보드(모니터 받침은 모니터마다 아래 mon 에서)
    at0(pp(box(0.14, 0.014, 0.42), 0x2a2e35), 0.08, top + 0.007, 0.0),
    // 유선 전화 · 서류 꽂이(바인더 셋) · 탁상 달력
    at0(pp(box(0.18, 0.06, 0.2), 0xe1e2e2, 0x9aa0a6), -0.08, top + 0.03, -0.5),
    at0(pp(box(0.05, 0.04, 0.2), 0x2f3237), -0.12, top + 0.075, -0.5),
    at0(pp(box(0.24, 0.24, 0.13), 0x8a929c), -0.2, top + 0.12, 0.6),
    at0(pp(box(0.2, 0.25, 0.035), 0x3a5a8a), -0.2, top + 0.15, 0.57),
    at0(pp(box(0.2, 0.23, 0.035), 0xc9b07a), -0.2, top + 0.14, 0.61),
    at0r(pp(box(0.07, 0.1, 0.15), 0xf6f3ea), 0.06, top + 0.05, 0.6, 0, 0, 0.35),
  ];
  // 모니터(검은 판, 앞 = +x 앉는 쪽): v 0 = 가로 둘, v 1 = 가로 하나 + 세로 하나.
  // T5-20: 모니터마다 제 목·받침 위에 선다(전에는 받침 하나를 둘이 나눠 써서 세로 모니터가 13cm 떠 있었다)
  const mon = (w: number, h: number, z: number) => p.push(
    at0(pp(box(0.025, h, w), 0x15181c), -0.22, top + 0.13 + h / 2, z),
    at0(pp(box(0.03, 0.16, 0.05), 0x22252a), -0.247, top + 0.09, z),
    at0(pp(box(0.14, 0.012, 0.18), 0x22252a), -0.24, top + 0.006, z),
  );
  if (v === 1) { mon(0.54, 0.32, -0.12); mon(0.3, 0.52, 0.32); } else { mon(0.48, 0.3, -0.22); mon(0.48, 0.3, 0.28); }
  if (chair) for (const q of officeChair()) p.push({ key: q.key, g: q.g.clone().translate(0.72, 0, 0.15) });
  return p;
}

// ───────────── 교무실류 ─────────────
/** 학년부 교무실의 학년 색(T3-46a) */
const GRADES: Record<string, { accent: number }> = { '2f-g1-office': { accent: 0x5aa860 }, '2f-g2-office': { accent: 0x4a78b8 }, '4f-g3-office': { accent: 0xc4604a } };
function buildOffice(rm: Rm): void {
  const id = rm.r.id;
  if (isHoldRoom(id)) { buildHoldOffice(rm); return; }
  if (id.includes('principal')) { buildPrincipal(rm); return; }
  if (id.includes('vice')) { buildVice(rm); return; }
  const main = id.includes('main-office');
  const grade = GRADES[id], headX = rm.x0 + rm.w - 2.0;
  const cols = Math.max(1, Math.floor((rm.w - 3.4) / 2.2) + 1), rows = Math.max(1, Math.floor((rm.d - 2.0) / 1.7) + 1);
  const xfs: { x: number; y: number; z: number; ry?: number }[] = [];
  {
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const x = cols > 1 ? rm.x0 + 1.4 + (i * (rm.w - 3.4)) / (cols - 1) : rm.cx - 0.4, z = rows > 1 ? rm.z0 + 1.1 + (j * (rm.d - 2.2)) / (rows - 1) : rm.cz;
      // 문 앞 줄은 문 폭만큼 책상을 비운다(T3-30: 책상 상자가 문 바로 앞을 막아 방에 못 들어갔다)
      const doorRow = rm.sgn > 0 ? j === 0 : j === rows - 1;
      if (grade && cols > 1 && i === cols - 1 && j === rows - 1) continue;   // 창가 학년부장 책상 자리(T3-46a)
      if (doorRow && rm.r.doors.some((dr) => x + 0.2 + 0.5 > dr.pos.x - 0.75 && x + 0.2 - 0.5 < dr.pos.x + (rm.w < 8 ? 1.2 : 0.75))) continue;   // 좁은 방(7m)은 문 동쪽 책상도 비워 뒤 통로가 막히지 않게(T3-67: 계단이 옮겨져 문 자리가 바뀜)
      xfs.push({ x, y: rm.base, z });
      solid(rm, x + 0.2, z, 1.0, 1.4, 1.1); blob(rm, x + 0.3, z, 1.5, 1.6);
    }
    const jit = xfs.map((t) => ({ ...t, ry: rm.rnd() * 0.06 - 0.03 }));
    inst(rm, deskUnit(true, 0), jit.filter((_, k) => k % 3 !== 1)); inst(rm, deskUnit(true, 1), jit.filter((_, k) => k % 3 === 1));
  }
  // 벽 캐비닛 줄(문 반대 벽 쪽)
  const wallZ = rm.sgn > 0 ? rm.z1 - 0.25 : rm.z0 + 0.25;
  const nCab = Math.min(Math.floor(rm.w / 1.1), 8, grade ? Math.floor((headX - rm.x0 - 2.2) / 1.1) + 1 : 8);
  // 학년부: 문 맞은편 벽 가운데(문 시점 중앙)의 캐비닛 한 칸을 낮은 장으로 바꾸고 그 위 1.3~1.9m 에 출석부 꽂이를 건다(T3-65 넘김 ⑥)
  const ks = grade && nCab ? Math.min(nCab - 1, Math.max(0, Math.round((rm.cx - rm.x0 - 0.7) / 1.1))) : -1;
  for (let k = 0; k < nCab; k++) {
    if (k === ks) blk(rm, 1.0, 0.85, 0.45, rm.x0 + 0.7 + k * 1.1, 0, wallZ, 0x9aa0a6, 0x7c8288);
    else blk(rm, 1.0, 1.8, 0.45, rm.x0 + 0.7 + k * 1.1, 0, wallZ, 0x9aa0a6, 0x7c8288);
  }
  if (nCab) solid(rm, rm.x0 + 0.7 + ((nCab - 1) * 1.1) / 2, wallZ, (nCab - 1) * 1.1 + 1.0, 0.5, 1.8);   // 캐비닛 줄 전체(T3-30: 방 폭과 어긋나 빠졌다)
  if (grade) gradeOffice(rm, grade.accent, headX, ks >= 0 ? rm.x0 + 0.7 + ks * 1.1 : null);
  if (main) {
    // 열쇠함(퍼즐) · 큰 달력(단서) · 전기포트와 코코아 · 대기석 소파 3 + 담요
    P.place(rm.b, keyBox(), rm.x0 + 0.04, rm.base, rm.cz - 1.5);
    P.place(rm.b, brassKey(), rm.x0 + 0.02, rm.base + 2.12, rm.cz - 1.5);   // T5-63: 열쇠함 위 황동 열쇠
    P.place(rm.b, brassKey(), rm.x0 + 0.02, rm.base + 2.32, rm.cz + 1.6);   // 달력 위 같은 열쇠
  rm.ctx.puzzleSpots.set(`p-2f-keybox|${rm.r.id}`, { x: rm.x0 + 0.7, z: rm.cz - 1.5, r: 2.2 });
  rm.ctx.puzzleSpots.set(`p-2f-keybox|${rm.r.id}|clue`, { x: rm.x0 + 0.7, z: rm.cz + 1.6, r: 2.2 });
    clueLamp(rm, 'p-2f-keybox', rm.x0 + 0.7, 1.6, rm.cz - 1.5); clueLamp(rm, 'p-2f-keybox', rm.x0 + 0.7, 1.7, rm.cz + 1.6);   // T5-46 열쇠함·달력 단서 빛
    const cal = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.2), new THREE.MeshStandardMaterial({
      map: textTexture([{ text: '11월', x: 128, y: 44, size: 50, color: '#c4452f' }, ...[0, 1, 2, 3, 4].flatMap((r) => [0, 1, 2, 3, 4, 5, 6].map((c) => ({ text: String(r * 7 + c + 1 > 30 ? '' : r * 7 + c + 1), x: 22 + c * 34, y: 100 + r * 44, size: 24, color: c === 0 ? '#c4452f' : '#2a2e35' })))], 256, 300, '#f4f0e4'), roughness: 0.9, color: 0xbab6aa,
    }));
    cal.position.set(rm.x0 + 0.03, rm.base + 1.6, rm.cz + 1.6); cal.rotation.y = Math.PI / 2;
  {   // 잡힌 학생의 단서: 날짜에 빨간 동그라미(T4-2-2). 기본 그림은 복사해 두고 지울 때 되돌린다
    const calTex = (cal.material as THREE.MeshStandardMaterial).map as THREE.CanvasTexture;
    const cv = calTex.image as HTMLCanvasElement, g = cv.getContext('2d')!;
    const plain = g.getImageData(0, 0, cv.width, cv.height);
    rm.ctx.calendar = {
      set(days) {
        g.putImageData(plain, 0, 0);
        g.strokeStyle = '#c4452f'; g.lineWidth = 3.5;
        for (const d of days) {
          if (d < 1 || d > 30) continue;   // 11월(게임 날짜 11/26, Q-19)
          const r = Math.floor((d - 1) / 7), c = (d - 1) % 7;
          g.beginPath(); g.ellipse(22 + c * 34, 100 + r * 44, 17, 14, -0.15, 0, Math.PI * 2); g.stroke();
        }
        calTex.needsUpdate = true;
      },
    };
  }
    rm.ch.innerGroup.add(cal);
    blk(rm, 0.6, 0.9, 1.4, rm.x1 - 0.5, 0, rm.cz - 1.5, 0xc9a27a, 0xa88255);           // 탕비 선반
    blk(rm, 0.2, 0.22, 0.2, rm.x1 - 0.5, 0.9, rm.cz - 1.9, 0xe8e6e0);                    // 전기포트
    sq(rm, 0.3, 0.18, 0.22, rm.x1 - 0.5, 0.9, rm.cz - 1.4, 0x7a4a2a);                     // 코코아 상자
    for (let k = 0; k < 3; k++) {                                                          // 대기석 소파 3
      const px = rm.x1 - 1.2, pz = rm.cz + 0.9 + k * 1.15;
      blk(rm, 0.8, 0.4, 1.0, px, 0, pz, 0x6a5a7a, 0x4c3f5a);
      blk(rm, 0.2, 0.55, 1.0, px + 0.4, 0.2, pz, 0x7a6a8a, 0x5a4c6a);
      P.place(rm.b, P.blanket(0xc9a0a0), px + 0.1, rm.base + 0.05, pz, Math.PI);
    }
    solid(rm, rm.x1 - 1.0, rm.cz + 2.0, 1.1, 3.6, 0.9);
  }
  lights(rm, Math.max(1, Math.floor(rm.w / 3.5)), Math.max(1, Math.floor(rm.d / 3)), CEIL_CLASS, main ? 3 : 1);
}

// ───────────── 신식 사무실 마감(T3-43, SPACES office '실제 모습'): 크림 콤비 블라인드 · 흰 벽 · 걸레받이 ─────────────
/** 남쪽 바깥 창 자리 — floor.ts (2) 교실 바깥 창과 같은 계산(방 폭 8m 이상이면 3개 2.5m, 아니면 폭에 맞게) */
function southWindows(r: RoomLayout): { xs: number[]; ww: number } {
  const w = r.rect.x1 - r.rect.x0;
  if (w >= 8) return { xs: [0.17, 0.5, 0.83].map((f) => r.rect.x0 + w * f), ww: 2.5 };
  const n = Math.max(1, Math.floor(w / 3.2));
  return { xs: Array.from({ length: n }, (_, i) => r.rect.x0 + (w * (i + 0.5)) / n), ww: Math.min(2.5, w / n - 0.9) };
}
/** 크림 콤비(줄무늬) 블라인드: 원점 = 윗 케이스 위 가운데, 아래로 drop 만큼 내려온다. 불투명 띠 6cm + 비치는 띠(시트지 한 장), +z = 창 쪽 */
function combiBlind(w: number, drop: number): P.Part[] {
  const p: P.Part[] = [pp(at(box(w + 0.06, 0.08, 0.08), 0, -0.04, 0), 0xeee9de)];
  const n = Math.max(1, Math.floor(drop / 0.1));
  for (let i = 0; i < n; i++) p.push(pp(at(box(w, 0.058, 0.006), 0, -0.08 - 0.029 - i * 0.1, -0.006), PAL.combiBlind, 0xd9cdb4));
  p.push(part('frost', at(box(w - 0.01, n * 0.1, 0.002), 0, -0.08 - (n * 0.1) / 2, 0.006)));
  p.push(pp(at(box(w + 0.02, 0.028, 0.03), 0, -0.08 - n * 0.1 - 0.014, 0), 0xd3c9b4));
  return p;
}
/** 남쪽 창마다 콤비 블라인드를 반쯤 내린다 */
function officeBlinds(rm: Rm): void {
  if (rm.r.rect.z0 < 0) return;
  const { xs, ww } = southWindows(rm.r);
  const zf = rm.r.rect.z1 - T / 2 - 0.12;
  xs.forEach((x, k) => P.place(rm.b, combiBlind(ww + 0.08, [0.82, 0.7, 0.92][k % 3]!), x, rm.base + WIN_S[1] + 0.07, zf));
}
/** 벽 안쪽 면 덧칠(교감실 흰 벽): 두께 4mm 판을 면에서 4mm 띄운다(미닫이 문짝·유리문이 그 앞을 지나간다). holes = [u0,u1,y0,y1] 시작점 기준 */
function wallSkin(rm: Rm, axis: 'x' | 'z', a: number, b: number, face: number, holes: [number, number, number, number][] = [], key = 'wallWhite'): void {
  for (const g of holedWall(axis, a, b, face, 0, CEIL_CLASS, 0.004, holes, 0)) rm.b.add(key, g.translate(0, rm.base, 0));
}
/** 걸레받이(높이 8cm, 회색): 벽 면에 붙인다. sgn = 방 안쪽 방향 */
function skirting(rm: Rm, axis: 'x' | 'z', a: number, b: number, face: number, sgn: number, gaps: [number, number][] = []): void {
  let cur = a;
  for (const [g0, g1] of [...gaps, [b, b] as [number, number]].sort((p, q) => p[0] - q[0])) {
    if (g0 - cur > 0.05) {
      const L = g0 - cur, m = (cur + g0) / 2, f = face + sgn * 0.006;
      rm.b.add('props', at(paint(axis === 'x' ? box(L, 0.08, 0.008) : box(0.008, 0.08, L), 0x9c9a94), axis === 'x' ? m : f, rm.base + 0.04, axis === 'x' ? f : m));
    }
    cur = Math.max(cur, g1);
  }
}

// ───────────── 교장실·교감실 (T3-36) ─────────────
// 한국 중·고등학교의 흔한 모습. 모두 버텍스 색 박스 조합을 방 묶음(rm.b)에 합친다 — 드로콜을 늘리지 않는다(새 InstancedMesh·Mesh 없음).
// 글자·실제 학교 상징은 그리지 않고 색면만(액자 글씨 = 먹색 띠, 교기 = 남색 천 + 금색 술).
const WAL = 0x6b4226, WAL_D = 0x4a2c18;   // 짙은 호두나무(교장실)
const OAK = 0x9c7048, OAK_D = 0x6e4c2e;                     // 밝은 참나무(교감실)
const GOLD = 0xc9a24a;
const put = (rm: Rm, parts: P.Part[], x: number, z: number, ry = 0, h0 = 0): void => P.place(rm.b, parts, x, rm.base + h0, z, ry);
const pk = (key: string, g: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0): P.Part => part(key, at(g, x, y, z, ry, rx, rz));

/** 큰 원목 책상(앞 = -x 손님 쪽, 길이 = z). 앞가림판, 양쪽 서랍장(서랍은 앉는 쪽 +x) */
function execDesk(len: number, dep: number, col: number, colD: number): P.Part[] {
  const ped = 0.46;
  const p: P.Part[] = [
    at0(pp(rbox(dep, 0.05, len, 0.015), col, colD), 0, 0.745, 0),                                         // 상판
    at0(pp(rbox(dep - 0.04, 0.012, len - 0.06, 0.004), dark(col, 1.12)), 0, 0.775, 0),                   // 상판 윗면 결(밝은 띠)
    at0(pp(box(0.04, 0.56, len - 2 * ped), dark(col, 0.85), colD), -dep / 2 + 0.06, 0.44, 0),             // 앞가림판
  ];
  for (const sz of [-1, 1]) {
    const z = sz * (len / 2 - ped / 2 - 0.01);
    p.push(at0(pp(rbox(dep - 0.04, 0.7, ped, 0.012), col, colD), 0, 0.37, z));                           // 서랍장
    for (const y of [0.22, 0.45, 0.62]) p.push(at0(pp(box(0.01, 0.012, ped - 0.08), colD), dep / 2 - 0.015, y, z));      // 서랍 줄눈
    for (const y of [0.33, 0.54, 0.68]) p.push(at0(pp(box(0.015, 0.02, 0.12), GOLD), dep / 2 - 0.01, y, z));             // 손잡이
    p.push(at0(pp(box(0.01, 0.6, ped - 0.06), dark(col, 1.08)), -dep / 2 + 0.015, 0.37, z));            // 손님 쪽 장식판
  }
  return p;
}
/** 책상 위: 명패(손님 쪽), 결재판, 모니터, 펜꽂이, 전화. 책상 앞 = -x */
function deskTopItems(dep: number, len: number, monitor = true): P.Part[] {
  const t = 0.77;
  const p: P.Part[] = [
    pk('props', paint(rbox(0.07, 0.08, 0.34, 0.01), 0x1c1c1e), -dep / 2 + 0.12, t + 0.04, 0, 0, 0, 0.3),   // 명패(앞으로 기운 검은 몸)
    pk('props', paint(box(0.006, 0.05, 0.28), GOLD), -dep / 2 + 0.085, t + 0.045, 0, 0, 0, 0.3),          // 금색 판(글씨 없음)
    at0(pp(box(0.3, 0.012, 0.22), 0xf1ede2), 0.06, t + 0.006, -len * 0.18),                              // 서류
    at0r(pp(box(0.32, 0.02, 0.24), 0x1e2a44), 0.04, t + 0.018, -len * 0.18 + 0.03, 0, 0.12, 0),          // 결재판(남색)
    at0(pp(box(0.04, 0.012, 0.18), GOLD), -0.1, t + 0.03, -len * 0.18 + 0.03),                           // 결재판 집게
    at0(pp(cyl(0.035, 0.035, 0.1, 8), 0x2a2a2e), -0.05, t + 0.05, len * 0.34),                           // 펜꽂이
    at0(pp(box(0.18, 0.06, 0.2), 0x2f3237), 0.12, t + 0.03, len * 0.36),                                 // 전화
  ];
  // T5-20: 앉는 사람은 +x. 모니터는 책상 안쪽(-x)에서 +x 를 보고, 목은 그 뒤(-x), 키보드는 앉는 쪽 앞(+x).
  // 전에는 모니터가 앉는 쪽 끝에, 키보드가 그 너머에 있었고 몸체가 목 위 1cm 떠 있었다
  if (monitor) p.push(
    at0(pp(box(0.03, 0.32, 0.54), 0x15181c), -0.1, t + 0.36, len * 0.2),                                // 모니터(앉는 쪽을 본다)
    at0(pp(box(0.04, 0.22, 0.06), 0x2a2e35), -0.135, t + 0.11, len * 0.2),                             // 목(몸체 뒤, 몸체 아래로 2cm 물림)
    at0(pp(box(0.18, 0.012, 0.22), 0x2a2e35), -0.13, t + 0.006, len * 0.2),
    at0(pp(box(0.14, 0.015, 0.42), 0x2a2e35), 0.22, t + 0.008, len * 0.18),                             // 키보드
  );
  return p;
}
/** 높은 등받이 가죽 의자(앉는 사람은 -x 를 본다) */
function execChair(col: number): P.Part[] {
  const hi = dark(col, 1.35);
  const p: P.Part[] = [
    at0(pp(rbox(0.54, 0.11, 0.54, 0.04), hi, col), 0, 0.5, 0),                                          // 방석
    at0r(pp(rbox(0.13, 0.78, 0.52, 0.05), hi, col), 0.27, 0.98, 0, 0, 0, -0.12),                         // 등받이(머리받이까지)
    at0(pp(cyl(0.03, 0.03, 0.36, 6), 0x2a2a2e), 0, 0.26, 0),
  ];
  for (const sz of [-1, 1]) {
    p.push(at0(pp(rbox(0.42, 0.06, 0.08, 0.025), col), -0.02, 0.7, sz * 0.3));                          // 팔걸이
    p.push(at0(pp(box(0.05, 0.16, 0.05), 0x2a2a2e), 0.02, 0.6, sz * 0.3));
  }
  for (let k = 0; k < 5; k++) {                                                                          // 다섯 갈래 받침
    const a = (k / 5) * Math.PI * 2;
    p.push(pk('props', paint(box(0.3, 0.035, 0.05), 0x2a2a2e), Math.cos(a) * 0.15, 0.06, Math.sin(a) * 0.15, -a));
    p.push(at0(pp(cyl(0.025, 0.025, 0.04, 6), 0x15171a), Math.cos(a) * 0.29, 0.02, Math.sin(a) * 0.29));
  }
  return p;
}
/** 낮은 서랍장·크레덴자(앞 = -x, 길이 = z, 깊이 0.42) */
function credenza(len: number, h: number, col: number, colD: number): P.Part[] {
  const p: P.Part[] = [
    at0(pp(rbox(0.44, 0.035, len + 0.02, 0.01), dark(col, 1.1)), 0, h - 0.017, 0),
    at0(pp(rbox(0.42, h - 0.1, len, 0.01), col, colD), 0, (h - 0.1) / 2 + 0.065, 0),
    at0(pp(box(0.4, 0.06, len - 0.04), colD), 0.01, 0.03, 0),
  ];
  const n = Math.max(2, Math.round(len / 0.45));
  for (let k = 1; k < n; k++) p.push(at0(pp(box(0.01, h - 0.16, 0.008), colD), -0.211, h / 2 + 0.01, -len / 2 + (k * len) / n));   // 문짝 줄눈
  for (let k = 0; k < n; k++) p.push(at0(pp(box(0.015, 0.1, 0.015), GOLD), -0.215, h * 0.62, -len / 2 + ((k + 0.5) * len) / n + (k % 2 ? -0.16 : 0.16) * (len / n / 0.45)));
  return p;
}
/** 벽 액자(앞 = -x, 벽에 등). kind: 'motto' = 크림 바탕에 먹색 글씨 띠, 'photo' = 학교 전경 사진 색면 */
function wallFrame(w: number, h: number, kind: 'motto' | 'photo' | 'cert'): P.Part[] {
  const fr = kind === 'motto' ? 0x8a6a2a : kind === 'photo' ? 0x3a2a1e : GOLD;
  const p: P.Part[] = [at0(pp(rbox(0.04, h, w, 0.008), dark(fr, 1.15), fr), 0, 0, 0)];
  const iw = w - 0.12, ih = h - 0.12;
  if (kind === 'motto') {
    p.push(at0(pp(box(0.01, ih, iw), 0xeee4c8, 0xe2d6b6), -0.022, 0, 0));
    // 큰 붓글씨 네 자 느낌: 자마다 가로·세로·삐침 획 몇 개(실제 글자가 아닌 먹색 획). 왼쪽 끝 작은 세로 줄 = 쓴 사람, 붉은 낙관
    const n = 4, cw = (iw * 0.8) / n, ink = 0x231d19;
    const stroke = (y: number, z: number, h: number, w: number, rx = 0) => p.push(pk('props', paint(box(0.006, h, w), ink), -0.028, y, z, 0, rx));
    for (let k = 0; k < n; k++) {
      const z = iw * 0.42 - (k + 0.5) * cw * 1.02, y = ih * 0.04;   // 오른쪽에서 왼쪽으로
      stroke(y + 0.075, z, 0.024, cw * 0.72);
      stroke(y - 0.005, z + (k % 2 ? -0.03 : 0.025), 0.2, 0.026);
      if (k % 2 === 0) stroke(y - 0.085, z, 0.022, cw * 0.56);
      else stroke(y + 0.01, z - 0.01, 0.022, cw * 0.5);
      stroke(y - 0.05, z + 0.055, 0.13, 0.022, 0.65);
      stroke(y - 0.05, z - 0.06, 0.12, 0.022, -0.6);
      if (k % 3 === 1) stroke(y + 0.115, z + 0.02, 0.035, 0.03);
    }
    for (let j = 0; j < 5; j++) stroke(ih * 0.1 - j * 0.045, -iw * 0.44, 0.022, 0.022);
    p.push(at0(pp(box(0.006, 0.045, 0.045), 0xb8322c), -0.028, -ih * 0.2, -iw * 0.44));                  // 낙관(붉은 네모)
  } else if (kind === 'photo') {
    p.push(at0(pp(box(0.01, ih * 0.55, iw), 0xa9c8e0, 0xd6e2ea), -0.022, ih * 0.225, 0));                 // 하늘
    p.push(at0(pp(box(0.01, ih * 0.45, iw), 0x6f9a5a, 0x4e7a44), -0.022, -ih * 0.275, 0));                // 운동장·나무
    p.push(at0(pp(box(0.012, ih * 0.34, iw * 0.62), 0xe2d8c6, 0xc8bca8), -0.026, -ih * 0.02, -iw * 0.06));   // 건물
    for (const y of [-0.02, 0.06]) p.push(at0(pp(box(0.006, 0.018, iw * 0.56), 0x4a5868), -0.033, y * h, -iw * 0.06));   // 창 줄
    p.push(at0(pp(box(0.012, ih * 0.5, iw * 0.12), 0xc9705a, 0xa85a48), -0.026, ih * 0.04, iw * 0.3));    // 벽돌 동
  } else {
    p.push(at0(pp(box(0.01, ih, iw), 0xf4efe2), -0.022, 0, 0));
    for (let k = 0; k < 5; k++) p.push(at0(pp(box(0.006, 0.012, iw * (k ? 0.6 : 0.35)), 0x6a6258), -0.028, ih * (0.3 - k * 0.12), 0));
    p.push(at0(pp(box(0.006, 0.05, 0.05), 0xb8322c), -0.028, -ih * 0.34, iw * 0.3));
  }
  return p;
}
/** 실내 깃대(받침·금색 장대·꼭지) + 늘어진 깃발. kind 'nation' = 흰 천에 붉고 푸른 자락, 'school' = 남색 천 + 금색 술. 깃발은 +z 쪽으로 늘어진다 */
function flagStand(kind: 'nation' | 'school'): P.Part[] {
  const H = 2.25;
  const p: P.Part[] = [
    at0(pp(cyl(0.17, 0.2, 0.06, 12), 0x2a2420), 0, 0.03, 0),
    at0(pp(cyl(0.06, 0.09, 0.12, 10), GOLD, 0x8a6a2a), 0, 0.12, 0),
    at0(pp(cyl(0.014, 0.014, H, 6), 0xb8923e), 0, H / 2, 0),
    at0(pp(sphere(0.035, 8, 6), GOLD), 0, H + 0.02, 0),
    at0(pp(cyl(0.0, 0.03, 0.12, 6), GOLD), 0, H + 0.1, 0),                                                // 창끝
  ];
  const top = H - 0.08, len = 1.05;
  const body = kind === 'nation' ? 0xf2efe8 : 0x1f2e5a, shade = kind === 'nation' ? 0xd8d2c6 : 0x16214a;
  // 주름 세 자락(조금씩 다른 각도·깊이): 위는 장대에 감기고 아래로 늘어진다
  const folds: [number, number, number][] = [[0.07, 0.0, 0.08], [0.19, 0.035, -0.12], [0.3, -0.02, 0.1]];
  folds.forEach(([z, x, ry], k) => p.push(at0r(pp(box(0.025, len - k * 0.06, 0.15), k === 1 ? shade : body, k === 1 ? dark(shade, 0.9) : shade), x, top - (len - k * 0.06) / 2, z, 0, ry, 0)));
  if (kind === 'nation') {
    p.push(at0r(pp(box(0.03, 0.18, 0.12), 0xc4302b), 0.014, top - 0.4, 0.19, 0, -0.12, 0));              // 붉은 자락(태극 윗반)
    p.push(at0r(pp(box(0.03, 0.14, 0.12), 0x1f4e9a), 0.016, top - 0.56, 0.2, 0, -0.12, 0));              // 푸른 자락(아랫반)
    p.push(at0(pp(box(0.03, 0.12, 0.03), 0x2a2420), -0.005, top - 0.3, 0.33));                           // 괘(검은 줄 조각)
  } else {
    folds.forEach(([z, x], k) => p.push(at0(pp(box(0.03, 0.06, 0.13), GOLD, 0x9a7a32), x, top - (len - k * 0.06) - 0.03, z)));   // 금색 술
    p.push(at0(pp(box(0.03, 0.16, 0.1), 0xe8dcb8), 0.01, top - 0.38, 0.19));                             // 가운데 흰 휘장 색면
  }
  p.push(at0(pp(box(0.04, 0.05, 0.36), GOLD), 0, top + 0.01, 0.17));                                     // 깃 윗단 막대
  return p;
}
/** 1인 소파(앞 = -x). 원점 = 좌석 가운데 바닥 */
function armchair(col: number, cush: number, w = 0.86): P.Part[] {
  const d = 0.8, back = 0.2, arm = 0.16, inner = w - 2 * arm;
  return [
    at0(pp(rbox(d, 0.26, w, 0.03), col, dark(col)), 0, 0.13, 0),
    at0(pp(rbox(d - back - 0.02, 0.15, inner - 0.01, 0.05), cush), -back / 2 + 0.01, 0.335, 0),
    at0(pp(rbox(back, 0.52, inner, 0.05), col, dark(col)), d / 2 - back / 2, 0.52, 0),
    at0r(pp(rbox(0.12, 0.3, inner - 0.06, 0.05), cush), d / 2 - back - 0.05, 0.6, 0, 0, 0, -0.18),
    ...[-1, 1].map((sz) => at0(pp(rbox(d, 0.34, arm, 0.05), col, dark(col)), 0, 0.43, sz * (w / 2 - arm / 2))),
  ];
}
/** 낮은 탁자(길이 = z): 나무 틀 + 유리 상판 느낌 띠, 위에 찻잔 쟁반 */
function lowTable(len: number, dep: number, col: number, colD: number, tea = true): P.Part[] {
  const p: P.Part[] = [
    at0(pp(rbox(dep, 0.05, len, 0.015), col, colD), 0, 0.4, 0),
    at0(pp(rbox(dep - 0.12, 0.3, len - 0.14, 0.01), colD), 0, 0.2, 0),
    at0(pp(box(dep - 0.1, 0.006, len - 0.1), 0x3c4a50), 0, 0.427, 0),                                    // 유리 아래 어두운 판(광택 대신)
    pk('glass', box(dep - 0.04, 0.012, len - 0.04), 0, 0.436, 0),
  ];
  if (tea) {
    p.push(at0(pp(rbox(0.3, 0.02, 0.42, 0.01), 0x5a3a24), 0, 0.452, -len * 0.18));
    for (const [dx, dz] of [[-0.07, -0.1], [0.07, 0.08], [-0.06, 0.1]] as const) p.push(at0(pp(cyl(0.035, 0.03, 0.06, 8), 0xf2efe6), dx, 0.49, -len * 0.18 + dz));
    p.push(at0(pp(rbox(0.12, 0.08, 0.22, 0.01), 0xeae6dc), 0.02, 0.48, len * 0.25));                    // 휴지 상자
  }
  return p;
}
/** 장식장(앞 = -x, 폭 = z): 아래 닫힌 문, 위 유리 칸 3단에 트로피·상패 */
function trophyCabinet(w: number, col: number, colD: number, seed: number): P.Part[] {
  const d = 0.45, H = 1.95;
  const p: P.Part[] = [
    at0(pp(rbox(d, H, 0.04, 0.008), col, colD), 0, H / 2, -w / 2 + 0.02),
    at0(pp(rbox(d, H, 0.04, 0.008), col, colD), 0, H / 2, w / 2 - 0.02),
    at0(pp(rbox(d + 0.02, 0.05, w + 0.02, 0.01), dark(col, 1.1)), 0, H - 0.025, 0),
    at0(pp(rbox(d, 0.78, w - 0.06, 0.01), col, colD), 0, 0.39, 0),                                     // 아래 장
    at0(pp(box(0.01, 0.66, 0.008), colD), -d / 2 - 0.002, 0.42, 0),
    at0(pp(box(0.02, H - 0.84, w - 0.08), 0x3a2a20), d / 2 - 0.02, (H + 0.78) / 2, 0),                   // 뒤판(어둡게 → 금색이 돋보인다)
  ];
  for (const y of [0.78, 1.15, 1.52]) p.push(at0(pp(box(d - 0.04, 0.02, w - 0.08), dark(col, 1.15)), 0, y, 0));   // 선반
  let s = seed;
  const r = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  for (const y of [0.79, 1.16, 1.53]) {
    const n = 3;
    for (let k = 0; k < n; k++) {
      const z = -w / 2 + 0.16 + (k * (w - 0.32)) / (n - 1) + (r() - 0.5) * 0.06;
      const kind = r();
      if (kind < 0.45) {                                                                                  // 트로피(금색 컵)
        const hh = 0.16 + r() * 0.12;
        p.push(at0(pp(box(0.08, 0.05, 0.08), 0x2a2420), 0, y + 0.035, z));
        p.push(at0(pp(cyl(0.012, 0.012, hh * 0.45, 6), GOLD), 0, y + 0.06 + hh * 0.22, z));
        p.push(at0(pp(cyl(0.06, 0.025, hh * 0.45, 10), 0xe0b850, GOLD), 0, y + 0.06 + hh * 0.66, z));
      } else if (kind < 0.8) {                                                                            // 상패(세운 판)
        p.push(at0r(pp(box(0.025, 0.22, 0.17), 0x4a2e1e), 0.05, y + 0.12, z, 0, 0, -0.18));
        p.push(at0r(pp(box(0.006, 0.14, 0.12), GOLD), 0.034, y + 0.125, z, 0, 0, -0.18));
      } else {                                                                                            // 기념 접시·액자
        p.push(at0r(pp(cyl(0.09, 0.09, 0.015, 14), 0xe8e2d4), 0.08, y + 0.1, z, 0, 0, Math.PI / 2 - 0.2));
      }
    }
  }
  p.push(pk('glass', box(0.012, H - 0.86, w - 0.08), -d / 2 + 0.01, (H + 0.78) / 2 + 0.01, 0));             // 유리문
  p.push(at0(pp(box(0.014, H - 0.86, 0.012), colD), -d / 2 + 0.005, (H + 0.78) / 2 + 0.01, 0));            // 유리문 가운데 틀
  return p;
}
/** 책장(앞 = -x, 폭 = z): 5단, 책과 바인더 */
function bookcase(w: number, h: number, col: number, colD: number, seed: number): P.Part[] {
  const d = 0.36;
  const p: P.Part[] = [
    at0(pp(rbox(d, h, 0.03, 0.006), col, colD), 0, h / 2, -w / 2 + 0.015),
    at0(pp(rbox(d, h, 0.03, 0.006), col, colD), 0, h / 2, w / 2 - 0.015),
    at0(pp(box(0.02, h, w - 0.04), colD), d / 2 - 0.01, h / 2, 0),
  ];
  const shelves = 5;
  let s = seed;
  const r = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  for (let k = 0; k <= shelves; k++) {
    const y = 0.04 + (k * (h - 0.06)) / shelves;
    p.push(at0(pp(box(d - 0.02, 0.025, w - 0.04), dark(col, 1.08)), 0, y, 0));
    if (k === shelves) break;
    const gap = (h - 0.06) / shelves;
    let z = -w / 2 + 0.05;
    while (z < w / 2 - 0.12) {
      if (r() < 0.12) { z += 0.12; continue; }
      const bw = 0.03 + r() * 0.05, bh = gap * (0.62 + r() * 0.28);
      p.push(at0(pp(box(0.24, bh, bw), BOOKS[Math.floor(r() * BOOKS.length)]!), 0.02, y + 0.013 + bh / 2, z + bw / 2));
      z += bw + 0.004;
    }
  }
  return p;
}
/** 축하 난 화분: 흰 사기 화분 + 길게 휘는 잎 + 연노랑 꽃대 + 붉은 리본 */
function orchid(): P.Part[] {
  const p: P.Part[] = [
    at0(pp(cyl(0.085, 0.065, 0.15, 12), 0xf0ece2, 0xd8d2c4), 0, 0.075, 0),
    at0(pp(cyl(0.078, 0.078, 0.01, 12), 0x4a3a2a), 0, 0.145, 0),
    at0(pp(box(0.006, 0.2, 0.04), 0xb8262c), -0.085, 0.06, 0),                                            // 리본 띠
  ];
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + 0.3;
    const len = 0.32 + (k % 3) * 0.07;
    p.push(pk('props', paint(box(len, 0.008, 0.022), 0x3f6a32, 0x2c4e24).translate(len / 2, 0, 0), 0, 0.15, 0, a, 0, 0.75 - (k % 3) * 0.22));
  }
  for (const [a, hh] of [[0.6, 0.5], [2.6, 0.44]] as const) {
    p.push(pk('props', paint(cyl(0.004, 0.004, hh, 4), 0x5a7a3a), Math.cos(a) * 0.04, 0.15 + hh / 2, Math.sin(a) * 0.04, 0, 0, 0.12));
    for (let j = 0; j < 4; j++) p.push(at0(pp(sphere(0.022, 6, 4).scale(1, 0.6, 1), 0xf4ecc4), Math.cos(a) * (0.06 + j * 0.03), 0.15 + hh - j * 0.05, Math.sin(a) * (0.06 + j * 0.03)));
  }
  return p;
}
/** 큰 화분(고무나무 느낌): 짙은 도자 화분 + 줄기 + 잎 뭉치 */
function bigPlant(seed: number): P.Part[] {
  const p: P.Part[] = [
    at0(pp(cyl(0.21, 0.17, 0.46, 12), 0x3a3430, 0x24201c), 0, 0.23, 0),
    at0(pp(cyl(0.19, 0.19, 0.02, 12), 0x3a2a1e), 0, 0.45, 0),
    at0(pp(cyl(0.025, 0.035, 0.9, 6), 0x5a4030), 0, 0.9, 0),
  ];
  let s = seed;
  const r = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  for (let k = 0; k < 7; k++) {
    const a = r() * Math.PI * 2, rr = 0.1 + r() * 0.16, y = 1.0 + r() * 0.75;
    p.push(at0(pp(sphere(0.17 + r() * 0.08, 8, 6).scale(1, 0.75, 1), 0x4f7f46, 0x2f5a30), Math.cos(a) * rr, y, Math.sin(a) * rr));
  }
  return p;
}
/** 회색 철제 서류 캐비닛(앞 = -x, 폭 = z): 위 유리 양문 + 아래 서랍 */
function fileCabinet(w: number): P.Part[] {
  const d = 0.45, H = 1.8;
  const p: P.Part[] = [
    at0(pp(rbox(d, H, w, 0.01), 0xa4aab0, 0x7c8288), 0, H / 2, 0),
    at0(pp(box(0.01, 0.006, w - 0.04), 0x5c6268), -d / 2 - 0.002, 0.88, 0),
    at0(pp(box(0.01, 0.8, 0.006), 0x5c6268), -d / 2 - 0.002, 1.32, 0),
    at0(pp(box(0.012, 0.76, w - 0.1), 0x5a6a7a, 0x46525e), -d / 2 - 0.004, 1.32, 0),                   // 유리 너머 어두운 칸
  ];
  for (let k = 0; k < 7; k++) p.push(at0(pp(box(0.03, 0.3 + (k % 3) * 0.04, 0.07), BOOKS[(k * 3 + 1) % BOOKS.length]!, dark(BOOKS[(k * 3 + 1) % BOOKS.length]!)), -d / 2 + 0.06, 1.1 + 0.15, -w / 2 + 0.12 + k * ((w - 0.24) / 6)));   // 바인더 등
  for (const y of [0.2, 0.46, 0.72]) {
    p.push(at0(pp(box(0.008, 0.006, w - 0.06), 0x5c6268), -d / 2 - 0.002, y + 0.12, 0));
    p.push(at0(pp(box(0.02, 0.025, 0.14), 0xc9ced4), -d / 2 - 0.01, y, 0));
  }
  for (const sz of [-1, 1]) p.push(at0(pp(box(0.02, 0.12, 0.015), 0xc9ced4), -d / 2 - 0.01, 1.3, sz * 0.04));
  return p;
}

/** 교장실: 동쪽 벽 = 머리 벽(원목 책상·가죽 의자·크레덴자·교훈 액자·깃대 둘), 남쪽 창 아래 소파 세트(긴 소파 + 1인 소파 둘 + 낮은 탁자 + 러그),
 *  서쪽 벽 장식장 둘·책장 하나·벽시계·학교 사진. 문 두 개(북쪽 벽 서·동 끝) 앞 1.5m 와 가운데 바닥은 비운다(추격 동선). */
function buildPrincipal(rm: Rm): void {
  const E = rm.x1, W = rm.x0, S = rm.z1, N = rm.z0;
  // ---- 머리 벽(동쪽) ----
  const dz = rm.cz + 0.45, dLen = 1.9, dDep = 0.95, dx = E - 1.55;
  put(rm, execDesk(dLen, dDep, WAL, WAL_D), dx, dz);
  put(rm, deskTopItems(dDep, dLen), dx, dz);
  put(rm, execChair(0x2e1e16), E - 0.82, dz + 0.05, 0.06);
  solid(rm, dx, dz, dDep, dLen, 0.8); blob(rm, dx, dz, 1.4, 2.3);
  const cLen = 1.7;
  put(rm, credenza(cLen, 0.74, WAL, WAL_D), E - 0.22, dz);
  put(rm, orchid(), E - 0.24, dz + cLen / 2 - 0.25, 0, 0.74);
  for (let k = 0; k < 4; k++) sq(rm, 0.22, 0.26 - k * 0.02, 0.05, E - 0.24, 0.74, dz - cLen / 2 + 0.2 + k * 0.055, [0x5a2a22, 0x1f2e5a, 0x6a4a2a, 0x2a3a2a][k]!);   // 크레덴자 위 두꺼운 책
  solid(rm, E - 0.22, dz, 0.44, cLen, 0.74);
  put(rm, wallFrame(1.5, 0.66, 'motto'), E - 0.02, dz, 0, 1.85);                                       // 교훈 액자(책상 뒤)
  put(rm, wallFrame(0.62, 0.46, 'cert'), E - 0.02, N + 1.2, 0, 1.55);                                   // 임명장 액자(작게, 동쪽 문 쪽)
  for (const [k, sz] of [['nation', -1], ['school', 1]] as const) {                                     // 책상 양옆 깃대(태극기 = 마주 본 사람 왼쪽 = 북쪽)
    const fz = dz + sz * (dLen / 2 + 0.5);
    put(rm, flagStand(k), E - 0.32, fz, sz > 0 ? 0 : Math.PI);
    solid(rm, E - 0.32, fz, 0.36, 0.36, 2.0);
  }
  // ---- 소파 세트(남쪽 창 아래, 가운데에서 조금 서쪽) ----
  const sx = rm.cx - 1.05, tz = S - 2.05;
  const LEA = 0x4e2a20, LEA_C = 0x63382a;
  sq(rm, 3.5, 0.012, 2.9, sx, 0, tz + 0.1, 0x8a6e52);                                                   // 러그 테두리
  sq(rm, 3.3, 0.014, 2.7, sx, 0, tz + 0.1, 0xb8a888);                                                   // 러그
  put(rm, sofa(2.1, LEA, LEA_C), sx, S - 0.45, face(0, -1));                                           // 긴 소파(창을 등지고 북쪽을 본다)
  solid(rm, sx, S - 0.45, 2.1, 0.78, 0.85);
  for (const s of [-1, 1]) {
    const ax = sx + s * 1.42;
    put(rm, armchair(LEA, LEA_C), ax, tz, face(-s, 0));
    solid(rm, ax, tz, 0.8, 0.86, 0.85);
  }
  put(rm, lowTable(1.3, 0.66, WAL, WAL_D), sx, tz, Math.PI / 2);
  solid(rm, sx, tz, 1.3, 0.66, 0.45);
  blob(rm, sx, tz - 0.3, 3.6, 2.4);
  put(rm, orchid(), sx + 0.42, tz + 0.05, 0, 0.44);                                                    // 탁자 위 작은 난
  // ---- 서쪽 벽: 장식장 둘 · 책장 · 벽시계 · 학교 사진 ----
  const cabW = 1.0, cab0 = S - 0.85;
  for (let k = 0; k < 2; k++) put(rm, trophyCabinet(cabW, WAL, WAL_D, 7 + k * 13), W + 0.23, cab0 - k * (cabW + 0.02), Math.PI);
  solid(rm, W + 0.23, cab0 - (cabW + 0.02) / 2, 0.46, 2 * cabW + 0.04, 1.95);
  const bcz = cab0 - 2 * (cabW + 0.02) - 0.1;
  put(rm, bookcase(0.9, 1.95, WAL, WAL_D, 31), W + 0.19, bcz - 0.45, Math.PI);
  solid(rm, W + 0.19, bcz - 0.45, 0.38, 0.9, 1.95);
  put(rm, P.clock(10, 10), W + 0.01, cab0 - (cabW + 0.02) / 2, 0, 2.3);
  put(rm, wallFrame(1.0, 0.7, 'photo'), W + 0.02, N + 1.1, Math.PI, 1.55);                               // 학교 전경 사진(서쪽 벽 북쪽 끝)
  // ---- 남동 구석 큰 화분 ----
  put(rm, bigPlant(11), E - 0.4, S - 0.4);
  solid(rm, E - 0.4, S - 0.4, 0.44, 0.44, 0.9);
  lights(rm, Math.max(1, Math.floor(rm.w / 3.5)), Math.max(1, Math.floor(rm.d / 3)), CEIL_CLASS, 1);
}

/** 교감실: 안쪽(남쪽 창 앞)에 교감 선생님 책상 하나(의자·모니터·명패·서류함), 그 앞 낮은 협탁 + 손님 의자 둘,
 *  서쪽 벽 책장, 동쪽 벽 철제 서류 캐비닛 하나, 구석 화분. 가운데·문 앞은 비운다. */
function buildVice(rm: Rm): void {
  const E = rm.x1, W = rm.x0, S = rm.z1;
  const deskX = rm.cx + 0.2, dLen = 1.6, dDep = 0.8, deskZ = S - 1.5;
  const fN = face(0, -1);                                                                               // 북쪽(문)을 본다
  put(rm, execDesk(dLen, dDep, OAK, OAK_D), deskX, deskZ, fN);
  put(rm, deskTopItems(dDep, dLen), deskX, deskZ, fN);
  for (let k = 0; k < 3; k++) sq(rm, 0.3, 0.07, 0.24, deskX - dLen / 2 + 0.22, 0.77 + k * 0.075, deskZ + 0.05, k === 1 ? 0x7a8a9a : 0x9aa4ae);   // 서류함(3단 트레이)
  for (let k = 0; k < 3; k++) sq(rm, 0.26, 0.012, 0.2, deskX - dLen / 2 + 0.22, 0.79 + k * 0.075, deskZ + 0.05, 0xf1ede2);
  put(rm, execChair(0x22262c), deskX - 0.05, S - 0.8, fN);
  solid(rm, deskX, deskZ, dLen, dDep, 0.8); blob(rm, deskX, deskZ, 2.0, 1.2);
  put(rm, credenza(1.4, 0.62, OAK, OAK_D), deskX, S - 0.22, fN);                                       // 창 아래 낮은 장(창을 가리지 않는다)
  solid(rm, deskX, S - 0.22, 1.4, 0.44, 0.62);
  put(rm, orchid(), deskX + 0.5, S - 0.24, 0, 0.62);
  // 협탁 + 손님 의자 둘(마주 본다). 밝은 회갈색 러그가 밤에 의자 윤곽을 바닥에서 떼어 준다
  const tz = deskZ - 1.75, FAB = 0x3e4a62, FAB_C = 0x52607a;
  sq(rm, 2.7, 0.012, 1.8, deskX, 0, tz, 0x7a6a58);
  sq(rm, 2.55, 0.014, 1.65, deskX, 0, tz, 0xa89c88);
  put(rm, lowTable(0.62, 0.62, OAK, OAK_D, false), deskX, tz);
  sq(rm, 0.22, 0.012, 0.3, deskX, 0.44, tz, 0xf1ede2);
  rm.b.add('props', at(paint(cyl(0.035, 0.03, 0.07, 8), 0xf2efe6), deskX + 0.15, rm.base + 0.48, tz - 0.12));
  solid(rm, deskX, tz, 0.62, 0.62, 0.45);
  for (const s of [-1, 1]) {
    const ax = deskX + s * 0.82;
    put(rm, armchair(FAB, FAB_C, 0.72), ax, tz, face(-s, 0));
    solid(rm, ax, tz, 0.8, 0.72, 0.8);
  }
  blob(rm, deskX, tz, 2.6, 1.2);
  // 동쪽 벽(서쪽은 교무실과의 유리 칸막이라 가구를 붙이지 않는다): 책장 둘 + 철제 캐비닛 하나 + 벽시계 + 액자, 남서 구석 화분.
  // 서쪽 벽 복도 쪽의 유리문(T3-42) 앞 1m 이상은 비워 둔다
  for (let k = 0; k < 2; k++) put(rm, bookcase(0.9, 1.95, OAK, OAK_D, 3 + k * 17), E - 0.19, rm.cz - 0.2 + k * 0.92);
  solid(rm, E - 0.19, rm.cz + 0.26, 0.38, 1.84, 1.95);
  put(rm, fileCabinet(0.9), E - 0.23, rm.cz - 1.25);
  solid(rm, E - 0.23, rm.cz - 1.25, 0.46, 0.9, 1.8);
  put(rm, P.clock(10, 10), E - 0.01, rm.cz - 1.25, Math.PI, 2.25);
  put(rm, wallFrame(0.62, 0.46, 'cert'), E - 0.02, rm.cz + 1.75, 0, 1.55);
  put(rm, bigPlant(5), W + 0.4, S - 0.4);
  solid(rm, W + 0.4, S - 0.4, 0.44, 0.44, 0.9);
  // 흰 벽(T3-43): 복도 벽(문 구멍)·동쪽 벽·남쪽 창 벽, 서쪽 유리 칸막이의 기둥·문설주 면. 콤비 블라인드 반쯤 내림, 걸레받이
  {
    const N = rm.z0, Sf = rm.r.rect.z1 - (T + 0.1) / 2, d = 0.004;
    const corr = rm.r.doors.filter((q) => Math.abs(q.pos.z - rm.r.rect.z0) < 0.01).map((q) => q.pos.x);
    wallSkin(rm, 'x', W, E, N + d, corr.map((x) => [x - 0.5 - W, x + 0.5 - W, -0.01, DOOR_H] as [number, number, number, number]));
    wallSkin(rm, 'z', N, Sf, E - d);
    const sw = southWindows(rm.r);
    wallSkin(rm, 'x', W, E, Sf - d, sw.xs.map((x) => [x - sw.ww / 2 - W, x + sw.ww / 2 - W, WIN_S[0], WIN_S[1]] as [number, number, number, number]));
    // 칸막이 주인은 교무실: 이 방의 서쪽 벽 문(방-방 유리문) 자리로 같은 치수를 얻는다
    const wd = rm.r.doors.find((q) => Math.abs(q.pos.x - rm.r.rect.x0) < 0.01);
    const pg = wd ? partitionGeom({ ...rm.r, partition: { x: rm.r.rect.x0, to: '', doorZ: wd.pos.z } }) : null;
    if (pg) {
      wallSkin(rm, 'z', pg.zA, pg.door[0], W + d);
      wallSkin(rm, 'z', pg.door[1], pg.pier[1], W + d);
    }
    skirting(rm, 'x', W, E, N, 1, corr.map((x) => [x - 0.5, x + 0.5]));
    skirting(rm, 'z', N, Sf, E, -1);
    skirting(rm, 'x', W, E, Sf, -1);
    officeBlinds(rm);
  }
  lights(rm, Math.max(1, Math.floor(rm.w / 3.5)), Math.max(1, Math.floor(rm.d / 3)), CEIL_CLASS, 1);
}
// ───────────── 중앙교무실 = 잡힌 학생 대기 방 (T3-5, P-24 ①) ─────────────
// 건물에서 가장 밝고 따뜻한 방(ART_SIGNATURE 1절): 천장등이 늘 켜져 있고(officeGlow), 동쪽 끝 대기석(소파 3 + 보조 의자 2 = 8자리,
// data holdSeats) 둘레에 낮은 탁자·코코아·담요·스탠드. 서쪽은 마주 보는 책상 섬 4개(교사 24자리). 남쪽 창 아래는 낮은 캐비닛(달빛이 든다).
const SOFA = { seat: 0.42, depth: 0.74, back: 0.18, arm: 0.13 } as const;

/** 2인 소파(앞 = -x, 길이 = z). 원점 = 좌석 가운데 바닥 */
function sofa(len: number, col: number, cush: number): P.Part[] {
  const d = SOFA.depth, inner = len - 2 * SOFA.arm;
  const p: P.Part[] = [
    at0(pp(rbox(d, 0.26, len, 0.03), col, dark(col)), 0, 0.13, 0),                                       // 받침
    at0(pp(rbox(d - SOFA.back - 0.02, 0.15, inner / 2 - 0.01, 0.05), cush), -SOFA.back / 2 + 0.01, 0.335, -inner / 4),   // 방석 두 개
    at0(pp(rbox(d - SOFA.back - 0.02, 0.15, inner / 2 - 0.01, 0.05), cush), -SOFA.back / 2 + 0.01, 0.335, inner / 4),
    at0(pp(rbox(SOFA.back, 0.5, inner, 0.05), col, dark(col)), d / 2 - SOFA.back / 2, 0.5, 0),             // 등받이
    at0r(pp(rbox(0.12, 0.3, inner / 2 - 0.04, 0.05), cush), d / 2 - SOFA.back - 0.05, 0.58, -inner / 4, 0, 0, -0.18),   // 등 쿠션
    at0r(pp(rbox(0.12, 0.3, inner / 2 - 0.04, 0.05), cush), d / 2 - SOFA.back - 0.05, 0.58, inner / 4, 0, 0, -0.18),
  ];
  for (const sz of [-1, 1]) p.push(at0(pp(rbox(d, 0.32, SOFA.arm, 0.04), col, dark(col)), 0, 0.42, sz * (len / 2 - SOFA.arm / 2)));   // 팔걸이
  return p;
}
/** 보조 의자(나무 팔걸이 없는 등의자, 앞 = -x) */
function sideChair(): P.Part[] {
  return [
    at0(pp(rbox(0.46, 0.07, 0.46, 0.02), 0x8a5a3e), 0, 0.42, 0),
    at0(pp(rbox(0.06, 0.42, 0.42, 0.02), 0x7a4e36), 0.2, 0.68, 0),
    ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => at0(pp(box(0.04, 0.4, 0.04), 0x5e3c2a), a! * 0.19, 0.2, b! * 0.19)),
  ];
}
function at0r(p: P.Part, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): P.Part { return { key: p.key, g: at(p.g, x, y, z, ry, rx, rz) }; }
function dark(c: number, k = 0.72): number { return new THREE.Color(c).multiplyScalar(k).getHex(); }

function buildHoldOffice(room: Rm): void {
  // 이 방 가구는 따로 묶어 달빛 그림자를 드리우지 않게 한다(대기석 8명 + 방이 삼각형 한도 안, STYLE 7절). 벽·창틀은 그대로 그림자를 만든다
  const rm: Rm = { ...room, b: new Batch() };
  const seats = holdSeatsIn(rm.r);
  const c = holdCenter(seats);
  // ---- 서쪽: 마주 보는 책상 섬 4개(3×2 = 6자리씩). 섬 사이 통로 0.8m, 문 앞(복도 쪽 1.3m)과 창 쪽 통로는 비운다 ----
  const lounge0 = seats.length ? Math.min(...seats.map((s) => s.x)) - 1.3 : rm.x1 - 4;   // 대기석 영역 서쪽 끝
  const nIsl = Math.max(1, Math.floor((lounge0 - rm.x0 - 0.9) / 3.55));
  const pitch = (lounge0 - rm.x0 - 0.9) / nIsl;
  const zs = [rm.z0 + 1.95, rm.z0 + 3.35, rm.z0 + 4.75];
  const xfs: { x: number; y: number; z: number; ry?: number }[] = [];
  const isl: number[] = [];
  for (let i = 0; i < nIsl; i++) {
    const xp = rm.x0 + 0.9 + pitch * (i + 0.5);
    isl.push(xp);
    for (const z of zs) {
      xfs.push({ x: xp + 0.35, y: rm.base, z, ry: rm.rnd() * 0.04 - 0.02 });
      xfs.push({ x: xp - 0.35, y: rm.base, z, ry: Math.PI + rm.rnd() * 0.04 - 0.02 });
    }
    solid(rm, xp, zs[1]!, 1.4, 4.2, 1.1); blob(rm, xp, zs[1]!, 2.2, 4.8);
  }
  inst(rm, deskUnit(true, 0), xfs.filter((_, k) => k % 3 !== 1)); inst(rm, deskUnit(true, 1), xfs.filter((_, k) => k % 3 === 1));
  // 책상 위 생활: 서류 더미·머그·화분(몇 자리만). 한 메시
  {
    const stack = (n: number, x: number, z: number) => { for (let k = 0; k < n; k++) sq(rm, 0.24, 0.035, 0.31, x + (rm.rnd() - 0.5) * 0.02, 0.74 + k * 0.035, z + (rm.rnd() - 0.5) * 0.02, k % 2 ? 0xf1ede2 : 0xe2dccb); };
    xfs.forEach((t, k) => {
      const sx = Math.cos(t.ry ?? 0) > 0 ? 1 : -1;   // 앉는 쪽(+x면 1). 책상 부품 좌표(lx, lz) → 월드 = t + sx·(lx, lz)
      const L = (lx: number, lz: number): [number, number] => [t.x + sx * lx, t.z + sx * lz];
      if (k % 3 === 0) { const [x, z] = L(0.15, -0.39); stack(2 + (k % 4), x, z); }
      if (k % 4 === 1) { const [x, z] = L(0.24, 0.36); sq(rm, 0.08, 0.09, 0.08, x, 0.74, z, [0xf1e6d2, 0x7f9fd0, 0xd9776c][k % 3]!); }
      if (k % 5 === 2) { const [x, z] = L(0.22, 0.6); sq(rm, 0.12, 0.1, 0.12, x, 0.74, z, 0xb88a5a); P.place(rm.b, [pp(sphere(0.09, 8, 6).scale(1, 0.8, 1), 0x5f8a58, 0x3f6a3e)], x, rm.base + 0.9, z); }
    });
  }
  // 스탠드 두 개(책상 위 갓이 빛난다): 늦게까지 남은 자리
  const lampAt: [number, number][] = isl.length >= 2 ? [[isl[1]! + 0.35 + 0.2, zs[0]! + 0.55], [isl[isl.length - 1]! - 0.35 - 0.2, zs[2]! - 0.55]] : [];   // 책상 부품 좌표 (0.2, 0.55): 서류·머그·달력을 피한다
  const shades: THREE.BufferGeometry[] = [];
  for (const [x, z] of lampAt) {
    sq(rm, 0.14, 0.02, 0.14, x, 0.74, z, 0x3a3f47);
    rm.b.add('metal', at(cyl(0.012, 0.012, 0.34, 5), x, rm.base + 0.94, z));
    shades.push(cyl(0.052, 0.113, 0.12, 10).translate(x, rm.base + 1.12, z));                             // 밤: 빛나는 갓(바깥)
    rm.b.add('props', at(paint(cyl(0.049, 0.108, 0.115, 10), 0xd8c8a8), x, rm.base + 1.12, z));            // 낮: 천 갓(안쪽)
  }
  // 남쪽 창 아래 낮은 캐비닛(창을 가리지 않는다) + 위에 꽂힌 바인더
  const wallZ = rm.sgn > 0 ? rm.z1 - 0.25 : rm.z0 + 0.25;
  const cabN = Math.max(0, Math.floor((lounge0 - rm.x0 - 0.4) / 1.1));
  for (let k = 0; k < cabN; k++) {
    const x = rm.x0 + 0.6 + k * 1.1;
    sq(rm, 1.05, 0.95, 0.45, x, 0, wallZ, 0x9aa0a6, 0x7c8288);   // 각진 상자(삼각형 절약, T3-43)
    for (let j = 0; j < 6; j++) if ((k + j) % 4 !== 3) sq(rm, 0.07, 0.3, 0.26, x - 0.4 + j * 0.15, 0.95, wallZ, BOOKS[(k * 3 + j) % BOOKS.length]!);
  }
  if (cabN) solid(rm, rm.x0 + 0.6 + ((cabN - 1) * 1.1) / 2, wallZ, cabN * 1.1, 0.5, 0.95);
  // 남쪽 창: 크림 콤비 블라인드 반쯤(T3-43). 나무 허리판 없는 벽 밑에 회색 걸레받이(복도 벽·서쪽 벽)
  officeBlinds(rm);
  {
    const corr = rm.r.doors.filter((q) => Math.abs(q.pos.z - rm.r.rect.z0) < 0.01).map((q) => [q.pos.x - 0.5, q.pos.x + 0.5] as [number, number]);
    skirting(rm, 'x', rm.x0, rm.x1, rm.z0, 1, corr);
    skirting(rm, 'z', rm.z0, rm.r.rect.z1 - (T + 0.1) / 2, rm.x0, 1);
  }
  // 서쪽 벽: 열쇠함(퍼즐). 큰 달력(단서)은 대기석 쪽 벽(SPACES office: '달력은 대기석 쪽 벽, 지금 게시판 자리')으로 — 아래 탕비 선반 위
  P.place(rm.b, keyBox(), rm.x0 + 0.04, rm.base, rm.cz - 1.5);
  P.place(rm.b, brassKey(), rm.x0 + 0.02, rm.base + 2.12, rm.cz - 1.5);   // T5-63: 열쇠함 위 황동 열쇠(달력 옆과 같은 그림)
  rm.ctx.puzzleSpots.set(`p-2f-keybox|${rm.r.id}`, { x: rm.x0 + 0.7, z: rm.cz - 1.5, r: 2.2 });            // T5-35: 교무실(대기석 방)에도 열쇠함 손 버튼 자리
  rm.ctx.puzzleSpots.set(`p-2f-keybox|${rm.r.id}|clue`, { x: rm.x1 - 0.8, z: rm.cz - 0.5, r: 2.2 });      // 달력(동쪽 벽) 앞
  clueLamp(rm, 'p-2f-keybox', rm.x0 + 0.7, 1.6, rm.cz - 1.5); clueLamp(rm, 'p-2f-keybox', rm.x1 - 0.8, 1.7, rm.cz - 0.5);   // T5-46 열쇠함·달력 단서 빛

  // ---- 동쪽: 대기석(소파 3 + 보조 의자 2) · 낮은 탁자 · 러그 · 스탠드 · 탕비 선반 ----
  const SOFA_C = 0x7a4636, CUSH = 0x95604a;            // 짙은 밤색 가죽: 호박빛 아래 가장 아늑하게 읽힌다
  const BLANKETS = [0xe8dcc4, 0xc99a96, 0xa4b08e];
  const pairs: [number, number][] = [[0, 1], [2, 3], [4, 5]];
  if (seats.length >= 8) {
    // 러그(대기석 영역을 방 안의 방으로)
    const xs = seats.map((s) => s.x), zz = seats.map((s) => s.z);
    const rx0 = Math.min(...xs) - 0.25, rx1 = Math.min(rm.x1 - 0.05, Math.max(...xs) + 0.25), rz0 = Math.min(...zz) - 0.35, rz1 = Math.min(rm.z1 - 0.05, Math.max(...zz) + 0.1);
    sq(rm, rx1 - rx0, 0.012, rz1 - rz0, (rx0 + rx1) / 2, 0, (rz0 + rz1) / 2, 0x5e3a34);
    sq(rm, rx1 - rx0 - 0.3, 0.014, rz1 - rz0 - 0.3, (rx0 + rx1) / 2, 0, (rz0 + rz1) / 2, 0x7a5448);
    pairs.forEach(([a, b], k) => {
      const sa = seats[a]!, sb = seats[b]!;
      const m = { x: (sa.x + sb.x) / 2, z: (sa.z + sb.z) / 2 }, f = seatFacing(m, c);
      const len = Math.hypot(sa.x - sb.x, sa.z - sb.z) + 0.9;
      // 좌석 가운데 = 자리보다 0.14m 뒤(캐릭터 원점은 좌석 앞쪽). 벽에 묻히지 않게 자른다
      let px = m.x - f.x * 0.14, pz = m.z - f.z * 0.14;
      const back = SOFA.depth / 2 + 0.02;
      px = Math.min(rm.x1 - back, Math.max(rm.x0 + back, px)); if (f.z !== 0) pz = Math.min(rm.z1 - back, Math.max(rm.z0 + back, pz));
      const ry = face(f.x, f.z);
      P.place(rm.b, sofa(len, SOFA_C, CUSH), px, rm.base, pz, ry);
      solid(rm, px, pz, f.x ? SOFA.depth : len, f.x ? len : SOFA.depth, 0.6); blob(rm, px, pz, f.x ? 1.0 : len + 0.3, f.x ? len + 0.3 : 1.0);
      // 담요: 등받이 위에 걸쳐 앞뒤로 흘러내림(한쪽 끝). 담요 부품의 +x = 등받이 쪽
      const off = (len / 2 - 0.42) * (k % 2 ? 1 : -1);
      const bx = px - f.x * 0.06 + (f.z ? off : 0), bz = pz - f.z * 0.06 + (f.x ? off : 0);
      P.place(rm.b, P.blanket(BLANKETS[k]!), bx, rm.base - 0.1, bz, ry);
    });
    for (const i of [6, 7]) {
      const s = seats[i]!, f = seatFacing(s, c);
      const px = s.x - f.x * 0.1, pz = s.z - f.z * 0.1;
      P.place(rm.b, sideChair(), px, rm.base, pz, face(f.x, f.z));
      solid(rm, px, pz, 0.46, 0.46, 0.5); blob(rm, px, pz, 0.7, 0.7);
    }
    // 낮은 탁자(대기석 가운데): 머그 둘·코코아 쟁반·휴지
    const tx = (seats[0]!.x + seats[4]!.x) / 2, tz = (seats[0]!.z + seats[1]!.z) / 2;
    blk(rm, 0.9, 0.05, 1.3, tx, 0.38, tz, 0xa87a52, 0x8a6040);
    for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const) sq(rm, 0.05, 0.38, 0.05, tx + a * 0.38, 0, tz + b * 0.58, 0x6a4a32);
    sq(rm, 0.8, 0.02, 1.2, tx, 0.12, tz, 0x8a6040);
    solid(rm, tx, tz, 0.9, 1.3, 0.43); blob(rm, tx, tz, 1.2, 1.6);
    blk(rm, 0.32, 0.02, 0.44, tx - 0.1, 0.43, tz + 0.2, 0xd8c8a8);                                                // 쟁반
    for (const [mx, mz, col] of [[-0.18, 0.08, 0xf1e6d2], [-0.02, 0.32, 0xd9776c], [0.25, -0.3, 0xf1e6d2]] as const) {
      rm.b.add('props', at(paint(cyl(0.042, 0.038, 0.095, 10), col, dark(col, 0.85)), tx + mx, rm.base + 0.49, tz + mz));
      rm.b.add('props', at(paint(cyl(0.035, 0.035, 0.004, 10), 0x5a3422), tx + mx, rm.base + 0.533, tz + mz));
    }
    blk(rm, 0.12, 0.09, 0.22, tx + 0.22, 0.43, tz + 0.35, 0xf4f1e8);                                               // 휴지 상자
    // 스탠드(창가 소파와 동쪽 소파 사이 구석): 큰 갓이 빛난다
    const fx = rm.x1 - 0.32, fz = rm.z1 - 0.32;
    sq(rm, 0.3, 0.03, 0.3, fx, 0, fz, 0x3a3f47);
    rm.b.add('metal', at(cyl(0.016, 0.016, 1.38, 6), fx, rm.base + 0.72, fz));
    shades.push(cyl(0.133, 0.213, 0.3, 14).translate(fx, rm.base + 1.5, fz));
    rm.b.add('props', at(paint(cyl(0.128, 0.207, 0.295, 14), 0xe6d6b8), fx, rm.base + 1.5, fz));
    solid(rm, fx, fz, 0.35, 0.35, 1.6);
    rm.ctx.lampSpots.push({ roomId: rm.r.id, pos: new THREE.Vector3(fx - 0.6, rm.base + 1.7, fz - 0.6), always: true, k: 1.25, range: 6.5, warm: true });
    // 탕비 선반(동쪽 벽, 복도 쪽): 전기포트(빨간 불)·코코아 상자·머그 걸이
    // 동쪽 벽은 유리 칸막이(T3-42): 선반·게시판·벽시계는 위까지 막힌 기둥(복도 쪽, 유리문 바로 남쪽)에 붙인다
    const pg = partitionGeom(rm.r);
    const kx = rm.x1 - 0.3, kz = pg ? (pg.pier[0] + pg.pier[1]) / 2 : rm.z0 + 0.85;
    blk(rm, 0.5, 0.9, 1.3, kx, 0, kz, 0xc9a27a, 0xa88255); solid(rm, kx, kz, 0.5, 1.3, 0.9);
    rm.b.add('props', at(paint(cyl(0.085, 0.1, 0.22, 12), 0xe8e6e0, 0xc8c6c0), kx, rm.base + 1.01, kz - 0.35));     // 전기포트
    rm.b.add('props', at(paint(cyl(0.06, 0.07, 0.03, 12), 0x3a3f47), kx, rm.base + 1.135, kz - 0.35));
    rm.b.add('props', at(paint(rbox(0.035, 0.16, 0.05, 0.012), 0x3a3f47), kx + 0.1, rm.base + 1.02, kz - 0.35));     // 손잡이
    rm.b.add('props', at(paint(cyl(0.012, 0.02, 0.07, 6).rotateZ(0.9), 0xe8e6e0), kx - 0.11, rm.base + 1.08, kz - 0.35));   // 주둥이
    sq(rm, 0.22, 0.02, 0.22, kx, 0.9, kz - 0.35, 0x3a3f47);
    rm.b.add('ledRed', at(box(0.012, 0.02, 0.03), kx - 0.1, rm.base + 0.93, kz - 0.35));
    // 큰 달력(탕비 선반 위, 열쇠함 단서 T4-2-2 · SPACES office): 대기석 8자리 어디서나 동그라미 두 날짜가 읽히는 크기(0.9×1.2m, 3m에서 숫자 약 18px).
    // 잡힌 학생의 단서 = 그 날짜에 빨간 동그라미(rm.ctx.calendar). 기본 그림은 복사해 두고 지울 때 되돌린다
    {
      const S = 2;   // 512×600 캔버스(동그라미·숫자가 흐려지지 않게)
      const calTex = textTexture([{ text: '11월', x: 128 * S, y: 44 * S, size: 50 * S, color: '#c4452f' }, ...[0, 1, 2, 3, 4].flatMap((r) => [0, 1, 2, 3, 4, 5, 6].map((cc) => ({ text: String(r * 7 + cc + 1 > 30 ? '' : r * 7 + cc + 1), x: (22 + cc * 34) * S, y: (100 + r * 44) * S, size: 24 * S, color: cc === 0 ? '#c4452f' : '#2a2e35' })))], 256 * S, 300 * S, '#f4f0e4');
      calTex.anisotropy = 4;
      const cal = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.2), new THREE.MeshStandardMaterial({ map: calTex, roughness: 0.9, color: 0xbab6aa }));
      cal.position.set(rm.x1 - 0.035, rm.base + 1.56, kz + 0.05); cal.rotation.y = -Math.PI / 2;
      rm.ch.innerGroup.add(cal);
      blk(rm, 0.02, 0.05, 0.12, rm.x1 - 0.02, 2.17, kz + 0.05, 0x3a3f47);                                      // 거는 고리
      P.place(rm.b, brassKey(), rm.x1 - 0.02, rm.base + 2.3, kz + 0.3, Math.PI);                                // T5-63: 달력 위 황동 열쇠(열쇠함 위와 같은 그림)
      const cv = calTex.image as HTMLCanvasElement, g = cv.getContext('2d')!;
      const plain = g.getImageData(0, 0, cv.width, cv.height);
      rm.ctx.calendar = {
        set(days) {
          g.putImageData(plain, 0, 0);
          g.strokeStyle = '#c4452f'; g.lineWidth = 4 * S; g.lineCap = 'round';
          for (const d of days) {
            if (d < 1 || d > 30) continue;   // 11월(게임 날짜 11/26, Q-19)
            const r = Math.floor((d - 1) / 7), cc = (d - 1) % 7;
            g.beginPath(); g.ellipse((22 + cc * 34) * S, (100 + r * 44) * S, 17 * S, 15 * S, -0.15, 0.2, Math.PI * 2.08); g.stroke();   // 펜으로 한 번에 그린 동그라미(끝이 살짝 겹침)
          }
          calTex.needsUpdate = true;
        },
      };
    }
    sq(rm, 0.22, 0.17, 0.3, kx, 0.9, kz + 0.1, 0x7a4a2a);
    sq(rm, 0.23, 0.05, 0.31, kx, 1.07, kz + 0.1, 0xc4452f);
    for (let k = 0; k < 3; k++) rm.b.add('props', at(paint(cyl(0.04, 0.036, 0.09, 10), [0xf1e6d2, 0x7f9fd0, 0xe8c66a][k]!), kx + 0.05, rm.base + 0.945, kz + 0.42 - k * 0.0 + (k - 1) * 0.1));
    // 벽시계(동쪽 벽, 소파 위): 12시 47분
    const wx = rm.x1 - 0.03, wy = rm.base + (pg ? 2.5 : 2.05), wz = pg ? kz : (seats[0]!.z + seats[1]!.z) / 2;
    rm.b.add('props', at(paint(cyl(0.215, 0.215, 0.035, 20).rotateZ(Math.PI / 2), 0x3a3f47), wx + 0.005, wy, wz));     // 테
    rm.b.add('props', at(paint(cyl(0.19, 0.19, 0.012, 20).rotateZ(Math.PI / 2), 0xf6f3ea), wx - 0.016, wy, wz));       // 흰 판
    rm.b.add('props', at(paint(box(0.01, 0.11, 0.018).translate(0, 0.045, 0).rotateX((12.78 / 12) * Math.PI * 2), 0x22252a), wx - 0.025, wy, wz));   // 시침(12시 47분)
    rm.b.add('props', at(paint(box(0.01, 0.16, 0.012).translate(0, 0.07, 0).rotateX((47 / 60) * Math.PI * 2), 0x22252a), wx - 0.03, wy, wz));            // 분침
  }
  // 천장(T3-43, SPACES office '실제 모습'): 섬마다 가는 일자 줄조명 + 통로·대기석 위 원형 다운라이트. 보이는 모양만(점광 추가 없음).
  // 밤 = officeGlow(늘 켜짐, 스위치와 무관), 낮 = 그 바로 위 lampTube(형광등과 같은 낮 발광). 실내등 점광 자리는 아래
  const CY = rm.base + CEIL_CLASS;
  const tubes: THREE.BufferGeometry[] = [];
  const seed = (k: number) => { const v = ((k * 0.618034) % 1) * 0.96 + 0.02; return new THREE.Color(v, v, v); };
  let li = 0;
  const strip = (x: number, z0: number, z1: number) => {
    const L = z1 - z0, zc = (z0 + z1) / 2;
    rm.b.add('props', at(paint(box(0.12, 0.03, L + 0.04), 0xe8e6e0), x, CY - 0.015, zc));
    rm.b.add('lampTube', at(paint(box(0.075, 0.006, L), seed(li++)), x, CY - 0.032, zc));
    tubes.push(box(0.07, 0.006, L - 0.01).translate(x, CY - 0.036, zc));
  };
  const down = (x: number, z: number) => {
    rm.b.add('props', at(paint(cyl(0.1, 0.1, 0.014, 10), 0xeceae4), x, CY - 0.007, z));
    rm.b.add('lampTube', at(paint(cyl(0.072, 0.072, 0.006, 10), seed(li++)), x, CY - 0.016, z));
    tubes.push(cyl(0.068, 0.068, 0.004, 10).translate(x, CY - 0.02, z));
  };
  for (const xp of isl) strip(xp, zs[0]! - 0.6, zs[2]! + 0.6);
  const aisleX = [rm.x0 + (isl[0]! - 0.7 - rm.x0) / 2, ...isl.slice(1).map((x, i) => (x + isl[i]!) / 2), (isl[isl.length - 1]! + lounge0) / 2 + 0.3];
  const real2F = rm.ctx.floor.id === '2F';   // T5-17 ⑨: 복도 쪽 통로 위는 배플 천장(아래 officeInterior2F)이라 그 줄 다운라이트는 없다
  for (const x of aisleX) for (const z of real2F ? [rm.cz, rm.z1 - 0.9] : [rm.z0 + 0.75, rm.cz, rm.z1 - 0.9]) down(x, z);
  if (seats.length) for (const dx of [-0.9, 0.9]) for (const dz of [-1.1, 1.1]) down(c.x + dx, c.z + dz);
  if (real2F) tubes.push(...officeInterior2F(rm, { isl, zs, lounge0 }));
  const g = mergeAll([...tubes, ...shades]);
  if (g) { const m = new THREE.Mesh(g, rm.ctx.M.officeGlow); m.name = `${rm.r.id}-warmglow`; rm.ch.innerGroup.add(m); }
  // 문 안쪽 위: 복도에서 다가가면 이 점광이 문 유리·문틈·복도 벽과 천장을 호박색으로 물들인다(새는 빛)
  rm.ch.innerGroup.add(rm.b.build(rm.ctx.M as unknown as Record<string, THREE.Material>, { cast: [] }));
  for (const d of rm.r.doors) if (Math.abs(d.pos.z - rm.r.rect.z0) < 0.01) rm.ctx.lampSpots.push({ roomId: rm.r.id, pos: new THREE.Vector3(d.pos.x + 0.3, rm.base + 1.5, rm.doorZ + rm.sgn * 1.8), always: true, k: 1.4, kOut: 2.6, range: 7, warm: true });
  rm.ctx.lampSpots.push({ roomId: rm.r.id, pos: new THREE.Vector3(rm.x0 + rm.w * 0.25, rm.base + 2.45, rm.cz), always: true, k: 1.4, range: 9, warm: true });
}

/** 황동 열쇠 실루엣(T5-63 · H-47 ⑧): 열쇠함 위와 교무실 달력 옆에 같은 그림 — 달력 단서가 열쇠함에 쓰인다는 게 그림으로 이어진다.
 *  부품 좌표: 벽 면 위, 앞 = +x(keyBox 와 같은 약속) */
function brassKey(s = 1.4): P.Part[] {
  const B = 0xc9a23a;
  return [
    pp(at(new THREE.TorusGeometry(0.035 * s, 0.009 * s, 6, 14).rotateY(Math.PI / 2), 0.012, 0, -0.07 * s), B, 0x9a7a2a),
    pp(at(box(0.012, 0.016 * s, 0.13 * s), 0.012, 0, 0.03 * s), B),
    pp(at(box(0.012, 0.03 * s, 0.014 * s), 0.012, -0.02 * s, 0.075 * s), B),
    pp(at(box(0.012, 0.022 * s, 0.014 * s), 0.012, -0.016 * s, 0.045 * s), B),
  ];
}
function keyBox(): P.Part[] {
  const p: P.Part[] = [pp(rbox(0.12, 0.9, 1.1, 0.015), 0x8a8f96, 0x6b7078)];
  p[0]!.g = at(p[0]!.g, 0.06, 1.55, 0);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) p.push(at0(pp(cyl(0.012, 0.012, 0.03, 6).rotateZ(Math.PI / 2), c === 2 && r === 1 ? 0xf2c94c : 0xc9ced4), 0.125, 1.28 + r * 0.2, -0.4 + c * 0.16));
  return p;
}

// ───────────── 실험실 ─────────────
/** 실험실 안전수칙 포스터(SPACES lab: 노랑/분홍 인포그래픽). 세 장을 만들어 실험실 모두가 나눠 쓴다(T5-2a) */
const labPosters: THREE.CanvasTexture[] = [];
function labPoster(k: number): THREE.CanvasTexture {
  if (labPosters[k]) return labPosters[k]!;
  const W = 250, H = 350, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d') as CanvasRenderingContext2D;
  const pink = k % 2 === 1, bg = pink ? '#f6d3dc' : '#f7e59a', ink = pink ? '#a8324e' : '#2f4a7a', F = "'Pretendard', 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif";
  g.fillStyle = '#fbf8f0'; g.fillRect(0, 0, W, H);
  g.fillStyle = bg; g.fillRect(8, 8, W - 16, H - 16);
  g.fillStyle = ink; g.fillRect(8, 8, W - 16, 62);
  g.fillStyle = '#fffaf0'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 26px ${F}`; g.fillText(['실험실 안전 수칙', '보호 장구 착용', '비상시 행동 요령'][k] ?? '안전 수칙', W / 2, 40);
  for (let i = 0; i < 3; i++) {
    const y = 108 + i * 78;
    g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(46, y, 26, 0, Math.PI * 2); g.fill();
    g.strokeStyle = ink; g.lineWidth = 4; g.stroke();
    g.fillStyle = ink; g.font = `800 24px ${F}`; g.fillText(String(i + 1), 46, y + 1);
    g.fillStyle = 'rgba(40,40,48,0.72)'; g.fillRect(86, y - 16, 130 - i * 14, 9); g.fillRect(86, y + 2, 118, 7); g.fillRect(86, y + 15, 90 + i * 10, 7);
  }
  g.fillStyle = ink; g.fillRect(8, H - 30, W - 16, 22);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  labPosters[k] = t; return t;
}

function buildLab(rm: Rm): void {
  const id = rm.r.id;
  const bench = (): P.Part[] => [
    at0(pp(rbox(1.0, 0.05, 1.6, 0.012), 0xe9ebee), 0, 0.9, 0),
    at0(pp(rbox(0.9, 0.82, 1.5, 0.012), 0xcfd3d8, 0xaeb3ba), 0, 0.41, 0),   // 길이 1.6: 줄 사이 0.8m 틈으로 건너다닌다(T3-34)
    at0(pp(box(0.3, 0.12, 0.4), 0x9aa4ac), 0, 0.92, 0.5),                       // 싱크
    at0(pp(cyl(0.012, 0.012, 0.3, 6), 0xd4d8dc), -0.15, 1.05, 0.5),
    at0(pp(cyl(0.012, 0.012, 0.18, 6).rotateZ(Math.PI / 2), 0xd4d8dc), -0.06, 1.2, 0.5),   // 구부러진 수도꼭지
    // 파란 교반기(T5-2a: 원색 정육면체 → 흰 몸통 + 파란 윗판 + 다이얼 두 개, Neon H-36)
    at0(pp(rbox(0.17, 0.07, 0.2, 0.015), 0xe4e6e8, 0xc4c8cc), 0.1, 0.96, -0.55),
    at0(pp(rbox(0.15, 0.012, 0.15, 0.004), 0x3a78d8), 0.1, 1.0, -0.57),
    at0(pp(cyl(0.014, 0.014, 0.012, 8).rotateZ(Math.PI / 2), 0x2a2e35), 0.19, 0.95, -0.5),
    at0(pp(cyl(0.014, 0.014, 0.012, 8).rotateZ(Math.PI / 2), 0x2a2e35), 0.19, 0.95, -0.6),
    // T5-2a 표면: 흰 상판 아래 회색 띠(상판 두께가 읽히게) + 양 긴 면의 수납장 문 홈 2줄·손잡이(흰 덩어리 상자로만 보였다)
    at0(pp(box(0.94, 0.025, 1.54), 0x9aa1aa), 0, 0.865, 0),
    ...[-1, 1].flatMap((sx) => [-0.27, 0.27].map((dz) => at0(pp(box(0.006, 0.66, 0.012), 0x8d949c), sx * 0.452, 0.45, dz))),
    ...[-1, 1].flatMap((sx) => [-0.54, 0, 0.54].map((dz) => at0(pp(box(0.014, 0.018, 0.12), 0x6b7078), sx * 0.457, 0.72, dz))),
    at0(pp(box(0.92, 0.06, 1.52), 0x6b7078), 0, 0.03, 0),                       // 걸레받이(바닥과 닿는 어두운 띠)
  ];
  const stool = (): P.Part[] => [at0(pp(cyl(0.2, 0.17, 0.05, 10), 0xf1f2f4), 0, 0.46, 0), at0(pp(cyl(0.03, 0.03, 0.44, 6), 0xd4d8dc), 0, 0.22, 0)];
  const cols = [rm.x0 + rm.w / 3, rm.x0 + (2 * rm.w) / 3], rows = [rm.cz - 2.4, rm.cz, rm.cz + 2.4];
  const bx: { x: number; y: number; z: number }[] = [], st: { x: number; y: number; z: number; ry?: number }[] = [];
  for (const x of cols) for (const z of rows) {
    bx.push({ x, y: rm.base, z }); solid(rm, x, z, 1.0, 1.6, 0.95); blob(rm, x, z, 1.3, 1.9);
    st.push({ x: x + 0.75, y: rm.base, z: z - 0.5 }, { x: x - 0.75, y: rm.base, z: z + 0.5 });
  }
  inst(rm, bench(), bx); inst(rm, stool(), st);
  // 앞(서쪽): 칠판 + 교사용 실험대
  P.place(rm.b, P.blackboard(), rm.x0, rm.base, rm.cz);
  blk(rm, 0.9, 0.95, 2.6, rm.x0 + 1.4, 0, rm.cz, 0xcfd3d8, 0xaeb3ba); solid(rm, rm.x0 + 1.4, rm.cz, 0.9, 2.6, 0.95);
  // 벽: 안전수칙 포스터 · 태블릿 충전함
  for (let k = 0; k < 3; k++) {
    // T5-2a: 단색 사각형 → 인포그래픽(머리띠 + 제목 + 그림 동그라미 + 글줄). 텍스처는 실험실 4곳이 나눠 쓴다
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.7), new THREE.MeshStandardMaterial({ map: labPoster(k), roughness: 0.9, color: 0xd8d4cc }));
    m.position.set(rm.x1 - 0.03, rm.base + 1.5, rm.cz - 2 + k * 1.6); m.rotation.y = -Math.PI / 2; rm.ch.innerGroup.add(m);
  }
  blk(rm, 0.5, 1.1, 0.9, rm.x1 - 0.35, 0, rm.z1 - 0.8, 0x2a2e35, 0x1a1d22); solid(rm, rm.x1 - 0.35, rm.z1 - 0.8, 0.5, 0.9, 1.1);
  blk(rm, 0.46, 0.05, 0.8, rm.x1 - 0.35, 1.1, rm.z1 - 0.8, 0x7fa4c8, undefined, 0, 'glass');
  // 충전함 유리문 안 '충전 중' 호박색 점 두 줄(T5-2a, ART 2절 기둥 1: 달빛만 있던 실험실의 작은 따뜻한 빛 한 점)
  for (let r = 0; r < 2; r++) for (let k = 0; k < 6; k++) rm.b.add('warmGlow', at(box(0.008, 0.014, 0.03), rm.x1 - 0.605, rm.base + 0.42 + r * 0.36, rm.z1 - 1.1 + k * 0.12));
  // 종류별 소품
  if (id.includes('earth')) {
    rm.ctx.puzzleSpots.set(`p-b1-earth|${rm.r.id}`, { x: cols[0]!, z: rows[0]!, r: 2.6 });
    clueLamp(rm, 'p-b1-earth', cols[0]!, 1.7, rows[0]!, 0.5, 2.4, { x: cols[0]! + 0.25, y: 0.95, z: rows[0]! + 0.3, ry: 0.5 });   // T5-46
    const g = sphere(0.3, 16, 12); rm.b.add('props', at(paint(g, 0x3a78a8, 0x2a5a80), rm.x0 + 1.4, rm.base + 1.5, rm.cz - 0.9));
    rm.b.add('props', at(paint(cyl(0.02, 0.02, 0.4, 6), 0x6b7078), rm.x0 + 1.4, rm.base + 1.15, rm.cz - 0.9));   // 지구본 받침 기둥: 교사 실험대 윗면(0.95)에서 시작(T3-65)
    rm.b.add('props', at(paint(box(0.02, 0.9, 1.5), 0xc9c4b0), rm.x0 + 0.04, rm.base + 1.6, rm.z1 - 1.4));          // 세계지도
    // 암석 표본 상자(T5-2a: 닫힌 단색 상자 → 칸 나뉜 얕은 나무 쟁반 + 돌 12개, 색·크기가 조금씩 다르다)
    sq(rm, 0.5, 0.05, 0.4, cols[0]!, 0.95, rows[0]!, 0x9a7650);
    sq(rm, 0.46, 0.01, 0.36, cols[0]!, 1.0, rows[0]!, 0xe8e0cc);
    for (let i = 0; i < 12; i++) {
      const gx = cols[0]! - 0.19 + (i % 4) * 0.127, gz = rows[0]! - 0.12 + Math.floor(i / 4) * 0.12;
      rm.b.add('props', at(paint(sphere(0.026 + (i % 3) * 0.006, 6, 5), [0x6a6e74, 0xa89a88, 0x3c3f44, 0xc8c0b0, 0x8a5a48, 0x58606a][i % 6]!), gx, rm.base + 1.025, gz, i));
    }
    for (let k = 1; k < 4; k++) sq(rm, 0.008, 0.03, 0.36, cols[0]! - 0.25 + k * 0.127, 1.0, rows[0]!, 0x7a5a3a);
    // T5-63 (H-47 ⑪): 쟁반 테두리 황동 띠 + 문 쪽(북) 가장자리 디지털 자물쇠(prompt: 표본 상자의 디지털 자물쇠)
    for (const [w, d, ox, oz] of [[0.52, 0.012, 0, -0.206], [0.52, 0.012, 0, 0.206], [0.012, 0.42, -0.256, 0], [0.012, 0.42, 0.256, 0]] as const) sq(rm, w, 0.012, d, cols[0]! + ox, 1.0, rows[0]! + oz, 0xc9a23a);
    sq(rm, 0.12, 0.06, 0.025, cols[0]!, 0.945, rows[0]! - 0.222, 0x2a2e35);
    rm.b.add('exitGlow', at(box(0.08, 0.016, 0.004), cols[0]!, rm.base + 0.985, rows[0]! - 0.236));
    // 먼 벽 띠창(가운데) 바로 아래의 굴절 망원경: 삼발이 + 창을 향해 든 흰 경통 — 문에서 보면 띠창의 달과 함께 읽힌다(T3-46c)
    const tz = rm.sgn > 0 ? rm.z1 - 1.0 : rm.z0 + 1.0, tx = rm.cx + 0.4, tip = rm.sgn > 0 ? 1 : -1;
    for (let k = 0; k < 3; k++) {
      const a = k * 2.094 + 0.5;
      rm.b.add('metal', at(cyl(0.014, 0.014, 1.1, 5), tx + Math.cos(a) * 0.2, rm.base + 0.55, tz + Math.sin(a) * 0.2, 0, -Math.sin(a) * 0.36, Math.cos(a) * 0.36));
    }
    rm.b.add('props', at(paint(box(0.2, 0.05, 0.2), 0x2a2e35), tx, rm.base + 1.1, tz));
    rm.b.add('props', at(paint(cyl(0.055, 0.075, 0.95, 10), 0xf4f4f0, 0xd4d4cc), tx, rm.base + 1.38, tz + tip * 0.36, 0, 0.9 * tip, 0));   // 경통(창 쪽으로 기울임)
    rm.b.add('props', at(paint(cyl(0.085, 0.085, 0.06, 10), 0x1a1d22), tx, rm.base + 1.65, tz + tip * 0.74, 0, 0.9 * tip, 0));            // 대물렌즈 덮개
    rm.b.add('props', at(paint(cyl(0.02, 0.02, 0.14, 6), 0x2a2e35), tx, rm.base + 1.02, tz - tip * 0.1, 0, -0.9 * tip, 0));                // 접안부
    solid(rm, tx, tz, 0.6, 0.6, 1.2);
  } else if (id.includes('chem')) {
    rm.ctx.puzzleSpots.set(`p-1f-indicator|${rm.r.id}`, { x: rm.x1 - 0.9, z: rm.cz - 1.6, r: 1.8 });   // T5-35: 시약장 앞(비커는 실험대 단서로 그대로)
    clueLamp(rm, 'p-1f-indicator', rm.x1 - 0.9, 1.8, rm.cz - 1.6); clueLamp(rm, 'p-1f-indicator', cols[0]!, 1.6, rows[0]!);   // T5-46 시약장·비커 단서 빛
    const cs = [0xf2d24a, 0x4ac26a, 0x3a78d8, 0xe0463c, 0x8a58c8];
    cs.forEach((c, k) => { const z = rows[0]! - 0.56 + k * 0.28; rm.b.add('glass', at(cyl(0.05, 0.05, 0.16, 12), cols[0]!, rm.base + 1.04, z)); rm.b.add('props', at(paint(new THREE.TorusGeometry(0.05, 0.004, 4, 16).rotateX(Math.PI / 2), 0xdfe6ee), cols[0]!, rm.base + 1.12, z)); rm.b.add('props', at(paint(cyl(0.045, 0.045, 0.07, 12), new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.25).getHex(), c), cols[0]!, rm.base + 0.995, z)); rm.b.add('props', at(paint(box(0.002, 0.03, 0.05), 0xf6f3ea), cols[0]! - 0.051, rm.base + 1.07, z)); });   // T5-2a: 비커 = 얇은 유리 + 테두리 + 60% 액체 + 흰 라벨(불투명 원기둥처럼 보였다)   // 문에서 가장 가까운 앞 실험대(T3-46b)
    put(rm, reagentCabinet(1.3), rm.x1 - 0.2, rm.cz - 1.6); solid(rm, rm.x1 - 0.25, rm.cz - 1.6, 0.5, 1.3, 1.9);  // 시약장(T5-35: 지시약 퍼즐 자리 = 이 장, 앞 = -x)
    // T5-63 (H-47 ⑥, r2 12/21 선생님: 빨간 줄 하나로는 스포이트로 안 읽혔다): 비커 옆 펼친 실험 노트 오른쪽 쪽 + 시약장 유리문에 같은 스포이트 표지(kit dropperSign)
    const nx = cols[0]! - 0.3, nz = rows[0]!;
    sq(rm, 0.3, 0.012, 0.44, nx, 0.95, nz, 0x3a5a8a);                                                                       // 노트 표지(파랑)
    for (const dz of [-0.105, 0.105]) sq(rm, 0.28, 0.006, 0.2, nx, 0.962, nz + dz, 0xf6f3ea);                               // 펼친 두 쪽
    for (let k = 0; k < 6; k++) sq(rm, 0.2, 0.002, 0.004, nx, 0.968, nz - 0.175 + k * 0.028, 0x8a8478);                    // 왼쪽 쪽 줄글
    P.place(rm.b, dropperSign(0.62).map((pt) => ({ ...pt, g: pt.g.clone().rotateZ(-Math.PI / 2) })), nx, rm.base + 0.97, nz + 0.105, -Math.PI / 2);   // 오른쪽 쪽에 누운 표지(위 = 문 반대쪽 +z)
    put(rm, dropperSign(), rm.x1 - 0.408, rm.cz - 1.6 + 0.3, 0, 1.45);                                                     // 시약장 유리문 눈높이
    rm.ctx.puzzleSpots.set(`p-1f-indicator|${rm.r.id}|clue`, { x: nx, z: nz, r: 1.8, h: 1.3 });                                      // 실험 노트 손 버튼·꼬리표 자리
  } else if (id.includes('physics')) {
    rm.ctx.puzzleSpots.set(`p-b1-circuit|${rm.r.id}`, { x: cols[0]!, z: rows[0]!, r: 2.6 });   // T5-67: 앞 실험대(rows[0]) — 가운데 실험대(rows[1])는 은신처 b1-physics-h1 자리라 손 버튼이 '숨기'로 뺏겼다
    clueLamp(rm, 'p-b1-circuit', cols[0]!, 1.7, rows[0]!, 0.5, 2.4, { x: cols[0]! + 0.25, y: 0.95, z: rows[0]! + 0.3, ry: 0.5 });   // T5-46
    for (let k = 0; k < 4; k++) {
      sq(rm, 0.3, 0.02, 0.4, cols[0]!, 0.95, rows[k % 3]! - 0.6 + (k > 2 ? 0.8 : 0), 0x2a7a4a);                       // 회로판
      rm.b.add('metal', at(cyl(0.01, 0.01, 0.9, 5), rm.x0 + 0.5 + k * 0.0, rm.base + 0.45, rm.z1 - 0.5 - k * 0.18));
    }
    blk(rm, 0.4, 0.2, 0.3, cols[0]!, 0.95, rows[0]! + 0.5, 0x4a5058, 0x30343a);                                                   // 전원장치
    // 앞판(T5-2a): 다이얼 둘 + 빨강·검정 단자 + 초록 전원 점(B1 = 차가운 빛만). 앞 = 교사 쪽(−x)
    for (const dz of [-0.07, 0.03]) rm.b.add('props', at(paint(cyl(0.025, 0.025, 0.015, 10).rotateZ(Math.PI / 2), 0xd8dadc, 0x9a9ea4), cols[0]! - 0.205, rm.base + 1.08, rows[0]! + 0.5 + dz));
    for (const [dz, c] of [[0.1, 0xc83a32], [0.125, 0x1a1c20]] as const) rm.b.add('props', at(paint(cyl(0.008, 0.008, 0.02, 6).rotateZ(Math.PI / 2), c), cols[0]! - 0.207, rm.base + 1.01, rows[0]! + 0.5 + dz));
    rm.b.add('moonGlow', at(box(0.004, 0.008, 0.008), cols[0]! - 0.202, rm.base + 1.11, rows[0]! + 0.5 + 0.12));
    put(rm, circuitDemo(), cols[0]! - 0.1, rows[0]! + 0.05, face(-1, -1), 0.95);                                         // 문에서 보이는 앞 실험대 위 시연 회로판(전구 둘, T3-46c)
    // T5-63 (H-47 ②): 칠판 오른쪽에 분필 전구·전선 그림 — 시연 회로판의 전구와 같은 그림이라 칠판 단서가 회로판에 쓰인다는 게 보인다(순서는 그리지 않는다)
    const CH = 0xe8e6dc, bxw = rm.x0 + 0.027, bz0 = rm.cz + 1.0, by = 1.78, S = 1.7;   // S: 문에서도 읽히게 키운 배율
    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; rm.b.add('props', at(paint(box(0.004, 0.014, 0.06 * S), CH), bxw, rm.base + by + 0.1 * S * Math.sin(a), bz0 + 0.1 * S * Math.cos(a), 0, Math.PI / 2 - a, 0)); }   // 원 둘레 접선 방향(x축 회전: z축 → (cos a, −sin a))
    for (const dz of [-0.03 * S, 0.03 * S]) sq(rm, 0.004, 0.1 * S, 0.012, bxw, by - 0.1 * S, bz0 + dz, CH);   // 필라멘트(∩): 받침에서 올라온 두 줄
    sq(rm, 0.004, 0.012, 0.06 * S + 0.012, bxw, by - 0.006, bz0, CH);
    sq(rm, 0.004, 0.06 * S, 0.07 * S, bxw, by - 0.16 * S - 0.03 * S, bz0, CH);                                                             // 소켓
    for (const [y, z, w, d] of [[by - 0.3 * S, bz0 + 0.25 * S, 0.012, 0.5 * S], [by - 0.18 * S, bz0 - 0.002, 0.24 * S, 0.012], [by - 0.18 * S, bz0 + 0.5 * S, 0.24 * S, 0.012]] as const) sq(rm, 0.004, w, d, bxw, y - w / 2 + 0.006, z, CH);   // 전선
    for (const [h, dz] of [[0.12 * S, 0.42 * S], [0.07 * S, 0.46 * S]] as const) sq(rm, 0.004, h, 0.012, bxw, by - 0.3 * S - h / 2, bz0 + dz, CH);   // 전지 기호
    rm.ctx.puzzleSpots.set(`p-b1-circuit|${rm.r.id}|clue`, { x: rm.x0 + 0.3, z: bz0 + 0.2, r: 2.6, h: 2.25 });                           // 칠판 단서 손 버튼·꼬리표 자리
  } else if (id.includes('bio')) {
    for (const x of cols) for (const z of rows) {
      blk(rm, 0.1, 0.28, 0.1, x - 0.1, 0.95, z + 0.3, 0x2a2e35); blk(rm, 0.12, 0.04, 0.16, x - 0.1, 0.95, z + 0.3, 0x2a2e35);   // 현미경 6대
    }
    const hx = rm.cx, hz = rm.sgn > 0 ? rm.z1 - 0.55 : rm.z0 + 0.55;                                                    // 인체 모형: 문에서 보이는 가운데 통로 끝(T3-46b)
    P.place(rm.b, anatomyModel(), hx, rm.base, hz, face(0, -rm.sgn));
    solid(rm, hx, hz, 0.6, 0.6, 1.9);
  }
  lights(rm, Math.max(2, Math.floor(rm.w / 3)), 3, CEIL_CLASS, 2);
}

// ───────────── 음악실 ─────────────
function buildMusic(rm: Rm): void {
  const bz = rm.sgn > 0 ? rm.cz + 0.3 : rm.cz;
  // 방음 패널(서·북쪽 벽): 나무 슬랫 + 하늘색 사각 무늬
  for (let k = 0; k < Math.floor(rm.d / 1.2); k++) {
    const z = rm.z0 + 0.6 + k * 1.2;
    sq(rm, 0.05, 2.2, 1.1, rm.x0 + 0.03, 0.3, z, 0xb9895a);
    sq(rm, 0.06, 0.4, 0.4, rm.x0 + 0.06, 0.9 + (k % 3) * 0.5, z, k % 2 ? 0x9fd0e8 : 0x7fb4d4);
  }
  // 그랜드피아노(퍼즐 대상): 검은 몸통 + 열린 뚜껑 + 다리 3 + 건반 + 의자
  const px = rm.x0 + 3.4, pz = bz;
  rm.ctx.puzzleSpots.set(`p-4f-piano|${rm.r.id}`, { x: px, z: pz, r: 2.7 });
  clueLamp(rm, 'p-4f-piano', px, 1.9, pz, 0.5, 3);   // T5-46
  blk(rm, 1.4, 0.2, 2.1, px, 0.72, pz, 0x2c2f37, 0x15171a, 0, 'lacquer');   // T5-2a: 칠 재질 + 한 단 밝은 검정(순흑은 형태가 안 읽힌다)
  rm.b.add('props', at(paint(box(1.3, 0.012, 2.0), 0x8a6a48), px, rm.base + 0.925, pz));   // 열린 몸통 안 나무 향판(밝은 면 하나로 '열린 그랜드피아노'가 읽힌다)
  for (let k = 0; k < 7; k++) rm.b.add('metal', at(box(1.1, 0.004, 0.006), px + 0.05, rm.base + 0.935, pz - 0.6 + k * 0.2));   // 현
  // 열린 뚜껑: 오른쪽(+x) 긴 변 경첩에서 43도로 들려 올라가고 지지대가 몸통 위에서 받친다(T3-37: 허공에 뜨지 않게)
  const lidA = 0.75, lidL = 1.4, hx = px + 0.7, hy = rm.base + 0.92;
  rm.b.add('lacquer', at(paint(box(lidL, 0.03, 1.9), 0x30343c, 0x1e2127), hx - (lidL / 2) * Math.cos(lidA), hy + (lidL / 2) * Math.sin(lidA) + 0.015, pz, 0, 0, -lidA));
  // 뚜껑 윗면을 따라 긴 달빛 반사 띠(한 가지, T3-46d): 뚜껑과 같이 기울어진 얇은 발광 띠 둘
  for (const [zo, len, wd] of [[-0.42, 1.25, 0.09], [0.3, 1.1, 0.05], [-0.93, 1.3, 0.02]] as const) {   // 띠 폭 키움 + 북쪽(문 쪽) 긴 모서리 세 번째 띠(T3-65 ③)
    const ca = Math.cos(lidA), sa = Math.sin(lidA);
    rm.b.add('moonGlow', at(box(len, 0.004, wd), hx - (lidL / 2) * ca + 0.017 * sa, hy + (lidL / 2) * sa + 0.015 + 0.017 * ca, pz + zo, 0, 0, -lidA));
  }
  // 몸통 옆면 광택(T5-2a r3): 문 쪽 시점에서는 몸통 옆면이 화면을 차지한다 → 네 면 윗모서리 가는 반사 선 + 가운데 넓고 옅은 반사 띠
  for (const [w, d, ox, oz] of [[1.42, 0.004, 0, -1.052], [1.42, 0.004, 0, 1.052], [0.004, 2.12, -0.702, 0], [0.004, 2.12, 0.702, 0]] as const) {
    rm.b.add('lidSheen', at(box(w, 0.01, d), px + ox, rm.base + 0.905, pz + oz));
    rm.b.add('lidSheen', at(box(w * 0.82 || 0.004, 0.022, d * 0.82 || 0.004), px + ox * 1.001, rm.base + 0.79, pz + oz * 1.001));
  }
  // 뚜껑 안쪽 면(문 쪽 시점에서 보이는 면)에 비친 창의 달빛(T5-2a r3: 문에서는 뚜껑 윗면이 안 보여 가장자리 한 줄만 읽혔다).
  // 넓고 옅은 띠 하나 + 가는 띠 하나, 뚜껑 끝으로 갈수록 끊기게 길이를 다르게
  for (const [zo, len, wd, off] of [[-0.15, 1.15, 0.22, 0.0], [0.42, 0.9, 0.04, 0.12], [-0.62, 0.7, 0.025, 0.25]] as const) {
    const ca = Math.cos(lidA), sa = Math.sin(lidA), c = lidL / 2 - off / 2;
    rm.b.add('lidSheen', at(box(len, 0.003, wd), hx - c * ca - 0.017 * sa, hy + c * sa + 0.015 - 0.017 * ca, pz + zo, 0, 0, -lidA));
  }
  rm.b.add('props', at(paint(box(0.03, 0.62, 0.03), 0x3a3f47), px - 0.05, hy + 0.31, pz));
  rm.b.add('props', at(paint(box(0.05, 0.05, 1.9), 0x2a2d33), hx, hy + 0.02, pz));
  for (const [dx, dz] of [[-0.55, -0.9], [-0.55, 0.9], [0.5, 0]] as const) rm.b.add('lacquer', at(paint(cyl(0.04, 0.03, 0.72, 6), 0x2c2f37, 0x15171a), px + dx, rm.base + 0.36, pz + dz));
  sq(rm, 0.22, 0.03, 1.1, px - 0.8, 0.75, pz, 0xf4f1e8);
  for (let k = 0; k < 9; k++) sq(rm, 0.1, 0.03, 0.04, px - 0.84, 0.78, pz - 0.5 + k * 0.12, 0x15171a);
  blk(rm, 0.4, 0.06, 0.8, px - 1.4, 0.45, pz, 0x15171a);
  put(rm, pianoKeyTag(), px - 0.705, pz + 0.55, 0, 0.86);   // T5-63: 학생회 메모와 같은 건반 띠 종이(앞판, 건반 위)
  for (const oz of [-0.34, 0.34]) for (const ox of [-0.14, 0.14]) rm.b.add('props', at(paint(cyl(0.025, 0.025, 0.45, 6), 0x15171a), px - 1.4 + ox, rm.base + 0.225, pz + oz));   // 의자 다리(T3-65: 허공에 뜨지 않게)
  solid(rm, px, pz, 1.6, 2.2, 1.0);
  // 업라이트 피아노(벽)
  const uz = rm.sgn > 0 ? rm.z0 + 1.6 : rm.z1 - 1.6;
  blk(rm, 0.6, 1.3, 1.6, rm.x0 + 0.5, 0, uz, 0x2a2018, 0x1a140e); solid(rm, rm.x0 + 0.5, uz, 0.6, 1.6, 1.3);
  // 드럼 세트
  const dx = rm.x1 - 2.0, dz = rm.sgn > 0 ? rm.z1 - 1.6 : rm.z0 + 1.6;
  rm.b.add('props', at(paint(cyl(0.3, 0.3, 0.3, 14), 0xc4452f), dx, rm.base + 0.3, dz, 0, 0, Math.PI / 2));
  for (const [ox, oz, r] of [[-0.1, -0.5, 0.17], [-0.1, 0.5, 0.17], [0.4, -0.2, 0.2], [0.4, 0.3, 0.22]] as const) {
    rm.b.add('props', at(paint(cyl(r, r, 0.14, 12), 0xe8e4d8), dx + ox, rm.base + 0.8, dz + oz));
    rm.b.add('metal', at(cyl(0.012, 0.012, 0.8, 5), dx + ox, rm.base + 0.4, dz + oz));   // 바닥까지 닿는 스탠드(T3-65)
  }
  for (const oz of [-0.9, 0.9]) {
    rm.b.add('props', at(paint(cyl(0.2, 0.2, 0.01, 14), 0xd9b14a), dx - 0.3, rm.base + 1.3, dz + oz, 0, 0.2));
    rm.b.add('metal', at(cyl(0.012, 0.012, 1.3, 5), dx - 0.3, rm.base + 0.65, dz + oz));
  }
  blk(rm, 0.4, 0.05, 0.4, dx + 0.9, 0.42, dz, 0x2a2e35);
  rm.b.add('metal', at(cyl(0.02, 0.02, 0.42, 6), dx + 0.9, rm.base + 0.21, dz));   // 드럼 의자 기둥(T3-65)
  rm.b.add('metal', at(cyl(0.18, 0.18, 0.02, 8), dx + 0.9, rm.base + 0.01, dz));
  solid(rm, dx, dz, 2.0, 2.2, 1.0);
  // 접이식 의자(활 모양 3줄) + 보면대
  const chairs: { x: number; y: number; z: number; ry?: number }[] = [], stands: { x: number; y: number; z: number; ry?: number }[] = [];
  for (let row = 0; row < 3; row++) for (let k = 0; k < 7; k++) {
    const a = -0.9 + (k / 6) * 1.8, R = 3.4 + row * 1.0;
    const x = rm.cx + 1.2 - Math.cos(a) * R * 0.6 + R * 0.6 - 0.2, z = bz + Math.sin(a) * R * 0.75;
    if (z < rm.z0 + 0.6 || z > rm.z1 - 0.6 || x > rm.x1 - 0.6 || x < rm.x0 + 1) continue;
    chairs.push({ x, y: rm.base, z, ry: face(-1, 0) });
    if (row === 1) stands.push({ x: x - 0.7, y: rm.base, z, ry: face(1, 0) });
  }
  inst(rm, [at0(pp(rbox(0.4, 0.03, 0.4, 0.01), 0x2a2e35), 0, 0.45, 0), at0(pp(rbox(0.03, 0.4, 0.38, 0.01), 0x2a2e35), 0.18, 0.66, 0), at0(pp(cyl(0.01, 0.01, 0.44, 5), 0x8a9098), 0.15, 0.22, 0.17), at0(pp(cyl(0.01, 0.01, 0.44, 5), 0x8a9098), 0.15, 0.22, -0.17)], chairs);
  inst(rm, [at0(pp(cyl(0.012, 0.012, 1.1, 5), 0x2a2e35), 0, 0.55, 0), at0(pp(box(0.02, 0.28, 0.46), 0x2a2e35), 0, 1.15, 0), at0(pp(box(0.006, 0.26, 0.19), 0xeeeadf, 0xd8d2c2), 0.014, 1.16, -0.1), at0(pp(box(0.006, 0.25, 0.19), 0xe6e1d4, 0xcfc8b6), 0.016, 1.155, 0.11)], stands);   // 펼친 악보 두 장(T5-2a: 흰 종이가 달빛을 받아 어두운 보면대 줄이 읽힌다)
  lights(rm, Math.max(2, Math.floor(rm.w / 3.5)), 2, CEIL_CLASS, 2);
}

// ───────────── 도서관 ─────────────
function buildLibrary(rm: Rm): void {
  const len = rm.d - 4.0;   // 서가 끝이 창가 바 의자(벽에서 1.25m)에 닿지 않게(T3-34)
  const shelfAt = (x: number, seed: number): void => {
    const z0 = rm.sgn > 0 ? rm.z0 + 2.4 : rm.z0 + 0.6;
    const zc = z0 + len / 2;
    blk(rm, 0.04, 1.8, len, x + 0.18, 0, zc, 0xeae6dc, 0xc8c2b4);     // 뒷판
    for (let t = 0; t <= 4; t++) blk(rm, 0.38, 0.03, len, x, 0.05 + t * 0.4, zc, 0xb59468);
    for (const e of [-1, 1]) blk(rm, 0.38, 1.8, 0.03, x, 0, zc + e * len / 2, 0xb59468);
    let s = seed;
    for (let t = 0; t < 4; t++) for (let k = 0; k < Math.floor(len / 0.4); k++) {
      s = (s * 9301 + 49297) % 233280;
      const bw = 0.12 + (s % 100) / 1000, bh = 0.24 + ((s >> 3) % 10) / 100;
      sq(rm, 0.24, bh, bw, x - 0.04, 0.08 + t * 0.4, z0 + 0.2 + k * 0.4 + (s % 7) * 0.01, BOOKS[s % BOOKS.length]!);
    }
    solid(rm, x, zc, 0.4, len, 1.8);
    sq(rm, 0.02, 0.12, 0.5, x - 0.2, 1.62, zc - 0.5, 0xf2c94c);        // 분류기호 안내판
    sq(rm, 0.024, 0.16, 0.04, x - 0.2, 1.5, zc - 0.5 - 0.2, 0xc4302b);  // T5-63: 빨간 책갈피(사서 메모·대출대 서랍과 같은 표시)
  };
  for (let k = 1; k <= 3; k++) { const hx = rm.x0 + (rm.w * k) / 4; shelfAt(hx - 0.85, k * 11); shelfAt(hx + 0.85, k * 17 + 3); }
  // 대출대(서랍 = 퍼즐) — 문 가까운 서쪽
  const cz = rm.sgn > 0 ? rm.z0 + 1.4 : rm.z1 - 1.4;
  rm.ctx.puzzleSpots.set(`p-1f-library|${rm.r.id}`, { x: rm.x0 + 2.0, z: cz, r: 2.4 });
  clueLamp(rm, 'p-1f-library', rm.x0 + 1.5, 1.7, cz, 0.5, 2.4, { x: rm.x0 + 1.2, y: 1.05, z: cz + 0.5, ry: 0.4 });   // T5-46
  blk(rm, 0.8, 1.05, 2.2, rm.x0 + 1.1, 0, cz, 0xc9a27a, 0xa88255); solid(rm, rm.x0 + 1.1, cz, 0.8, 2.2, 1.05);
  for (let k = 0; k < 3; k++) sq(rm, 0.02, 0.18, 0.5, rm.x0 + 1.52, 0.3 + k * 0.25, cz - 0.6 + 0.0, 0x8a6a48);
  sq(rm, 0.024, 0.2, 0.05, rm.x0 + 1.525, 0.5, cz - 0.25, 0xc4302b);                                     // T5-63: 서랍 옆 빨간 책갈피
  sq(rm, 0.2, 0.004, 0.16, rm.x0 + 1.0, 1.05, cz - 0.45, 0xf2dc8a);                                       // 사서 메모(대출대 위)
  for (let k = 0; k < 3; k++) sq(rm, 0.13, 0.002, 0.006, rm.x0 + 1.0, 1.054, cz - 0.5 + k * 0.035, 0x4a3a28);
  sq(rm, 0.05, 0.003, 0.03, rm.x0 + 1.0 - 0.08, 1.055, cz - 0.34, 0xc4302b);                                  // 메모 귀퉁이 빨간 책갈피
  // 창가 바 테이블 + 빨간 의자 + 펜던트 조명(먼 벽)
  const wz = rm.sgn > 0 ? rm.z1 - 0.5 : rm.z0 + 0.5;
  blk(rm, rm.w - 4, 0.05, 0.6, rm.cx, 1.0, wz, 0xc9a27a); blk(rm, rm.w - 4, 0.95, 0.5, rm.cx, 0.05, wz, 0xb08a60);   // 가로(x)로 긴 바 테이블 — 가로·세로가 바뀌어 방을 세로로 가로질렀다(T3-34)
  solid(rm, rm.cx, wz, rm.w - 4, 0.6, 1.0);
  const stoolsXf: { x: number; y: number; z: number }[] = [];
  for (let k = 0; k < Math.floor((rm.w - 4) / 1.1); k++) stoolsXf.push({ x: rm.x0 + 2.4 + k * 1.1, y: rm.base, z: wz - rm.sgn * 0.75 });
  inst(rm, [at0(pp(cyl(0.22, 0.2, 0.06, 10), 0xc4382f), 0, 0.72, 0), at0(pp(cyl(0.02, 0.02, 0.7, 5), 0x8a9098), 0, 0.36, 0)], stoolsXf);
  for (let k = 0; k < Math.floor((rm.w - 4) / 3); k++) {
    const x = rm.x0 + 3 + k * 3;
    rm.b.add('props', at(paint(cyl(0.01, 0.01, 0.8, 5), 0x2a2e35), x, rm.base + CEIL_CLASS - 0.4, wz));
    rm.b.add('props', at(paint(cyl(0.05, 0.22, 0.2, 10), 0xe8e4d8), x, rm.base + 1.95, wz));
  }
  // 신간 전시대
  blk(rm, 0.5, 1.3, 1.2, rm.x0 + 2.8, 0, cz + rm.sgn * 2.2, 0xe4e0d6, 0xc8c2b4); solid(rm, rm.x0 + 2.8, cz + rm.sgn * 2.2, 0.5, 1.2, 1.3);
  for (let k = 0; k < 5; k++) rm.b.add('props', at(paint(box(0.02, 0.26, 0.2), BOOKS[k]!), rm.x0 + 2.6, rm.base + 1.0, cz + rm.sgn * 2.2 - 0.45 + k * 0.22, 0, 0, -0.25));
  lights(rm, Math.max(2, Math.floor(rm.w / 3.5)), 2, CEIL_CLASS, 2);
}

// ───────────── 컴퓨터실 ─────────────
/** 컴퓨터실 모니터 몸체 가운데 높이(책상 윗면 0.76 기준 위치 y = base + 0.74 에서) */
const MON_Y = 0.27;
function buildComputer(rm: Rm): void {
  const rowsX = 5, per = 6, pitch = Math.min(2.0, (rm.w - 3.4) / (rowsX - 1));
  const monitors: { x: number; y: number; z: number; ry?: number }[] = [], chairs: { x: number; y: number; z: number; ry?: number }[] = [];
  const zA = rm.cz - ((per - 1) * 0.9) / 2;   // 좌석 간격 0.9: 책상 줄 끝에 0.8m 이상 남아 줄 사이로 들어갈 수 있다(T3-34)
  for (let i = 0; i < rowsX; i++) {
    const x = rm.x0 + 2.4 + i * pitch;
    blk(rm, 0.8, 0.04, per * 0.9 + 0.3, x, 0.72, rm.cz, 0xf3f3f1, 0xdcdcda);
    for (const e of [-1, 1]) blk(rm, 0.76, 0.7, 0.03, x, 0.02, rm.cz + e * (per * 0.45 + 0.1), 0xe0e0de);
    solid(rm, x, rm.cz, 0.9, per * 0.9 + 0.3, 0.8);
    for (let k = 0; k < per; k++) {
      const z = zA + k * 0.9, idx = i * per + k;
      monitors.push({ x: x - 0.12, y: rm.base + 0.74, z });
      chairs.push({ x: x + 0.7, y: rm.base, z, ry: face(-1, 0) });
      if (idx === 17) {   // 한 대만 켜져 있다(퍼즐)
        rm.ctx.puzzleSpots.set(`p-2f-pc|${rm.r.id}`, { x: x - 0.5, z, r: 2.2 });
        clueLamp(rm, 'p-2f-pc', x - 0.3, 1.5, z, 0.5, 2.4, { x: x - 0.1, y: 0.74, z: z + 0.32, ry: 0.3 });   // T5-46 켜진 PC 한 대
        // T5-20: 화면 판은 몸체 앞면(앉는 쪽 +x)에 붙는다 — 테두리 안쪽, 앞면보다 1.5mm 앞(전에는 몸체 위·뒤에 떠서 뒤쪽을 봤다)
        glowPlane(rm, 0.46, 0.26, new THREE.Vector3(x - 0.12 + 0.015 + 0.0015, rm.base + 0.74 + MON_Y, z), Math.PI / 2, 0x9fd0ff, 0.85);
        glowSpot(rm, x - 0.5, 1.2, z);
        // T5-63 (H-47 ⑩): 화면 왼쪽 위 출입증 그림 + 책상 위 카드 리더(같은 카드 모양) — 2-3·1-5에서 얻은 출입증을 여기 댄다
        const sx = x - 0.12 + 0.0185 + 0.002, sy = rm.base + 0.74 + MON_Y;
        rm.b.add('props', at(paint(box(0.003, 0.07, 0.11), 0xf6f4ee), sx, sy + 0.04, z + 0.12));
        rm.b.add('props', at(paint(box(0.004, 0.016, 0.11), 0x3a78d8), sx + 0.001, sy + 0.06, z + 0.12));
        rm.b.add('props', at(paint(box(0.004, 0.03, 0.026), 0x8a8f96), sx + 0.001, sy + 0.025, z + 0.155));
        sq(rm, 0.1, 0.035, 0.14, x + 0.12, 0.76, z + 0.4, 0x2a2e35);
        rm.b.add('props', at(paint(box(0.07, 0.004, 0.1), 0xf6f4ee), x + 0.12, rm.base + 0.797, z + 0.4));
        rm.b.add('props', at(paint(box(0.072, 0.005, 0.022), 0x3a78d8), x + 0.12, rm.base + 0.798, z + 0.37));
        rm.b.add('exitGlow', at(box(0.02, 0.006, 0.02), x + 0.075, rm.base + 0.797, z + 0.46));
      }
    }
  }
  // 모니터(앞 = +x 앉는 쪽): 몸체 0.03×0.3×0.5(가운데 높이 MON_Y) + 뒤쪽 목 + 받침 + 흰 키보드. 몸체가 책상에 그대로 얹혀 있지 않고 목 위에 선다(T5-20)
  inst(rm, [
    at0(pp(box(0.03, 0.3, 0.5), 0x15181c), 0, MON_Y, 0),
    at0(pp(box(0.03, MON_Y - 0.15 + 0.03, 0.06), 0x2a2e35), -0.03, 0.02 + (MON_Y - 0.15 + 0.01) / 2, 0),
    at0(pp(box(0.16, 0.014, 0.2), 0x2a2e35), -0.03, 0.027, 0),
    at0(pp(box(0.16, 0.012, 0.42), 0xe8e6e0), 0.28, 0.026, 0),
  ], monitors);
  inst(rm, meshChair(0x3a3f47), chairs);
  P.place(rm.b, P.blackboard(), rm.x0, rm.base, rm.cz);
  lights(rm, Math.max(2, Math.floor(rm.w / 3)), 3, CEIL_CLASS, 2);
}

// ───────────── 방송실 ─────────────
function buildBroadcast(rm: Rm): void {
  // 방음벽(스펀지 패널 격자)
  for (let k = 0; k < Math.floor(rm.d / 0.6); k++) for (let j = 0; j < 3; j++) sq(rm, 0.06, 0.55, 0.55, rm.x0 + 0.03, 0.5 + j * 0.6, rm.z0 + 0.4 + k * 0.6, (k + j) % 2 ? 0x3a4250 : 0x2c333e);
  // 콘솔(긴 책상 + 믹서 + 마이크 + 모니터)
  const cx = rm.cx - 0.3;
  blk(rm, 1.0, 0.05, 3.4, cx, 0.74, rm.cz, 0x3a3f47); blk(rm, 0.9, 0.7, 3.3, cx, 0.04, rm.cz, 0x2a2e35); solid(rm, cx, rm.cz, 1.0, 3.4, 0.8);
  rm.b.add('props', at(paint(rbox(0.5, 0.06, 1.4, 0.015), 0x22262c), cx + 0.1, rm.base + 0.82, rm.cz, 0, 0, 0.18));
  for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) rm.b.add('props', at(paint(cyl(0.012, 0.012, 0.03, 6), (r + c) % 3 ? 0xc9ced4 : 0xf2c94c), cx + 0.06 - r * 0.1, rm.base + 0.88 + r * 0.02, rm.cz - 0.6 + c * 0.17));
  rm.b.add('metal', at(cyl(0.012, 0.012, 0.5, 5), cx - 0.1, rm.base + 1.0, rm.cz - 1.2, 0, 0, 0.0));
  rm.b.add('props', at(paint(sphere(0.045, 8, 6), 0x15171a), cx - 0.1, rm.base + 1.28, rm.cz - 1.2));
  for (let k = 0; k < 3; k++) {
    sq(rm, 0.03, 0.3, 0.42, cx - 0.4, 0.98, rm.cz - 0.8 + k * 0.8, 0x15171a);
    sq(rm, 0.03, 0.21, 0.05, cx - 0.43, 0.79, rm.cz - 0.8 + k * 0.8, 0x22262c);   // T5-20: 목(전에는 화면이 콘솔 위 19cm 떠 있었다)
    sq(rm, 0.14, 0.012, 0.18, cx - 0.44, 0.79, rm.cz - 0.8 + k * 0.8, 0x22262c);
  }
  // T5-2a r3 빛 한 점: 믹서 뒷단 레벨 미터 8채널(초록 3·호박 1·빨강 1, 채널마다 켜진 높이가 다르다 = 누가 방금까지 틀어 둔 음악) + 가운데 모니터 대기 화면(옅은 남색)
  for (let c = 0; c < 8; c++) {
    const lv = [3, 2, 4, 1, 3, 5, 2, 3][c]!;
    for (let u = 0; u < lv; u++) rm.b.add(u < 3 ? 'exitGlow' : u < 4 ? 'warmGlow' : 'ledRed', at(box(0.012, 0.014, 0.05), cx + 0.36, rm.base + 0.9 + u * 0.022, rm.cz - 0.6 + c * 0.17));
  }
  rm.b.add('lidSheen', at(box(0.004, 0.24, 0.38), cx - 0.3855, rm.base + 1.13, rm.cz));   // 앞면(cx - 0.385)에서 1.5mm 앞(T5-20)
  // 방음 스펀지 결: 패널마다 가로 홈 3줄(평면 판으로 보이지 않게)
  for (let k = 0; k < Math.floor(rm.d / 0.6); k++) for (let j = 0; j < 3; j++) for (let g = 0; g < 3; g++) sq(rm, 0.012, 0.025, 0.5, rm.x0 + 0.066, 0.62 + j * 0.6 + g * 0.15, rm.z0 + 0.4 + k * 0.6, 0x1c2128);
  inst(rm, meshChair(0x2f343c), [{ x: cx + 1.0, y: rm.base, z: rm.cz - 0.4, ry: face(-1, 0) }, { x: cx + 1.0, y: rm.base, z: rm.cz + 0.7, ry: face(-1, 0) }]);
  // 'ON AIR' 표시등(문 위 벽)
  const t = textTexture([{ text: 'ON AIR', x: 128, y: 40, size: 44, color: '#fff0ec' }], 256, 80, '#a01818');
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.16), new THREE.MeshBasicMaterial({ map: t, color: 0x884444 }));
  sign.position.set(rm.cx + 1.5, rm.base + 2.3, rm.doorZ + rm.sgn * 0.04); sign.rotation.y = rm.sgn > 0 ? 0 : Math.PI; rm.ch.innerGroup.add(sign);
  rm.b.add('ledRed', at(box(0.05, 0.05, 0.02), rm.cx + 1.3, rm.base + 2.38, rm.doorZ + rm.sgn * 0.04));
  // T3-65 ⑦ 빈 방 해소: 먼 벽 장비 랙 둘(앞면 패널 줄 + 초록 점) · 콘솔 양끝 스튜디오 모니터 · 서쪽 녹음 코너(책상·마이크·스툴)
  const fz = rm.sgn > 0 ? rm.z1 : rm.z0, iz = -rm.sgn;
  for (const x of [rm.x1 - 0.5, rm.x1 - 1.25]) {
    const z = fz + iz * 0.4;
    blk(rm, 0.6, 1.8, 0.7, x, 0, z, 0x22262c, 0x15171a); solid(rm, x, z, 0.6, 0.7, 1.8);
    for (let u = 0; u < 6; u++) {
      sq(rm, 0.5, 0.05, 0.02, x, 0.25 + u * 0.27, z - iz * 0.355, u % 2 ? 0x3a3f47 : 0x2c3138);
      rm.b.add('exitGlow', at(box(0.02, 0.02, 0.012), x + 0.19, rm.base + 0.275 + u * 0.27, z - iz * 0.37));
    }
  }
  for (const oz of [-1.55, 1.55]) {
    blk(rm, 0.25, 0.36, 0.25, cx - 0.15, 0.79, rm.cz + oz, 0x22262c, 0x15171a);
    rm.b.add('props', at(paint(cyl(0.075, 0.075, 0.012, 12).rotateZ(Math.PI / 2), 0x3a3f47), cx - 0.28, rm.base + 0.93, rm.cz + oz));
  }
  const rx = rm.x0 + 1.5, rz = rm.cz + 1.0;
  blk(rm, 0.7, 0.04, 1.3, rx, 0.72, rz, 0x3a3f47);
  for (const dx of [-0.3, 0.3]) for (const dz of [-0.55, 0.55]) rm.b.add('metal', at(cyl(0.02, 0.02, 0.72, 6), rx + dx, rm.base + 0.36, rz + dz));
  solid(rm, rx, rz, 0.7, 1.3, 0.76);
  rm.b.add('metal', at(cyl(0.12, 0.12, 0.02, 10), rx, rm.base + 0.77, rz - 0.2));                // 마이크 스탠드 받침(책상 윗면 0.76)
  rm.b.add('metal', at(cyl(0.012, 0.012, 0.5, 5), rx, rm.base + 1.02, rz - 0.2));
  rm.b.add('props', at(paint(sphere(0.045, 8, 6), 0x15171a), rx - 0.02, rm.base + 1.3, rz - 0.2));
  rm.b.add('glass', at(cyl(0.08, 0.08, 0.004, 12).rotateZ(Math.PI / 2), rx - 0.12, rm.base + 1.28, rz - 0.2));   // 팝 필터
  const sx = rx + 0.95;
  rm.b.add('props', at(paint(cyl(0.2, 0.2, 0.05, 10), 0x2f343c), sx, rm.base + 0.5, rz));
  rm.b.add('metal', at(cyl(0.025, 0.025, 0.48, 6), sx, rm.base + 0.24, rz));
  lights(rm, 2, 2, CEIL_CLASS, 1);
}

// ───────────── 매점 ─────────────
function buildStore(rm: Rm): void {
  const colors = [0xe0463c, 0xf2c94c, 0x3fae5a, 0x3a78d8, 0xf08a2c, 0x8a58c8, 0xf4f1e8];
  const rows = Math.max(2, Math.min(3, Math.floor((rm.w - 3) / 1.8)));
  for (let r = 0; r < rows; r++) {
    const x = rm.x0 + 2.6 + r * 1.9, len = rm.d - 3.2, zc = rm.cz + (rm.sgn > 0 ? 0.4 : -0.4);
    blk(rm, 0.5, 1.5, len, x, 0, zc, 0xd9d4c8, 0xb9b4a6); solid(rm, x, zc, 0.55, len, 1.5);
    let s = r * 31 + 7;
    for (let t = 0; t < 4; t++) for (let k = 0; k < Math.floor(len / 0.22); k++) {
      s = (s * 9301 + 49297) % 233280;
      for (const side of [-1, 1]) sq(rm, 0.12, 0.16, 0.16, x + side * 0.16, 0.12 + t * 0.34, zc - len / 2 + 0.15 + k * 0.22, colors[(s >> side) % colors.length]!);
    }
  }
  // 음료 냉장고 2(유리문, 내부 조명 — 밤에도 켜져 있다)
  const fz = [rm.z0 + 1.8, rm.z0 + 3.2].map((v) => (rm.sgn > 0 ? v + 0.3 : rm.z1 - (v - rm.z0) - 0.3));
  for (const z of fz) {
    const fx = rm.x1 - 0.5;
    // 몸통은 껍데기(뒤·옆·위·아래 + 앞 틀)로: 안쪽 뒤판이 빛나고 병이 그 앞에 실루엣으로 보이게(T3-1d: 통짜 상자 앞에 발광판을 붙여 빛나는 판처럼 보였다)
    blk(rm, 0.08, 1.9, 1.2, fx + 0.31, 0, z, 0xe4e4e4, 0xc8c8c8);
    for (const e of [-1, 1]) blk(rm, 0.7, 1.9, 0.06, fx, 0, z + e * 0.57, 0xe4e4e4, 0xc8c8c8);
    blk(rm, 0.7, 0.18, 1.2, fx, 1.72, z, 0xe4e4e4, 0xc8c8c8); blk(rm, 0.7, 0.16, 1.2, fx, 0, z, 0xd4d4d4, 0xb8b8b8);
    solid(rm, fx, z, 0.7, 1.2, 1.9);
    rm.b.add('wcGlow', at(box(0.02, 1.5, 1.06), fx + 0.26, rm.base + 0.94, z));
    rm.b.add('glass', at(box(0.02, 1.56, 1.08), fx - 0.33, rm.base + 0.94, z));
    for (let t = 0; t < 4; t++) sq(rm, 0.5, 0.015, 1.06, fx - 0.02, 0.2 + t * 0.38, z, 0xc9ced4);
    for (let t = 0; t < 4; t++) for (let k = 0; k < 5; k++) rm.b.add('props', at(paint(cyl(0.035, 0.035, 0.2, 7), colors[(t + k) % colors.length]!), fx - 0.12, rm.base + 0.32 + t * 0.38, z - 0.4 + k * 0.2));
    glowSpot(rm, fx - 0.9, 1.1, z);
  }
  // 계산대
  blk(rm, 0.7, 1.0, 2.0, rm.x0 + 0.9, 0, rm.cz + (rm.sgn > 0 ? 1.4 : -1.4), 0xc9a27a, 0xa88255);
  solid(rm, rm.x0 + 0.9, rm.cz + (rm.sgn > 0 ? 1.4 : -1.4), 0.7, 2.0, 1.0);
  lights(rm, 2, 2, CEIL_CLASS, 1);
}

// ───────────── 시청각실 ─────────────
function buildAv(rm: Rm): void {
  // 격자무늬 흰 벽 패널 + 대형 LED 스크린(앞 = 서쪽 벽)
  for (let k = 0; k < Math.floor(rm.d / 1.0); k++) for (let j = 0; j < 3; j++) sq(rm, 0.04, 0.96, 0.96, rm.x0 + 0.03, 0.15 + j * 1.0, rm.z0 + 0.5 + k * 1.0, (k + j) % 2 ? 0xeeeeea : 0xe2e2de);
  rm.b.add('props', at(paint(rbox(0.1, 2.2, rm.d - 1.6, 0.02), 0x15171a), rm.x0 + 0.08, rm.base + 1.7, rm.cz));
  glowPlane(rm, rm.d - 1.8, 2.0, new THREE.Vector3(rm.x0 + 0.14, rm.base + 1.7, rm.cz), Math.PI / 2, 0x5a78b0, 0.55);
  // 붉은 극장식 접이 의자(복도와 바깥쪽 가운데 통로)
  const seats: { x: number; y: number; z: number; ry?: number }[] = [];
  const rows = Math.max(3, Math.floor((rm.w - 4.5) / 1.0));
  for (let r = 0; r < rows; r++) for (let k = 0; k < 7; k++) {
    const aisle = k >= 3 ? 0.6 : 0, z = rm.cz - 2.7 + k * 0.78 + aisle;
    if (z > rm.z1 - 0.5 || z < rm.z0 + 0.5) continue;
    seats.push({ x: rm.x0 + 3.4 + r * 1.0, y: rm.base, z, ry: face(-1, 0) });
  }
  inst(rm, [at0(pp(rbox(0.46, 0.08, 0.5, 0.02), 0xa8283a, 0x7a1c2a), 0, 0.46, 0), at0(pp(rbox(0.06, 0.62, 0.5, 0.02), 0xa8283a, 0x7a1c2a), 0.2, 0.78, 0), at0(pp(box(0.04, 0.46, 0.04), 0x2a2e35), 0, 0.23, 0)], seats);
  for (let r = 0; r < rows; r += 2) solid(rm, rm.x0 + 3.4 + r * 1.0 + 0.5, rm.cz, 1.5, 6.4, 0.8);
  // 교탁(왼쪽 = 복도 쪽 앞)
  const pz = rm.sgn > 0 ? rm.z0 + 1.0 : rm.z1 - 1.0;
  P.place(rm.b, P.podium(), rm.x0 + 1.6, rm.base, pz, Math.PI); solid(rm, rm.x0 + 1.6, pz, 0.7, 1.2, 1.1);
  lights(rm, 2, 2, CEIL_CLASS, 1);
}

// ───────────── 자습실 ─────────────
function buildStudy(rm: Rm): void {
  const A = rm.r.floor === '6F';
  const hallCeil = CEIL_CLASS;
  // 기둥 + 뒤에서 빛나는 아크릴 사인(붉은 세로 글씨)
  // 출입문(SPACES study): 짙은 틀의 유리 양문 + 위에 초록 유도등. 문은 활짝 열려 방 안쪽 벽에 붙어 있다(T3-37)
  const dr = rm.r.doors[0];
  if (dr && Math.abs(dr.pos.x - rm.x1) < 0.05) {
    const fx = rm.x1, dz = dr.pos.z, hw = 0.5, FR = 0x2a2e35;
    for (const e of [-1, 1]) {
      rm.b.add('props', at(paint(box(T + 0.1, DOOR_H, 0.07), FR), fx, rm.base + DOOR_H / 2, dz + e * hw));
      if (A) rm.b.add('props', at(paint(box(0.5, DOOR_H - 0.2, 0.012), 0xdde2e4, 0xc9cfd2), fx - 0.27, rm.base + DOOR_H / 2, dz + e * (hw + 0.1)));   // 12/21 사진 s05: 6층은 짙은 회색 틀 젖빛 유리문
      else rm.b.add('glass', at(box(0.5, DOOR_H - 0.2, 0.012), fx - 0.27, rm.base + DOOR_H / 2, dz + e * (hw + 0.1)));
      rm.b.add('props', at(paint(box(0.5, 0.06, 0.04), FR), fx - 0.27, rm.base + DOOR_H - 0.03, dz + e * (hw + 0.1)));
      rm.b.add('props', at(paint(box(0.5, 0.06, 0.04), FR), fx - 0.27, rm.base + 0.03, dz + e * (hw + 0.1)));
    }
    rm.b.add('props', at(paint(box(T + 0.1, 0.1, 2 * hw + 0.07), FR), fx, rm.base + DOOR_H + 0.05, dz));
    P.place(rm.b, P.exitSign(1), fx + T / 2 + 0.05, rm.base + DOOR_H + 0.3, dz, 0);
    if (A) rm.b.add('props', at(paint(box(0.004, 0.3, 0.21), 0xf4f2ec), fx + T / 2 + 0.006, rm.base + 1.5, dz - 0.75));   // 이용 안내 종이(자습 신청한 학생만)
  }
  const cols = Math.max(2, Math.floor(rm.w / 6));
  for (let k = 0; k < cols; k++) {
    const x = rm.x0 + (rm.w * (k + 0.5)) / cols, z = rm.cz;
    blk(rm, 0.6, hallCeil, 0.6, x, 0, z, 0xe8e6e0, 0xcfccc4); solid(rm, x, z, 0.6, 0.6, hallCeil);
    if (k === 0) {
      const t = textTexture([{ text: 'S', x: 40, y: 30, size: 40, color: '#e83a3a' }, { text: 't', x: 40, y: 80, size: 40, color: '#e83a3a' }, { text: 'a', x: 40, y: 130, size: 40, color: '#e83a3a' }, { text: 'y', x: 40, y: 180, size: 40, color: '#e83a3a' }], 80, 430, '#2a1c1c');
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 1.1), new THREE.MeshBasicMaterial({ map: t, color: 0xaa6666 }));
      m.position.set(x, rm.base + 1.7, z - 0.31); m.rotation.y = Math.PI; rm.ch.innerGroup.add(m);
    }
  }
  if (A) {
    // 1인 칸막이 책상 줄: 옆판(위 모서리 둥근 그레이지, 1.2m) · 타공 뒤판 · 밝은 나무 상판 · 흰 그물 의자
    const carrel = (): P.Part[] => [
      at0(pp(rbox(0.6, 0.04, 0.9, 0.012), 0xd9c3a0), 0, 0.74, 0),
      at0(pp(rbox(0.6, 1.2, 0.04, 0.03), 0xb7afa3, 0x9c958a), 0, 0.6, -0.47),
      at0(pp(rbox(0.6, 1.2, 0.04, 0.03), 0xb7afa3, 0x9c958a), 0, 0.6, 0.47),
      at0(pp(box(0.03, 0.9, 0.9), 0xc9c3b8), -0.3, 0.95, 0),
      ...meshChair(0xe8eaee).map((q) => ({ key: q.key, g: q.g.clone().translate(0.6, 0, 0) })),
    ];
    const cs: { x: number; y: number; z: number; ry?: number }[] = [];
    const nz = Math.max(2, Math.floor((rm.d - 1.6) / 0.95)), nx = Math.max(2, Math.floor((rm.w - 3.5) / 3.0));
    const colPitch = (rm.w - 5.5) / Math.max(1, nx - 1);   // 마지막 줄 동쪽(문 쪽)에 2m 넘게 비워 출입구가 막히지 않게(T3-34)
    const rowsZ: number[] = [];
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
      const x = rm.x0 + 2.0 + i * colPitch;
      const z = rm.z0 + 0.9 + k * 0.95;
      if (Math.abs(z - rm.cz) < 0.8) continue;   // 가운데 가로 통로(T3-34)
      cs.push({ x, y: rm.base, z, ry: 0 });
      rowsZ.push(z);
    }
    inst(rm, carrel(), cs);
    const zN = rowsZ.filter((z) => z < rm.cz), zS = rowsZ.filter((z) => z > rm.cz);
    for (let i = 0; i < nx; i++) for (const zs of [zN, zS]) {
      if (!zs.length) continue;
      const a = Math.min(...zs) - 0.47, b2 = Math.max(...zs) + 0.47;
      solid(rm, rm.x0 + 2.0 + i * colPitch + 0.3, (a + b2) / 2, 1.5, b2 - a, 1.2);
    }
    // 한 자리만 스탠드가 켜져 있다(STORY 6절)
    const lx = rm.x0 + 2.0, lz = rm.z0 + 0.9 + 2 * 0.95;
    rm.b.add('props', at(paint(cyl(0.03, 0.04, 0.02, 8), 0x2a2e35), lx - 0.2, rm.base + 0.77, lz + 0.2));
    rm.b.add('props', at(paint(cyl(0.01, 0.01, 0.3, 5), 0x2a2e35), lx - 0.2, rm.base + 0.93, lz + 0.2));
    rm.b.add('warmGlow', at(sphere(0.045, 8, 6), lx - 0.2, rm.base + 1.1, lz + 0.2));
    glowSpot(rm, lx - 0.1, 1.15, lz + 0.2);
    studyCafeCorner(rm);   // T5-38: 서쪽 끝 카운터 + 금고(옛 6층 수업나눔카페)
  } else {
    // B형: 긴 원목 테이블(6m) + 세로 나무 루버 칸막이 + 회색 카펫
    const rows = Math.max(2, Math.floor((rm.d - 1.6) / 1.9));
    const tbl = (): P.Part[] => [
      at0(pp(rbox(0.9, 0.05, 6.0, 0.012), 0xb98a5e, 0x9a6e44), 0, 0.74, 0),
      ...[-1, 1].flatMap((e) => [at0(pp(box(0.8, 0.72, 0.05), 0x8a6a48), 0, 0.36, e * 2.9)]),
      ...Array.from({ length: 12 }, (_, k) => at0(pp(box(0.03, 0.4, 0.04), 0x9a7450), 0, 0.96, -2.75 + k * 0.5)),
    ];
    const ch: { x: number; y: number; z: number; ry?: number }[] = [];
    const nx = Math.max(1, Math.floor((rm.w - 2) / 7));
    const xs: { x: number; y: number; z: number; ry?: number }[] = [];
    for (let i = 0; i < nx; i++) for (let r = 0; r < rows; r++) {
      const x = rm.x0 + 3.4 + i * 7, z = rm.z0 + 1.1 + r * 1.9;
      if (Math.abs(z - rm.cz) < 0.8) continue;   // 가운데 기둥이 긴 책상을 뚫지 않게 이 줄은 통로로 비운다(T3-73)
      xs.push({ x, y: rm.base, z, ry: Math.PI / 2 });
      solid(rm, x, z, 6.0, 0.9, 1.2);
      for (let k = 0; k < 4; k++) ch.push({ x: x - 2.2 + k * 1.45, y: rm.base, z: z + 0.8, ry: face(0, -1) });
    }
    inst(rm, tbl(), xs); inst(rm, meshChair(0x4a4f58), ch);
    const lx = rm.x0 + 3.4, lz = rm.z0 + 1.1 + 1.9;
    rm.b.add('warmGlow', at(sphere(0.05, 8, 6), lx - 1.2, rm.base + 1.0, lz));
    glowSpot(rm, lx - 1.2, 1.1, lz);
    studyCafeStyle(rm);   // T5-38: 카페형 — 나무 살 칸막이 카운터 · 높은 의자 · 창가 철틀 부스
  }
  lights(rm, Math.max(2, Math.floor(rm.w / 3.5)), 3, hallCeil, 2);
  // 와이어로 매단 긴 선형 LED(천장)
  for (let k = 0; k < 3; k++) rm.b.add('lampTube', at(box(rm.w - 3, 0.04, 0.06), rm.cx, rm.base + hallCeil - 0.35, rm.z0 + (rm.d * (k + 0.5)) / 3 + (k === 1 ? 0.7 : 0)));   // 가운데 줄은 기둥(0.6m)을 비껴(T3-73)
}

/** 5층 자기주도학습실 카페형 특징 셋(T5-38, SPACES '5층 자기주도학습실'): ① 방 가운데 긴 짙은 나무 카운터를 세로 나무 살 칸막이(뒤·양옆)가 감싼다
 *  ② 카운터 앞 높은 의자 넷(InstancedMesh) ③ 남쪽(창) 벽 앞 철틀 칸막이 부스 둘 + 회색 소파 벤치. 책상 줄은 서쪽 7m 안, 이쪽은 동쪽 빈자리. 문(동쪽 z 0) 앞 통로는 비운다 */
function studyCafeStyle(rm: Rm): void {
  const WOOD = 0x9a7450, WOOD_D = 0x7a5a3a, cxC = rm.x0 + 9.0, zC = rm.cz + 1.6, L = 3.8;
  blk(rm, L, 1.0, 0.7, cxC, 0, zC, 0x5a4230, 0x3e2e20); blk(rm, L + 0.06, 0.04, 0.8, cxC, 1.0, zC, 0xb98a5e, 0x8a6a48);
  solid(rm, cxC, zC, L + 0.1, 0.8, 1.05);
  const slat = (x: number, z: number, h: number): void => { rm.b.add('props', at(paint(box(0.05, h, 0.05), WOOD, WOOD_D), x, rm.base + h / 2, z)); };
  for (let k = 0; k * 0.17 <= L + 0.8; k++) slat(cxC - L / 2 - 0.4 + k * 0.17, zC + 0.5, 2.0);           // 뒤(남)쪽 칸막이
  for (const e of [-1, 1]) for (let k = 0; k < 6; k++) slat(cxC + e * (L / 2 + 0.4), zC - 0.45 + k * 0.17, 2.0);   // 양옆 칸막이(앞은 트임)
  sq(rm, L + 0.9, 0.05, 0.1, cxC, 2.0, zC + 0.5, WOOD_D);                                                     // 칸막이 윗보
  solid(rm, cxC, zC + 0.5, L + 0.9, 0.12, 2.0);
  const stool = (): P.Part[] => [
    at0(pp(cyl(0.19, 0.19, 0.05, 10), 0x6a4a32), 0, 0.74, 0), at0(pp(cyl(0.022, 0.022, 0.72, 6), 0x2a2e35), 0, 0.37, 0), at0(pp(cyl(0.2, 0.2, 0.02, 8), 0x2a2e35), 0, 0.01, 0),
  ];
  const st: Xf[] = [];
  for (let k = 0; k < 4; k++) { const x = cxC - 1.35 + k * 0.9; st.push({ x, y: rm.base, z: zC - 0.62 }); solid(rm, x, zC - 0.62, 0.42, 0.42, 0.78); }
  inst(rm, stool(), st);
  // 창가 부스(남쪽 벽): 철틀 칸막이(낮은 유리 위 + 철 기둥) + 회색 소파 벤치
  for (const bx of [rm.x0 + 8.4, rm.x0 + 11.6]) {
    const bz = rm.z1 - 0.55;
    blk(rm, 1.7, 0.46, 0.55, bx, 0, bz, 0x8a9098, 0x6b7078); blk(rm, 1.7, 0.5, 0.14, bx, 0.46, rm.z1 - 0.1, 0x8a9098, 0x6b7078);
    for (const e of [-1, 1]) {
      rm.b.add('props', at(paint(box(0.04, 1.5, 0.04), 0x3a3f47), bx + e * 0.95, rm.base + 0.75, bz - 0.2));
      rm.b.add('props', at(paint(box(0.04, 1.5, 0.04), 0x3a3f47), bx + e * 0.95, rm.base + 0.75, rm.z1 - 0.05));
      rm.b.add('props', at(paint(box(0.05, 0.05, 0.9), 0x3a3f47), bx + e * 0.95, rm.base + 1.5, bz - 0.0 - 0.1));
    }
    solid(rm, bx, bz, 1.8, 0.6, 0.95);
  }
}

// ───────────── 에듀테크실 ─────────────
function buildEdutech(rm: Rm): void {
  const tab = (): P.Part[] => [
    at0(pp(rbox(1.5, 0.05, 1.0, 0.03), 0xf3f3f1), 0, 0.74, 0),
    at0(pp(cyl(0.05, 0.05, 0.72, 6), 0xb4b8bc), -0.4, 0.36, 0), at0(pp(cyl(0.05, 0.05, 0.72, 6), 0xb4b8bc), 0.4, 0.36, 0),
  ];
  const tx: { x: number; y: number; z: number; ry?: number }[] = [], cx: { x: number; y: number; z: number; ry?: number }[] = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
    const x = rm.x0 + 2.4 + i * ((rm.w - 4.8) / 2), z = rm.z0 + 2.0 + j * ((rm.d - 4.0) / 1);
    tx.push({ x, y: rm.base, z, ry: (i + j) * 0.2 - 0.2 }); solid(rm, x, z, 1.6, 1.1, 0.8); blob(rm, x, z, 1.8, 1.4);
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.7; cx.push({ x: x + Math.cos(a) * 1.05, y: rm.base, z: z + Math.sin(a) * 0.85, ry: face(-Math.cos(a), -Math.sin(a)) }); }
  }
  inst(rm, tab(), tx); inst(rm, meshChair(0x2a2e35), cx);
  // 트랙 조명 · 원형 무드등(주황 링) · 노트북 충전함 · 화분
  for (let k = 0; k < 3; k++) sq(rm, rm.w - 2, 0.04, 0.05, rm.cx, CEIL_CLASS - 0.1, rm.z0 + (rm.d * (k + 0.5)) / 3, 0x15171a);
  for (let k = 0; k < 4; k++) rm.b.add('warmGlow', at(new THREE.TorusGeometry(0.2, 0.025, 6, 20).rotateY(Math.PI / 2), rm.x0 + 0.03, rm.base + 1.9, rm.z0 + 1.4 + k * ((rm.d - 2.8) / 3)));
  blk(rm, 0.5, 1.1, 0.8, rm.x1 - 0.5, 0, rm.z1 - 0.7, 0xf3f3f1, 0xd9d9d6); solid(rm, rm.x1 - 0.5, rm.z1 - 0.7, 0.5, 0.8, 1.1);
  rm.b.add('props', at(paint(cyl(0.2, 0.15, 0.4, 8), 0xb9895a), rm.x1 - 0.5, rm.base + 0.2, rm.z0 + 0.7));
  rm.b.add('props', at(paint(sphere(0.35, 8, 6), 0x3a7a4a), rm.x1 - 0.5, rm.base + 0.8, rm.z0 + 0.7));
  lights(rm, 3, 2, CEIL_CLASS, 1);
}

// ───────────── 미술실 · 보건실 · 휴게실 · 창고 ─────────────
function buildArt(rm: Rm): void {
  const tx: { x: number; y: number; z: number; ry?: number }[] = [], st: { x: number; y: number; z: number; ry?: number }[] = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
    const x = rm.x0 + 2.4 + i * ((rm.w - 4.8) / 2), z = rm.cz + (j - 0.5) * 3.0;
    tx.push({ x, y: rm.base, z }); solid(rm, x, z, 1.0, 2.2, 0.8);
    for (const e of [-1, 1]) st.push({ x: x + 0.7, y: rm.base, z: z + e * 0.55 });
  }
  inst(rm, [at0(pp(rbox(0.9, 0.05, 2.0, 0.012), 0xd9c3a0), 0, 0.76, 0), at0(pp(box(0.8, 0.74, 0.05), 0x8a6a48), 0, 0.37, 0.9), at0(pp(box(0.8, 0.74, 0.05), 0x8a6a48), 0, 0.37, -0.9),
    at0(pp(box(0.2, 0.01, 0.3), 0xe0463c), -0.1, 0.79, 0.3), at0(pp(box(0.2, 0.01, 0.2), 0x3a78d8), 0.1, 0.79, -0.4)], tx);
  inst(rm, [at0(pp(cyl(0.18, 0.16, 0.05, 8), 0xc9a27a), 0, 0.48, 0), at0(pp(cyl(0.02, 0.02, 0.46, 5), 0x6b7078), 0, 0.23, 0)], st);
  for (let k = 0; k < 3; k++) {   // 이젤 + 캔버스
    const x = rm.x1 - 1.0, z = rm.z0 + 1.4 + k * 1.6;
    rm.b.add('props', at(paint(box(0.04, 1.4, 0.04), 0x9a7450), x, rm.base + 0.7, z - 0.3, 0, 0.15));
    rm.b.add('props', at(paint(box(0.04, 1.4, 0.04), 0x9a7450), x, rm.base + 0.7, z + 0.3, 0, -0.15));
    rm.b.add('props', at(paint(box(0.03, 0.5, 0.4), [0xf2d24a, 0x3a78a8, 0xc4452f][k]!), x - 0.04, rm.base + 1.1, z));
  }
  blk(rm, 0.5, 1.8, 2.4, rm.x0 + 0.4, 0, rm.cz, 0xc9a27a, 0xa88255); solid(rm, rm.x0 + 0.4, rm.cz, 0.5, 2.4, 1.8);
  lights(rm, Math.max(2, Math.floor(rm.w / 3.5)), 2, CEIL_CLASS, 1);
}
function buildHealth(rm: Rm): void {
  for (let k = 0; k < 2; k++) {
    const z = rm.z0 + 1.4 + k * 1.9;
    blk(rm, 2.0, 0.45, 0.9, rm.x1 - 1.3, 0.2, z, 0x9aa4ac); blk(rm, 1.95, 0.12, 0.85, rm.x1 - 1.3, 0.65, z, 0xf4f4f0, 0xd9d9d4);
    blk(rm, 0.5, 0.14, 0.5, rm.x1 - 0.5, 0.77, z, 0xe8e4d8);
    solid(rm, rm.x1 - 1.3, z, 2.0, 0.9, 0.8);
    sq(rm, 0.02, CEIL_CLASS - 0.5 - 0.06, 1.0, rm.x1 - 2.4, 0.5, z, 0xbfd8e8);              // 커튼(천장 레일에서 허리 아래까지, T3-73)
  }
  sq(rm, 0.05, 0.04, 1.9 + 1.2, rm.x1 - 2.4, CEIL_CLASS - 0.06, rm.z0 + 1.4 + 0.95 - 0.0, 0xc9ced4);   // 천장 커튼 레일(두 침대 모두)
  blk(rm, 0.45, 1.8, 1.0, rm.x0 + 0.3, 0, rm.cz, 0xe4e4e0, 0xc8c8c4); sq(rm, 0.02, 1.6, 0.9, rm.x0 + 0.54, 0.1, rm.cz, 0x9fb4d8, undefined, 'glass');
  solid(rm, rm.x0 + 0.3, rm.cz, 0.45, 1.0, 1.8);
  blk(rm, 0.7, 0.04, 1.3, rm.x0 + 2.4, 0.72, rm.cz + 1.6, 0xc9a27a); blk(rm, 0.6, 0.7, 1.2, rm.x0 + 2.4, 0.02, rm.cz + 1.6, 0xb08a60);
  solid(rm, rm.x0 + 2.4, rm.cz + 1.6, 0.7, 1.3, 0.8);
  const cross = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshStandardMaterial({ map: textTexture([{ text: '+', x: 64, y: 64, size: 120, color: '#3fae5a' }], 128, 128, '#f4f2ee'), roughness: 0.9, color: 0xbab6aa }));
  cross.position.set(rm.x0 + 0.03, rm.base + 1.9, rm.cz + 2.2); cross.rotation.y = Math.PI / 2; rm.ch.innerGroup.add(cross);
  lights(rm, 2, 2, CEIL_CLASS, 1);
}
function buildLounge(rm: Rm): void {
  const north = rm.sgn < 0;
  blk(rm, rm.w - 2, 1.0, 0.6, rm.cx, 0, north ? rm.z0 + 0.5 : rm.z1 - 0.5, 0xc9a27a, 0xa88255);   // 카페 카운터
  solid(rm, rm.cx, north ? rm.z0 + 0.5 : rm.z1 - 0.5, rm.w - 2, 0.7, 1.0);
  rm.b.add('props', at(paint(box(0.5, 0.4, 0.5), 0x2a2e35), rm.x0 + 1.4, rm.base + 1.2, north ? rm.z0 + 0.5 : rm.z1 - 0.5));   // 에스프레소 머신
  for (let k = 0; k < Math.max(1, Math.floor(rm.w / 3)); k++) {
    const x = rm.x0 + 1.6 + k * 2.6, z = rm.cz + (north ? 0.6 : -0.6);
    rm.b.add('props', at(paint(cyl(0.4, 0.4, 0.05, 12), 0xe8e4d8), x, rm.base + 0.72, z)); rm.b.add('props', at(paint(cyl(0.04, 0.04, 0.7, 6), 0x6b7078), x, rm.base + 0.35, z));
    solid(rm, x, z, 0.8, 0.8, 0.8);
    for (const a of [0.5, 2.6, 4.7]) rm.b.add('props', at(paint(rbox(0.4, 0.45, 0.4, 0.05), [0x8aa4c8, 0xc87a6a, 0xa8c08a][k % 3]!), x + Math.cos(a) * 0.75, rm.base + 0.22, z + Math.sin(a) * 0.75));
  }
  lights(rm, Math.max(1, Math.floor(rm.w / 4)), 1, CEIL_CLASS, 1);
}
function buildStorage(rm: Rm): void {
  const rows = Math.max(1, Math.floor((rm.d - 3.4) / 1.5) + 1);   // 문 앞 2m 는 비운다(T3-37: 선반 줄이 문을 막아 보였다)
  // 철제 선반(길이 방향 x) 줄 + 상자
  for (let r = 0; r < rows; r++) {
    const z = rm.sgn > 0 ? rm.z1 - 1.4 - r * 1.5 : rm.z0 + 1.4 + r * 1.5, len = rm.w - 1.6;   // 양끝 통로 0.8 m(T3-30: 0.6 m 라 반경 0.3 이 못 지나갔다)
    for (let t = 0; t < 4; t++) sq(rm, len, 0.03, 0.5, rm.cx, 0.2 + t * 0.5, z, 0x6b7078);
    for (const e of [-1, 1]) for (const f of [-0.24, 0.24]) sq(rm, 0.04, 2.0, 0.04, rm.cx + e * (len / 2), 0, z + f, 0x6b7078);
    let s = r * 13 + 5;
    for (let t = 0; t < 3; t++) for (let k = 0; k < Math.floor((len - 0.5) / 0.7); k++) {   // 상자가 선반 충돌 상자 밖으로 삐져나오지 않게 안쪽에서 시작(T3-30)
      s = (s * 9301 + 49297) % 233280;
      if (s % 4 === 0) continue;
      sq(rm, 0.5, 0.3 + (s % 3) * 0.05, 0.4, rm.x0 + 1.05 + k * 0.7, 0.23 + t * 0.5, z, [0xb08a60, 0xc9a27a, 0x8a7a62][s % 3]!);
    }
    solid(rm, rm.cx, z, len, 0.55, 1.9);
  }
  P.place(rm.b, P.mopBucket(), rm.x1 - 0.6, rm.base, rm.z1 - 0.5, 0.4);
  lights(rm, Math.max(1, Math.floor(rm.w / 3.5)), 1, CEIL_CLASS, 1);
}

// ───────────── 현관(출입구 홀) ─────────────
/** 1층 서쪽 현관(1f-door-w, T5-38, SPACES '서쪽 현관') 특징 셋: ① 북쪽 벽 '진로 진학 정보' 게시 벽 — 위 민트 띠, 아래 흰 책꽂이 선반 · 노랑 타공판 · 흰 자석판
 *  ② 그 앞 크림 방석 의자 셋(InstancedMesh, 검은 철 다리) + 흰 콘솔 ③ 천장에 매달린 큰 검은 화면(뒷면)과 레일 스포트. 문(양옆·남쪽)과 가운데 벤치 자리는 비운다 */
function westEntrance(rm: Rm): void {
  const z = rm.z0 + 0.04, w = Math.min(rm.w - 0.2, 2.6), x = rm.cx;
  sq(rm, w, 0.55, 0.03, x, 2.05, z, 0xa6d8c4);                                                       // 민트 띠(연필 선 그림 자리)
  for (let k = 0; k < 6; k++) sq(rm, 0.05, 0.4, 0.012, x - w / 2 + 0.25 + k * (w - 0.5) / 5, 2.12, z + 0.02, 0xe9f6f0);
  sq(rm, w * 0.42, 1.5, 0.03, x - w * 0.29, 0.45, z, 0xe9e7e0);                                       // 흰 책꽂이 선반(왼쪽)
  for (let t = 0; t < 4; t++) for (let m = 0; m < 5; m++) sq(rm, 0.2, 0.26, 0.16, x - w * 0.29 - 0.5 + m * 0.25, 0.55 + t * 0.34, z + 0.1, BOOKS[(t * 3 + m) % BOOKS.length]!);
  sq(rm, w * 0.3, 1.3, 0.03, x + w * 0.04, 0.6, z, 0xe9c84a);                                         // 노랑 타공판
  sq(rm, w * 0.24, 1.0, 0.03, x + w * 0.37, 0.7, z, 0xf4f3ee);                                        // 흰 자석판
  for (let k = 0; k < 6; k++) sq(rm, 0.16, 0.2, 0.01, x + w * 0.04 - 0.35 + (k % 3) * 0.3, 1.25 + Math.floor(k / 3) * 0.4, z + 0.025, [0xf4f3ee, 0x9ad0b6, 0xf0b8c8][k % 3]!);
  solid(rm, x, z + 0.18, w, 0.4, 1.9);
  // 방석 의자(앞 = -x → 북쪽 벽을 보게)
  const cush = (): P.Part[] => [
    at0(pp(rbox(0.42, 0.1, 0.42, 0.03), 0xe6d8bc, 0xcdbd9c), 0, 0.46, 0),
    ...[[0.17, 0.17], [0.17, -0.17], [-0.17, 0.17], [-0.17, -0.17]].map(([cx, cz]) => at0(pp(box(0.025, 0.42, 0.025), 0x2a2e35), cx!, 0.21, cz!)),
  ];
  const cs: Xf[] = [];
  [-0.8, 0, 0.8].forEach((dx, k) => { const cxp = x + dx, czp = rm.z0 + 1.3 + (k === 1 ? 0.12 : 0); cs.push({ x: cxp, y: rm.base, z: czp, ry: face(0, -1) }); solid(rm, cxp, czp, 0.5, 0.5, 0.5); });
  inst(rm, cush(), cs);
  blk(rm, 0.5, 0.78, 1.1, rm.x1 - 0.3, 0, rm.z0 + 1.6, 0xf1efe8, 0xd9d4c8); solid(rm, rm.x1 - 0.3, rm.z0 + 1.6, 0.55, 1.15, 0.8);   // 흰 콘솔(동쪽 벽)
  // 매달린 큰 검은 화면(뒷면) + 검은 레일 스포트
  rm.b.add('props', at(paint(rbox(1.6, 0.9, 0.06, 0.02), 0x15171a), rm.cx, rm.base + 2.1, rm.z0 + 1.6));
  for (const dx of [-0.6, 0.6]) rm.b.add('props', at(paint(cyl(0.006, 0.006, 0.25, 4), 0x2a2e35), rm.cx + dx, rm.base + 2.67, rm.z0 + 1.6));
  rm.b.add('props', at(paint(box(w, 0.04, 0.05), 0x15171a), rm.cx, rm.base + 2.76, rm.z0 + 0.6));
  for (let k = 0; k < 3; k++) rm.b.add('props', at(paint(cyl(0.04, 0.05, 0.1, 6), 0x15171a), x - 0.8 + k * 0.8, rm.base + 2.68, rm.z0 + 0.6));
}

/** 1층 중앙현관(1f-door-main, T5-68, SPACES '1층·중앙현관' 현관문·현관 홀 줄). 선생님 12/21 "사진과 너무 다르다":
 *  나무 바닥·가운데 벤치·불투명 문의 좁은 복도 → ① 남쪽 벽 전체 스테인리스 틀 유리면(왼쪽 고정 유리 · 여닫이 한 짝(긴 세로 막대 손잡이) ·
 *  가운데 자동 미닫이 둘(교표 동그라미 스티커) · 오른쪽 고정 유리 · 위 채광창 + 센서 상자), 문턱 안쪽 인조잔디 띠
 *  ② 흰 점박이 비닐 바닥 + 양옆 연두 띠 + 가운데 짙은 회색 매트 ③ 천장 검은 레일 스포트 둘, 복도와 만나는 자리 가로 전선 트레이
 *  ④ 양 벽 글 없는 학교 소개 패널·사진 게시판, 홀 입구 양쪽 벽에 붙은 열린 방화문. 벽 구멍(DOOR_W)은 그대로 — 구멍 밖 유리는 밤 유리색으로 칠한다 */
function mainEntrance(rm: Rm): void {
  // zf: 바깥벽 안쪽 마감면보다 앞(벽 안쪽 면 가까이는 벽에 가려 안 보였다)
  const zf = rm.z1 - 0.1, H = 2.75, TR = 2.2, STEEL = 0xc9ced4, NIGHT_GLASS = 0x070b12;
  const ex = rm.r.doors.find((d) => d.isExit);
  const gx0 = ex ? ex.pos.x - WORLD.DOOR_W / 2 : 0, gx1 = ex ? ex.pos.x + WORLD.DOOR_W / 2 : 0;
  const mid = ex?.pos.x ?? rm.cx;
  // 틀 세로대: 왼쪽 끝 · 고정|여닫이 · 여닫이|미닫이 · 미닫이 가운데 · 미닫이|고정 · 오른쪽 끝
  const xs = [rm.x0 + 0.03, mid - 1.7, mid - 0.8, mid, mid + 0.8, rm.x1 - 0.03];
  for (const x of xs) sq(rm, x === mid ? 0.03 : 0.06, H, 0.06, x, 0, zf, STEEL, undefined, 'metal');
  for (const y of [0, TR, H - 0.05]) sq(rm, rm.w, 0.05, 0.06, rm.cx, y, zf, STEEL, undefined, 'metal');
  // 유리: 벽 구멍 안은 진짜 유리(밖이 보인다), 벽 앞은 밤 유리색
  const pane = (a: number, b: number, y0: number, y1: number) => {
    const cuts = [a, Math.max(a, Math.min(b, gx0)), Math.max(a, Math.min(b, gx1)), b];
    for (let k = 0; k < 3; k++) {
      const p = cuts[k]!, q = cuts[k + 1]!;
      if (q - p < 0.01) continue;
      const gTop = k === 1 ? Math.min(y1, DOOR_H) : y0;   // 벽 구멍(문 높이까지)은 진짜 유리
      if (gTop > y0) rm.b.add('glass', at(box(q - p, gTop - y0, 0.02), (p + q) / 2, rm.base + (y0 + gTop) / 2, rm.z1 + 0.02));
      if (y1 - gTop > 0.01) {
        sq(rm, q - p, y1 - gTop, 0.015, (p + q) / 2, gTop, zf + 0.012, NIGHT_GLASS);
        if (y1 - gTop > 1 && q - p > 0.25) rm.b.add('props', at(paint(box(0.05, (y1 - gTop) * 0.7, 0.004), 0x2a3646), p + (q - p) * 0.3, rm.base + (gTop + y1) / 2, zf + 0.002, 0, 0, 0.35));   // 유리 비침 한 줄
      }
    }
  };
  for (let i = 0; i < xs.length - 1; i++) pane(xs[i]! + 0.03, xs[i + 1]! - 0.03, 0.05, TR);
  pane(rm.x0 + 0.06, rm.x1 - 0.06, TR + 0.05, H - 0.05);                                                    // 위 채광창
  sq(rm, 0.36, 0.1, 0.1, mid, TR + 0.05, zf - 0.07, 0xd8dadc);                                              // 자동문 센서 상자
  rm.b.add('props', at(paint(cyl(0.012, 0.012, 1.2, 6), STEEL), mid - 0.88, rm.base + 1.1, zf - 0.07));     // 여닫이 긴 세로 막대 손잡이
  for (const dx of [-0.4, 0.4]) rm.b.add('props', at(paint(cyl(0.07, 0.07, 0.004, 18).rotateX(Math.PI / 2), 0xd8dcd6), mid + dx, rm.base + 1.45, zf - 0.012));   // 교표 동그라미 스티커(글자 없음)
  sq(rm, rm.w, 0.012, 0.6, rm.cx, 0, rm.z1 - 0.35, 0x4f8a3a);                                               // 문턱 안쪽 인조잔디 띠
  // 바닥: 흰 점박이 비닐 + 양옆 연두 띠 + 가운데 짙은 회색 매트
  sq(rm, rm.w, 0.004, rm.d - 0.66, rm.cx, 0, rm.cz - 0.33, 0xe4e1da);
  for (let k = 0; k < 220; k++) sq(rm, 0.025, 0.002, 0.025, rm.x0 + 0.1 + rm.rnd() * (rm.w - 0.2), 0.004, rm.z0 + 0.1 + rm.rnd() * (rm.d - 0.8), k % 3 ? 0x9a978f : 0x6f6c66);
  for (const x of [rm.x0 + 0.22, rm.x1 - 0.22]) sq(rm, 0.16, 0.006, rm.d - 0.66, x, 0, rm.cz - 0.33, 0xa6d04a);
  sq(rm, 1.6, 0.012, 2.6, rm.cx, 0, rm.cz + 0.6, 0x5a5e64);
  // 천장: 검은 레일 스포트 둘 + 복도와 만나는 자리 가로 전선 트레이
  for (const x of [rm.cx - 0.95, rm.cx + 0.95]) {
    rm.b.add('props', at(paint(box(0.05, 0.04, rm.d - 1.2), 0x15171a), x, rm.base + 2.76, rm.cz));
    for (let k = 0; k < 4; k++) rm.b.add('props', at(paint(cyl(0.045, 0.055, 0.12, 8), 0x15171a), x, rm.base + 2.68, rm.z0 + 1.0 + k * (rm.d - 2.0) / 3));
  }
  sq(rm, rm.w, 0.06, 0.28, rm.cx, 2.66, rm.z0 + 0.25, 0x8a8e94, undefined, 'metal');
  // 양 벽: 동쪽 = 학교 소개 패널 셋(색 띠 + 사진 칸, 글 없음), 서쪽 = 사진 게시판(아크릴 꽂이 뒤쪽)
  const panel = (x: number, z: number, side: 1 | -1, band: number) => {
    sq(rm, 0.02, 0.9, 1.2, x, 1.1, z, 0xf1ece0);
    sq(rm, 0.024, 0.12, 1.2, x, 1.88, z, band);
    sq(rm, 0.026, 0.38, 0.5, x, 1.35, z - 0.28, 0x8ea2b2);
    sq(rm, 0.026, 0.38, 0.5, x, 1.35, z + 0.28, 0xb89c7c);
    for (let t = 0; t < 2; t++) sq(rm, 0.026, 0.03, 1.0, x, 1.2 - t * 0.06 + 0.0 * side, z, 0xc9c4b8);
  };
  [[rm.z0 + 1.2, 0x2f6d8a], [rm.z0 + 2.6, 0x3c8a5a], [rm.z0 + 4.0, 0x8a4a3c]].forEach(([z, c]) => panel(rm.x1 - 0.02, z!, -1, c!));
  sq(rm, 0.02, 1.0, 1.5, rm.x0 + 0.02, 1.0, rm.z1 - 1.5, 0xb08a5a);                                          // 사진 게시판(코르크)
  for (let k = 0; k < 8; k++) sq(rm, 0.026, 0.24, 0.3, rm.x0 + 0.02, 1.15 + (k >> 2) * 0.42, rm.z1 - 2.05 + (k & 3) * 0.37, [0xf4f3ee, 0x9ab4c8, 0xd8c8a8, 0xa8c49a][k & 3]!);
  // 홀 입구(복도 쪽) 양쪽 벽에 붙은 열린 방화문(흰 큰 문짝)
  for (const x of [rm.x0 + 0.04, rm.x1 - 0.04]) sq(rm, 0.05, 2.1, 1.0, x, 0, rm.z0 + 0.6, 0xf2f2ee, 0xd8d8d2);
  // 야간 보안 잠금 패널(열쇠 조각 슬롯 3개): 앞 유리면 대신 동쪽 벽, 문 옆
  const pz = rm.z1 - 1.0, px = rm.x1 - 0.03;
  sq(rm, 0.05, 0.7, 0.5, px, 0.85, pz, 0x2a2e35);
  for (let k = 0; k < 3; k++) { sq(rm, 0.02, 0.1, 0.1, px - 0.035, 1.3, pz - 0.15 + k * 0.15, 0x15171a); rm.b.add('warmGlow', at(box(0.02, 0.012, 0.04), px - 0.045, rm.base + 1.3 + 0.12, pz - 0.15 + k * 0.15)); }
  sq(rm, 0.02, 0.12, 0.34, px - 0.035, 1.55, pz, 0x15171a);
  // 문밖(유리 구멍 너머로 보이는 것): 화강석 문 앞 평지 + 계단 9단(1층 바닥이 땅보다 반 층 높다) + 양옆 난간벽(끝 공 장식)
  // + 화강석 네모 기둥 둘이 받친 평지붕 차양(두 단 테두리). 안쪽 묶음이라 홀 가까이에서만 그린다
  const GR = 0xb9b3a7, GR_D = 0x958f84, oz = rm.r.rect.z1 + T / 2, ow = 5.0;
  sq(rm, ow, 1.6, 2.0, mid, -1.6, oz + 1.0, GR);
  for (let k = 0; k < 9; k++) sq(rm, ow - 0.7, 1.6 - 0.15 * (k + 1), 0.3, mid, -1.6, oz + 2.15 + 0.3 * k, k % 2 ? GR : GR_D);
  for (const sx of [-1, 1]) {
    const x = mid + sx * (ow / 2 - 0.18);
    sq(rm, 0.34, 2.4, 2.0, x, -1.6, oz + 1.0, GR_D);                                                          // 평지 옆 난간벽(바닥 위 0.8)
    sq(rm, 0.34, 1.3, 2.7, x, -1.6, oz + 3.35, GR_D);                                                         // 계단 옆 낮은 난간벽
    rm.b.add('props', at(paint(sphere(0.17, 10, 8), GR), x, rm.base + 0.97, oz + 0.2 + 1.8));                 // 끝 공 장식
    sq(rm, 0.44, 3.0, 0.44, mid + sx * 1.9, 0, oz + 1.7, GR);                                                  // 네모 기둥
  }
  sq(rm, ow + 0.4, 0.24, 2.4, mid, 3.0, oz + 1.2, GR);                                                        // 평지붕 차양
  sq(rm, ow + 0.6, 0.1, 2.6, mid, 3.24, oz + 1.3, GR_D);                                                      // 두 번째 테두리 단
}

function buildExit(rm: Rm): void {
  const main = rm.r.id === '1f-door-main';
  if (main) mainEntrance(rm);
  // 바깥(남쪽) 유리 양문: 문 구멍 틀 + 유리 + 가운데 손잡이
  for (const d of rm.r.doors) {
    if (!d.isExit) continue;
    if (main) { rm.b.add('exitGlow', at(box(0.4, 0.14, 0.04), d.pos.x, rm.base + 2.62, d.pos.z - 0.12)); continue; }   // 비상구 등: 채광창 앞
    const z = d.pos.z - T / 2 * 0, x = d.pos.x;
    for (const sx of [-1, 1]) {
      rm.b.add('props', at(paint(rbox(0.5, 2.1, 0.05, 0.01), 0x6b7078), x + sx * 0.25, rm.base + 1.05, z));
      rm.b.add('glass', at(box(0.4, 1.9, 0.02), x + sx * 0.25, rm.base + 1.05, z));
      rm.b.add('props', at(paint(rbox(0.02, 0.5, 0.04, 0.005), 0xc9ced4), x + sx * 0.06, rm.base + 1.0, z - 0.04));
    }
    rm.b.add('exitGlow', at(box(0.4, 0.14, 0.04), x, rm.base + 2.35, z - 0.05));
  }
  // 투명 아크릴 꽂이 진열대(홍보물·잡지) + 벤치
  const westHall = rm.r.id === '1f-door-w';   // T5-38: 서쪽 현관은 아크릴 꽂이 대신 진로 진학 게시 벽
  if (westHall) westEntrance(rm);
  for (let k = 0; k < (westHall ? 0 : Math.max(1, Math.floor(rm.w / 3.5))); k++) {
    const x = rm.x0 + 1.4 + k * 3.2, z = rm.z0 + 0.4;
    // 복도 쪽(북쪽) 문을 가리면 서쪽 벽에 세로로 붙인다: 문 폭과 문 앞 1.5m 는 비운다(T3-46c)
    const blocks = rm.r.doors.some((d) => !d.isExit && Math.abs(d.pos.z - rm.r.rect.z0) < 0.2 && Math.abs(d.pos.x - x) < 0.7 + 0.9);
    if (blocks) {
      const wx = rm.x0 + 0.2, wz = rm.z0 + 3.4 + k * 1.6;
      blk(rm, 0.35, 1.4, 1.4, wx, 0, wz, 0xe0e0e4, 0xc0c0c4);
      for (let t = 0; t < 3; t++) for (let m = 0; m < 4; m++) sq(rm, 0.01, 0.2, 0.34, wx + 0.1, 0.45 + t * 0.32, wz - 0.5 + m * 0.34, BOOKS[(k + t + m) % BOOKS.length]!);
      solid(rm, wx, wz, 0.4, 1.4, 1.4);
      continue;
    }
    blk(rm, 1.4, 1.4, 0.35, x, 0, z, 0xe0e0e4, 0xc0c0c4);
    for (let t = 0; t < 3; t++) for (let m = 0; m < 4; m++) sq(rm, 0.34, 0.2, 0.01, x - 0.5 + m * 0.34, 0.45 + t * 0.32, z + 0.1, BOOKS[(k + t + m) % BOOKS.length]!);
    solid(rm, x, z, 1.4, 0.4, 1.4);
  }
  if (main) { lights(rm, Math.max(1, Math.floor(rm.w / 3.5)), 2, CEIL_CLASS, 1); return; }   // T5-68: 중앙현관은 벤치 대신 매트, 보안 패널은 mainEntrance 가 동쪽 벽에
  const bw = Math.min(2.2, rm.w - 1.8);   // 좁은 현관 홀은 벤치 양옆에 0.9m 이상 남겨 안쪽 칸이 갇히지 않게(T3-34)
  blk(rm, bw, 0.08, 0.5, rm.cx, 0.42, rm.cz, 0xb9895a); blk(rm, bw - 0.2, 0.4, 0.4, rm.cx, 0.02, rm.cz, 0x8a6a48); solid(rm, rm.cx, rm.cz, bw, 0.5, 0.5);
  // 야간 보안 잠금 패널(열쇠 조각 슬롯 3개) — 주 현관 문 옆
  if (rm.r.id.includes('main')) {
    const px = rm.cx + 1.4, pz = rm.z1 - 0.1;
    sq(rm, 0.5, 0.7, 0.05, px, 1.2, pz, 0x2a2e35);
    for (let k = 0; k < 3; k++) { sq(rm, 0.1, 0.1, 0.02, px - 0.15 + k * 0.15, 1.35, pz - 0.035, 0x15171a); rm.b.add('warmGlow', at(box(0.04, 0.012, 0.02), px - 0.15 + k * 0.15, rm.base + 1.35 + 0.06, pz - 0.04)); }
    sq(rm, 0.34, 0.12, 0.02, px, 1.6, pz - 0.035, 0x15171a);
  }
  lights(rm, Math.max(1, Math.floor(rm.w / 3.5)), 2, CEIL_CLASS, 1);
}

// ───────────── 2층 방별 꾸밈(T3-46a, docs/ROOM_BRIEFS.md 2층 표) ─────────────
// 학년부 교무실은 office 줄에서(buildOffice 가 id 로 나눈다), 이사장실(locked)·교육정보실·휴게실·회의실·평가관리실(room/locked)은 buildDecoratedRoom 이 맡는다.
// 공통 부품은 kit.ts. 문 앞 1.5m·문 폭은 비우고, 가구마다 충돌 상자를 함께 둔다(은신·앉는 자리는 막지 않는다).

/** 이사장실(2f-chair, type locked): 쓰는 방이지만 주인이 자리를 비우고 블라인드를 내려 둔다. 안은 비운다(벽·바닥·천장만).
 *  문 옆 번호키 도어락 + 출입 금지 판, 복도 쪽 미닫이 창과 남쪽 바깥 창 블라인드를 모두 끝까지 내려 밖에서 아무것도 안 보이게 한다 */
function buildChairman(rm: Rm): void {
  const ds = [...rm.r.doors].sort((a, b) => a.pos.x - b.pos.x);
  if (ds[0]) P.place(rm.ch.batch, doorLockSign(), ds[0].pos.x - 0.75, rm.ctx.FY, rm.r.rect.z0 - T / 2, face(0, -1));
  if (ds.length >= 2) {   // 복도 쪽 창(문과 문 사이): 흰 블라인드 판(objects.ts 블라인드와 같은 자리·치수, 늘 내려감)
    const w0 = ds[0]!.pos.x + 0.75, w1 = ds[1]!.pos.x - 0.75;
    if (w1 - w0 > 1.0) rm.ch.batch.add('props', at(paint(box(w1 - w0 - 0.04, 1.28, 0.02), PAL.blind, 0xdcd8cc), (w0 + w1) / 2, rm.base + 1.625, rm.r.rect.z0 + T / 2 + 0.012));
  }
  const { xs, ww } = southWindows(rm.r);
  const zf = rm.r.rect.z1 - T / 2 - 0.12;
  xs.forEach((x) => P.place(rm.ch.batch, combiBlind(ww + 0.08, WIN_S[1] - WIN_S[0] - 0.02), x, rm.base + WIN_S[1] + 0.07, zf));
}

/** 학년부 교무실(2f-g1/g2-office) 학년 표시: 앞(서쪽) 벽 학년 일정 화이트보드·출석부 꽂이(10칸)·제출물 상자 탑, 창가 학년부장 큰 책상. accent = 학년 색 */
function gradeOffice(rm: Rm, accent: number, headX: number, rackX: number | null): void {
  const fN = face(0, -1), hz = rm.z1 - 1.5;
  put(rm, execDesk(1.6, 0.8, OAK, OAK_D), headX, hz, fN);
  put(rm, deskTopItems(0.8, 1.6), headX, hz, fN);
  put(rm, execChair(0x22262c), headX - 0.05, rm.z1 - 0.75, fN);
  solid(rm, headX, hz, 1.6, 0.8, 0.8); blob(rm, headX, hz, 2.0, 1.2);
  put(rm, whiteboard(2.2, 0.95, 'plan', accent), rm.x0, rm.cz - 0.7, Math.PI);
  const farZ = rm.sgn > 0 ? rm.z1 : rm.z0;
  if (rackX !== null) put(rm, attendanceRack(accent, 1.6), rackX, farZ - rm.sgn * 0.03, face(0, -rm.sgn));   // 문 맞은편 벽 1.3~1.9m
  else put(rm, attendanceRack(accent), rm.x0, rm.cz + 1.2, Math.PI);
  // 제출물 상자 탑: 문 앞 비움 1.5m 바로 바깥(문 시점 가운데), 높이 1.3m 이상
  const door = [...rm.r.doors].sort((a, b) => Math.abs(a.pos.z) - Math.abs(b.pos.z))[0];
  const sX = door ? door.pos.x + 0.75 : rm.x0 + 0.55, sZ = door ? rm.doorZ + rm.sgn * 1.8 : rm.z0 + 0.95;
  put(rm, boxStack(5, accent), sX, sZ); solid(rm, sX, sZ, 0.6, 0.5, 1.35);
  put(rm, boxStack(3, accent), rm.x0 + 0.55, rm.z1 - 1.1); solid(rm, rm.x0 + 0.55, rm.z1 - 1.1, 0.6, 0.5, 0.8);
  if (rm.r.id === '4f-g3-office') upperGradeExtras(rm, accent, headX, hz);
}

/** 노트북 한 대(책상 부품 좌표, 윗면 0.72): 열린 화면은 앞(-x) 쪽, 앉는 사람은 +x */
function laptop(): P.Part[] {
  return [
    at0(pp(box(0.22, 0.014, 0.32), 0x2f343c), 0.06, 0.727, 0),
    at0r(pp(box(0.01, 0.2, 0.32), 0x15181c), -0.05, 0.83, 0, 0, 0, -0.2),
  ];
}
/** 교육정보실(2f-info) = 컴퓨터실: 노트북이 놓인 책상 4개씩 모둠(2×2 섬) 4곳, 가운데 교사 컴퓨터 책상. 문 앞 1.5m 비움 */
function buildInfoRoom(rm: Rm): void {
  const desks: Xf[] = [], chairs: Xf[] = [];
  for (const cxx of [rm.cx - 2.55, rm.cx + 2.55]) for (const czz of [4.4, 6.8]) {
    for (const dz of [-0.36, 0.36]) for (const s of [-1, 1]) {
      const ry = s < 0 ? Math.PI : 0;
      desks.push({ x: cxx + s * 0.25, y: rm.base, z: czz + dz, ry });
      chairs.push({ x: cxx + s * 0.95, y: rm.base, z: czz + dz, ry });
    }
    solid(rm, cxx, czz, 1.0, 1.45, 0.8); blob(rm, cxx, czz, 2.6, 1.9);
  }
  inst(rm, [...P.desk(), ...laptop()], desks); inst(rm, P.chair(), chairs);
  // 가운데 교사 컴퓨터 책상(앉는 쪽 = 남쪽, 모둠 쪽을 본다 → 책상 부품 앞이 북쪽)
  const tx = rm.cx, tz = rm.cz;
  inst(rm, deskUnit(true, 0), [{ x: tx, y: rm.base, z: tz, ry: face(0, -1) }]);
  solid(rm, tx, tz, 1.5, 1.0, 1.1); blob(rm, tx, tz, 2.2, 1.8);
  put(rm, wallTV(1.6), rm.x0, rm.cz, Math.PI);   // 서쪽 벽 대형 화면(대기 붉은 점)
  lights(rm, 3, 2, CEIL_CLASS, 1);
}

/** 교직원 휴게실(2f-lounge-m/f): 창 아래 소파(개어 둔 담요)·낮은 탁자·러그, 한쪽 벽에 정수기·전자레인지 올린 장·작은 냉장고, 반대쪽 구석 옷걸이. 여는 좌우 거울, 소파 색만 다르다 */
function buildLoungeRoom(rm: Rm): void {
  const male = rm.r.id === '2f-lounge-m', sg = male ? 1 : -1, S = rm.z1, ry = male ? 0 : Math.PI;
  const wx = (off: number): number => (sg > 0 ? rm.x1 - off : rm.x0 + off);
  const sofaCol = male ? 0x4e6070 : 0x7a5a64, sofaC = male ? 0x62788a : 0x94707c;
  sq(rm, 2.6, 0.012, 1.8, rm.cx, 0, S - 1.4, male ? 0x4a5a4e : 0x7a6258); sq(rm, 2.45, 0.014, 1.65, rm.cx, 0, S - 1.4, male ? 0x6a7a6c : 0x9a8070);   // 러그
  put(rm, sofa(1.9, sofaCol, sofaC), rm.cx, S - 0.45, face(0, -1));
  solid(rm, rm.cx, S - 0.45, 1.9, 0.78, 0.85);
  sq(rm, 0.5, 0.07, 0.38, rm.cx - 0.5, 0.41, S - 0.52, male ? 0xc8a878 : 0xa8c0b0); sq(rm, 0.5, 0.012, 0.05, rm.cx - 0.5, 0.48, S - 0.52, male ? 0x8a6a4a : 0x6a8a7a);   // 개어 둔 담요
  put(rm, lowTable(1.0, 0.55, 0xb08a60, 0x8c6c4a), rm.cx, S - 1.75, Math.PI / 2);
  solid(rm, rm.cx, S - 1.75, 1.0, 0.55, 0.45); blob(rm, rm.cx, S - 1.2, 2.6, 1.8);
  // 가전 벽: 정수기(구석) · 낮은 장(전자레인지·포트·머그) · 작은 냉장고
  put(rm, waterPurifier(), wx(0.24), S - 0.45, ry); solid(rm, wx(0.24), S - 0.45, 0.4, 0.36, 1.0);
  blk(rm, 0.5, 0.85, 1.3, wx(0.3), 0, S - 1.55, 0xc9b79a, 0x9c8a6c); blk(rm, 0.54, 0.03, 1.34, wx(0.3), 0.85, S - 1.55, 0x6a5a4a);
  solid(rm, wx(0.3), S - 1.55, 0.55, 1.3, 0.9);
  put(rm, microwave(), wx(0.3), S - 1.2, ry, 0.88);
  put(rm, mugTray(), wx(0.3), S - 1.95, ry, 0.88);
  put(rm, miniFridge(), wx(0.3), S - 2.75, ry); solid(rm, wx(0.3), S - 2.75, 0.55, 0.55, 0.9);
  put(rm, coatStand(male ? 0x3a4a5a : 0x8a4a5a), sg > 0 ? rm.x0 + 0.45 : rm.x1 - 0.45, 4.7); solid(rm, sg > 0 ? rm.x0 + 0.45 : rm.x1 - 0.45, 4.7, 0.4, 0.4, 1.0);
  lights(rm, 1, 2, CEIL_CLASS, 1);
}

/** 교직원 회의실(2f-meeting, 북쪽 줄): 긴 회의 탁자(생수병 줄·자료 묶음) + 회색 사무 의자 8, 북쪽 벽 지우다 만 화이트보드, 동쪽 벽 TV */
function buildMeetingRoom(rm: Rm): void {
  const N = rm.z0, tz = rm.cz - 0.4, tLen = 3.8, tDep = 1.1;
  put(rm, confTable(tLen, tDep), rm.cx, tz, Math.PI / 2);
  solid(rm, rm.cx, tz, tLen, tDep, 0.8); blob(rm, rm.cx, tz, 4.6, 2.2);
  const ch: Xf[] = [];
  for (const k of [-1, 0, 1]) { ch.push({ x: rm.cx + k * 1.2, y: rm.base, z: tz + 0.95, ry: face(0, -1) }); ch.push({ x: rm.cx + k * 1.2, y: rm.base, z: tz - 0.95, ry: face(0, 1) }); }
  ch.push({ x: rm.cx - 2.35, y: rm.base, z: tz, ry: face(1, 0) }); ch.push({ x: rm.cx + 2.35, y: rm.base, z: tz, ry: face(-1, 0) });
  inst(rm, officeChair(), ch);
  for (const c of ch) solid(rm, c.x, c.z, 0.6, 0.6, 1.05);
  for (let k = 0; k < 5; k++) put(rm, P.bottle(), rm.cx - 1.5 + k * 0.75, tz, 0, 0.775);                 // 줄지은 생수병(한 가지)
  for (const k of [-1, 0, 1]) for (const s of [-1, 1]) sq(rm, 0.3, 0.02 + ((k + 1 + (s > 0 ? 1 : 0)) % 2) * 0.012, 0.22, rm.cx + k * 1.2, 0.775, tz + s * 0.32, 0xf1ede2);   // 자리마다 회의 자료 묶음
  put(rm, whiteboard(2.4, 1.0, 'erased'), rm.cx, N, face(0, 1));
  put(rm, wallTV(1.4), rm.x1, tz, 0);
  put(rm, P.clock(10, 10), rm.x0 + 0.01, tz, 0, 2.2);
  put(rm, bigPlant(8), rm.x1 - 0.4, rm.z0 + 0.4); solid(rm, rm.x1 - 0.4, rm.z0 + 0.4, 0.44, 0.44, 0.9);
  lights(rm, 2, 1, CEIL_CLASS, 1);
}

/** 평가관리실(2f-exam, 잠김): 안은 비우고, 복도 쪽 벽(문 옆)에 번호키 도어락(빨간 점) + 출입 금지 판 */
function buildExamRoom(rm: Rm): void {
  const d = rm.r.doors[0];
  if (d) P.place(rm.ch.batch, doorLockSign(), d.pos.x - 0.75, rm.ctx.FY, rm.r.rect.z1 + T / 2, face(0, 1));
  lights(rm, 1, 1, CEIL_CLASS, 1);
}

// ───────────── 1층 방별 꾸밈(T3-46b, docs/ROOM_BRIEFS.md 1층 표) ─────────────
// 별동(회의실·행정실)은 문이 동·서 벽에 있다. 문 앞 1.5m·문 폭은 비우고, 가구마다 충돌 상자를 함께 둔다(은신·앉는 자리는 막지 않는다).

/** 1층 회의실(1f-meeting, 별동): 긴 나무 탁자(생수병 줄·명패 꽂이) + 사무 의자 8, 서쪽 벽 TV, 북쪽 벽 시계, 구석 화분 */
function buildMeeting1F(rm: Rm): void {
  const tx = rm.cx - 0.55, tLen = 4.4, tDep = 1.1;
  put(rm, confTable(tLen, tDep), tx, rm.cz, 0);
  solid(rm, tx, rm.cz, tDep, tLen, 0.8); blob(rm, tx, rm.cz, 2.6, 5.2);
  const ch: Xf[] = [];
  for (const k of [-1, 0, 1]) {
    ch.push({ x: tx - 0.95, y: rm.base, z: rm.cz + k * 1.35, ry: face(1, 0) });
    if (k) ch.push({ x: tx + 0.95, y: rm.base, z: rm.cz + k * 1.35, ry: face(-1, 0) });   // 문(동쪽, z 5.3) 맞은편 가운데 자리는 비운다
  }
  ch.push({ x: tx, y: rm.base, z: rm.cz - 2.7, ry: face(0, 1) }, { x: tx, y: rm.base, z: rm.cz + 2.7, ry: face(0, -1) });
  inst(rm, officeChair(), ch);
  for (const c of ch) solid(rm, c.x, c.z, 0.6, 0.6, 1.05);
  for (let k = 0; k < 7; k++) put(rm, P.bottle(), tx, rm.cz - 1.8 + k * 0.6, 0, 0.775);          // 줄지은 생수병(한 가지)
  for (const k of [-1, 0, 1]) for (const s of [-1, 1]) sq(rm, 0.06, 0.07, 0.16, tx + s * 0.38, 0.775, rm.cz + k * 1.35, 0xf6f4ee);   // 명패 꽂이(빈 판)
  put(rm, wallTV(1.5, false), rm.x0, rm.cz, Math.PI);
  // 대기 점: 지름 1.5cm, #FF3B30 × 0.8 (ledRed 는 ×3 이라 블룸에 흰 번짐이 된다 — 블룸 임계 아래 색으로 따로, T3-65 넘김 ④)
  glowPlane(rm, 0.015, 0.015, new THREE.Vector3(rm.x0 + 0.052, rm.base + 1.5 - 1.5 * 0.56 / 2 - 0.015, rm.cz - (0.75 - 0.06)), Math.PI / 2, 0xff3b30, 0.8);
  put(rm, P.clock(10, 10), rm.cx, rm.z0 + 0.02, -Math.PI / 2, 2.2);
  put(rm, bigPlant(21), rm.x1 - 0.4, rm.z0 + 0.45); solid(rm, rm.x1 - 0.4, rm.z0 + 0.45, 0.44, 0.44, 0.9);
  blk(rm, 0.4, 0.8, 1.6, rm.x0 + 0.3, 0, rm.z1 - 1.2, 0x8a6a4a, 0x6e5238); solid(rm, rm.x0 + 0.3, rm.z1 - 1.2, 0.45, 1.6, 0.8);   // 서쪽 낮은 장(다과·서류)
  lights(rm, 1, 2, CEIL_CLASS, 1);
}

/** 행정실(1f-admin, 별동): 문 앞 낮은 민원 카운터(유리 칸막이), 칸막이 책상 4, 금고·열쇠함·복합기, 서쪽 벽 CCTV 모니터 격자(회색 화면) */
function buildAdmin(rm: Rm): void {
  const cnL = rm.x1 - (rm.x0 + 1.6), cnX = rm.x0 + 1.6 + cnL / 2, cnZ = 2.2;
  blk(rm, cnL, 1.05, 0.5, cnX, 0, cnZ, 0xb4b9bf, 0x8f959c); blk(rm, cnL + 0.04, 0.05, 0.64, cnX, 1.05, cnZ, 0xe9e7e0);
  blk(rm, cnL, 0.62, 0.02, cnX, 1.1, cnZ - 0.2, 0x9fb4d8, undefined, 0, 'glass');                 // 유리 칸막이
  for (const x of [rm.x0 + 1.62, rm.x1 - 0.02]) sq(rm, 0.04, 0.66, 0.04, x, 1.1, cnZ - 0.2, 0x6b7078);
  sq(rm, cnL, 0.03, 0.04, cnX, 1.74, cnZ - 0.2, 0x6b7078);
  sq(rm, 0.34, 0.02, 0.24, cnX + 0.8, 1.1, cnZ + 0.05, 0xf3f1ea); sq(rm, 0.12, 0.05, 0.14, cnX - 0.7, 1.1, cnZ + 0.1, 0x2a2e35);   // 서류·번호표 단말
  solid(rm, cnX, cnZ, cnL, 0.6, 1.1);
  blk(rm, 0.45, 0.45, 1.6, rm.x1 - 0.35, 0, 0.0 + 4.2, 0x7a6a58, 0x5e5042);                     // 동쪽 벽 낮은 의자 줄(방문자 대기)
  const xs = [rm.x0 + 2.2, rm.x0 + 4.35], zs = [3.9, 6.9], dk: Xf[] = [];
  for (const x of xs) for (const z of zs) { dk.push({ x, y: rm.base, z, ry: 0 }); solid(rm, x + 0.2, z, 1.0, 1.4, 1.1); blob(rm, x + 0.3, z, 1.5, 1.6); }
  inst(rm, deskUnit(true, 0), dk.filter((_, k) => k % 2 === 0)); inst(rm, deskUnit(true, 1), dk.filter((_, k) => k % 2 === 1));
  put(rm, safeBox(), rm.x0 + 0.5, rm.z1 - 0.5, Math.PI); solid(rm, rm.x0 + 0.5, rm.z1 - 0.5, 0.6, 0.65, 0.8);
  put(rm, keyHooks(), rm.x0, 7.4, Math.PI);
  put(rm, copier(0.9), rm.x1 - 0.4, 7.5, 0); solid(rm, rm.x1 - 0.4, 7.5, 0.75, 0.95, 1.0);
  for (const x of [rm.x0 + 2.1, rm.x0 + 3.4]) { put(rm, fileCabinet(1.2), x, rm.z1 - 0.25, face(0, -1)); solid(rm, x, rm.z1 - 0.25, 1.2, 0.45, 1.8); }
  put(rm, P.clock(9, 35), rm.cx, rm.z1 - 0.02, Math.PI / 2, 2.2);
  // 서쪽 벽 CCTV 모니터 격자(3×2칸, T3-65 넘김 ⑤): 민원 카운터 뒤(z 3.7, 문 시점 가운데), 높이 1.5~2.1m, 검은 테 3cm, 청회색 #7F93A8 발광 ×0.9 에 칸마다 밝기 ±15%
  const ry = Math.PI / 2, cz0 = 3.7, CW = 0.5, CH = 0.28, FR = 0.03;
  sq(rm, 0.04, 2 * CH + 3 * FR, 3 * CW + 4 * FR, rm.x0 + 0.02, 1.5 - FR, cz0, 0x0d0f12);
  const kk = [0.88, 1.1, 0.95, 1.14, 0.86, 1.03];
  let n = 0;
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++, n++) {
    glowPlane(rm, CW, CH, new THREE.Vector3(rm.x0 + 0.0415, rm.base + 2.09 - CH / 2 - r * (CH + FR), cz0 + (c - 1) * (CW + FR)), ry, 0x7f93a8, 0.9 * kk[n]!);
  }
  lights(rm, 2, 3, CEIL_CLASS, 1);
}

/** 상담실(1f-counsel): 러그 위 2인 소파·1인 소파 둘·낮은 원탁(휴지 상자와 머그 둘), 상담 책상, 낮은 책장(그림책·보드게임), 감정 카드 포스터, 큰 화분 */
function buildCounsel(rm: Rm): void {
  const tx = rm.cx, tz = 5.2;
  sq(rm, 4.4, 0.014, 3.6, tx, 0, tz, 0xb87f6c); sq(rm, 4.0, 0.016, 3.2, tx, 0, tz, 0xd9b99c); sq(rm, 3.6, 0.018, 2.8, tx, 0, tz, 0xb87f6c, undefined);   // 러그(테두리 + 안쪽 색 띠)
  sq(rm, 3.3, 0.02, 2.5, tx, 0, tz, 0xe2c8aa);
  put(rm, roundTableSet(), tx, tz); solid(rm, tx, tz, 1.2, 1.2, 0.5);
  put(rm, sofa(1.9, 0x6f8a7a, 0x8aa496), tx - 2.0, tz, face(1, 0)); solid(rm, tx - 2.0, tz, 0.8, 1.9, 0.85);
  sq(rm, 0.14, 0.34, 0.34, tx - 2.3, 0.45, tz - 0.5, 0xe3b94a); sq(rm, 0.14, 0.3, 0.3, tx - 2.3, 0.45, tz + 0.55, 0xc4645a);   // 쿠션
  put(rm, armchair(0xc98f5f, 0xe3b585), tx + 1.9, tz + 0.35, face(-1, 0)); solid(rm, tx + 1.9, tz + 0.35, 0.8, 0.86, 0.8);
  put(rm, armchair(0x7a8fb0, 0x9cb0cc), tx + 0.1, tz + 2.0, face(0, -1)); solid(rm, tx + 0.1, tz + 2.0, 0.86, 0.8, 0.8);
  blob(rm, tx, tz, 5.0, 4.0);
  // 상담 책상(동쪽 벽) + 노트북 + 의자
  const dx = rm.x1 - 0.5, dz = 7.6;
  blk(rm, 0.7, 0.04, 1.4, dx, 0.72, dz, 0xd0b48c); blk(rm, 0.6, 0.7, 1.3, dx, 0.02, dz, 0xb08a60); solid(rm, dx, dz, 0.7, 1.4, 0.8);
  put(rm, laptop(), dx, dz, face(-1, 0), 0.03);
  put(rm, officeChair(), dx - 0.95, dz + 0.1, 0); solid(rm, dx - 0.95, dz + 0.1, 0.5, 0.5, 0.5);
  // 낮은 책장 + 감정 카드 포스터(서쪽 벽)
  put(rm, bookcase(2.2, 1.1, 0xe0d0b0, 0xb8a888, 3), rm.x0 + 0.2, tz + 0.3, Math.PI); solid(rm, rm.x0 + 0.2, tz + 0.3, 0.4, 2.2, 1.1);
  for (let k = 0; k < 3; k++) sq(rm, 0.24, 0.05, 0.3, rm.x0 + 0.2, 1.1 + k * 0.05, tz - 0.4 + k * 0.5, [0xd9776c, 0x7fb0d8, 0xe3b94a][k]!);   // 보드게임 상자
  put(rm, emotionPoster(), rm.x0, tz + 0.3, Math.PI, 0.5);
  put(rm, bigPlant(14), rm.x0 + 0.4, rm.z1 - 0.45); solid(rm, rm.x0 + 0.4, rm.z1 - 0.45, 0.44, 0.44, 0.9);
  put(rm, bigPlant(33), rm.x1 - 0.4, rm.z0 + 1.6 + 1.6); solid(rm, rm.x1 - 0.4, 4.8, 0.44, 0.44, 0.9);
  lights(rm, 2, 2, CEIL_CLASS, 1);
}

/** 인쇄실(1f-print, 북쪽): 북쪽 벽 복합기 둘 + 고속 인쇄기(초록 대기등), A4 상자 탑, 재단기, 인쇄물 더미 얹은 작업 탁자, 종이 선반 */
function buildPrint(rm: Rm): void {
  const N = rm.z0, fS = face(0, 1);
  for (const [x, w, st] of [[rm.cx - 1.9, 0.9, 0], [rm.cx - 0.7, 0.9, 0], [rm.cx + 1.55, 1.5, 0x3a78d8]] as const) {
    put(rm, copier(w, st), x, N + 0.42, fS); solid(rm, x, N + 0.42, w + 0.05, 0.75, 1.0);
  }
  for (const [x, z, n] of [[rm.x0 + 0.5, N + 0.5, 6], [rm.x1 - 0.5, N + 0.5, 5], [rm.x1 - 0.5, N + 1.1, 3]] as const) { put(rm, a4Tower(n), x, z, 0.03); solid(rm, x, z, 0.46, 0.34, n * 0.255); }
  put(rm, paperCutter(), rm.x1 - 0.5, rm.cz + 0.1, 0); solid(rm, rm.x1 - 0.5, rm.cz + 0.1, 0.65, 1.0, 0.95);
  const tz = rm.cz + 0.1;
  put(rm, confTable(2.4, 0.9, 0xcfc2aa), rm.cx - 0.3, tz, Math.PI / 2); solid(rm, rm.cx - 0.3, tz, 2.4, 0.9, 0.8); blob(rm, rm.cx - 0.3, tz, 3.0, 1.6);
  for (let k = 0; k < 3; k++) sq(rm, 0.3, 0.05 + k * 0.045, 0.21, rm.cx - 1.0 + k * 0.7, 0.775, tz + (k % 2 ? 0.1 : -0.1), k === 1 ? 0xf0e6c8 : 0xf3f2ee);   // 인쇄물 더미
  sq(rm, 0.14, 0.04, 0.05, rm.cx + 0.6, 0.775, tz - 0.2, 0x2a2e35); sq(rm, 0.1, 0.03, 0.04, rm.cx + 0.6, 0.815, tz - 0.2, 0xc4452f);          // 스테이플러
  // 서쪽 벽 종이 선반(복사지 줄)
  const sx = rm.x0 + 0.3;
  for (let t = 0; t < 4; t++) sq(rm, 0.4, 0.03, 2.2, sx, 0.25 + t * 0.5, rm.cz, 0x6b7078);
  for (const e of [-1, 1]) for (const f of [-0.18, 0.18]) sq(rm, 0.04, 2.05, 0.04, sx + f, 0, rm.cz + e * 1.1, 0x6b7078);
  for (let t = 0; t < 4; t++) for (let k = 0; k < 4; k++) sq(rm, 0.3, 0.16, 0.42, sx, 0.28 + t * 0.5, rm.cz - 0.8 + k * 0.5, k % 2 ? 0xf3f2ee : 0xe9e6dc);
  solid(rm, sx, rm.cz, 0.45, 2.3, 2.0);
  lights(rm, 2, 2, CEIL_CLASS, 1);
}

/** 화학준비실(1f-sci-prep, storage 대신): 맞은편 벽 유리문 시약장 둘(갈색 병 줄)·약품 냉장고(초록 점), 흄후드, 싱크대와 유리기구 선반, 교사 책상 둘 */
function buildSciPrep(rm: Rm): void {
  const fN = face(0, -1);
  for (const dx of [-0.9, 0.9]) { put(rm, reagentCabinet(1.3), rm.cx + dx, rm.z1 - 0.3, fN); solid(rm, rm.cx + dx, rm.z1 - 0.3, 1.3, 0.42, 1.9); }
  put(rm, miniFridge(), rm.x1 - 0.4, rm.z1 - 0.4, 0); solid(rm, rm.x1 - 0.4, rm.z1 - 0.4, 0.55, 0.55, 0.9);
  rm.b.add('exitGlow', at(box(0.012, 0.03, 0.05), rm.x1 - 0.4 - 0.266, rm.base + 0.86, rm.z1 - 0.4 + 0.12));                                  // 온도 표시 초록 점
  // 흄후드(서쪽 벽, 안쪽 모서리)
  const hz = rm.z1 - 1.6, hx = rm.x0 + 0.5;
  blk(rm, 0.7, 0.86, 1.4, hx, 0, hz, 0xc7ccd0, 0x9ca2a8); blk(rm, 0.76, 0.05, 1.46, hx, 0.86, hz, 0x3a3f47);
  blk(rm, 0.6, 1.35, 1.34, hx - 0.03, 0.9, hz, 0xdcdfe0, 0xb6bbbf); sq(rm, 0.02, 0.8, 1.2, hx + 0.34, 1.0, hz, 0xaec8d8, undefined, 'glass');
  sq(rm, 0.5, 0.06, 1.2, hx + 0.02, 0.91, hz, 0x6b7078);
  solid(rm, hx, hz, 0.75, 1.45, 2.2);
  // 싱크대 + 위 유리기구 선반(동쪽 벽)
  const sx = rm.x1 - 0.4, sz = 4.6;
  blk(rm, 0.6, 0.88, 2.4, sx, 0, sz, 0xc9ccd0, 0xa3a7ab); blk(rm, 0.64, 0.04, 2.44, sx, 0.88, sz, 0x4a5058);
  sq(rm, 0.4, 0.02, 0.5, sx, 0.9, sz - 0.5, 0x2a2e35);
  rm.b.add('metal', at(cyl(0.012, 0.012, 0.3, 6), sx + 0.2, rm.base + 1.08, sz - 0.5)); rm.b.add('metal', at(cyl(0.012, 0.012, 0.16, 6).rotateX(Math.PI / 2), sx + 0.12, rm.base + 1.24, sz - 0.5));
  solid(rm, sx, sz, 0.65, 2.45, 0.95);
  for (const y of [1.45, 1.85]) sq(rm, 0.26, 0.025, 2.4, rm.x1 - 0.15, y, sz, 0xb59468);
  for (let t = 0; t < 2; t++) for (let k = 0; k < 8; k++) {
    const z = sz - 1.05 + k * 0.3, y = 1.475 + t * 0.4 + 0.0;
    if ((k + t) % 3 === 1) { rm.b.add('glass', at(sphere(0.06, 8, 6), rm.x1 - 0.15, rm.base + y + 0.07, z)); rm.b.add('glass', at(cyl(0.015, 0.015, 0.09, 6), rm.x1 - 0.15, rm.base + y + 0.18, z)); }   // 둥근 플라스크
    else rm.b.add('glass', at(cyl(0.05, 0.05, 0.14, 8), rm.x1 - 0.15, rm.base + y + 0.08, z));                                                                                                   // 비커
  }
  // 교사 책상 둘(서쪽 벽, 의자는 동쪽)
  const dk: Xf[] = [{ x: rm.x0 + 0.85, y: rm.base, z: 4.3, ry: 0 }, { x: rm.x0 + 0.85, y: rm.base, z: 6.0, ry: 0 }];
  inst(rm, deskUnit(true, 0), dk.slice(0, 1)); inst(rm, deskUnit(true, 1), dk.slice(1));
  for (const d of dk) { solid(rm, d.x + 0.2, d.z, 1.0, 1.4, 1.1); blob(rm, d.x + 0.3, d.z, 1.5, 1.6); }
  lights(rm, 3, 2, CEIL_CLASS, 1);
}

/** 자료실(1f-data, storage 대신): 회색 철제 바인더 캐비닛이 북·서·동 벽을 두르고 연도별 바인더 등 색 띠가 줄지어 있다 */
function buildData(rm: Rm): void {
  for (let k = 0; k < 4; k++) { const x = rm.x0 + 0.85 + k * 1.7; put(rm, binderCabinet(1.5, k), x, rm.z0 + 0.25, face(0, 1)); solid(rm, x, rm.z0 + 0.25, 1.5, 0.42, 1.9); }
  for (const [x, ry] of [[rm.x0 + 0.25, Math.PI], [rm.x1 - 0.25, 0]] as const) for (let k = 0; k < 3; k++) {
    const z = rm.z0 + 1.45 + k * 1.55;
    put(rm, binderCabinet(1.5, k + 2 + (ry ? 1 : 0)), x, z, ry); solid(rm, x, z, 0.42, 1.5, 1.9);
  }
  sq(rm, 0.4, 0.34, 0.5, rm.cx + 0.5, 0, rm.cz - 0.4, 0xb08a60); sq(rm, 0.42, 0.04, 0.52, rm.cx + 0.5, 0.34, rm.cz - 0.4, 0xc9a27a); solid(rm, rm.cx + 0.5, rm.cz - 0.4, 0.5, 0.6, 0.4);   // 발판 상자
  lights(rm, 2, 2, CEIL_CLASS, 1);
}

// ── 이미 type 꾸밈이 있는 1층 방의 보완(ROOM_EXTRAS) ──
/** 1층 교무실: 정수기 + 북쪽 벽 위 켜진 근무 현황 모니터(절전 남색 화면) */
function extraOffice1F(rm: Rm): void {
  put(rm, waterPurifier(), rm.x1 - 0.25, rm.cz, 0); solid(rm, rm.x1 - 0.25, rm.cz, 0.4, 0.36, 1.0);
  sq(rm, 0.9, 0.5, 0.04, rm.cx, 2.0, rm.z0 + 0.03, 0x15171a);
  // T5-20: 화면은 몸체 앞면(z0 + 0.05)에서 1.5mm 앞, 글자 띠는 그 위 1mm(전에는 1.5cm 떠 있었다)
  glowPlane(rm, 0.8, 0.42, new THREE.Vector3(rm.cx, rm.base + 2.25, rm.z0 + 0.0515), 0, 0x2a4a80, 0.75);
  glowPlane(rm, 0.3, 0.04, new THREE.Vector3(rm.cx - 0.2, rm.base + 2.33, rm.z0 + 0.0525), 0, 0x6a8ac8, 0.7);
}
/** 도서관: 서가 북쪽(문 쪽) 끝마다 색 띠 분류 안내판 */
function extraLibrary(rm: Rm): void {
  const zE = rm.z0 + 2.4 - 0.028, tops = [0xd9776c, 0x3a78d8, 0x4ac26a, 0xe3b94a, 0x9a8ac8, 0x6ab0b8];
  let n = 0;
  for (let k = 1; k <= 3; k++) for (const dx of [-0.85, 0.85]) {
    const x = rm.x0 + (rm.w * k) / 4 + dx;
    sq(rm, 0.34, 0.46, 0.02, x, 1.28, zE, 0xf6efd8); sq(rm, 0.34, 0.1, 0.024, x, 1.64, zE - 0.002, tops[n++ % 6]!);
    for (let r = 0; r < 3; r++) sq(rm, 0.26, 0.03, 0.026, x, 1.35 + r * 0.1 - 0.12, zE - 0.004, 0x3a3f47);
  }
}
/** 방송실: 맞은편 벽 위 꺼진 ON AIR 등(어두운 붉은색) + 콘솔 버튼 점(차가운 초록·주황) */
function extraBroadcast(rm: Rm): void {
  const far = rm.sgn > 0 ? rm.z1 - 0.04 : rm.z0 + 0.04, ry = rm.sgn > 0 ? Math.PI : 0;
  const t = textTexture([{ text: 'ON AIR', x: 128, y: 40, size: 44, color: '#fff0ec' }], 256, 80, '#701414');
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.25), new THREE.MeshBasicMaterial({ map: t, color: 0x965050 }));
  const sx = rm.x0 + rm.w * 0.335;                                                                     // 창과 창 사이 벽
  sign.position.set(sx, rm.base + 2.2, far); sign.rotation.y = ry; rm.ch.innerGroup.add(sign);
  sq(rm, 0.86, 0.31, 0.03, sx, 2.04, far + (rm.sgn > 0 ? -0.025 : 0.025), 0x15171a);
  const cx = rm.cx - 0.3;
  for (let c = 0; c < 6; c++) rm.b.add(c % 3 === 2 ? 'ledRed' : 'exitGlow', at(box(0.02, 0.012, 0.02), cx + 0.12, rm.base + 0.9, rm.cz - 0.7 + c * 0.28));
}
/** 미술실: 창가(먼 벽) 석고 흉상 */
function extraArt(rm: Rm): void {
  const z = rm.sgn > 0 ? rm.z1 - 0.5 : rm.z0 + 0.5, x = rm.cx - 1.2;
  put(rm, plasterBust(), x, z, face(0, -rm.sgn)); solid(rm, x, z, 0.5, 0.5, 1.5);
}
/** 보건실: 두 번째 침대 옆 닫은 커튼, 키재기·체중계, 벽 손 소독기 */
function extraHealth(rm: Rm): void {
  const zc = rm.z0 + 2.35;
  sq(rm, 2.3, 1.7, 0.03, rm.x1 - 1.35, 0.15, zc, 0xcfe0ec, 0xaebfcc);                                  // 닫은 커튼
  for (let k = 0; k < 8; k++) sq(rm, 0.02, 1.7, 0.05, rm.x1 - 2.4 + k * 0.29, 0.15, zc, 0xb6cbdb);      // 주름
  sq(rm, 2.4, 0.03, 0.05, rm.x1 - 1.3, 1.88, zc, 0x9aa0a6);                                           // 레일
  const hx = rm.x0 + 0.3, hz = rm.cz - 1.9;
  sq(rm, 0.04, 1.9, 0.34, hx, 0, hz, 0xe8e6e0);                                                         // 키재기 판
  for (let k = 0; k < 10; k++) sq(rm, 0.045, 0.012, k % 5 ? 0.12 : 0.22, hx + 0.012, 0.5 + k * 0.15, hz, 0x3a3f47);
  sq(rm, 0.5, 0.06, 0.45, hx + 0.6, 0, hz, 0xe4e4e0, 0xc4c4c0); sq(rm, 0.12, 0.03, 0.14, hx + 0.6, 0.06, hz + 0.18, 0x24282e);   // 체중계
  sq(rm, 0.1, 0.22, 0.08, rm.x0 + 0.06, 1.15, rm.cz - 0.9, 0xf2f2ee); sq(rm, 0.05, 0.04, 0.05, rm.x0 + 0.13, 1.25, rm.cz - 0.9, 0x3a78d8);   // 손 소독기
  solid(rm, hx + 0.3, hz, 1.0, 0.5, 0.5);
}

// ───────────── 3~6층 방별 꾸밈(T3-46d, docs/ROOM_BRIEFS.md 3~6층 표 + 선생님 답 12/13) ─────────────
// 북쪽 줄 방(교권보호 상담실·학생회실·진학상담실·6층 카페)은 문이 z1 쪽 벽 가운데, 문 앞 1.5m·문 폭은 비운다. 가구마다 충돌 상자를 함께 둔다(의자·앉는 자리는 막지 않는다).
// 글자는 그리지 않는다: 배치표·책자·메뉴는 색 칸·줄 무늬 캔버스 판 한 장(드로콜 1, 삼각형 2).

const SRGB = THREE.SRGBColorSpace;
const cvMats = new Map<string, THREE.MeshStandardMaterial>();
/** 캔버스 한 장으로 그린 판 재질(방마다 새로 만들지 않고 이름으로 한 번만). glow = 밤에도 읽히게 스스로 밝히는 정도 */
function cvMat(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, glow = 0.2): THREE.MeshStandardMaterial {
  const old = cvMats.get(key); if (old) return old;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d') as CanvasRenderingContext2D, w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = SRGB; t.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: glow });
  cvMats.set(key, m);
  return m;
}
const lcg = (seed: number): (() => number) => { let s = seed; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; };
/** 벽에 붙이는 판. ry 0 = 남쪽을 본다(북쪽 벽), π = 북쪽, π/2 = 동쪽(서쪽 벽), -π/2 = 서쪽(동쪽 벽). y = 방 바닥 기준 가운데 높이 */
function wallPlane(rm: Rm, mat: THREE.Material, w: number, h: number, x: number, y: number, z: number, ry: number): void {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, rm.base + y, z); m.rotation.y = ry; rm.ch.innerGroup.add(m);
}
/** 대학 배치표: 색 칸 격자(위쪽 줄일수록 붉고 아래로 갈수록 노랑·초록·파랑, 빈 칸 몇 개), 글자 없음 */
function chartMat(): THREE.MeshStandardMaterial {
  return cvMat('chart', 512, 256, (g, w, h) => {
    const r = lcg(41), cols = 16, rows = 8, hd = 26, lw = 30, cw = (w - lw - 8) / cols, ch = (h - hd - 8) / rows;
    g.fillStyle = '#d9d4c4'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#3a4658'; g.fillRect(4, 4, w - 8, hd - 4);
    for (let c = 0; c < cols; c++) { g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(4 + lw + c * cw + cw * 0.2, 11, cw * 0.6, 8); }
    const tier = ['#d4806c', '#dd9a6a', '#e3c46a', '#b8cc78', '#8fc08f', '#7ab8b8', '#7fa6d0', '#9a98cc'];
    for (let j = 0; j < rows; j++) {
      g.fillStyle = '#4a5668'; g.fillRect(4, 4 + hd + j * ch, lw - 3, ch - 2);
      for (let i = 0; i < cols; i++) {
        const x = 4 + lw + i * cw, y = 4 + hd + j * ch;
        g.fillStyle = r() < 0.12 ? '#e9e5d8' : tier[j]!; g.fillRect(x + 1, y + 1, cw - 2, ch - 2);
        g.fillStyle = `rgba(255,255,255,${0.1 + r() * 0.2})`; g.fillRect(x + 1, y + 1, cw - 2, 5);
        g.fillStyle = 'rgba(40,44,52,0.55)'; g.fillRect(x + 4, y + ch * 0.45, (cw - 8) * (0.4 + r() * 0.5), 4);
      }
    }
  }, 0.16);
}
/** 대학 안내 책자 꽂이 벽: 투명 주머니 줄마다 알록달록 표지(글자 없음) */
function brochureMat(): THREE.MeshStandardMaterial {
  return cvMat('brochure', 512, 192, (g, w, h) => {
    const r = lcg(7), cols = 12, rows = 3, pw = (w - 12) / cols, ph = (h - 12) / rows;
    const pal = ['#d9534a', '#3a78d8', '#f2c94c', '#3fae5a', '#8a58c8', '#f08a2c', '#4ac2c8', '#e86a9a', '#f4f1e8', '#2f5a9a'];
    g.fillStyle = '#2d3138'; g.fillRect(0, 0, w, h);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = 6 + i * pw, y = 6 + j * ph;
      g.fillStyle = '#3d424a'; g.fillRect(x + 1, y + 1, pw - 2, ph - 2);
      const n = r() < 0.25 ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const c = pal[Math.floor(r() * pal.length)]!, bw = (pw - 10) / n - 2, bx0 = x + 4 + k * (bw + 3);
        g.fillStyle = c; g.fillRect(bx0, y + 5, bw, ph - 10);
        g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillRect(bx0 + 3, y + ph * 0.22, bw - 6, ph * 0.14);
        g.fillStyle = 'rgba(30,34,40,0.55)'; g.fillRect(bx0 + 3, y + ph * 0.6, (bw - 6) * (0.4 + r() * 0.5), 4);
      }
      g.fillStyle = 'rgba(190,210,230,0.14)'; g.fillRect(x + 1, y + ph * 0.55, pw - 2, ph * 0.42);   // 투명 주머니 앞판
    }
  }, 0.2);
}
/** 입시 달력: 붉은 머리띠 + 7×5 칸 + 동그라미 친 날 */
function calendarMat(): THREE.MeshStandardMaterial {
  return cvMat('calendar', 160, 200, (g, w, h) => {
    g.fillStyle = '#f2efe6'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c4452f'; g.fillRect(0, 0, w, 36);
    g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillRect(w * 0.3, 14, w * 0.4, 8);
    const cw = (w - 12) / 7, ch = (h - 52) / 5;
    for (let j = 0; j < 5; j++) for (let i = 0; i < 7; i++) {
      const x = 6 + i * cw, y = 44 + j * ch;
      g.strokeStyle = 'rgba(60,64,72,0.35)'; g.strokeRect(x, y, cw, ch);
      g.fillStyle = i === 0 ? 'rgba(196,69,47,0.7)' : 'rgba(50,54,62,0.6)'; g.fillRect(x + 3, y + 3, cw * 0.4, 4);
    }
    g.lineWidth = 3;
    for (const [i, j, c] of [[3, 1, '#c4452f'], [5, 2, '#3a78d8'], [2, 3, '#c4452f'], [6, 4, '#3a78d8']] as const) {
      g.strokeStyle = c; g.beginPath(); g.ellipse(6 + (i + 0.5) * cw, 44 + (j + 0.5) * ch, cw * 0.42, ch * 0.38, 0, 0, Math.PI * 2); g.stroke();
    }
  }, 0.12);
}
/** 카페 메뉴판: 짙은 초록 판에 흰 줄(메뉴)·작은 색 점(가격·그림) — 글자 없음, 밤에도 읽히게 환하다 */
function menuMat(): THREE.MeshStandardMaterial {
  return cvMat('menu', 320, 96, (g, w, h) => {
    const r = lcg(23);
    g.fillStyle = '#1d2c27'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#c9a27a'; g.lineWidth = 5; g.strokeRect(3, 3, w - 6, h - 6);
    for (let c = 0; c < 2; c++) for (let k = 0; k < 4; k++) {
      const x = 16 + c * 150, y = 16 + k * 18;
      g.fillStyle = 'rgba(244,241,232,0.88)'; g.fillRect(x, y, 56 + r() * 40, 6);
      g.fillStyle = ['#e0b060', '#c8785a', '#8fc08f', '#9ab8e0'][(k + c) % 4]!; g.fillRect(x + 118, y, 14, 6);
    }
  }, 0.55);
}

/** 3층 이름 없는 방 둘(3f-blank1·2): 선생님 답 — 늘 닫혀 있던 방. 안은 꾸미지 않고(벽·바닥·천장만) 문 옆에 번호키 도어락 + 출입 금지 판만 */
function buildLockedBlank(rm: Rm): void {
  for (const d of rm.r.doors) P.place(rm.ch.batch, doorLockSign(), d.pos.x - 0.75, rm.ctx.FY, rm.r.rect.z0 - T / 2, face(0, -1));
  lights(rm, 1, 1, CEIL_CLASS, 1);
}

/** 교권보호 상담실(3f-rights, 북쪽): 상담 탁자 한가운데 휴지 상자와 머그 둘(한 가지), 회색 천 의자 4, 큰 화분, 벽시계, 북쪽 벽 블라인드 내린 창(틈으로 찬 빛 한 줄) */
function buildRights(rm: Rm): void {
  const N = rm.z0, tz = rm.cz + 0.1;
  put(rm, confTable(2.2, 1.0, 0xc9a27a), rm.cx, tz, Math.PI / 2); solid(rm, rm.cx, tz, 2.2, 1.0, 0.8); blob(rm, rm.cx, tz, 3.2, 2.2);
  put(rm, tissueAndCups(), rm.cx, tz, Math.PI / 2, 0.775);
  const seats: Xf[] = [-0.6, 0.6].flatMap((dx) => [{ x: rm.cx + dx, y: rm.base, z: tz - 0.88, ry: face(0, 1) }, { x: rm.cx + dx, y: rm.base, z: tz + 0.88, ry: face(0, -1) }]);
  inst(rm, officeChair(), seats);
  for (const c of seats) solid(rm, c.x, c.z, 0.55, 0.55, 1.05);
  sq(rm, 0.3, 0.012, 0.21, rm.cx - 0.7, 0.775, tz + 0.18, 0xf3f2ee); sq(rm, 0.3, 0.012, 0.21, rm.cx + 0.75, 0.775, tz - 0.2, 0xe9e6dc);   // 메모지 한 장씩
  put(rm, bigPlant(19), rm.x1 - 0.45, N + 0.45); solid(rm, rm.x1 - 0.45, N + 0.45, 0.44, 0.44, 0.9);
  put(rm, P.clock(10, 10), rm.x0 + 0.01, tz, 0, 2.2);
  // 북쪽 벽 창: 블라인드를 반쯤 내려 둔다(창밖 어둠 + 살 사이 찬 빛 두 줄)
  const wx = rm.cx + 1.4, wz = N + 0.045;
  rm.b.add('props', at(paint(box(1.5, 1.1, 0.02), 0x10141c), wx, rm.base + 1.5, wz));
  P.place(rm.b, P.windowFrame(1.56, 1.16, 2, [0.5], 0.07), wx, rm.base + 0.92, N + 0.06, 0);
  P.place(rm.b, P.blinds(1.5, 0.74, 0.5), wx, rm.base + 2.04, N + 0.14, Math.PI);
  for (const y of [1.46, 1.3]) rm.b.add('moonGlow', at(box(1.42, 0.01, 0.004), wx, rm.base + y, N + 0.1));
  lights(rm, 2, 1, CEIL_CLASS, 1);
}

/** 학생회실(4f-council, 북쪽, 1순위): 피아노 단서 방. 북쪽 벽 가운데 게시판에 학생회 메모(단서) + 호박빛 단서 점광, 행사 계획 화이트보드, 회의 탁자 + 연두 학생 의자 6 + 노트북, 말아 둔 현수막·풍선·행사 물품 상자, 조끼 걸이 */
function buildCouncil(rm: Rm): void {
  const N = rm.z0, tz = rm.cz - 0.25;
  put(rm, confTable(2.6, 1.1, 0xb9966a), rm.cx, tz, Math.PI / 2); solid(rm, rm.cx, tz, 2.6, 1.1, 0.8); blob(rm, rm.cx, tz, 3.6, 2.4);
  const ch: Xf[] = [];
  for (const dx of [-0.9, 0, 0.9]) ch.push({ x: rm.cx + dx, y: rm.base, z: tz - 0.95, ry: face(0, 1) });
  for (const dx of [-0.8, 0.8]) ch.push({ x: rm.cx + dx, y: rm.base, z: tz + 0.95, ry: face(0, -1) });
  ch.push({ x: rm.cx - 1.62, y: rm.base, z: tz, ry: face(1, 0) });
  inst(rm, P.chair(), ch);
  put(rm, laptop(), rm.cx + 0.2, tz - 0.3, face(0, 1), 0.055);
  sq(rm, 0.3, 0.02, 0.21, rm.cx - 0.8, 0.775, tz + 0.2, 0xf3f2ee); sq(rm, 0.3, 0.014, 0.21, rm.cx - 0.55, 0.775, tz - 0.15, 0xf2d86a); sq(rm, 0.3, 0.016, 0.21, rm.cx + 0.9, 0.775, tz + 0.15, 0xf0b8c8);
  // 북쪽 벽: 행사 계획 화이트보드(칸·화살표) + 단서 게시판 + 단서 메모
  const bx0 = rm.cx + 0.55;
  put(rm, whiteboard(1.9, 0.9, 'plan', 0x3a9a6a), rm.cx - 1.75, N, face(0, 1));
  put(rm, P.bulletin(1.5, 0.85, 7), bx0, N, -Math.PI / 2, 1.6);
  put(rm, musicNote(), bx0 + 0.12, N + 0.05, face(0, 1), 1.62);   // T5-63: 까만 줄 메모 → 오선·음표·건반 띠(피아노 앞판과 같은 그림)
  rm.ctx.puzzleSpots.set(`p-4f-piano|${rm.r.id}|clue`, { x: bx0 + 0.1, z: N + 0.85, r: 2.6, h: 1.45 });   // T5-62: 학생회 메모(벽 1.62m) 앞 손 버튼·꼬리표 자리
  rm.ctx.lampSpots.push({ roomId: rm.r.id, pos: new THREE.Vector3(bx0 + 0.1, rm.base + 1.7, N + 0.95), always: true, warm: true, k: 0.5, range: 2.6, puzzle: 'p-4f-piano' });   // 단서 빛(#FFC878 0.4 / 1.7m 계열)
  // 동쪽: 말아 둔 현수막 + 풍선 자루 + 물품 상자 / 서쪽: 조끼 걸이 + 낮은 장
  put(rm, rolledBanners(), rm.x1 - 0.4, N + 0.4); solid(rm, rm.x1 - 0.4, N + 0.45, 0.6, 0.5, 1.6);
  put(rm, boxStack(4, 0xe86a9a), rm.x1 - 0.45, N + 1.25); solid(rm, rm.x1 - 0.45, N + 1.25, 0.6, 0.5, 1.1);
  put(rm, balloonBag(), rm.x1 - 0.5, N + 2.0, 0.4); solid(rm, rm.x1 - 0.5, N + 2.0, 0.55, 0.5, 0.5);
  put(rm, coatStand(0x3a78d8), rm.x0 + 0.4, N + 0.5); solid(rm, rm.x0 + 0.4, N + 0.5, 0.4, 0.4, 1.0);
  put(rm, coatStand(0xe3b94a), rm.x0 + 0.4, N + 1.15); solid(rm, rm.x0 + 0.4, N + 1.15, 0.4, 0.4, 1.0);
  blk(rm, 0.4, 0.8, 1.5, rm.x0 + 0.3, 0, N + 2.9, 0xb08a60, 0x8c6c4a); solid(rm, rm.x0 + 0.3, N + 2.9, 0.45, 1.5, 0.8);
  sq(rm, 0.3, 0.1, 0.4, rm.x0 + 0.3, 0.8, N + 2.6, 0xd9776c); sq(rm, 0.3, 0.1, 0.4, rm.x0 + 0.3, 0.9, N + 2.6, 0x3a78d8); sq(rm, 0.3, 0.1, 0.4, rm.x0 + 0.3, 0.8, N + 3.2, 0xf2d24a);   // 행사 물품 상자들
  lights(rm, 2, 1, CEIL_CLASS, 1);
}

/** 3학년부 교무실(4f-g3-office)만 더하는 것: 동쪽 벽 전체 대학 배치표(색 칸, 한 가지), 원서 상자 더미, 학년부장 책상 위 모의고사 성적표 더미 */
function upperGradeExtras(rm: Rm, accent: number, headX: number, hz: number): void {
  sq(rm, 0.04, 1.9, 3.7, rm.x1 - 0.02, 0.5, rm.cz, 0x3a3f47);
  wallPlane(rm, chartMat(), 3.6, 1.8, rm.x1 - 0.05, 1.45, rm.cz, -Math.PI / 2);
  put(rm, boxStack(5, accent), rm.x1 - 0.5, rm.z1 - 0.6); solid(rm, rm.x1 - 0.5, rm.z1 - 0.6, 0.6, 0.5, 1.4);
  put(rm, boxStack(3, 0xe3b94a), rm.x1 - 0.5, rm.z1 - 1.25); solid(rm, rm.x1 - 0.5, rm.z1 - 1.25, 0.6, 0.5, 0.8);
  for (let k = 0; k < 3; k++) sq(rm, 0.21, 0.05 + k * 0.03, 0.3, headX + 0.05 + k * 0.01, 0.76 + 0.0, hz + 0.45 - k * 0.3, k === 1 ? 0xf0e6c8 : 0xf3f2ee);   // 모의고사 성적표 더미
}

/** 진학상담실(5f-career, 북쪽): 북쪽 벽 전체 대학 안내 책자 꽂이 벽(색 표지 줄, 한 가지), 상담 책상 + 마주 앉는 의자 2 + 모니터, 대학 배치표 포스터, 입시 달력, 1인 소파 */
function buildCareer(rm: Rm): void {
  const N = rm.z0, tz = rm.cz - 0.2;
  sq(rm, 4.6, 1.56, 0.03, rm.cx, 0.67, N + 0.02, 0x3a3f47);
  wallPlane(rm, brochureMat(), 4.5, 1.46, rm.cx, 1.45, N + 0.04, 0);
  put(rm, confTable(1.7, 0.8, 0xb08a60), rm.cx, tz, Math.PI / 2); solid(rm, rm.cx, tz, 1.7, 0.8, 0.8); blob(rm, rm.cx, tz, 2.8, 1.8);
  put(rm, officeChair(), rm.cx - 0.3, tz - 0.78, face(0, 1)); inst(rm, simpleChair(0x6a7a8a), [{ x: rm.cx - 0.45, y: rm.base, z: tz + 0.85, ry: face(0, -1) }, { x: rm.cx + 0.45, y: rm.base, z: tz + 0.85, ry: face(0, -1) }]);
  // 책상 위: 모니터(절전 남색 화면, 방문자 쪽을 본다) + 상담 서류
  sq(rm, 0.18, 0.012, 0.22, rm.cx + 0.45, 0.775, tz - 0.05, 0x22252a); sq(rm, 0.04, 0.2, 0.05, rm.cx + 0.45, 0.78, tz - 0.05, 0x22252a);
  sq(rm, 0.46, 0.28, 0.025, rm.cx + 0.45, 0.95, tz - 0.05, 0x15181c);
  glowPlane(rm, 0.42, 0.24, new THREE.Vector3(rm.cx + 0.45, rm.base + 1.09, tz - 0.05 + 0.014), 0, 0x2a4a80, 0.75);
  sq(rm, 0.3, 0.02, 0.21, rm.cx - 0.5, 0.775, tz + 0.1, 0xf3f2ee); sq(rm, 0.3, 0.016, 0.21, rm.cx - 0.45, 0.8, tz + 0.12, 0xf0e6c8);
  // 서쪽 벽 배치표 포스터, 동쪽 벽 입시 달력 + 1인 소파 + 화분
  sq(rm, 0.03, 1.12, 1.62, rm.x0 + 0.02, 0.95, rm.cz - 0.4, 0x3a3f47);
  wallPlane(rm, chartMat(), 1.55, 1.05, rm.x0 + 0.04, 1.5, rm.cz - 0.4, Math.PI / 2);
  wallPlane(rm, calendarMat(), 0.6, 0.76, rm.x1 - 0.03, 1.5, rm.cz - 0.5, -Math.PI / 2);
  put(rm, armchair(0x5a6a7a, 0x7a8a9a), rm.x1 - 0.55, rm.cz + 0.7, face(-1, 0)); solid(rm, rm.x1 - 0.55, rm.cz + 0.7, 0.8, 0.86, 0.8);
  put(rm, bigPlant(27), rm.x0 + 0.45, N + 0.45); solid(rm, rm.x0 + 0.45, N + 0.45, 0.44, 0.44, 0.9);
  lights(rm, 2, 1, CEIL_CLASS, 1);
}

/** 6층 스터디 카페 서쪽 끝 카운터(T5-38: 옛 6f-cafe 칸을 6층 방 하나로 합쳤다. 퍼즐 p-6f-cafe '커피 머신 옆 금고'가 이 자리로 옮겨 왔다):
 *  서쪽 벽을 따라 낮은 카운터 + 커피 머신 + 컵 탑, 그 바로 옆 틈에 작은 금고 + 단서 점광(밤에도 읽히는 빛 = 메뉴판·카운터 밑 띠), 벽 포스트잇 게시판.
 *  가운데 통로(carrel 줄을 비운 띠)의 서쪽 막다름이라 문에서 들어서면 정면에 보인다 */
function studyCafeCorner(rm: Rm): void {
  const cz = rm.cz, xc = rm.x0 + 0.36, fE = face(1, 0), safeZ = cz + 0.05, gap0 = safeZ - 0.37, gap1 = safeZ + 0.37;
  const seg = (za: number, zb: number): void => {
    const L = zb - za, zm = (za + zb) / 2;
    blk(rm, 0.7, 0.92, L, xc, 0, zm, 0xb8946a, 0x8c6c4a); blk(rm, 0.78, 0.04, L + 0.04, xc, 0.92, zm, 0xe9e7e0);
    rm.b.add('wcGlow', at(box(0.012, 0.022, L - 0.2), xc + 0.356, rm.base + 0.13, zm));   // 카운터 밑 빛 띠
    solid(rm, xc, zm, 0.75, L, 0.96);
  };
  seg(cz - 1.35, gap0); seg(gap1, cz + 1.35);
  put(rm, coffeeMachine(), xc, gap0 - 0.45, fE, 0.96);                                    // 커피 머신: 금고 바로 옆
  put(rm, cupTower(), xc, gap0 - 1.0, fE, 0.96);
  put(rm, mugTray(), xc, gap1 + 0.6, fE, 0.96);
  rm.ctx.puzzleSpots.set(`p-6f-cafe|${rm.r.id}`, { x: rm.x0 + 1.2, z: safeZ, r: 2.2 });
  put(rm, safeBox(), rm.x0 + 0.34, safeZ, fE); solid(rm, rm.x0 + 0.34, safeZ, 0.6, 0.66, 0.8);   // 작은 금고(퍼즐)
  put(rm, dialNote(0.3, 0.22), rm.x0 + 0.04, safeZ + 0.02, fE, 1.28);                      // 금고 위 낙서(단서) — T5-63: 다이얼 그림(금고와 같은 모양)
  clueLamp(rm, 'p-6f-cafe', rm.x0 + 0.85, 1.5, safeZ, 0.55, 2.6, { x: rm.x0 + 0.34, y: 0.86, z: safeZ, ry: 0.3 });   // 단서 빛 + 손전등(T5-46)
  wallPlane(rm, menuMat(), 1.9, 0.6, rm.x0 + 0.03, 2.1, cz - 0.6, Math.PI / 2);          // 발광 메뉴판
  for (const z of [cz - 0.6]) {                                                              // 선반 + 병·컵 + 선반 뒤 빛 띠
    sq(rm, 0.22, 0.03, 2.4, rm.x0 + 0.13, 1.5, z, 0xa88255);
    rm.b.add('wcGlow', at(box(0.012, 0.02, 2.3), rm.x0 + 0.26, rm.base + 1.49, z));
    [0xe8e4d8, 0x8aa4c8, 0xc87a6a, 0xf1ede2, 0xa8c08a, 0xd9b14a].forEach((c, k) => rm.b.add('props', at(paint(cyl(0.05, 0.05, 0.16 + (k % 3) * 0.04, 8), c), rm.x0 + 0.13, rm.base + 1.595 + (k % 3) * 0.02, z - 0.9 + k * 0.36)));
  }
}

/** 2층 교무자료실(T3-65 넘김 ⑦): 서쪽 바인더 캐비닛 3 + 문 맞은편 벽 가운데 나무 깔판 위 끈으로 묶은 지난 시험지 더미(한 가지) + 동쪽 상장 용지 상자 */
function buildTeachData(rm: Rm): void {
  for (let k = 0; k < 3; k++) { const z = rm.z0 + 1.2 + k * 1.6; put(rm, binderCabinet(1.5, k + 1), rm.x0 + 0.25, z, Math.PI); solid(rm, rm.x0 + 0.25, z, 0.42, 1.5, 1.9); }
  const door = rm.r.doors[0], px = door ? door.pos.x : rm.cx, pz = rm.z0 + 0.85;
  blk(rm, 1.7, 0.12, 0.95, px, 0, pz, 0xb08a60, 0x8c6c4a);                                   // 나무 깔판
  put(rm, paperBundle(5), px - 0.55, pz, 0.04, 0.12); put(rm, paperBundle(4), px, pz + 0.03, -0.05, 0.12); put(rm, paperBundle(5), px + 0.55, pz, 0.08, 0.12);
  solid(rm, px, pz, 1.8, 1.0, 1.25);
  put(rm, paperBundle(2), rm.x1 - 0.5, rm.z0 + 3.6, 0.3);                                     // 따로 둔 작은 묶음
  solid(rm, rm.x1 - 0.5, rm.z0 + 3.6, 0.6, 0.55, 0.5);
  for (const [k, z] of [[3, rm.z0 + 0.7], [4, rm.z0 + 1.4], [2, rm.z0 + 2.1]] as const) { put(rm, boxStack(k, 0xd9b14a), rm.x1 - 0.5, z); solid(rm, rm.x1 - 0.5, z, 0.6, 0.55, 0.3 + k * 0.265); }
  lights(rm, 2, 2, CEIL_CLASS, 1);
}
const ROOM_BUILDERS: Record<string, (rm: Rm) => void> = {
  '2f-teach-data': buildTeachData,
  '3f-blank1': buildLockedBlank, '3f-blank2': buildLockedBlank, '3f-rights': buildRights, '4f-council': buildCouncil, '5f-career': buildCareer,
  '2f-chair': buildChairman, '2f-info': buildInfoRoom, '2f-lounge-m': buildLoungeRoom, '2f-lounge-f': buildLoungeRoom, '2f-meeting': buildMeetingRoom, '2f-exam': buildExamRoom,
  '1f-meeting': buildMeeting1F, '1f-admin': buildAdmin, '1f-counsel': buildCounsel, '1f-print': buildPrint, '1f-sci-prep': buildSciPrep, '1f-data': buildData,
  ...B1_BUILDERS,   // 지하층(T3-46c): roomsB1.ts
};
/** type 별 꾸밈(교무실·도서관 등) 뒤에 id 로 덧붙이는 보완 */
const ROOM_EXTRAS: Record<string, (rm: Rm) => void> = {
  '1f-office': extraOffice1F, '1f-library': extraLibrary, '1f-broadcast': extraBroadcast, '1f-art': extraArt, '1f-health': extraHealth,
};
/** type 꾸밈 함수 안에서 직접 고친 방(보완이 함수 안에 있는 방) */
const TOUCHED_IN_TYPE = ['1f-bio', '1f-chem', 'b1-earth', 'b1-physics', '4f-music'];
/** office 줄에서 buildOffice 가 id 로 나누는 방 */
const OFFICE_DECOR = ['2f-g1-office', '2f-g2-office', '4f-g3-office'];
/** 방 id 별 전용 꾸밈이 있는 방 전부(roomDecor.ts 의 'done' 과 같아야 한다 — 단위 테스트) */
export const DONE_ROOM_IDS: readonly string[] = [...Object.keys(ROOM_BUILDERS), ...OFFICE_DECOR, ...Object.keys(ROOM_EXTRAS), ...TOUCHED_IN_TYPE];
/** type 'room'/'locked' 방 중 id 전용 꾸밈이 있으면 꾸미고 true, 없으면 false(옛 일반 방 꾸밈으로) */
export function buildDecoratedRoom(ctx: FloorCtx, ch: Chunk, r: RoomLayout): boolean {
  const f = ROOM_BUILDERS[r.id];
  if (!f) return false;
  f(makeRm(ctx, ch, r));
  return true;
}

/** 특별실이면 꾸미고 true. 그 밖(교실·화장실·일반 방·엘리베이터·잠긴 방)은 false */
export function buildSpecialRoom(ctx: FloorCtx, ch: Chunk, r: RoomLayout): boolean {
  const rm = makeRm(ctx, ch, r);
  const ok = buildTypeRoom(rm, r);
  if (ok) ROOM_EXTRAS[r.id]?.(rm);
  return ok;
}
function buildTypeRoom(rm: Rm, r: RoomLayout): boolean {
  switch (r.type) {
    case 'office': buildOffice(rm); return true;
    case 'lab': buildLab(rm); return true;
    case 'music': buildMusic(rm); return true;
    case 'library': buildLibrary(rm); return true;
    case 'computer': buildComputer(rm); return true;
    case 'broadcast': buildBroadcast(rm); return true;
    case 'store': buildStore(rm); return true;
    case 'av': buildAv(rm); return true;
    case 'study': buildStudy(rm); return true;
    case 'edutech': buildEdutech(rm); return true;
    case 'art': buildArt(rm); return true;
    case 'health': buildHealth(rm); return true;
    case 'lounge': buildLounge(rm); return true;
    case 'storage': buildStorage(rm); return true;
    case 'exit': buildExit(rm); return true;
    default: return false;
  }
}
void PAL;
