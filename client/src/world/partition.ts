// 사무실 유리 칸막이(T3-42, 모양 T3-43): 교무실과 교감실 사이처럼 같은 사무실을 유리로 나눈 벽. RoomLayout.partition 이 있는 방(주인)의 동쪽 벽.
// 실제 교무실(SPACES office '실제 모습'): 바닥부터 천장까지 전면 유리, 짙은 청동색 금속 프레임, 폭 1.2~1.5m 칸.
// 아래 허리 높이(SILL)까지 젖빛 유리(milkGlass) + 가로 프레임 + 위 투명 유리. 나무 허리판 없음.
// 복도 쪽 한 칸은 위까지 막힌 기둥(탕비 선반·게시판이 붙는 자리), 방-방 문 하나는 같은 프레임의 유리문(미닫이, 길이 방향 z).
// 모양은 art 의 박스 조합이고 색은 PAL 만 쓴다.
import * as THREE from 'three';
import { PAL } from '../art/palette';
import { box, rbox, paint, at, holedWall } from '../art/geo';
import * as P from '../art/props';
import type { RoomLayout } from '@sehwa/shared/types';
import type { Chunk, FloorCtx } from './ctx';
import { CEIL_CLASS, DOOR_H, T } from './dims';

const DOOR_W = 1.0;        // 문 구멍 폭(WORLD.DOOR_W 와 같다)
const PIER_GAP = 0.05;     // 문 구멍과 기둥 사이
export const PIER_LEN = 1.6;
const SILL = 1.1;          // 젖빛 유리 윗단 = 가로 프레임 가운데(허리 높이)
const RAIL = 0.06;         // 바닥·천장 레일 높이

export interface PartitionGeom {
  x: number; zA: number; zB: number;
  door: [number, number];     // 문 구멍 z 구간
  pier: [number, number];     // 위까지 막힌 기둥 z 구간(문 구멍 남쪽)
}

/** 칸막이 치수. 월드(칸막이·교무실 가구·교감실 가구)가 같은 값을 쓴다 */
export function partitionGeom(r: RoomLayout): PartitionGeom | null {
  const p = r.partition;
  if (!p) return null;
  const d0 = p.doorZ - DOOR_W / 2, d1 = p.doorZ + DOOR_W / 2;
  return { x: p.x, zA: r.rect.z0 + T / 2, zB: r.rect.z1 - (T + 0.1) / 2, door: [d0, d1], pier: [d1 + PIER_GAP, d1 + PIER_GAP + PIER_LEN] };
}

/** 유리 칸막이 문 0.98×2.05: 청동색 틀 + 통유리 + 허리 가로대(벽의 젖빛 유리 윗단과 같은 높이) + 손잡이 막대. 길이 방향 = x(월드에서 ry π/2 로 눕힌다) */
export function glassDoorParts(): P.Part[] {
  const w = 0.98, h = 2.05, t = 0.035, f = PAL.bronze;
  const pp = (g: THREE.BufferGeometry, c: number): P.Part => ({ key: 'props', g: paint(g, c) });
  return [
    pp(at(box(w, 0.07, t), 0, h - 0.035, 0), f),
    pp(at(box(w, 0.12, t), 0, 0.06, 0), f),
    pp(at(box(w - 0.1, 0.04, t * 0.8), 0, SILL, 0), f),
    pp(at(box(0.05, h, t), -w / 2 + 0.025, h / 2, 0), f),
    pp(at(box(0.05, h, t), w / 2 - 0.025, h / 2, 0), f),
    pp(at(rbox(0.024, 0.6, 0.06, 0.008), -w / 2 + 0.1, 1.05, 0), 0x2c241d),
    { key: 'glass', g: at(box(w - 0.1, h - 0.19, 0.008), 0, 0.12 + (h - 0.19) / 2, 0) },
  ];
}

