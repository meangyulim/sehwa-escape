import { describe, expect, it } from 'vitest';
import building from '../../data/building.json';
import { CHASER } from '@sehwa/shared/constants';
import { panelSegment } from '@sehwa/shared/interactables';
import { buildLayout, findPath, getFloor, getRoom, roomCenter, segmentsBlock } from '@sehwa/shared/layout';
import type { BuildingDef, ObjState, Vec2 } from '@sehwa/shared/types';
import {
  chaserSees, createChaser, stepChaser, type ChaserEvent, type ChaserInput, type ChaserNoise, type ChaserPlayer, type ChaserState,
} from './chaser';

const layout = buildLayout(building as unknown as BuildingDef);
const F = '3F' as const;
const fl = getFloor(layout, F);
const DT = 0.1;
const P = (id: number, x: number, z: number, extra: Partial<ChaserPlayer> = {}): ChaserPlayer =>
  ({ id, floor: F, pos: { x, z }, state: 'free', ...extra });
const center = (id: string) => roomCenter(getRoom(layout, id)!);
const inRect = (id: string, p: Vec2) => { const r = getRoom(layout, id)!.rect; return p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1; };

/** n틱 돌리며 obj 이벤트를 objs 에 반영. onTick 으로 플레이어를 움직일 수 있다 */
function run(
  s0: ChaserState, ticks: number,
  opts: { players?: ChaserPlayer[]; objs?: Map<string, ObjState>; noises?: (t: number) => ChaserNoise[]; onTick?: (s: ChaserState, ev: ChaserEvent[]) => boolean | void } = {},
) {
  let s = s0;
  const objs = opts.objs ?? new Map<string, ObjState>();
  const all: { t: number; e: ChaserEvent }[] = [];
  for (let i = 0; i < ticks; i++) {
    const inp: ChaserInput = { layout, players: opts.players ?? [], objs, dt: DT, noises: opts.noises?.(s.t) ?? [] };
    const r = stepChaser(s, inp);
    s = r.state;
    for (const e of r.events) { all.push({ t: s.t, e }); if (e.t === 'obj') objs.set(e.id, e.state); }
    if (opts.onTick?.(s, r.events)) break;
  }
  return { s, events: all, objs };
}
const step1 = (s: ChaserState, extra: Partial<ChaserInput> = {}) => stepChaser(s, { layout, players: [], dt: DT, ...extra });

describe('chaser — 상태 전이', () => {
  it('PATROL → CHASE (시야 안) → 잡고 PATROL', () => {
    const s0 = createChaser(F, { x: 40, z: 0 }, 1, 0);
    const pl = [P(7, 46, 0)];
    const r = step1(s0, { players: pl });
    expect(r.state.mode).toBe('CHASE');
    expect(r.events).toContainEqual({ t: 'say', key: 'chaseStart' });
    const { s, events } = run(r.state, 40, { players: pl, onTick: (_s, ev) => ev.some((e) => e.t === 'caught') });
    expect(events.map((x) => x.e)).toContainEqual({ t: 'caught', id: 7 });
    expect(s.mode).toBe('PATROL');
  });

  it('PATROL → SUSPECT (달리기 소리) — 걷기·반경 밖은 무시', () => {
    const s0 = createChaser(F, { x: 60, z: 0 }, 1, 0);          // +X를 본다. 플레이어는 뒤쪽
    expect(step1(s0, { players: [P(1, 52, 0, { run: true })] }).state.mode).toBe('SUSPECT');
    expect(step1(s0, { players: [P(1, 52, 0)] }).state.mode).toBe('PATROL');
    expect(step1(s0, { players: [P(1, 60 - CHASER.HEAR_RUN - 1, 0, { run: true })] }).state.mode).toBe('PATROL');
  });

  it('CHASE → SEARCH(놓침) → 도착 후 8초 수색 → PATROL', () => {
    const pl = [P(1, 48, 0)];
    let s = step1(createChaser(F, { x: 40, z: 0 }, 3, 0), { players: pl }).state;
    expect(s.mode).toBe('CHASE');
    pl[0] = P(1, 48, 0, { floor: '4F' });                       // 시야에서 사라짐
    const r = step1(s, { players: pl });
    s = r.state;
    expect(s.mode).toBe('SEARCH');
    expect(r.events).toContainEqual({ t: 'say', key: 'lost' });
    let armedAt = -1, patrolAt = -1;
    run(s, 300, { players: pl, onTick: (q) => {
      if (armedAt < 0 && q.searchLeft !== null) armedAt = q.t;
      if (q.mode === 'PATROL') { patrolAt = q.t; return true; }
    } });
    expect(armedAt).toBeGreaterThan(0);
    expect(patrolAt - armedAt).toBeCloseTo(CHASER.SEARCH_S, 0);
  });

  it('소리 반응: 엘리베이터 딩 20m, 착지 6m', () => {
    const s0 = createChaser(F, { x: 60, z: 0 }, 1, Math.PI);
    const mode = (kind: ChaserNoise['kind'], x: number) => step1(s0, { noises: [{ floor: F, pos: { x, z: 0 }, kind }] }).state.mode;
    expect(mode('elevator', 78)).toBe('SUSPECT');
    expect(mode('land', 67)).toBe('PATROL');
    expect(mode('land', 65)).toBe('SUSPECT');
    expect(step1(s0, { noises: [{ floor: '4F', pos: { x: 61, z: 0 }, kind: 'elevator' }] }).state.mode).toBe('PATROL');
  });
});

