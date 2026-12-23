import { describe, expect, it } from 'vitest';
import building from '../../data/building.json';
import { LAYOUT as LK, PLAYER } from '@sehwa/shared/constants';
import { FLOOR_INDEX, buildLayout, getFloor, pointLevel, stairGeom, stairZone } from '@sehwa/shared/layout';
import type { BuildingDef, FloorId, Rect, Vec2 } from '@sehwa/shared/types';
import { chaserSees, createChaser, stepChaser, type ChaserPlayer, type ChaserState } from './chaser';
import { CATCH_DY, SEE_DY, footY, sameSpace, stairRelabel, trackLevel } from './stairs';

const layout = buildLayout(building as unknown as BuildingDef);
const DT = 0.1;
const M = LK.MEZZ_DY;

/** 계단실 하나(아래층 f·위층 f2)에서 학생이 설 수 있는 자리. route = 그 층 복도(cx,0)에서 걸어가는 꺾은선 */
interface Spot { name: string; via: 'U' | 'D' | 'L'; pos: Vec2 }
interface Stair { f: FloorId; f2: FloorId; i: number; st: Rect; lf: FloorId }
function spotsOf(st: Rect): Spot[] {
  const g = stairGeom(st);
  return [
    { name: 'U-low', via: 'U', pos: { x: g.xUp, z: g.zEntry + g.sg * 0.6 } },
    { name: 'U-mid', via: 'U', pos: { x: g.xUp, z: g.zFlightNode } },
    { name: 'U-top', via: 'U', pos: { x: g.xUp, z: g.zLand - g.sg * 0.3 } },
    { name: 'L-west', via: 'L', pos: { x: g.xUp, z: g.zLandNode } },
    { name: 'L-east', via: 'L', pos: { x: g.xDown, z: g.zLandNode } },
    { name: 'D-mid', via: 'D', pos: { x: g.xDown, z: g.zFlightNode } },
    { name: 'D-low', via: 'D', pos: { x: g.xDown, z: g.zLand - g.sg * 0.3 } },
  ];
}

/** 클라(world stairLink)와 같은 층 붙이기 + 발 높이(그 층 바닥 기준): 입구 = 출발 층, 서쪽 계단 = f, 동쪽 계단 = f2, 층참 = L 노드 층 */
function label(sr: Stair, from: FloorId, p: Vec2): { floor: FloorId; lvl: number } {
  const z = stairZone(sr.st, p);
  const t = Math.abs(p.z - stairGeom(sr.st).zEntry) / (LK.STAIR_STEPS * LK.STAIR_TREAD);
  if (z === 'up') return { floor: sr.f, lvl: M * t };
  if (z === 'down') return { floor: sr.f2, lvl: -M * t };
  if (z === 'landing') return { floor: sr.lf, lvl: sr.lf === sr.f ? M : -M };
  return { floor: from, lvl: 0 };
}

/** 복도 (cx,0) → 계단 → spot 꺾은선 */
function route(sr: Stair, from: FloorId, sp: Spot): Vec2[] {
  const g = stairGeom(sr.st), front = g.sg < 0 ? sr.st.z1 : sr.st.z0;
  const lowSide = from === sr.f;
  const ent = (x: number): Vec2 => ({ x, z: front + g.sg * 0.4 });
  const land = (x: number): Vec2 => ({ x, z: g.zLandNode });
  const pts: Vec2[] = [{ x: g.cx, z: 0 }];
  if (lowSide) {
    pts.push(ent(g.xUp));
    if (sp.via !== 'U') { pts.push(land(g.xUp)); if (sp.via === 'D' || sp.pos.x > g.cx) pts.push(land(g.xDown)); }
  } else {
    pts.push(ent(g.xDown));
    if (sp.via !== 'D') { pts.push(land(g.xDown)); if (sp.via === 'U' || sp.pos.x < g.cx) pts.push(land(g.xUp)); }
  }
  pts.push(sp.pos);
  return pts;
}

function pairs(): Stair[] {
  const res: Stair[] = [];
  for (const fl of layout.floors) {
    const up = layout.floors.find((q) => FLOOR_INDEX[q.id] === FLOOR_INDEX[fl.id] + 1);
    if (!up) continue;
    fl.stairs.forEach((st, i) => {
      if (!up.stairs.some((r) => Math.abs(r.x0 - st.x0) < 0.01 && Math.abs(r.z0 - st.z0) < 0.01)) return;
      const land = layout.nav.find((n) => (n.floor === fl.id || n.floor === up.id) && n.dy !== undefined
        && Math.abs(Math.abs(n.dy) - M) < 1e-6 && stairZone(st, n.pos) === 'landing' && (n.floor === fl.id ? n.dy > 0 : n.dy < 0));
      if (land) res.push({ f: fl.id, f2: up.id, i, st, lf: land.floor });
    });
  }
  return res;
}

