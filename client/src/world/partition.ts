// 사무실 유리 칸막이(T3-42): 교무실과 교감실 사이처럼 같은 사무실을 유리로 나눈 벽. RoomLayout.partition 이 있는 방(주인)의 동쪽 벽.
// 허리 아래는 불투명 판(벽 + 허리 패널), 위는 투명 유리에 얇은 프레임, 복도 쪽 한 칸은 위까지 막힌 기둥(탕비 선반·게시판이 붙는 자리),
// 방-방 문 하나는 유리문(미닫이, 길이 방향 z). 모양은 art 의 박스 조합이고 색은 PAL 만 쓴다.
import * as THREE from 'three';
import { PAL } from '../art/palette';
import { box, rbox, paint, at, holedWall } from '../art/geo';
import * as P from '../art/props';
import type { RoomLayout } from '@sehwa/shared/types';
import type { Chunk, FloorCtx } from './ctx';
import { CEIL_CLASS, DOOR_H, T } from './dims';
import { wainscot } from './util';

const DOOR_W = 1.0;        // 문 구멍 폭(WORLD.DOOR_W 와 같다)
const PIER_GAP = 0.05;     // 문 구멍과 기둥 사이
export const PIER_LEN = 1.6;
const SILL = 1.05;         // 유리 아랫단(허리 패널 위)
const HEAD = 0.12;         // 유리 윗단이 천장에서 내려오는 거리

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

/** 유리 칸막이 문 0.98×2.05: 알루미늄 틀 + 통유리 + 손잡이 막대. 길이 방향 = x(월드에서 ry π/2 로 눕힌다) */
export function glassDoorParts(): P.Part[] {
  const w = 0.98, h = 2.05, t = 0.035, f = PAL.metal, fd = PAL.metalDark;
  const pp = (g: THREE.BufferGeometry, c: number): P.Part => ({ key: 'props', g: paint(g, c) });
  return [
    pp(at(rbox(w, 0.07, t, 0.006), 0, h - 0.035, 0), f),
    pp(at(rbox(w, 0.16, t, 0.006), 0, 0.08, 0), f),
    pp(at(rbox(0.05, h, t, 0.006), -w / 2 + 0.025, h / 2, 0), f),
    pp(at(rbox(0.05, h, t, 0.006), w / 2 - 0.025, h / 2, 0), f),
    pp(at(rbox(0.022, 0.42, 0.05, 0.006), -w / 2 + 0.1, 1.0, 0), fd),
    { key: 'glass', g: at(box(w - 0.1, h - 0.23, 0.008), 0, 0.16 + (h - 0.23) / 2, 0) },
  ];
}

/** 칸막이 벽·유리·프레임·문짝 자리. 층의 일반 세로벽 그리기에서는 이 벽을 빼 둔다(floor.ts) */
export function buildPartition(ctx: FloorCtx, ch: Chunk, r: RoomLayout): void {
  const g = partitionGeom(r);
  if (!g) return;
  const { FY } = ctx;
  const H = CEIL_CLASS;
  const gTop = H - HEAD;
  const rel = (z: number) => z - g.zA;
  // 유리 칸(허리 패널 위): 복도 쪽 끝~문 구멍, 기둥~남쪽 끝. 너무 좁은 칸은 벽으로 둔다
  const cand: [number, number][] = [[g.zA + 0.08, g.door[0] - 0.06], [g.pier[1] + 0.06, g.zB - 0.08]];
  const spans = cand.filter(([a, b]) => b - a > 0.45);
  const holes: [number, number, number, number][] = spans.map(([a, b]) => [rel(a), rel(b), SILL, gTop]);
  holes.push([rel(g.door[0]), rel(g.door[1]), 0, gTop]);   // 문 구멍(바닥~) + 위 유리창
  for (const q of holedWall('z', g.zA, g.zB, g.x, 0, H + 0.06, T, holes)) ch.batch.add('wall', q.translate(0, FY, 0));
  // 허리 패널(양쪽 나무 판): 문 구멍은 비운다
  wainscot(ch.batch, 'z', g.zA, g.zB, g.x, [-1, 1], [[g.door[0], g.door[1]]], FY);
  const frame = (w: number, h: number, d: number, x: number, y: number, z: number) => ch.batch.add('props', at(paint(rbox(w, h, d, 0.006), PAL.frame), x, FY + y, z));
  const FT = 0.07;   // 프레임 두께(벽 두께 안)
  const pane = (a: number, b: number, y0: number, y1: number) => ch.batch.add('glass', at(box(0.012, y1 - y0, b - a), g.x, FY + (y0 + y1) / 2, (a + b) / 2));
  // 유리 칸마다: 가로 틀(위·아래), 세로 틀(양 끝 + 1.45m 안팎마다)
  for (const [a, b] of spans) {
    pane(a, b, SILL, gTop);
    frame(FT, 0.05, b - a, g.x, SILL + 0.025, (a + b) / 2);
    frame(FT, 0.05, b - a, g.x, gTop - 0.025, (a + b) / 2);
    const n = Math.max(1, Math.round((b - a) / 1.45));
    for (let i = 0; i <= n; i++) frame(FT, gTop - SILL, 0.05, g.x, (SILL + gTop) / 2, a + ((b - a) * i) / n + (i === 0 ? 0.025 : i === n ? -0.025 : 0));
  }
  // 문 구멍: 문틀(양쪽 기둥·윗 보) + 위 유리창(문 위 채광창)
  const [d0, d1] = g.door, dm = (d0 + d1) / 2;
  frame(FT, DOOR_H, 0.05, g.x, DOOR_H / 2, d0 + 0.025);
  frame(FT, DOOR_H, 0.05, g.x, DOOR_H / 2, d1 - 0.025);
  frame(FT, 0.06, d1 - d0, g.x, DOOR_H + 0.03, dm);
  if (gTop - DOOR_H - 0.06 > 0.1) {
    pane(d0, d1, DOOR_H + 0.06, gTop);
    frame(FT, 0.05, d1 - d0, g.x, gTop - 0.025, dm);
  }
  // 유리문: 교감실 쪽 면에 붙어 +z(남쪽) 로 밀린다
  const owner = r.doors.filter((d) => !d.isExit);
  const idx = owner.findIndex((d) => Math.abs(d.pos.x - g.x) < 1e-6 && Math.abs(d.pos.z - r.partition!.doorZ) < 1e-6);
  if (idx >= 0) ctx.doorLeaves.push({ id: `${r.id}-door${idx + 1}`, x: g.x + T / 2 + 0.03, z: dm, slide: -0.92, ry: Math.PI / 2, style: 'glass' });
}