describe('chaser — 시야', () => {
  const s0 = createChaser(F, { x: 42, z: 0 }, 1, Math.PI / 2);   // 2-4반 쪽(+Z)을 본다
  const inside = center('2-4');

  it('벽 뒤(닫힌 문, 블라인드 내림)는 못 본다', () => {
    const objs = new Map<string, ObjState>([['2-4-blind', 'down']]);
    expect(chaserSees(layout, s0, P(1, inside.x, inside.z), objs)).toBe(false);
  });
  it('블라인드가 올라가 있으면 창으로 서 있는 사람은 보이고, 웅크리면 안 보인다', () => {
    expect(chaserSees(layout, s0, P(1, inside.x, inside.z))).toBe(true);
    expect(chaserSees(layout, s0, P(1, inside.x, inside.z, { crouch: true }))).toBe(false);
  });
  it('문이 열리면 문틈으로 보인다 (창 없는 화장실)', () => {
    const wc = getRoom(layout, '3f-wc2')!;
    const door = fl.objects.find((o) => o.roomId === wc.id && o.kind === 'door')!;
    const s = createChaser(F, { x: door.pos.x, z: 0 }, 1, -Math.PI / 2);
    const p = P(1, door.pos.x, -5);
    expect(chaserSees(layout, s, p)).toBe(false);
    expect(chaserSees(layout, s, p, new Map([[door.id, 'open' as ObjState]]))).toBe(true);
  });
  it('등 뒤·사거리 밖·숨은 사람은 못 본다', () => {
    const s = createChaser(F, { x: 60, z: 0 }, 1, 0);
    expect(chaserSees(layout, s, P(1, 55, 0))).toBe(false);
    expect(chaserSees(layout, s, P(1, 60 + CHASER.SIGHT + 1, 0))).toBe(false);
    expect(chaserSees(layout, s, P(1, 65, 0, { state: 'hidden' }))).toBe(false);
  });
  it('쫓기던 중 시야 안에서 숨으면 들킨다', () => {
    const pl = [P(1, 44, 0)];
    let s = step1(createChaser(F, { x: 40, z: 0 }, 1, 0), { players: pl }).state;
    pl[0] = P(1, 44, 0, { state: 'hidden' });
    const { events } = run(s, 20, { players: pl, onTick: (_q, ev) => ev.some((e) => e.t === 'caught') });
    expect(events.map((x) => x.e)).toContainEqual({ t: 'caught', id: 1 });
    s = createChaser(F, { x: 40, z: 0 }, 1, 0);
    expect(step1(s, { players: pl }).state.mode).not.toBe('CHASE');
  });
});

describe('chaser — 공정성', () => {
  it('같은 대상을 20초 쫓으면 포기하고 한동안 무시한다', () => {
    const pl = [P(9, 21, 0)];
    let gaveUpAt = -1;
    const { s } = run(createChaser(F, { x: 15, z: 0 }, 1, 0), 260, {
      players: pl,
      onTick: (q, ev) => {
        expect(ev.some((e) => e.t === 'caught')).toBe(false);
        if (gaveUpAt < 0 && q.mode !== 'CHASE') gaveUpAt = q.t;
        if (gaveUpAt < 0) pl[0] = P(9, Math.min(125, q.pos.x + 6), 0);   // 6m 앞에서 계속 보이게
      },
    });
    expect(gaveUpAt).toBeCloseTo(CHASER.MAX_CHASE_SAME_S, 0);
    expect(s.ignore[9]).toBeGreaterThan(s.t);
    expect(s.mode).not.toBe('CHASE');
  });
});