/** 같은 층 복도에서 쫓기던 학생이 계단 자리(sp)까지 달려가 선다. ticks 안에 잡히나 */
function tryCatch(sr: Stair, from: FloorId, sp: Spot, ticks = 400): boolean | 'skip' {
  const pts = route(sr, from, sp);
  const p: ChaserPlayer = { id: 7, floor: from, pos: { ...pts[0]! }, state: 'free', run: true, lvl: 0 };
  let s: ChaserState | null = null;
  for (const side of [8, -8, 4]) {   // 복도 한쪽 끝 계단은 반대쪽에서(6층은 홀이 짧아 4m 도 — T5-38)
    let q = createChaser(from, { x: pts[0]!.x + side, z: 0 }, 1, side > 0 ? Math.PI : 0);
    for (let k = 0; k < 40 && q.mode !== 'CHASE'; k++) q = stepChaser(q, { layout, players: [p], dt: DT }).state;
    if (q.mode === 'CHASE') { s = q; break; }
  }
  if (!s) return 'skip';
  let seg = 1;
  for (let k = 0; k < ticks; k++) {
    let step = PLAYER.RUN * DT;
    while (seg < pts.length && step > 0) {
      const to = pts[seg]!, d = Math.hypot(to.x - p.pos.x, to.z - p.pos.z);
      if (d <= step) { p.pos = { ...to }; step -= d; seg++; } else { p.pos = { x: p.pos.x + ((to.x - p.pos.x) / d) * step, z: p.pos.z + ((to.z - p.pos.z) / d) * step }; step = 0; }
    }
    if (seg >= pts.length) p.run = false;
    Object.assign(p, label(sr, from, p.pos));
    const r = stepChaser(s, { layout, players: [p], dt: DT });
    s = r.state;
    if (r.events.some((e) => e.t === 'caught' && e.id === p.id)) return true;
  }
  return false;
}

describe('T5-31 계단 위에서 잡힘 (봇)', () => {
  it('복도에서 쫓기다 계단·층참 어디에 서도(위·아래층에서 와도) 잡힌다 — 층 라벨이 바뀌는 경계 포함', () => {
    const fails: string[] = [];
    for (const sr of pairs()) {
      for (const sp of spotsOf(sr.st)) {
        for (const [from, tag] of [[sr.f, 'below'], [sr.f2, 'above']] as const) {
          const r = tryCatch(sr, from, sp);
          if (r !== true) fails.push(`${sr.f}/${sr.f2}#${sr.i}(L=${sr.lf}) ${sp.name} from ${tag}${r === 'skip' ? ' SKIP' : ''}`);
        }
      }
    }
    expect(fails).toEqual([]);
  });
});