/** 짙은 회색 틀 젖빛 유리문 한 짝(12/21 사진 s05, 6층 스터디 카페 입구): 젖빛 유리 통판 + 긴 세로 막대 손잡이 */
export function frostDoorParts(): P.Part[] {
  const w = 0.98, h = 2.05, t = 0.035, f = 0x3a3f47;
  const pp = (g: THREE.BufferGeometry, c: number): P.Part => ({ key: 'props', g: paint(g, c) });
  return [
    pp(at(box(w, 0.06, t), 0, h - 0.03, 0), f),
    pp(at(box(w, 0.1, t), 0, 0.05, 0), f),
    pp(at(box(0.05, h, t), -w / 2 + 0.025, h / 2, 0), f),
    pp(at(box(0.05, h, t), w / 2 - 0.025, h / 2, 0), f),
    pp(at(rbox(0.024, 0.9, 0.06, 0.008), -w / 2 + 0.11, 1.05, 0), 0x2a2d32),
    pp(at(box(0.21, 0.3, t + 0.004), 0.12, 1.5, 0), 0xf4f2ec),   // 이용 안내 종이(자습 신청한 학생만 이용)
    { key: 'frost', g: at(box(w - 0.1, h - 0.16, 0.008), 0, 0.1 + (h - 0.16) / 2, 0) },
  ];
}

/** 칸막이 벽·유리·프레임·문짝 자리. 층의 일반 세로벽 그리기에서는 이 벽을 빼 둔다(floor.ts) */
export function buildPartition(ctx: FloorCtx, ch: Chunk, r: RoomLayout): void {
  const g = partitionGeom(r);
  if (!g) return;
  const { FY } = ctx;
  const H = CEIL_CLASS;
  const rel = (z: number) => z - g.zA;
  const [d0, d1] = g.door, dm = (d0 + d1) / 2;
  // 유리 칸(바닥~천장): 복도 쪽 끝~문 구멍, 기둥~남쪽 끝. 너무 좁은 칸은 벽(문설주)으로 둔다
  const spans = ([[g.zA, d0], [g.pier[1], g.zB]] as [number, number][]).filter(([a, b]) => b - a > 0.45);
  const holes: [number, number, number, number][] = spans.map(([a, b]) => [rel(a), rel(b), -0.01, H + 0.1]);
  holes.push([rel(d0), rel(d1), -0.01, H + 0.1]);   // 문 구멍 + 위 채광 유리
  for (const q of holedWall('z', g.zA, g.zB, g.x, 0, H + 0.06, T, holes)) ch.batch.add('wall', q.translate(0, FY, 0));
  const FT = 0.08;   // 프레임 깊이(벽 두께 안)
  const frame = (w: number, h: number, d: number, y: number, z: number) => ch.batch.add('props', at(paint(box(FT * w, h, d), PAL.bronze), g.x, FY + y, z));
  const pane = (key: string, a: number, b: number, y0: number, y1: number) => ch.batch.add(key, at(box(0.012, y1 - y0, b - a), g.x, FY + (y0 + y1) / 2, (a + b) / 2));
  // 유리 칸마다: 바닥·천장 레일, 허리 가로 프레임, 세로 프레임(양 끝 + 1.2~1.5m 마다)
  for (const [a, b] of spans) {
    const L = b - a, zc = (a + b) / 2;
    pane('milkGlass', a, b, RAIL, SILL - 0.02);
    pane('glass', a, b, SILL + 0.02, H - RAIL);
    frame(1, RAIL, L, RAIL / 2, zc);
    frame(1, RAIL, L, H - RAIL / 2, zc);
    frame(1, 0.045, L, SILL, zc);
    const n = Math.max(1, Math.round(L / 1.45));
    for (let i = 0; i <= n; i++) frame(1, H, 0.05, H / 2, a + (L * i) / n + (i === 0 ? 0.025 : i === n ? -0.025 : 0));
  }
  // 문 구멍: 바닥~천장 문설주 둘, 문 위 가로대, 위 채광 유리, 천장 레일
  frame(1, H, 0.05, H / 2, d0 + 0.025);
  frame(1, H, 0.05, H / 2, d1 - 0.025);
  frame(1, 0.06, d1 - d0, DOOR_H + 0.03, dm);
  frame(1, RAIL, d1 - d0, H - RAIL / 2, dm);
  pane('glass', d0, d1, DOOR_H + 0.06, H - RAIL);
  // 유리문: 교감실 쪽 면에 붙어 +z(남쪽) 로 밀린다
  const owner = r.doors.filter((d) => !d.isExit);
  const idx = owner.findIndex((d) => Math.abs(d.pos.x - g.x) < 1e-6 && Math.abs(d.pos.z - r.partition!.doorZ) < 1e-6);
  if (idx >= 0) ctx.doorLeaves.push({ id: `${r.id}-door${idx + 1}`, x: g.x + T / 2 + 0.03, z: dm, slide: -0.92, ry: Math.PI / 2, style: 'glass' });
}