describe('chaser — 문과 흔적', () => {
  it('닫힌 문 앞에서 DOOR_OPEN_S 동안 멈춘 뒤 열고 들어가고, 나올 때 닫는다', () => {
    const s0 = createChaser(F, { x: 42, z: 0 }, 1, 0);
    const target = center('2-4');
    const objs = new Map<string, ObjState>([['2-4-blind', 'down']]);
    const track: { t: number; p: Vec2 }[] = [];
    let first = true;
    const { events } = run(s0, 400, {
      objs,
      noises: () => (first ? (first = false, [{ floor: F, pos: target, kind: 'chair' }]) : []),
      onTick: (q) => { track.push({ t: q.t, p: { ...q.pos } }); },
    });
    const open = events.find((x) => x.e.t === 'obj' && x.e.state === 'open' && x.e.id.startsWith('2-4-door'));
    expect(open).toBeDefined();
    const openId = (open!.e as { id: string }).id;
    // 열기 전 DOOR_OPEN_S 동안 제자리, 방 밖
    const before = track.filter((k) => k.t <= open!.t + 1e-9 && k.t > open!.t - CHASER.DOOR_OPEN_S + DT / 2);
    const p0 = before[0]!.p;
    for (const k of before) expect(Math.hypot(k.p.x - p0.x, k.p.z - p0.z)).toBeLessThan(1e-6);
    for (const k of track.filter((q) => q.t < open!.t)) expect(inRect('2-4', k.p)).toBe(false);
    expect(track.some((k) => inRect('2-4', k.p))).toBe(true);
    const closed = events.find((x) => x.e.t === 'obj' && x.e.id === openId && x.e.state === 'closed');
    expect(closed).toBeDefined();
    expect(closed!.t).toBeGreaterThan(open!.t);
  });

  it('흔적(열린 문·켜진 불)을 보면 그 방을 먼저 살피고(6초) 불을 끄고 문을 닫는다', () => {
    const objs = new Map<string, ObjState>([['2-2-door1', 'open'], ['2-2-light', 'on']]);
    const s1 = step1(createChaser(F, { x: 12, z: 0 }, 5, 0), { objs }).state;
    expect(s1.tasks[0]?.k).toBe('go');
    const c = center('2-2');
    const to = (s1.tasks[0] as { to: { pos: Vec2 } }).to.pos;
    expect(Math.hypot(to.x - c.x, to.z - c.z)).toBeLessThan(1e-6);
    const track: { t: number; p: Vec2 }[] = [];
    const { events } = run(s1, 400, { objs, onTick: (q) => { track.push({ t: q.t, p: { ...q.pos } }); } });
    const light = events.find((x) => x.e.t === 'obj' && x.e.id === '2-2-light');
    const door = events.find((x) => x.e.t === 'obj' && x.e.id === '2-2-door1');
    expect(light?.e).toEqual({ t: 'obj', id: '2-2-light', state: 'off' });
    expect(door?.e).toEqual({ t: 'obj', id: '2-2-door1', state: 'closed' });
    expect(door!.t).toBeGreaterThan(light!.t);
    // 방 가운데에서 TRACE_INSPECT_S 이상 머묾
    const atCenter = track.filter((k) => Math.hypot(k.p.x - c.x, k.p.z - c.z) < 1e-6);
    expect(atCenter.length * DT).toBeGreaterThanOrEqual(CHASER.TRACE_INSPECT_S - DT);
    expect(events.some((x) => x.t < door!.t && x.e.t === 'obj' && x.e.state === 'open')).toBe(false);   // 열린 문으로 들어감
  });

  it('물소리를 듣고 화장실에 가서 물을 잠근다', () => {
    const fau = fl.objects.find((o) => o.kind === 'faucet' && o.roomId === '3f-wc2')!;
    const objs = new Map<string, ObjState>([[fau.id, 'on']]);
    const { events } = run(createChaser(F, { x: 20, z: 0 }, 2, 0), 400, {
      objs,
      noises: (t) => (objs.get(fau.id) === 'on' && Math.abs(t % 2) < DT / 2 ? [{ floor: F, pos: fau.pos, kind: 'faucet' }] : []),
      onTick: () => objs.get(fau.id) === 'off',
    });
    expect(events.map((x) => x.e)).toContainEqual({ t: 'obj', id: fau.id, state: 'off' });
  });

  it('잠긴 문으로는 들어가지 않는다', () => {
    const locked = fl.objects.find((o) => o.kind === 'door' && o.state === 'locked');
    if (!locked) return;   // 3층에 잠긴 방이 없으면 건너뜀
    const r = getRoom(layout, locked.roomId)!;
    const { events, s } = run(createChaser(F, { x: locked.pos.x, z: 0 }, 1, 0), 100, {
      noises: (t) => (t < DT ? [{ floor: F, pos: roomCenter(r), kind: 'chair' }] : []),
    });
    expect(events.some((x) => x.e.t === 'obj' && x.e.id === locked.id)).toBe(false);
    expect(inRect(r.id, s.pos)).toBe(false);
  });
});