describe('T5-31 stairs.ts', () => {
  const all = pairs();
  const central = all.find((q) => q.lf === q.f2)!;              // 층참이 위층 소속인 계단
  // 한 층이 위·아래 층참을 다 가진 계단실(아래 층참 = 이 층, 위 층참 = 반층 방이 붙어 이 층)
  const both = all.find((q) => q.lf === q.f && all.some((r) => r.f2 === q.f && r.lf === q.f && r.i === q.i))!;

  it('층 라벨 경계 양쪽 같은 자리는 같은 공간, 떨어진 층·다른 계단실은 아니다', () => {
    const g = stairGeom(central.st);
    const top = { floor: central.f, pos: { x: g.xUp, z: g.zLand - g.sg * 0.1 } };        // 올라가는 계단 맨 위(아래층 라벨)
    const land = { floor: central.f2, pos: { x: g.xUp, z: g.zLandNode }, lvl: -M };        // 층참(위층 라벨)
    expect(Math.abs(footY(layout, top) - footY(layout, land))).toBeLessThan(0.2);
    expect(sameSpace(layout, top, land, CATCH_DY)).toBe(true);
    expect(sameSpace(layout, { floor: central.f, pos: { x: g.cx, z: 0 } }, land, SEE_DY)).toBe(false);   // 아래층 복도는 계단실 밖
    const other = getFloor(layout, central.f2).stairs.find((r) => Math.abs(r.x0 - central.st.x0) > 1)!;
    expect(sameSpace(layout, top, { floor: central.f2, pos: { x: (other.x0 + other.x1) / 2, z: (other.z0 + other.z1) / 2 }, lvl: -M }, SEE_DY)).toBe(false);
  });

  it('같은 층 라벨이라도 위·아래 층참(3.6m)은 같은 공간이 아니다', () => {
    const g = stairGeom(both.st), pos = { x: g.cx, z: g.zLandNode };
    expect(Number.isNaN(pointLevel(layout, both.f, pos))).toBe(true);   // 자리만으로는 못 가른다
    const up = { floor: both.f, pos, lvl: M }, down = { floor: both.f, pos, lvl: -M };
    expect(footY(layout, up) - footY(layout, down)).toBeCloseTo(2 * M);
    expect(sameSpace(layout, up, down, SEE_DY)).toBe(false);
    expect(sameSpace(layout, up, up, CATCH_DY)).toBe(true);
  });

  it('위 층참의 교무부장님은 바로 아래 층참(같은 층 라벨) 학생을 못 보고 못 잡는다', () => {
    const g = stairGeom(both.st);
    const s0: ChaserState = { ...createChaser(both.f, { x: g.xDown, z: g.zLandNode }, 1, Math.atan2(0, g.xUp - g.xDown)), lvl: M };   // 올라가는 쪽(upEast 계단이면 동쪽)을 본다
    const p: ChaserPlayer = { id: 3, floor: both.f, pos: { x: g.xUp, z: g.zLandNode }, state: 'free', lvl: -M };
    expect(chaserSees(layout, s0, p)).toBe(false);
    expect(chaserSees(layout, s0, { ...p, lvl: M })).toBe(true);
    const r = stepChaser({ ...s0, mode: 'CHASE', target: 3 }, { layout, players: [p], dt: DT });
    expect(r.events.some((e) => e.t === 'caught')).toBe(false);
  });

  it('층이 다른 길 구간은 다음 점과 같은 계단 구역에 들어설 때 라벨을 옮긴다', () => {
    const g = stairGeom(central.st);
    const L = { floor: central.f2, pos: { x: g.cx, z: g.zLandNode } };
    expect(stairRelabel(layout, central.f, { x: g.xUp, z: g.zFlightNode }, L)).toBe(null);           // 아직 계단
    expect(stairRelabel(layout, central.f, { x: g.xUp, z: g.zLand + g.sg * 0.1 }, L)).toBe(central.f2);   // 층참에 들어섬
    const U = { floor: central.f, pos: { x: g.xUp, z: g.zFlightNode } };
    expect(stairRelabel(layout, central.f2, { x: g.xUp, z: g.zLandNode }, U)).toBe(null);
    expect(stairRelabel(layout, central.f2, { x: g.xUp, z: g.zLand - g.sg * 0.1 }, U)).toBe(central.f);
    expect(stairRelabel(layout, central.f, { x: g.cx, z: 0 }, { floor: central.f, pos: U.pos })).toBe(null);   // 같은 층
  });

  it('trackLevel: 층참에서 위층 라벨로 바뀌면 아래 층참(−), 같은 층 위·아래 층참은 직전 높이로 가른다', () => {
    const g = stairGeom(central.st), lp = { x: g.xUp, z: g.zLandNode };
    expect(trackLevel(layout, central.f, M * 0.95, central.f2, lp)).toBeCloseTo(-M);
    const gb = stairGeom(both.st), bp = { x: gb.cx, z: gb.zLandNode };
    expect(trackLevel(layout, both.f, M * 0.9, both.f, bp)).toBeCloseTo(M);            // 올라가는 계단에서
    expect(trackLevel(layout, both.f, -M * 0.9, both.f, bp)).toBeCloseTo(-M);          // 내려가는 계단에서
    expect(trackLevel(layout, both.f, 0, both.f, { x: gb.cx, z: 0 })).toBe(0);          // 복도
  });
});

describe('층을 떠나는 길의 계단 앞 (T5-90)', () => {
  it('모든 계단: 막 내려와 계단 앞·입구에 선 학생을 지나치지 않고 잡는다', () => {
    const passed: string[] = [];
    let cases = 0;
    for (const a of layout.floors) for (const b of layout.floors) {
      if (Math.abs(FLOOR_INDEX[a.id] - FLOOR_INDEX[b.id]) !== 1) continue;
      a.stairs.forEach((st, i) => {
        const g = stairGeom(st), front = g.sg < 0 ? st.z1 : st.z0, away = g.cx > 60 ? -1 : 1;
        if (!b.stairs.some((r) => Math.abs(stairGeom(r).cx - g.cx) < 0.01 && stairGeom(r).sg === g.sg)) return;
        if (!chaserSees(layout, createChaser(a.id, { x: g.cx + away * 9, z: 0 }, 1, away > 0 ? Math.PI : 0), { id: 1, floor: a.id, pos: { x: g.cx, z: 0 }, state: 'free' })) return;   // 복도로 이어지지 않는 별동 계단
        for (const pos of [{ x: g.cx, z: 0 }, { x: g.cx, z: front + g.sg * 0.6 }]) {
          let s: ChaserState = { ...createChaser(a.id, { x: g.cx + away * 9, z: 0 }, 5, 0), leaving: a.id, tasks: [{ k: 'go', to: { floor: b.id, pos: { x: g.cx + away * 14, z: 0 } }, fast: false, path: null, hop: true }] };
          const pl: ChaserPlayer[] = [{ id: 1, floor: a.id, pos, lvl: 0, state: 'free' }, { id: 2, floor: b.id, pos: { x: g.cx + away * 40, z: 0 }, lvl: 0, state: 'hidden' }];
          let got = false;
          for (let k = 0; k < 200 && !got; k++) { const r = stepChaser(s, { layout, players: pl, dt: DT }); s = r.state; got = r.events.some((e) => e.t === 'caught' && e.id === 1); }
          cases++; if (!got) passed.push(`${a.id}->${b.id} #${i} z${pos.z.toFixed(1)}`);
        }
      });
    }
    expect(cases).toBeGreaterThan(30);
    expect(passed).toEqual([]);
  });
});