describe('chaser — 시뮬레이션', () => {
  it('1000틱 동안 벽·닫힌 문을 뚫지 않고 끼지 않는다', () => {
    let seed = 12345;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const nodes = layout.nav.filter((n) => n.floor === F);
    const pick = () => nodes[Math.floor(rnd() * nodes.length)]!.pos;
    interface Bot { p: ChaserPlayer; path: Vec2[]; speed: number }
    const bots: Bot[] = Array.from({ length: 5 }, (_, i) => ({ p: P(i + 1, pick().x, pick().z), path: [], speed: 2.2 }));
    for (const b of bots) b.p.pos = { ...pick() };
    const doors = fl.objects.filter((o) => o.kind === 'door' && o.state === 'closed');
    const objs = new Map<string, ObjState>();
    const corridor = (p: Vec2) => Math.abs(p.z) <= 1.5 + 1e-6 && p.x >= -1e-6 && p.x <= 130 + 1e-6;
    const inside = (p: Vec2) => corridor(p) || fl.rooms.some((r) => p.x >= r.rect.x0 - 1e-6 && p.x <= r.rect.x1 + 1e-6 && p.z >= r.rect.z0 - 1e-6 && p.z <= r.rect.z1 + 1e-6)
      || fl.stairs.some((r) => p.x >= r.x0 - 1e-6 && p.x <= r.x1 + 1e-6 && p.z >= r.z0 - 1e-6 && p.z <= r.z1 + 1e-6);

    let s = createChaser(F, { x: 65, z: 0 }, 7, 0);
    let still = 0, maxStill = 0, travelled = 0;
    const modes = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      // 봇: 무작위 지점으로 걷거나 달림
      for (const b of bots) {
        if (b.p.state === 'caught') { b.p = P(b.p.id, pick().x, pick().z); b.path = []; }
        if (!b.path.length) {
          const path = findPath(layout, { floor: F, pos: b.p.pos }, { floor: F, pos: pick() });
          b.path = path ? path.filter((q) => q.floor === F).map((q) => q.pos) : [];
          b.speed = rnd() < 0.3 ? 4.2 : 2.2;
        }
        let budget = b.speed * DT;
        while (budget > 0 && b.path.length) {
          const w = b.path[0]!; const d = Math.hypot(w.x - b.p.pos.x, w.z - b.p.pos.z);
          if (d <= budget) { b.p.pos = { ...w }; b.path.shift(); budget -= d; } else { b.p.pos = { x: b.p.pos.x + (w.x - b.p.pos.x) / d * budget, z: b.p.pos.z + (w.z - b.p.pos.z) / d * budget }; budget = 0; }
        }
        b.p.run = b.speed > 3;
      }
      if (i % 30 === 0) { const d = doors[Math.floor(rnd() * doors.length)]!; objs.set(d.id, objs.get(d.id) === 'open' ? 'closed' : 'open'); }
      const noises: ChaserNoise[] = i % 97 === 0 ? [{ floor: F, pos: pick(), kind: 'chair' }] : [];
      const before = s;
      const blockers = [...fl.walls, ...doors.filter((d) => (objs.get(d.id) ?? d.state) !== 'open').map((d) => panelSegment(d)!)];
      const r = stepChaser(s, { layout, players: bots.map((b) => b.p), objs, noises, dt: DT });
      s = r.state;
      for (const e of r.events) {
        if (e.t === 'obj') objs.set(e.id, e.state);
        if (e.t === 'caught') { bots.find((b) => b.p.id === e.id)!.p.state = 'caught'; }
      }
      modes.add(s.mode);
      expect(s.floor).toBe(F);
      expect(segmentsBlock(blockers, before.pos, s.pos)).toBe(false);
      expect(inside(s.pos)).toBe(true);
      const moved = Math.hypot(s.pos.x - before.pos.x, s.pos.z - before.pos.z);
      travelled += moved;
      still = moved < 1e-9 ? still + DT : 0;
      maxStill = Math.max(maxStill, still);
    }
    expect(maxStill).toBeLessThan(CHASER.TRACE_INSPECT_S + CHASER.DOOR_OPEN_S + 1);
    expect(travelled).toBeGreaterThan(60);
    expect(modes.size).toBeGreaterThanOrEqual(3);
  });
});
