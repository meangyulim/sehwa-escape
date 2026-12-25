import { describe, expect, it } from 'vitest';
import building from '../../data/building.json';
import { CHASER, DIFFICULTY, LAYOUT as LAYOUT_K, WORLD } from '@sehwa/shared/constants';
const CHASER_MEZZ = LAYOUT_K.MEZZ_DY;
import { panelSegment } from '@sehwa/shared/interactables';
import { FLOOR_INDEX, buildLayout, findPath, getFloor, getRoom, roomCenter, segmentsBlock, stairGeom } from '@sehwa/shared/layout';
import type { BuildingDef, ObjState, Vec2 } from '@sehwa/shared/types';
import { NO_TARGET } from '@sehwa/shared/protocol';
import {
  chaserSees, createChaser, searchSpot, stepChaser, type ChaserEvent, type ChaserInput, type ChaserNoise, type ChaserPlayer, type ChaserState,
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
  opts: { players?: ChaserPlayer[]; objs?: Map<string, ObjState>; noises?: (t: number) => ChaserNoise[]; onTick?: (s: ChaserState, ev: ChaserEvent[]) => boolean | void; extra?: Partial<ChaserInput> } = {},
) {
  let s = s0;
  const objs = opts.objs ?? new Map<string, ObjState>();
  const all: { t: number; e: ChaserEvent }[] = [];
  for (let i = 0; i < ticks; i++) {
    const inp: ChaserInput = { layout, players: opts.players ?? [], objs, dt: DT, noises: opts.noises?.(s.t) ?? [], ...opts.extra };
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

  it('소리 반응: 엘리베이터 딩 20m, 문 쾅 10m', () => {
    const s0 = createChaser(F, { x: 60, z: 0 }, 1, Math.PI);
    const mode = (kind: ChaserNoise['kind'], x: number) => step1(s0, { noises: [{ floor: F, pos: { x, z: 0 }, kind }] }).state.mode;
    expect(mode('elevator', 78)).toBe('SUSPECT');
    expect(mode('doorSlam', 71)).toBe('PATROL');
    expect(mode('doorSlam', 69)).toBe('SUSPECT');
    expect(step1(s0, { noises: [{ floor: '4F', pos: { x: 61, z: 0 }, kind: 'elevator' }] }).state.mode).toBe('PATROL');
  });
});

describe('chaser — 시야', () => {
  const s0 = createChaser(F, { x: 42, z: 0 }, 1, Math.PI / 2);   // 2-4반 쪽(+Z)을 본다
  const inside = center('2-4');

  it('손전등을 끈 학생은 1.5m 더 가까이 와야 알아본다(T5-89). 켜면 그대로', () => {
    const s = createChaser(F, { x: 40, z: 0 }, 1, 0), at = (d: number, o = {}) => chaserSees(layout, s, P(1, 40 + d, 0, o));
    expect(at(CHASER.SIGHT - 0.2)).toBe(true);
    expect(at(CHASER.SIGHT - 0.2, { dark: true })).toBe(false);
    expect(at(CHASER.SIGHT - CHASER.DARK_SIGHT - 0.2, { dark: true })).toBe(true);
  });
  it('창(블라인드 없음, T5-54)으로 서 있는 사람은 보이고, 웅크리면 안 보인다', () => {
    expect(chaserSees(layout, s0, P(1, inside.x, inside.z))).toBe(true);
    expect(chaserSees(layout, s0, P(1, inside.x, inside.z, { crouch: true }))).toBe(false);
  });
  it('창 구간 안이어도 닫힌 문짝 너머는 못 보고, 열면 보인다 (T5-54)', () => {
    const door = fl.objects.find((o) => o.roomId === '2-4' && o.kind === 'door' && o.dir.z > 0)!;
    expect(door.state).toBe('closed');
    const s = createChaser(F, { x: door.pos.x, z: 0 }, 1, Math.PI / 2);
    const p = P(1, door.pos.x, door.pos.z + 1);
    expect(chaserSees(layout, s, p)).toBe(false);
    expect(chaserSees(layout, s, p, new Map([[door.id, 'open' as ObjState]]))).toBe(true);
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
  it('숨은 학생은 눈으로 잡지 않는다 — 숨는 걸 본 것(hid)은 은신처 열기로만(T3-69, 아래 보는 앞 숨기)', () => {
    const pl = [P(1, 44, 0)];
    let s = step1(createChaser(F, { x: 40, z: 0 }, 1, 0), { players: pl }).state;
    pl[0] = P(1, 44, 0, { state: 'hidden' });
    const { events } = run(s, 20, { players: pl });
    expect(events.some((x) => x.e.t === 'caught')).toBe(false);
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

describe('chaser — 난이도 (T3-28, ChaserState.tune)', () => {
  const easy = (x: number, yaw = 0) => createChaser(F, { x, z: 0 }, 1, yaw, 'PATROL', 'main', DIFFICULTY.easy);
  it('기본은 보통(CHASER 값), 쉬움은 시야·청각이 좁다', () => {
    expect(createChaser(F, { x: 60, z: 0 }).tune).toEqual(DIFFICULTY.normal);
    const far = 60 + DIFFICULTY.easy.SIGHT + 1;                              // 쉬움 시야 밖, 보통 시야 안
    expect(far - 60).toBeLessThan(CHASER.SIGHT);
    expect(chaserSees(layout, createChaser(F, { x: 60, z: 0 }, 1, 0), P(1, far, 0))).toBe(true);
    expect(chaserSees(layout, easy(60), P(1, far, 0))).toBe(false);
    const behind = 60 - DIFFICULTY.easy.HEAR_RUN - 1;                        // 달리기 소리: 쉬움 반경 밖, 보통 반경 안
    expect(step1(createChaser(F, { x: 60, z: 0 }, 1, 0), { players: [P(1, behind, 0, { run: true })] }).state.mode).toBe('SUSPECT');
    expect(step1(easy(60), { players: [P(1, behind, 0, { run: true })] }).state.mode).toBe('PATROL');
    expect(step1(easy(60), { noises: [{ floor: F, pos: { x: behind, z: 0 }, kind: 'run' }] }).state.mode).toBe('PATROL');
  });
  it('쉬움: 추격 속도 CHASE·같은 대상 MAX_CHASE_SAME_S 뒤 포기', () => {
    const pl = [P(9, 21, 0)];
    const x0 = 15;
    let gaveUpAt = -1, moved = 0;
    const noSpot = createChaser(F, { x: x0, z: 0 }, 1, 0, 'PATROL', 'main', { ...DIFFICULTY.easy, SPOT_PAUSE_S: 0 });   // 멈칫은 아래 T3-29 에서
    run(noSpot, 200, {
      players: pl,
      onTick: (q) => {
        if (gaveUpAt < 0 && q.mode !== 'CHASE') gaveUpAt = q.t;
        if (gaveUpAt < 0) { moved = q.pos.x - x0; pl[0] = P(9, Math.min(125, q.pos.x + 6), 0); }
      },
    });
    expect(gaveUpAt).toBeCloseTo(DIFFICULTY.easy.MAX_CHASE_SAME_S, 0);
    expect(moved / gaveUpAt).toBeLessThanOrEqual(DIFFICULTY.easy.CHASE + 1e-6);
    expect(moved / gaveUpAt).toBeGreaterThan(DIFFICULTY.easy.CHASE * 0.8);
  });
});

describe('chaser — 들킨 순간 멈칫 (T3-29, tune.SPOT_PAUSE_S)', () => {
  const easy = (x: number, yaw = 0) => createChaser(F, { x, z: 0 }, 1, yaw, 'PATROL', 'main', DIFFICULTY.easy);
  const pauseTicks = Math.round(DIFFICULTY.easy.SPOT_PAUSE_S / DT);
  it('값: 쉬움 1.0초, 보통·어려움 0', () => {
    expect(DIFFICULTY.easy.SPOT_PAUSE_S).toBe(1.0);
    expect(DIFFICULTY.normal.SPOT_PAUSE_S).toBe(0);
    expect(DIFFICULTY.hard.SPOT_PAUSE_S).toBe(0);
  });
  it('보통은 보자마자 CHASE 로 다가간다', () => {
    const r = step1(createChaser(F, { x: 40, z: 0 }, 1, 0), { players: [P(7, 46, 0.5)] });
    expect(r.state.mode).toBe('CHASE');
    expect(r.state.pos.x).toBeGreaterThan(40);
  });
  it('쉬움은 처음 본 학생 쪽을 보며 SUSPECT 로 SPOT_PAUSE_S 서 있다가 CHASE (chaseStart 는 본 순간 한 번)', () => {
    const pl = [P(7, 46, 0.8)];
    const r = step1(easy(40), { players: pl });
    expect(r.state.mode).toBe('SUSPECT');
    expect(r.events).toContainEqual({ t: 'say', key: 'chaseStart' });
    expect(r.state.yaw).toBeCloseTo(Math.atan2(0.8, 6), 5);
    const modes: string[] = [];
    let says = 0;
    const { s } = run(r.state, pauseTicks + 3, { players: pl, onTick: (q, ev) => {
      modes.push(q.mode); says += ev.filter((e) => e.t === 'say' && e.key === 'chaseStart').length;
    } });
    expect(modes.slice(0, pauseTicks - 1).every((m) => m === 'SUSPECT')).toBe(true);
    expect(modes.indexOf('CHASE')).toBe(pauseTicks - 1);                    // 본 틱 + 나머지 = SPOT_PAUSE_S
    expect(says).toBe(0);
    expect(s.target).toBe(7);
    expect(s.pos.x).toBeGreaterThan(40);
  });
  it('멈칫 동안은 움직이지도 잡지도 않고 소리도 듣지 않는다(코앞의 학생도)', () => {
    const pl = [P(7, 40.8, 0), P(8, 35, 0, { run: true })];                // 7: 잡기 거리 안, 8: 등 뒤에서 달림
    let s = step1(easy(40), { players: pl }).state;
    expect(s.mode).toBe('SUSPECT');
    const caughtAt: number[] = [];
    for (let i = 0; i < pauseTicks - 1; i++) {
      const r = step1(s, { players: pl });
      s = r.state;
      if (r.events.some((e) => e.t === 'caught')) caughtAt.push(i);
      expect(s.pos).toEqual({ x: 40, z: 0 });
      expect(s.spot?.id).toBe(7);
    }
    expect(caughtAt).toEqual([]);
    expect(step1(s, { players: pl }).events).toContainEqual({ t: 'caught', id: 7 });   // 멈칫이 끝나면 잡는다
  });
  it('멈칫 동안 시야에서 사라지면 마지막 본 곳으로 수색(lost)', () => {
    const pl = [P(7, 46, 0)];
    let s = step1(easy(40), { players: pl }).state;
    pl[0] = P(7, 48, 0, { floor: '4F' });
    const evs: ChaserEvent[] = [];
    for (let i = 0; i < pauseTicks; i++) { const r = step1(s, { players: pl }); s = r.state; evs.push(...r.events); }
    expect(s.mode).toBe('SEARCH');
    expect(s.target).toBe(7);
    expect(s.lastSeen?.pos).toEqual({ x: 46, z: 0 });
    expect(evs).toContainEqual({ t: 'say', key: 'lost' });
  });
  it('수색 중 놓친 그 학생을 다시 보면 멈칫 없이 바로 CHASE, 다른 학생이면 멈칫', () => {
    const s0: ChaserState = { ...easy(40), mode: 'SEARCH', target: 7, lostAt: 0, lastSeen: { floor: F, pos: { x: 46, z: 0 } } };
    const same = step1(s0, { players: [P(7, 46, 0)] });
    expect(same.state.mode).toBe('CHASE');
    expect(same.state.spot).toBeNull();
    const other = step1(s0, { players: [P(8, 46, 0)] });
    expect(other.state.mode).toBe('SUSPECT');
    expect(other.state.spot?.id).toBe(8);
  });
});

describe('chaser — 문과 흔적', () => {
  it('닫힌 문 앞에서 DOOR_OPEN_S 동안 멈춘 뒤 열고 들어가고, 나올 때 닫는다', () => {
    const s0 = createChaser(F, { x: 42, z: 0 }, 1, 0);
    const target = center('2-4');
    const objs = new Map<string, ObjState>();
    const track: { t: number; p: Vec2 }[] = [];
    let first = true;
    const { events } = run(s0, 400, {
      objs,
      noises: () => (first ? (first = false, [{ floor: F, pos: target, kind: 'doorSlam' }]) : []),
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

  it('잠긴 문으로는 들어가지 않는다 (2층 시험지 보관실)', () => {
    const F2 = '2F' as const;
    const locked = getFloor(layout, F2).objects.find((o) => o.kind === 'door' && o.state === 'locked');
    expect(locked).toBeDefined();
    const r = getRoom(layout, locked!.roomId)!;
    let s = createChaser(F2, { x: locked!.pos.x, z: 0 }, 1, 0);
    const objs = new Map<string, ObjState>();
    for (let i = 0; i < 100; i++) {
      const noises: ChaserNoise[] = i === 0 ? [{ floor: F2, pos: roomCenter(r), kind: 'doorSlam' }] : [];
      const res = stepChaser(s, { layout, players: [], objs, noises, dt: DT });
      s = res.state;
      for (const e of res.events) if (e.t === 'obj') objs.set(e.id, e.state);
      expect(inRect(r.id, s.pos)).toBe(false);
    }
    expect(objs.has(locked!.id)).toBe(false);
  });

  it('순찰 중 직접 연 문은 지나간 뒤 닫는다 (영구 개방 금지)', () => {
    const objs = new Map<string, ObjState>();
    const s0 = createChaser(F, { x: 30, z: 0 }, 1, 0);
    s0.tasks = [{ k: 'go', to: { floor: F, pos: center('2-4') }, fast: false, path: null }];
    let openedAt = -1, closedAt = -1, opened = '';
    run(s0, 600, {
      objs,
      onTick: (q, ev) => {
        for (const e of ev) {
          if (e.t !== 'obj' || !e.id.startsWith('2-4-door')) continue;
          if (e.state === 'open' && openedAt < 0) { openedAt = q.t; opened = e.id; }
          if (e.state === 'closed' && e.id === opened) closedAt = q.t;
        }
        return closedAt > 0;
      },
    });
    expect(openedAt).toBeGreaterThan(0);
    expect(closedAt).toBeGreaterThan(openedAt);
    expect(objs.get(opened)).toBe('closed');
  });

  it('추격 중 연 문도 추격이 끝나면 닫는다', () => {
    const door = fl.objects.find((o) => o.id === '2-4-door1')!;
    // 창(블라인드 올림)으로 방 안 학생을 보고 쫓아 문을 열고 들어가는데, 학생은 다른 층으로 사라진다
    const pl = [P(1, door.pos.x + 1, 5)];
    const s0 = createChaser(F, { x: door.pos.x + 3, z: 0 }, 1, Math.PI / 2);   // 시선이 문짝이 아니라 창을 지나게(T1-6d)
    expect(step1(s0, { players: pl }).state.mode).toBe('CHASE');
    let opened = '';
    const r = run(s0, 900, {
      players: pl,
      onTick: (_q, ev) => {
        const o = ev.find((e) => e.t === 'obj' && e.id.startsWith('2-4-door') && e.state === 'open');
        if (o && !opened) { opened = (o as { id: string }).id; pl[0] = P(1, door.pos.x + 1, 5, { floor: '4F' }); }
      },
    });
    expect(opened).not.toBe('');
    expect(r.objs.get(opened)).toBe('closed');
  });
});

describe('chaser — 잡기 판정 차폐', () => {
  it('벽·창 너머 1.2m 안의 학생은 잡지 않는다 (블라인드 올림)', () => {
    const s0 = createChaser(F, { x: 42.1, z: 1.2 }, 1, Math.PI / 2);
    const pl = [P(1, 42.1, 1.8)];                                 // 2-4반 창 바로 안쪽. 한 틱(≤0.45m) 움직여도 1.2m 안
    const r = step1(s0, { players: pl });
    expect(r.state.mode).toBe('CHASE');                           // 창으로는 보인다
    expect(r.events.some((e) => e.t === 'caught')).toBe(false);
  });

  it('코앞에서 닫은 문 너머 학생은 잡지 않는다', () => {
    const door = fl.objects.find((o) => o.id === '2-4-door1')!;
    const objs = new Map<string, ObjState>([[door.id, 'open']]);
    const pl = [P(1, door.pos.x, 2.4)];
    const s = step1(createChaser(F, { x: door.pos.x, z: 0.2 }, 1, Math.PI / 2), { players: pl, objs }).state;
    expect(s.mode).toBe('CHASE');
    objs.set(door.id, 'closed');                                   // 학생이 문을 닫고 문 바로 뒤에 선다
    pl[0] = P(1, door.pos.x, 1.7);
    s.pos = { x: door.pos.x, z: 1.0 };                             // 추격자는 문 앞 0.7m
    const r = step1(s, { players: pl, objs });
    expect(r.events.some((e) => e.t === 'caught')).toBe(false);
  });

  it('열린 문으로 보이는 1.2m 안의 학생은 잡는다', () => {
    const door = fl.objects.find((o) => o.id === '2-4-door1')!;
    const objs = new Map<string, ObjState>([[door.id, 'open']]);
    const r = step1(createChaser(F, { x: door.pos.x, z: 0.9 }, 1, Math.PI / 2), { players: [P(1, door.pos.x, 1.9)], objs });
    expect(r.events).toContainEqual({ t: 'caught', id: 1 });
  });
});

// ───────────── T3-69 은신처 열기 (GDD 4-3 ①②, CONTRACTS 3절 4) ─────────────
const H1 = fl.objects.find((o) => o.id === '2-4-h1')!;
const near1 = { x: H1.pos.x + H1.dir.x * 0.6, z: H1.pos.z + H1.dir.z * 0.6 };   // 2-4 교탁 밑 은신처 바로 앞
const face = (a: Vec2, b: Vec2) => Math.atan2(b.z - a.z, b.x - a.x);
const hiddenP = (id: number, spot: string, at = 0, pos: Vec2 = near1) => P(id, pos.x, pos.z, { state: 'hidden', hide: spot, hideAt: at });
const opens = (events: { t: number; e: ChaserEvent }[], step: 'start' | 'end') =>
  events.filter((x): x is { t: number; e: Extract<ChaserEvent, { t: 'hideOpen' }> } => x.e.t === 'hideOpen' && x.e.step === step);
/** 2-4반 안 (44,5)에서 교탁 밑 은신처 앞 학생 1을 보고 쫓기 시작한 교무부장님 */
function seenHide(tune?: ChaserState['tune']): ChaserState {
  const c0 = { x: 44, z: 5 };
  return step1(createChaser(F, c0, 1, face(c0, near1), 'PATROL', 'main', tune), { players: [P(1, near1.x, near1.z)] }).state;
}

describe('chaser — 보는 앞 숨기 (T3-69 ①)', () => {
  it('보는 앞에서 숨으면 sawHide → 은신처 앞까지 와서 1.5초 열고 데려간다(caught line foundHide)', () => {
    const s1 = seenHide();
    expect(s1).toMatchObject({ mode: 'CHASE', target: 1 });
    const pl = [hiddenP(1, '2-4-h1')];
    const r = step1(s1, { players: pl, hid: [1] });
    expect(r.events).toContainEqual({ t: 'chaserSay', key: 'sawHide', to: 1 });
    expect(r.state).toMatchObject({ mode: 'CHASE', target: 1 });
    const { events } = run(r.state, 100, { players: pl, onTick: (_s, ev) => ev.some((e) => e.t === 'caught') });
    const [start] = opens(events, 'start'), [end] = opens(events, 'end');
    expect(start?.e).toEqual({ t: 'hideOpen', spot: '2-4-h1', why: 'seen', step: 'start', left: CHASER.HIDE_OPEN_S });
    expect(end?.e).toEqual({ t: 'hideOpen', spot: '2-4-h1', why: 'seen', step: 'end', found: 1 });
    expect(end!.t - start!.t).toBeCloseTo(CHASER.HIDE_OPEN_S, 1);
    expect(events.map((x) => x.e)).toContainEqual({ t: 'caught', id: 1, line: 'foundHide' });
  });

  it('숨기 직전 HIDE_SEEN_S 안에 보였으면 본 것, 그보다 오래면 안전(쉬움 0.5초)', () => {
    const behind = createChaser(F, { x: 44, z: 5 }, 1, 0);          // 동쪽을 본다 — 학생은 등 뒤
    const pl = [hiddenP(1, '2-4-h1')];
    const say = (s: ChaserState) => step1(s, { players: pl, hid: [1] }).events.some((e) => e.t === 'chaserSay' && e.key === 'sawHide');
    expect(say({ ...behind, seenAt: { 1: behind.t - 0.8 } })).toBe(true);
    expect(say({ ...behind, seenAt: { 1: behind.t - 1.5 } })).toBe(false);
    expect(say({ ...behind, seenAt: {} })).toBe(false);
    const easy = { ...behind, tune: DIFFICULTY.easy };
    expect(say({ ...easy, seenAt: { 1: behind.t - 0.3 } })).toBe(true);
    expect(say({ ...easy, seenAt: { 1: behind.t - 0.8 } })).toBe(false);
  });

  it('다른 학생을 쫓는 중이면 숨는 걸 봐도 들키지 않는다', () => {
    const c0 = { x: 45, z: 5 };
    const p2 = P(2, 41, 4.5);                                         // 더 가까운 학생 2를 쫓는다
    const s1 = step1(createChaser(F, c0, 1, Math.PI), { players: [P(1, near1.x, near1.z), p2] }).state;
    expect(s1.target).toBe(2);
    expect(s1.seenAt[1]).toBeDefined();                               // 1도 보였다
    const pl = [hiddenP(1, '2-4-h1'), p2];
    const r = step1(s1, { players: pl, hid: [1] });
    expect(r.events.some((e) => e.t === 'chaserSay' || e.t === 'hideOpen')).toBe(false);
    expect(r.state.target).toBe(2);
    const { events } = run(r.state, 80, { players: pl, onTick: (_s, ev) => ev.some((e) => e.t === 'caught') });
    expect(events.map((x) => x.e)).toContainEqual({ t: 'caught', id: 2 });
    expect(events.some((x) => x.e.t === 'hideOpen')).toBe(false);
  });

  it('도착 전에 나오면 평소 추격으로 이어진다(열지 않음)', () => {
    let r = step1(seenHide(), { players: [hiddenP(1, '2-4-h1')], hid: [1] });
    r = step1(r.state, { players: [hiddenP(1, '2-4-h1')] });
    expect(r.state.open).toMatchObject({ spot: '2-4-h1', why: 'seen', left: null });
    const out = [P(1, 40.5, 6.5)];
    const r2 = step1(r.state, { players: out });
    expect(r2.state.open).toBeNull();
    expect(r2.state).toMatchObject({ mode: 'CHASE', target: 1 });
    expect(r2.events.some((e) => e.t === 'hideOpen')).toBe(false);
    const { events } = run(r2.state, 60, { players: out, onTick: (_s, ev) => ev.some((e) => e.t === 'caught') });
    expect(events.map((x) => x.e)).toContainEqual({ t: 'caught', id: 1 });
  });

  it('방송이 오면 그 은신처를 잊는다 — 여는 중이었으면 end found NO_TARGET', () => {
    const pl = [hiddenP(1, '2-4-h1')];
    const r = step1(seenHide(), { players: pl, hid: [1] });
    const early = step1(r.state, { players: pl, broadcast: '4F' });   // 도착 전
    expect(early.state).toMatchObject({ mode: 'SUSPECT', target: null, open: null });
    expect(early.events.some((e) => e.t === 'hideOpen')).toBe(false);
    const { s: opening } = run(r.state, 60, { players: pl, onTick: (_s, ev) => ev.some((e) => e.t === 'hideOpen' && e.step === 'start') });
    expect(opening.open?.left).not.toBeNull();
    const r2 = step1(opening, { players: pl, broadcast: '4F' });
    expect(r2.events).toContainEqual({ t: 'hideOpen', spot: '2-4-h1', why: 'seen', step: 'end', found: NO_TARGET });
    expect(r2.state).toMatchObject({ mode: 'SUSPECT', target: null, open: null });
    const { events } = run(r2.state, 100, { players: pl });
    expect(events.some((x) => x.e.t === 'caught' || x.e.t === 'hideOpen')).toBe(false);
  });

  it('연속 추격 한도는 걸어오는 시간부터 센다 — 넘으면 포기하고 잊는다', () => {
    const s1 = { ...seenHide(), chaseS: DIFFICULTY.normal.MAX_CHASE_SAME_S - 0.25 };
    const pl = [hiddenP(1, '2-4-h1')];
    const { s, events } = run(step1(s1, { players: pl, hid: [1] }).state, 30, { players: pl });
    expect(s.ignore[1]).toBeDefined();
    expect(s.open).toBeNull();
    expect(events.some((x) => x.e.t === 'caught')).toBe(false);
  });

  it('정원 2 은신처에서는 본 학생만 데려가고 먼저 숨은 학생은 남는다', () => {
    const W = fl.objects.find((o) => o.id === '3f-wc2-h1')!;
    const at = { x: W.pos.x + W.dir.x * 0.6, z: W.pos.z + W.dir.z * 0.6 };
    const c0 = { x: 24, z: -5 };
    const early = hiddenP(2, '3f-wc2-h1', 1, { x: at.x, z: at.z - 0.3 });
    const s1 = step1(createChaser(F, c0, 1, face(c0, at)), { players: [P(1, at.x, at.z), early] }).state;
    expect(s1.target).toBe(1);
    const pl = [hiddenP(1, '3f-wc2-h1', 5, at), early];
    const { events } = run(step1(s1, { players: pl, hid: [1] }).state, 100, { players: pl, onTick: (_s, ev) => ev.some((e) => e.t === 'caught') });
    expect(opens(events, 'end')[0]?.e).toMatchObject({ spot: '3f-wc2-h1', found: 1 });
    const caught = events.map((x) => x.e).filter((e) => e.t === 'caught');
    expect(caught).toEqual([{ t: 'caught', id: 1, line: 'foundHide' }]);
  });

  it('숨은 학생은 쫓던 중이어도 눈으로는 보이지 않는다(여는 규칙으로만 찾는다)', () => {
    const inside = center('2-4');
    const s: ChaserState = { ...createChaser(F, { x: 42, z: 0 }, 1, Math.PI / 2), mode: 'CHASE', target: 1 };
    expect(chaserSees(layout, s, P(1, inside.x, inside.z))).toBe(true);
    expect(chaserSees(layout, s, P(1, inside.x, inside.z, { state: 'hidden' }))).toBe(false);
  });
});

describe('chaser — 수색 중 한 곳 열기 (T3-69 ②)', () => {
  const doorPt = { x: 39.32, z: 0.8 };                               // 2-4 앞문 바로 밖 복도
  it('searchSpot: 반경 안 가장 가까운 은신처, 벽·닫힌 문 너머는 뺀다, 반경 0이면 없음', () => {
    expect(searchSpot(layout, F, doorPt, 8)).toBeNull();                                         // 앞문 닫힘
    expect(searchSpot(layout, F, doorPt, 8, new Map([['2-4-door1', 'open' as ObjState]]))).toBe('2-4-h1');
    expect(searchSpot(layout, F, { x: 40, z: 7 }, 4)).toBe('2-4-h1');
    expect(searchSpot(layout, F, { x: 40, z: 7 }, 0)).toBeNull();
    expect(searchSpot(layout, F, { x: 42, z: 4 }, 2)).toBeNull();                                // 반경 밖
  });

  /** 2-4반 안 (40,7)에서 학생 1을 놓친 교무부장님(학생 1은 4층으로 사라짐) */
  function lostIn24(): ChaserState {
    const c0 = { x: 43, z: 5 }, lostAt = { x: 40, z: 7 };
    const s1 = step1(createChaser(F, c0, 1, face(c0, lostAt)), { players: [P(1, lostAt.x, lostAt.z)] }).state;
    expect(s1.mode).toBe('CHASE');
    const s2 = step1(s1, { players: [P(1, 60, 0, { floor: '5F' })] }).state;
    expect(s2.mode).toBe('SEARCH');
    return s2;
  }
  const gone = P(1, 60, 0, { floor: '5F' });

  it('빈 은신처: checkHide → 1.5초 열기 → end NO_TARGET + emptyHide, 수색 한 번에 한 곳', () => {
    const { events } = run(lostIn24(), 200, { players: [gone], onTick: (s) => s.mode === 'PATROL' });
    const starts = opens(events, 'start'), ends = opens(events, 'end');
    expect(starts.map((x) => x.e)).toEqual([{ t: 'hideOpen', spot: '2-4-h1', why: 'search', step: 'start', left: CHASER.HIDE_OPEN_S }]);
    expect(ends.map((x) => x.e)).toEqual([{ t: 'hideOpen', spot: '2-4-h1', why: 'search', step: 'end', found: NO_TARGET }]);
    const all = events.map((x) => x.e);
    expect(all).toContainEqual({ t: 'chaserSay', key: 'checkHide', to: NO_TARGET });
    expect(all).toContainEqual({ t: 'chaserSay', key: 'emptyHide', to: NO_TARGET });
    expect(all.some((e) => e.t === 'caught')).toBe(false);
  });

  it('누가 있으면 한 명: 가장 늦게 들어온 학생, 무적인 학생은 없는 것으로', () => {
    const pl = [gone, hiddenP(2, '2-4-h1', 10), hiddenP(3, '2-4-h1', 20, { x: near1.x, z: near1.z - 0.3 })];
    const { events } = run(lostIn24(), 200, { players: pl, onTick: (_s, ev) => ev.some((e) => e.t === 'caught') });
    expect(opens(events, 'end')[0]?.e).toMatchObject({ why: 'search', found: 3 });
    expect(events.map((x) => x.e).filter((e) => e.t === 'caught')).toEqual([{ t: 'caught', id: 3, line: 'foundHide' }]);
    const immune = [gone, hiddenP(2, '2-4-h1', 10, near1)].map((p) => ({ ...p, immune: true }));
    const r = run(lostIn24(), 200, { players: immune, onTick: (s) => s.mode === 'PATROL' });
    expect(r.events.some((x) => x.e.t === 'caught')).toBe(false);          // 무적 학생 곁이면 열기 전에 떠난다(T5-56). 열었어도 없는 것으로
    for (const x of opens(r.events, 'end')) expect(x.e).toMatchObject({ found: NO_TARGET });
  });

  it('쫓던 학생이 그 은신처에 있으면 그 학생을 데려간다', () => {
    const pl = [hiddenP(1, '2-4-h1', 1), hiddenP(2, '2-4-h1', 20)];   // 1 = 놓친 학생(4층에서 돌아와 숨었다고 친다)
    const { events } = run(lostIn24(), 200, { players: pl, onTick: (_s, ev) => ev.some((e) => e.t === 'caught') });
    expect(events.map((x) => x.e).filter((e) => e.t === 'caught')).toEqual([{ t: 'caught', id: 1, line: 'foundHide' }]);
  });

  it('반경 0(쉬움에서 끌 때)이면 열지 않고 둘러보기만', () => {
    const s = { ...lostIn24(), tune: { ...DIFFICULTY.normal, SEARCH_OPEN_R: 0 } };
    const { events } = run(s, 200, { players: [gone, hiddenP(2, '2-4-h1', 10)], onTick: (q) => q.mode === 'PATROL' });
    expect(events.some((x) => x.e.t === 'hideOpen' || x.e.t === 'caught')).toBe(false);
  });
});

describe('chaser — 무적·포기 대상의 소리', () => {
  const s0 = createChaser(F, { x: 60, z: 0 }, 1, 0);                // +X를 본다. 소리는 뒤쪽
  it('구출 직후 무적 학생의 달리기 발소리는 듣지 않는다', () => {
    expect(step1(s0, { players: [P(1, 52, 0, { run: true, immune: true })] }).state.mode).toBe('PATROL');
  });
  it('무적·포기 대상이 낸 소리(by)는 듣지 않고, 다른 학생의 소리는 듣는다', () => {
    const noise = (by: number): ChaserNoise => ({ floor: F, pos: { x: 52, z: 0 }, kind: 'run', by });
    const pl = [P(1, 20, 0, { immune: true }), P(2, 53, 0), P(3, 54, 0)];   // 무적 학생은 멀리(곁의 소리는 아래 T5-56)
    expect(step1(s0, { players: pl, noises: [noise(1)] }).state.mode).toBe('PATROL');
    const ignoring = { ...s0, ignore: { 2: 100 } };
    expect(step1(ignoring, { players: pl, noises: [noise(2)] }).state.mode).toBe('PATROL');
    expect(step1(s0, { players: pl, noises: [noise(3)] }).state.mode).toBe('SUSPECT');
    expect(step1(s0, { players: pl, noises: [{ floor: F, pos: { x: 52, z: 0 }, kind: 'run' }] }).state.mode).toBe('SUSPECT');
  });
});

describe('chaser — 풀려난 직후 무적 학생 곁을 떠난다(T5-56)', () => {
  const R = CHASER.GRACE_AWAY_R;
  const me = P(1, 40, 0, { immune: true });
  const goTo = (s: ChaserState) => s.tasks.find((q) => q.k === 'go') as Extract<ChaserState['tasks'][number], { k: 'go' }> | undefined;

  it('곁(3m)에서 둘러보던(SUSPECT) 교무부장님은 반경 바깥으로 걸어가고, 무적 RESCUE_GRACE_S 가 끝나도 바로 잡지 않는다', () => {
    const s0 = { ...createChaser(F, { x: 43, z: 0 }, 1, Math.PI), mode: 'SUSPECT' as const, suspectAt: { floor: F, pos: { x: 40.5, z: 0 } }, tasks: [{ k: 'look' as const, left: 3 }] };
    const first = step1(s0, { players: [me] }).state;
    expect(first.mode).toBe('PATROL');
    expect(Math.hypot(goTo(first)!.to.pos.x - me.pos.x, goTo(first)!.to.pos.z - me.pos.z)).toBeGreaterThanOrEqual(R);
    const grace = run(s0, Math.round(CHASER.RESCUE_GRACE_S / DT), { players: [me] });
    expect(grace.events.some((x) => x.e.t === 'caught')).toBe(false);
    expect(grace.s.mode).not.toBe('CHASE');
    expect(Math.hypot(grace.s.pos.x - me.pos.x, grace.s.pos.z - me.pos.z)).toBeGreaterThan(R * 0.75);
    const after = run(grace.s, 10, { players: [{ ...me, immune: false }] });   // 무적이 끝난 뒤 1초
    expect(after.events.some((x) => x.e.t === 'caught')).toBe(false);
  });

  it('멀리서 무적 학생 곁으로 가려던 걸음은 반경 바깥 다른 곳으로 바꾼다. 곁이 아닌 순찰·무적 아닌 학생이면 그대로', () => {
    const toward = { ...createChaser(F, { x: 60, z: 0 }, 1, 0), tasks: [{ k: 'go' as const, to: { floor: F, pos: { x: 41, z: 0 } }, fast: false, path: null }] };
    const r = step1(toward, { players: [me] }).state;
    const to = goTo(r)!.to.pos;
    expect(Math.hypot(to.x - me.pos.x, to.z - me.pos.z)).toBeGreaterThanOrEqual(R);
    expect(to.x).toBeGreaterThan(me.pos.x);                                    // 교무부장님 쪽(+X)으로
    expect(goTo(step1(toward, { players: [{ ...me, immune: false, pos: { x: 40, z: 0 } }] }).state)!.to.pos).toEqual({ x: 41, z: 0 });
    const away = { ...toward, tasks: [{ k: 'go' as const, to: { floor: F, pos: { x: 70, z: 0 } }, fast: false, path: null }] };
    expect(goTo(step1(away, { players: [me] }).state)!.to.pos).toEqual({ x: 70, z: 0 });
  });

  it('곁(R 안)에서 그 학생 너머로 가려던 걸음(스쳐 지나감)은 교무부장님 쪽으로 바꾼다', () => {
    const past = { ...createChaser(F, { x: 48, z: 0 }, 1, Math.PI), tasks: [{ k: 'go' as const, to: { floor: F, pos: { x: 40 - R - 3, z: 0 } }, fast: false, path: null }] };
    const to = goTo(step1(past, { players: [me] }).state)!.to.pos;
    expect(to.x).toBeGreaterThan(me.pos.x + R - 0.01);
    const far = { ...past, pos: { x: 40 + R + 4, z: 0 } };                // 반경 밖에서는 그대로
    expect(goTo(step1(far, { players: [me] }).state)!.to.pos).toEqual({ x: 40 - R - 3, z: 0 });
  });

  it('다른 학생을 쫓는 중이면 끊지 않는다', () => {
    const s0 = createChaser(F, { x: 43, z: 0 }, 1, Math.PI);
    const r = step1(s0, { players: [me, P(2, 37, 0)] }).state;
    expect(r).toMatchObject({ mode: 'CHASE', target: 2 });
  });

  it('무적 학생 곁의 소리는 다른 학생 것도 듣지 않는다(곁에서 기다리지 않게), 반경 밖은 듣는다', () => {
    const s0 = createChaser(F, { x: 60, z: 0 }, 1, 0);                // +X를 본다. 소리는 뒤쪽
    const pl = [P(1, 52, 0, { immune: true }), P(3, 53, 0)];
    expect(step1(s0, { players: pl, noises: [{ floor: F, pos: { x: 53, z: 0 }, kind: 'run', by: 3 }] }).state.mode).not.toBe('SUSPECT');
    const far = [P(1, 52 - R - 1, 0, { immune: true }), P(3, 53, 0)];
    expect(step1(s0, { players: far, noises: [{ floor: F, pos: { x: 53, z: 0 }, kind: 'run', by: 3 }] }).state.mode).toBe('SUSPECT');
  });
});

describe('chaser — T1-6d 남은 버그', () => {
  it('놓친 지점에 갈 수 없어도(잠긴 방) 그 자리에서 8초 수색한다', () => {
    const F2 = '2F' as const;
    const locked = getFloor(layout, F2).objects.find((o) => o.kind === 'door' && o.state === 'locked')!;
    const s0 = createChaser(F2, { x: locked.pos.x - 3, z: 0 }, 1, 0);
    s0.mode = 'SEARCH';
    s0.lastSeen = { floor: F2, pos: roomCenter(getRoom(layout, locked.roomId)!) };
    s0.tasks = [{ k: 'go', to: s0.lastSeen, fast: true, path: null }, { k: 'arm' }];
    let armedAt = -1, patrolAt = -1, s = s0;
    for (let i = 0; i < 200; i++) {
      s = stepChaser(s, { layout, players: [], dt: DT }).state;
      if (armedAt < 0 && s.searchLeft !== null) armedAt = s.t;
      if (s.mode === 'PATROL') { patrolAt = s.t; break; }
    }
    expect(armedAt).toBeGreaterThan(0);
    expect(patrolAt - armedAt).toBeCloseTo(CHASER.SEARCH_S, 0);
  });

  it('잡은 뒤 CATCH_PAUSE_S 동안은 옆 학생이 보이거나 뛰어도 그 자리에 멈춰 있다', () => {
    const pl = [P(7, 41, 0), P(8, 45, 0, { run: true })];
    const r0 = step1(createChaser(F, { x: 40, z: 0 }, 1, 0), { players: pl });
    expect(r0.events).toContainEqual({ t: 'caught', id: 7 });
    pl[0] = P(7, 41, 0, { state: 'caught' });
    const p0 = { ...r0.state.pos };
    let s = r0.state, resumedAt = -1;
    for (let i = 0; i < 60; i++) {
      const r = step1(s, { players: pl, noises: [{ floor: F, pos: { x: 44, z: 0 }, kind: 'doorSlam', by: 8 }] });
      s = r.state;
      if (s.mode !== 'PATROL' || Math.hypot(s.pos.x - p0.x, s.pos.z - p0.z) > 1e-9 || r.events.length) { resumedAt = s.t - r0.state.t; break; }
    }
    expect(resumedAt).toBeGreaterThan(CHASER.CATCH_PAUSE_S - DT - 1e-6);
    expect(resumedAt).toBeLessThan(CHASER.CATCH_PAUSE_S + DT + 1e-6);
    expect(s.mode).toBe('CHASE');
  });

  it('블라인드가 올라가 있어도 닫힌 문짝 너머는 보이지 않는다', () => {
    const door = fl.objects.find((o) => o.id === '2-4-door1')!;
    const s = createChaser(F, { x: door.pos.x, z: -1 }, 1, Math.PI / 2);
    const p = P(1, door.pos.x, 3);
    expect(chaserSees(layout, s, p)).toBe(false);                     // 블라인드 up(기본), 문 closed(기본)
    expect(chaserSees(layout, s, p, new Map([[door.id, 'open' as ObjState]]))).toBe(true);
  });

  it('방을 정리하며 나갈 때 닫혀 있던 다른 문을 열지 않는다 (2-1 뒷문만 열림·불 켜짐)', () => {
    for (const [openId, shutId] of [['2-1-door2', '2-1-door1'], ['2-1-door1', '2-1-door2']] as const) {
      const objs = new Map<string, ObjState>([[openId, 'open'], ['2-1-light', 'on']]);
      const s0 = createChaser(F, center('2-1'), 1, 0);
      s0.tasks = [{ k: 'tidy', roomId: '2-1' }];
      const { events } = run(s0, 400, { objs, onTick: () => objs.get(openId) === 'closed' });
      expect(events.some((x) => x.e.t === 'obj' && x.e.id === shutId)).toBe(false);
      expect(objs.get('2-1-light')).toBe('off');
      expect(objs.get(openId)).toBe('closed');
    }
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
      const noises: ChaserNoise[] = i % 97 === 0 ? [{ floor: F, pos: pick(), kind: 'doorSlam' }] : [];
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

describe('chaser — 낮(DAY, P-14)', () => {
  const day = (x: number, yaw = 0) => ({ ...createChaser(F, { x, z: 0 }, 1, yaw, 'DAY'), humAt: 1e9 });   // 혼잣말은 따로 본다
  it('코앞의 학생도 쫓지도 잡지도 않고, 그 층만 순찰한다', () => {
    const { s, events } = run(day(40), 300, { players: [P(1, 40.8, 0, { run: true }), P(2, 46, 0)] });
    expect(s.mode).toBe('DAY');
    expect(s.floor).toBe(F);
    expect(events.map((x) => x.e).filter((e) => e.t === 'caught' || e.t === 'say')).toEqual([]);
  });
  it('가까이서 달리는 학생에게 dayRun — LINE_GAP_S 에 한 번, 걷기·멀리·벽 너머는 없음', () => {
    const r = step1(day(40, Math.PI), { players: [P(1, 44, 0, { run: true })] });   // 등 뒤라도 들린다
    expect(r.events).toContainEqual({ t: 'daySay', key: 'dayRun', to: 1 });
    const again = run(r.state, Math.floor(CHASER.LINE_GAP_S * 10) - 2, { players: [P(1, 44, 0, { run: true })] });
    expect(again.events.filter((x) => x.e.t === 'daySay')).toHaveLength(0);
    expect(step1(day(40), { players: [P(1, 44, 0)] }).events).toEqual([]);
    expect(step1(day(40), { players: [P(1, 40 + CHASER.DAY_SCOLD_DIST + 1, 0, { run: true })] }).events).toEqual([]);
    const c = center('2-1');
    expect(step1(day(c.x), { players: [P(1, c.x, c.z, { run: true })] }).events.filter((e) => e.t === 'daySay')).toEqual([]);
  });
  it('dayHum: 같은 층 SIGHT 안에 학생이 있으면 HUM_GAP_S ~ +JITTER 에 한 번, 없으면 없음', () => {
    const s0 = createChaser(F, { x: 40, z: 0 }, 1, 0, 'DAY');
    const hums = (pl: ChaserPlayer[]) => run(s0, 600, { players: pl }).events.filter((x) => x.e.t === 'daySay' && x.e.key === 'dayHum');
    const h = hums([P(1, 45, 0, { state: 'free' })]);
    expect(h[0]!.e).toEqual({ t: 'daySay', key: 'dayHum', to: 0 });
    for (let i = 1; i < h.length; i++) expect(h[i]!.t - h[i - 1]!.t).toBeGreaterThanOrEqual(CHASER.HUM_GAP_S - 1e-6);
    expect(hums([{ id: 1, floor: '5F', pos: { x: 45, z: 0 }, state: 'free' }])).toHaveLength(0);
  });
  it('greet: GREET_DIST 안이면 그 학생을 보고 DAY_BOW_S 동안 멈춰 합장 인사', () => {
    const r = step1(day(40), { players: [P(3, 38.5, 0)], greet: [3] });
    expect(r.events).toContainEqual({ t: 'daySay', key: 'dayBow', to: 3 });
    expect(Math.abs(Math.abs(r.state.yaw) - Math.PI)).toBeLessThan(1e-6);
    const pos = { ...r.state.pos };
    const after = run(r.state, Math.floor(CHASER.DAY_BOW_S * 10) - 1, { players: [P(3, 38.5, 0)] });
    expect(after.s.pos).toEqual(pos);
    expect(step1(day(40), { players: [P(3, 40 - CHASER.GREET_DIST - 0.5, 0)], greet: [3] }).events).toEqual([]);
  });
});

describe('chaser — 층 이동(T2-3)', () => {
  it('지금 층에 쫓을 학생이 없으면 학생이 있는 층으로 계단을 따라 간다', () => {
    const up: ChaserPlayer = { id: 1, floor: '5F', pos: { x: 60, z: 0 }, state: 'free' };
    const { s } = run(createChaser(F, center('2-3'), 2, 0), 3000, { players: [up], onTick: (q) => q.floor === '5F' });
    expect(s.floor).toBe('5F');
  });
  it('같은 층에 학생이 있거나 다른 층 학생이 쫓을 수 없으면(잡힘·졸음·무적) 그 층에 머문다', () => {
    const others: ChaserPlayer[] = [
      { id: 1, floor: '5F', pos: { x: 60, z: 0 }, state: 'caught' },
      { id: 2, floor: '5F', pos: { x: 60, z: 0 }, state: 'asleep' },
      { id: 3, floor: '5F', pos: { x: 60, z: 0 }, state: 'free', immune: true },
    ];
    expect(run(createChaser(F, center('2-3'), 2, 0), 600, { players: others }).s.floor).toBe(F);
    const far = getRoom(layout, '2-1')!;
    const mates = [...others, { id: 4, floor: '5F', pos: { x: 60, z: 0 }, state: 'free' } as ChaserPlayer, P(5, roomCenter(far).x, far.rect.z1 - 0.5, { state: 'hidden' })];
    expect(run(createChaser(F, center('2-3'), 2, 0), Math.round(CHASER.FLOOR_STAY_S / DT) - 20, { players: mates }).s.floor).toBe(F);
  });
});

describe('chaser — 층간 추격·방송 유인·보조 순찰자(T3-2)', () => {
  const stair = (f: typeof F | '4F' | '5F', i: number) => getFloor(layout, f).stairs[i]!;
  const inside = (r: { x0: number; x1: number; z0: number; z1: number }, p: Vec2) => p.x > r.x0 - 0.01 && p.x < r.x1 + 0.01 && p.z > r.z0 - 0.01 && p.z < r.z1 + 0.01;

  it('계단으로 위층에 올라간 학생을 계단을 따라 올라가 잡는다', () => {
    const g3 = stairGeom(stair(F, 1)), g4 = stairGeom(stair('4F', 1));
    const pl: ChaserPlayer[] = [P(1, g3.cx - 2, 0)];
    let s = step1(createChaser(F, { x: g3.cx + 8, z: 0 }, 1, Math.PI), { players: pl }).state;
    expect(s.mode).toBe('CHASE');
    pl[0] = { id: 1, floor: '4F', pos: { x: g4.cx, z: g4.zEntryNode }, state: 'free' };   // 계단을 올라감
    const r = run(s, 600, { players: pl, onTick: (_q, ev) => ev.some((e) => e.t === 'caught') });
    s = r.s;
    expect(r.events.map((x) => x.e)).toContainEqual({ t: 'caught', id: 1 });
    expect(s.floor).toBe('4F');
  });

  it('위층에서 계단을 내려가 반층 학생식당(아래층 소속)로 간 학생도 따라 내려간다', () => {
    const g4 = stairGeom(stair('4F', 0));
    const pl: ChaserPlayer[] = [{ id: 1, floor: '4F', pos: { x: g4.cx + 2, z: 0 }, state: 'free' }];
    const s0 = stepChaser(createChaser('4F', { x: g4.cx + 9, z: 0 }, 1, Math.PI), { layout, players: pl, dt: DT }).state;
    expect(s0.mode).toBe('CHASE');
    pl[0] = { id: 1, floor: F, pos: center('m35-cafeteria'), state: 'free' };
    const { s } = run(s0, 600, { players: pl, onTick: (q) => q.floor === F });
    expect(s.floor).toBe(F);
    expect(inside(stair(F, 0), s.pos)).toBe(true);   // 층참(반층 방 쪽 계단실 안)에서 3층이 된다
  });

  it('두 층 떨어졌거나 FOLLOW_S 가 지나면 따라가지 않고 그 층에서 수색한다', () => {
    const g3 = stairGeom(stair(F, 1)), g5 = stairGeom(stair('5F', 1));
    const pl: ChaserPlayer[] = [P(1, g3.cx - 2, 0)];
    const s0 = step1(createChaser(F, { x: g3.cx + 8, z: 0 }, 1, Math.PI), { players: pl }).state;
    pl[0] = { id: 1, floor: '5F', pos: { x: g5.cx, z: g5.zEntryNode }, state: 'free' };
    const r = run(s0, 100, { players: pl });
    expect(r.s.floor).toBe(F);
    expect(r.s.mode).toBe('SEARCH');
  });

  it('방송: 그 층으로 빠르게 가서 LURE_STAY_S 동안 머물고, 가는 동안 소리는 듣지 않는다', () => {
    const r0 = step1(createChaser(F, center('2-3'), 2, 0), { broadcast: '1F' });
    expect(r0.state.mode).toBe('SUSPECT');
    expect(r0.events).toContainEqual({ t: 'say', key: 'suspect' });
    expect(r0.state.lure).toEqual({ floor: '1F', until: null });
    const pl: ChaserPlayer[] = [{ id: 9, floor: '5F', pos: { x: 60, z: 0 }, state: 'free' }];   // 학생은 다른 층에만
    let ran = 0;
    const r = run(r0.state, 1200, {
      players: pl,
      noises: (t) => (t < 3 ? [{ floor: F, pos: { x: center('2-3').x + 3, z: 0 }, kind: 'run' }] : []),
      onTick: (q) => { ran++; return q.lure?.until !== null && q.lure !== null; },
    });
    expect(r.s.floor).toBe('1F');
    expect(r.s.suspectAt?.floor).toBe('1F');
    expect(ran * DT).toBeLessThan(60);
    const stay = run(r.s, Math.round((CHASER.FLOOR_STAY_S - 2) / DT), { players: pl });
    expect(stay.s.floor).toBe('1F');                     // 학생이 없어도 머문다
    const after = run(stay.s, 3000, { players: pl, onTick: (q) => q.floor === '5F' });
    expect(after.s.floor).toBe('5F');                    // 머문 뒤에는 학생이 있는 층으로
  });

  it('방송을 받고 가다가 눈앞의 학생은 쫓는다(유인 취소)', () => {
    const s0 = step1(createChaser(F, { x: 40, z: 0 }, 1, 0), { broadcast: '1F' }).state;
    const r = step1(s0, { players: [P(3, 45, 0)] });
    expect(r.state.mode).toBe('CHASE');
    expect(r.state.lure).toBeNull();
  });

  it('보조 순찰자: 보면 부르기만 하고(HELPER_CALL_GAP_S 에 한 번) 쫓지도 잡지도 않는다', () => {
    const h0 = createChaser(F, { x: 40, z: 0 }, 1, 0, 'PATROL', 'helper');
    const pl = [P(4, 41, 0)];
    const r = run(h0, 200, { players: pl });
    const ev = r.events.map((x) => x.e);
    expect(ev.some((e) => e.t === 'caught')).toBe(false);
    const calls = ev.filter((e) => e.t === 'call');
    expect(calls[0]).toEqual({ t: 'call', at: { floor: F, pos: { x: 41, z: 0 } }, id: 4 });
    expect(calls.length).toBeLessThanOrEqual(Math.ceil((200 * DT) / CHASER.HELPER_CALL_GAP_S));
    expect(r.s.mode).toBe('PATROL');
    expect(step1(h0, { broadcast: '1F' }).state.lure).toBeNull();   // 방송은 교무부장님만
  });

  it('교무부장님은 보조 순찰자가 부른 곳(다른 층도)으로 확인하러 간다', () => {
    const at = { floor: '4F' as const, pos: { x: 60, z: 0 } };
    const r0 = step1(createChaser(F, center('2-3'), 2, 0), { calls: [at] });
    expect(r0.state.mode).toBe('SUSPECT');
    expect(r0.state.suspectAt).toEqual(at);
    const { s } = run(r0.state, 2000, { onTick: (q) => q.floor === '4F' && Math.hypot(q.pos.x - 60, q.pos.z) < 1 });
    expect(s.floor).toBe('4F');
  });

  it('보조 순찰자는 교무부장님 층(avoid)을 비워 두고 학생이 있는 다른 층으로 간다', () => {
    const pl: ChaserPlayer[] = [{ id: 1, floor: F, pos: { x: 100, z: 0 }, state: 'hidden' }, { id: 2, floor: '5F', pos: { x: 60, z: 0 }, state: 'hidden' }];
    const { s } = run(createChaser(F, center('2-3'), 3, 0, 'PATROL', 'helper'), 3000, { players: pl, extra: { avoid: F }, onTick: (q) => q.floor === '5F' });
    expect(s.floor).toBe('5F');
  });
});

describe('chaser — 층 고르기(GDD 5절 P-24)', () => {
  const hid = (id: number, floor: ChaserPlayer['floor'], x = 60): ChaserPlayer => ({ id, floor, pos: { x, z: 0 }, state: 'hidden' });
  it('학생이 있는 층에는 FLOOR_STAY_S 머문 뒤 학생이 있는 다른 층으로 간다', () => {
    const pl = [hid(1, F, 100), hid(2, '5F')];
    const a = run(createChaser(F, center('2-3'), 2, 0), Math.round(CHASER.FLOOR_STAY_S / DT) - 10, { players: pl });
    expect(a.s.floor).toBe(F);
    const b = run(a.s, 2000, { players: pl, onTick: (q) => q.floor === '5F' });
    expect(b.s.floor).toBe('5F');
    expect(b.s.floorSince).toBeCloseTo(b.s.t);
  });
  it('가중 무작위: 지금 층은 빼고 학생 있는 층들 중에서 고른다(시드마다 다르다)', () => {
    const pl = [hid(1, F, 100), hid(2, '4F'), hid(3, '5F')];
    const seen = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      const s0 = { ...createChaser(F, center('2-3'), seed, 0), floorSince: -CHASER.FLOOR_STAY_S };
      const go = step1(s0, { players: pl }).state.tasks.find((q) => q.k === 'go' && q.hop);
      if (go && go.k === 'go') seen.add(go.to.floor);
    }
    expect([...seen].sort()).toEqual(['4F', '5F']);
  });
  it('밤 첫 1분: avoid(5층)는 후보에서 빼고, 학생이 5층에만 있으면 4층으로 가서 머문다', () => {
    const pl = [hid(1, '5F'), hid(2, '5F', 80)];
    const r = run(createChaser('2F', { x: 60, z: 0 }, 1, 0), 900, { players: pl, extra: { avoid: '5F' } });
    expect(r.s.floor).toBe('4F');
  });
  it('추격·수색 중이면 +FLOOR_STAY_EXTRA_S 까지 기다리고, 그 뒤에는 옮긴다', () => {
    const pl = [hid(2, '5F')];
    const base = { ...createChaser(F, center('2-3'), 1, 0), mode: 'SEARCH' as const, searchLeft: 5, lostAt: 0 };
    const hop = (since: number) => step1({ ...base, floorSince: since }, { players: pl }).state.tasks.some((q) => q.k === 'go' && q.hop);
    expect(hop(-CHASER.FLOOR_STAY_S - 1)).toBe(false);
    expect(hop(-CHASER.FLOOR_STAY_S - CHASER.FLOOR_STAY_EXTRA_S - 1)).toBe(true);
  });
  it("들린 엘리베이터 '딩'은 머무는 시간을 새로 센다", () => {
    const s0 = { ...createChaser(F, { x: 60, z: 0 }, 1, Math.PI), t: 50, floorSince: 0 };
    const r = step1(s0, { players: [hid(1, F, 100)], noises: [{ floor: F, pos: { x: 70, z: 0 }, kind: 'elevator' }] });
    expect(r.state.floorSince).toBeCloseTo(r.state.t);
  });
});

describe("chaser — 엘리베이터 '딩'(Q-9, GDD 5절)", () => {
  const hid = (id: number, floor: ChaserPlayer['floor'], x = 100): ChaserPlayer => ({ id, floor, pos: { x, z: 0 }, state: 'hidden' });
  const ding = (floor: ChaserPlayer['floor'], x: number, z = 0): ChaserNoise => ({ floor, pos: { x, z }, kind: 'elevator' });
  const button = (f: ChaserPlayer['floor']) => getFloor(layout, f).objects.find((o) => o.kind === 'elevatorCall')!;

  it('체류 재시작은 한 방문에 한 번 — 두 번째 딩은 확인하러 오기만 한다', () => {
    const s0 = { ...createChaser(F, { x: 60, z: 0 }, 1, Math.PI), t: 50, floorSince: 0 };
    const a = step1(s0, { players: [hid(1, F)], noises: [ding(F, 70)] });
    expect(a.state.floorSince).toBeCloseTo(a.state.t);
    expect(a.state.mode).toBe('SUSPECT');
    expect(a.state.dingStay).toBe(true);
    // 확인을 마치고 순찰로 돌아온 뒤 다시 딩: 의심해서 오지만 머무는 시간은 그대로
    const back = { ...a.state, mode: 'PATROL' as const, tasks: [], suspectAt: null, t: 80 };
    const b = step1(back, { players: [hid(1, F)], noises: [ding(F, 70)] });
    expect(b.state.mode).toBe('SUSPECT');
    expect(b.state.floorSince).toBeCloseTo(a.state.floorSince);
    expect(b.state.tasks[0]).toMatchObject({ k: 'go', to: { floor: F, pos: { x: 70, z: 0 } } });
  });

  it('층을 옮기면 새 방문 — 그 층의 딩은 다시 한 번 체류를 새로 센다', () => {
    const s0 = { ...createChaser(F, center('2-3'), 2, 0), floorSince: -CHASER.FLOOR_STAY_S - 1, dingStay: true };
    const pl = [hid(2, '4F', 60)];
    const moved = run(s0, 3000, { players: pl, onTick: (q) => q.floor === '4F' }).s;
    expect(moved.floor).toBe('4F');
    expect(moved.dingStay).toBe(false);
    const later = { ...moved, mode: 'PATROL' as const, tasks: [], pos: { ...button('4F').pos }, t: moved.t + 30 };
    const r = step1(later, { players: pl, noises: [ding('4F', button('4F').pos.x, button('4F').pos.z)] });
    expect(r.state.floorSince).toBeCloseTo(r.state.t);
    expect(r.state.dingStay).toBe(true);
  });

  it('추격 중에는 딩이 추격을 끊지 못하고 체류도 새로 세지 않는다', () => {
    const pl = [P(7, 46, 0)];
    const c = { ...step1({ ...createChaser(F, { x: 40, z: 0 }, 1, 0), t: 50, floorSince: 10 }, { players: pl }).state };
    expect(c.mode).toBe('CHASE');
    const r = step1(c, { players: pl, noises: [ding(F, 45, 0)] });
    expect(r.state.mode).toBe('CHASE');
    expect(r.state.target).toBe(7);
    expect(r.state.floorSince).toBe(10);
    expect(r.state.dingStay).toBe(false);
  });

  it('다른 층의 딩은 무시(가까운 바로 위층이어도) — 계단실 안의 교무부장님은 지금 속한 층의 딩만 듣는다', () => {
    const b = button(F);
    const st = fl.stairs.slice().sort((p, q) => Math.hypot(stairGeom(p).cx - b.pos.x, (p.z0 + p.z1) / 2 - b.pos.z)
      - Math.hypot(stairGeom(q).cx - b.pos.x, (q.z0 + q.z1) / 2 - b.pos.z))[0]!;
    const inStair = { x: stairGeom(st).cx, z: (st.z0 + st.z1) / 2 };
    expect(Math.hypot(inStair.x - b.pos.x, inStair.z - b.pos.z)).toBeLessThan(20);   // 승강로 바로 옆 계단실
    const s0 = { ...createChaser(F, inStair, 1, 0), t: 50, floorSince: 10 };
    const up = button('4F');
    const other = step1(s0, { players: [hid(1, F)], noises: [ding('4F', up.pos.x, up.pos.z)] });
    expect(other.state.mode).toBe('PATROL');
    expect(other.state.floorSince).toBe(10);
    const same = step1(s0, { players: [hid(1, F)], noises: [ding(F, b.pos.x, b.pos.z)] });
    expect(same.state.mode).toBe('SUSPECT');
    expect(same.state.floorSince).toBeCloseTo(same.state.t);
  });

  it('같은 층이어도 20m 밖이면 무시', () => {
    const s0 = { ...createChaser(F, { x: 40, z: 0 }, 1, 0), t: 50, floorSince: 10 };
    const r = step1(s0, { players: [hid(1, F)], noises: [ding(F, 40 + 20.5)] });
    expect(r.state.mode).toBe('PATROL');
    expect(r.state.floorSince).toBe(10);
  });
});

describe('chaser — 추격 중 층 옮기기(+EXTRA)', () => {
  it('+FLOOR_STAY_EXTRA_S 가 지나 끊고 떠나는 층에서는 새로 쫓지도 소리를 듣지도 않는다', () => {
    const pl: ChaserPlayer[] = [P(1, 46, 0), { id: 2, floor: '5F', pos: { x: 60, z: 0 }, state: 'hidden' }];
    const s0 = { ...createChaser(F, { x: 40, z: 0 }, 1, 0), mode: 'SEARCH' as const, searchLeft: 5, target: 9, floorSince: -CHASER.FLOOR_STAY_S - CHASER.FLOOR_STAY_EXTRA_S - 1 };
    const r = step1(s0, { players: pl, noises: [{ floor: F, pos: { x: 42, z: 0 }, kind: 'run' }] });
    expect(r.state.mode).toBe('PATROL');
    expect(r.state.leaving).toBe(F);
    expect(r.state.tasks.some((q) => q.k === 'go' && q.hop)).toBe(true);
    const r2 = step1(r.state, { players: pl, noises: [{ floor: F, pos: { x: 42, z: 0 }, kind: 'run' }] });
    expect(r2.state.mode).toBe('PATROL');
  });
});

describe('chaser — 3단계 리뷰(T3-10)', () => {
  it('② 1f-admin: 별동 쪽에서 두 문을 닫고 나와도 같은 문을 다시 열며 왕복하지 않는다', () => {
    const objs = new Map<string, ObjState>([['1f-admin-door1', 'open'], ['1f-admin-door2', 'open']]);
    const s0 = { ...createChaser('1F', center('1f-door-w'), 1, 0), own: ['1f-admin-door1', '1f-admin-door2'] };
    const pl: ChaserPlayer[] = [{ id: 1, floor: '1F', pos: { x: 60, z: 0 }, state: 'hidden' }];
    const r = run(s0, 600, { players: pl, objs, extra: { avoid: '2F' } });
    const opens = r.events.filter((q) => q.e.t === 'obj' && q.e.state === 'open').map((q) => (q.e as { id: string }).id);
    for (const id of ['1f-admin-door1', '1f-admin-door2']) expect(opens.filter((x) => x === id).length).toBeLessThanOrEqual(1);
    expect(r.s.own.filter((id) => id.startsWith('1f-admin'))).toEqual([]);
  });
  /** 체류가 끝나 5층으로 떠나는 길(복도 40 에서 출발) */
  const leavingNow = () => {
    const far: ChaserPlayer = { id: 2, floor: '5F', pos: { x: 60, z: 0 }, state: 'hidden' };
    const r = step1({ ...createChaser(F, { x: 40, z: 0 }, 1, 0), floorSince: -CHASER.FLOOR_STAY_S - 1 }, { players: [far] });
    expect(r.state.leaving).toBe(F);
    expect(r.state.tasks.some((q) => q.k === 'go' && q.hop)).toBe(true);
    return { s: { ...r.state, yaw: 0 }, far };
  };
  it('③ 떠나는 길(leaving)에 멀리 보인 학생 때문에 hop 을 취소하지 않는다', () => {
    const { s, far } = leavingNow();
    const r = step1(s, { players: [far, P(1, 40 + CHASER.LEAVE_SEE_R + 1, 0)] });
    expect(r.state.mode).toBe('PATROL');
    expect(r.state.tasks.some((q) => q.k === 'go' && q.hop)).toBe(true);
  });
  it('떠나는 길이라도 가까이서 마주친 학생은 쫓아가 잡고, 그다음 다시 떠난다 (T5-90)', () => {
    const { s, far } = leavingNow(), pl = [far, P(1, 44, 0)];
    const r = step1(s, { players: pl });
    expect(r.state.mode).toBe('CHASE');
    expect(r.events).toContainEqual({ t: 'say', key: 'chaseStart' });
    const c = run(r.state, 60, { players: pl });
    expect(c.events.some((q) => q.e.t === 'caught' && q.e.id === 1)).toBe(true);
    const after = run(c.s, 60, { players: [far] });
    expect(after.s.leaving ?? after.s.floor).toBe(F);
    expect(after.s.tasks.some((q) => q.k === 'go' && q.hop)).toBe(true);
  });
  it('마주쳐 쫓는 것은 한 번 떠나는 동안 LEAVE_CHASES 번까지, 스칠 만큼 가까우면 언제나 (T5-90)', () => {
    const { s, far } = leavingNow(), used = { ...s, leaveN: CHASER.LEAVE_CHASES };
    expect(step1(used, { players: [far, P(1, 44, 0)] }).state.mode).toBe('PATROL');
    expect(step1(used, { players: [far, P(1, 40 + CHASER.LEAVE_TOUCH_R - 0.3, 0)] }).state.mode).toBe('CHASE');
  });
  it('시간이 다 돼 끊은 추격의 학생은 떠나는 길에 다시 쫓지 않는다 (T5-90)', () => {
    const far: ChaserPlayer = { id: 2, floor: '5F', pos: { x: 60, z: 0 }, state: 'hidden' }, pl = [far, P(1, 44, 0)];
    const s0 = { ...createChaser(F, { x: 40, z: 0 }, 1, 0), mode: 'CHASE' as const, target: 1, chaseS: 3, floorSince: -CHASER.FLOOR_STAY_S - CHASER.FLOOR_STAY_EXTRA_S - 1 };
    const r = step1(s0, { players: pl });
    expect(r.state.leaving).toBe(F);
    expect(step1({ ...r.state, yaw: 0 }, { players: pl }).state.mode).toBe('PATROL');
  });
  it('계단으로 막 온 층에서는 바로 옆 학생도 알아보고, 잠시 뒤에는 앞만 본다 (T5-90)', () => {
    const p = P(1, 40, 0), at = (o: Partial<ChaserState>) => chaserSees(layout, { ...createChaser(F, { x: 43, z: 0 }, 1, Math.PI / 2), t: 50, ...o }, p);   // 3m 옆(90도)
    expect(at({ arrived: true, floorSince: 48 })).toBe(true);
    expect(at({ arrived: true, floorSince: 50 - CHASER.ARRIVE_LOOK_S - 1 })).toBe(false);
    expect(at({ arrived: false, floorSince: 48 })).toBe(false);                                     // 판을 시작한 층
    expect(chaserSees(layout, { ...createChaser(F, { x: 40 + CHASER.ARRIVE_LOOK_R + 1, z: 0 }, 1, Math.PI / 2), t: 50, arrived: true, floorSince: 48 }, p)).toBe(false);
  });
  it('③ 떠나던 층으로 방송 유인을 받으면 leaving 을 지운다', () => {
    const pl: ChaserPlayer[] = [{ id: 2, floor: '5F', pos: { x: 60, z: 0 }, state: 'hidden' }];
    const s0 = { ...createChaser(F, { x: 40, z: 0 }, 1, 0), floorSince: -CHASER.FLOOR_STAY_S - 1 };
    const a = step1(s0, { players: pl });
    expect(a.state.leaving).toBe(F);
    const b = step1(a.state, { players: pl, broadcast: F });
    expect(b.state.leaving).toBeNull();
  });
  it('③ 여러 층을 건너는 동안 계단실만 지난 층은 다녀간 층(lastOn)으로 치지 않는다', () => {
    const pl: ChaserPlayer[] = [{ id: 2, floor: '6F', pos: { x: 60, z: 0 }, state: 'hidden' }];
    const s0 = { ...createChaser('2F', center('2-3') ?? { x: 40, z: 0 }, 1, 0), floorSince: -CHASER.FLOOR_STAY_S - 1 };
    const r = run(s0, 3000, { players: pl, onTick: (q) => q.floor === '6F' });
    expect(r.s.floor).toBe('6F');
    expect(r.s.lastOn['2F']).toBeDefined();
    for (const f of ['3F', '4F', '5F'] as const) expect(r.s.lastOn[f]).toBeUndefined();
  });
  it('③ 반층 계단실에서 내려가다 다시 길을 찾아도 위층 계단참으로 순간이동하지 않는다', () => {
    const st = getFloor(layout, '3F').stairs[0]!, g = stairGeom(st);
    // 3층에서 2층으로 내려가는 계단 중간(3층 소속 아래 반층 = 2층 소유 층참 아래)
    let s = { ...createChaser('3F', { x: g.xDown, z: g.zFlightNode }, 1, 0), lvl: -CHASER_MEZZ / 2 };
    const goal = { floor: '2F' as const, pos: { x: 40, z: 0 } };
    s = { ...s, tasks: [{ k: 'go', to: goal, fast: false, path: null }] };
    let prev: ChaserState;
    for (let i = 0; i < 300 && s.floor !== '2F'; i++) {
      const r = step1(s, { players: [] });
      if (i % 3 === 0) r.state.tasks = [{ k: 'go', to: goal, fast: false, path: null }];   // 자주 다시 길찾기
      prev = s; s = r.state;
      expect(Math.hypot(s.pos.x - prev.pos.x, s.pos.z - prev.pos.z)).toBeLessThan(1);
      const y = (q: ChaserState) => FLOOR_INDEX[q.floor] * WORLD.FLOOR_H + q.lvl;   // 절대 높이(층이 바뀌어도 이어져야 한다)
      expect(Math.abs(y(s) - y(prev))).toBeLessThanOrEqual(CHASER_MEZZ / 2 + 1e-6);
    }
    expect(s.floor).toBe('2F');
  });
});

// ───────────── T5-42 표적 바꾸기 (GDD 5절) ─────────────
describe('chaser — 표적 바꾸기(T5-42, GDD 5절)', () => {
  const HOME = { x: 40, z: 0 };
  /** 복도 (40,0)에서 동쪽을 보며 학생 1을 쫓기 시작한 교무부장님 */
  const chasing = (tune: ChaserState['tune'] = DIFFICULTY.normal, at = 50): ChaserState =>
    step1(createChaser(F, HOME, 1, 0, 'PATROL', 'main', tune), { players: [P(1, at, 0)] }).state;
  /** 매 틱 교무부장님을 HOME 에 붙들어 두고(복도 끝에 닿지 않게) layout(s) 자리의 학생들로 돌린다. 표적이 바뀐 시각을 모은다 */
  function hold(s0: ChaserState, seconds: number, layoutOf: (s: ChaserState) => ChaserPlayer[]) {
    let s = s0;
    const switches: { t: number; to: number | null }[] = [];
    const says: number[] = [];
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      const pin: ChaserState = { ...s, pos: { ...HOME }, yaw: 0, tasks: [] };
      const r = stepChaser(pin, { layout, players: layoutOf(pin), dt: DT });
      if (r.state.target !== s.target && r.state.target !== null) switches.push({ t: r.state.t, to: r.state.target });
      if (r.events.some((e) => e.t === 'say' && e.key === 'chaseStart')) says.push(r.state.t);
      s = r.state;
    }
    return { s, switches, says };
  }
  /** 지금 표적은 10m 앞, 다른 학생은 2m 앞을 가로지른다 */
  const cross = (s: ChaserState) => { const t = s.target ?? 1, o = t === 1 ? 2 : 1; return [P(t, 50, 0), P(o, 42, 0.3)]; };

  it('A를 쫓는 중 B가 2m 앞을 가로지르면 0.4초 뒤 B로 — chaseStart, 연속 추격 한도 새로', () => {
    const s1 = chasing();
    expect(s1).toMatchObject({ mode: 'CHASE', target: 1 });
    const t0 = s1.t;
    const { s, switches, says } = hold(s1, 1, cross);
    expect(switches).toHaveLength(1);
    expect(switches[0]!.to).toBe(2);
    expect(switches[0]!.t - (t0 + DT)).toBeCloseTo(CHASER.SWITCH_HOLD_S, 5);   // 처음 본 틱에서 0.4초 뒤
    expect(says).toEqual([switches[0]!.t]);
    expect(s).toMatchObject({ mode: 'CHASE', target: 2, swN: 1 });
    expect(s.chaseS).toBeLessThan(1);
  });

  it('B가 0.4초 안에 벗어나면 그대로', () => {
    let n = 0;
    const { switches } = hold(chasing(), 1, (s) => (n++ < 3 ? cross(s) : [P(1, 50, 0)]));
    expect(switches).toHaveLength(0);
  });

  it('B가 6m(SWITCH_R 밖)이면 그대로 — 어려움(5m)에서도', () => {
    const far = (s: ChaserState) => [P(s.target ?? 1, 50, 0), P(2, 46, 0.3)];
    expect(hold(chasing(), 2, far).switches).toHaveLength(0);
    expect(hold(chasing(DIFFICULTY.hard), 2, far).switches).toHaveLength(0);
  });

  it('표적이 이미 가까우면(0.7배 넘음) 바꾸지 않는다 — 뭉쳐 달아나는 학생 사이에서 오락가락하지 않게', () => {
    const pack = (s: ChaserState) => { const t = s.target ?? 1; return [P(t, 43, 0), P(t === 1 ? 2 : 1, 42.5, 0.3)]; };
    expect(hold(chasing(DIFFICULTY.normal, 43), 2, pack).switches).toHaveLength(0);
  });

  it('바꾼 뒤 3초는 다시 안 바꾸고, 한 추격의 세 번째 가로막기는 무시', () => {
    const { switches } = hold(chasing(), 12, cross);
    expect(switches.map((x) => x.to)).toEqual([2, 1]);
    expect(switches[1]!.t - switches[0]!.t).toBeGreaterThanOrEqual(CHASER.SWITCH_GAP_S - 1e-6);
  });

  it('추격이 끝나면(수색·순찰) 횟수를 새로 센다', () => {
    const { s } = hold(chasing(), 6, cross);
    expect(s.swN).toBe(CHASER.SWITCH_MAX);
    const lost = step1(s, { players: [] }).state;                     // 다 사라짐 → 수색
    expect(lost.mode).toBe('SEARCH');
    expect(lost.swN).toBe(0);
  });

  it('후보가 아닌 학생: 무적·숨은 학생·잡힌 학생은 코앞에 있어도 바꾸지 않는다', () => {
    for (const extra of [{ immune: true }, { state: 'hidden', hide: '2-4-h1' }, { state: 'caught' }] as Partial<ChaserPlayer>[]) {
      const { switches } = hold(chasing(), 1.5, (s) => [P(s.target ?? 1, 50, 0), P(2, 42, 0.3, extra)]);
      expect(switches).toHaveLength(0);
    }
  });

  it('쉬움: 바꾸면 들킨 순간 1초 멈칫(SUSPECT) 뒤 새 표적을 쫓는다, SWITCH_R 3m', () => {
    const crossE = (s: ChaserState) => { const t = s.target ?? 1, o = t === 1 ? 2 : 1; return [P(t, 48, 0), P(o, 42.5, 0.3)]; };
    const easyChase = () => hold(chasing(DIFFICULTY.easy, 48), DIFFICULTY.easy.SPOT_PAUSE_S + 0.1, () => [P(1, 48, 0)]).s;   // 처음 들킨 멈칫을 지나
    const s1 = easyChase();
    expect(s1).toMatchObject({ mode: 'CHASE', target: 1 });
    const r = hold(s1, 0.6, crossE);
    expect(r.switches.map((x) => x.to)).toEqual([2]);
    expect(r.s).toMatchObject({ mode: 'SUSPECT', target: 2, spot: { id: 2 } });
    const r2 = hold(r.s, DIFFICULTY.easy.SPOT_PAUSE_S + 0.2, crossE);
    expect(r2.s).toMatchObject({ mode: 'CHASE', target: 2, swN: 1 });
    // 3.5m 는 쉬움 SWITCH_R(3m) 밖
    expect(hold(easyChase(), 1.5, (s) => [P(s.target ?? 1, 48, 0), P(2, 43.5, 0.3)]).switches).toHaveLength(0);
  });

  it('보는 앞에서 숨은 학생의 은신처로 가는 길에 다른 학생이 코앞을 막으면 그 학생을 쫓고 은신처는 잊는다', () => {
    const r = step1(seenHide(), { players: [hiddenP(1, '2-4-h1')], hid: [1] });
    expect(r.state.open).toMatchObject({ spot: '2-4-h1', why: 'seen', left: null });
    let s = r.state, events: ChaserEvent[] = [];
    for (let i = 0; i < 6; i++) {                                       // 교무부장님 바로 앞(이동 방향), 은신처까지 거리의 0.6배에 학생 2
      expect(s.open).toMatchObject({ why: 'seen', left: null });       // 아직 은신처로 걸어가는 중
      const k = 0.6 * Math.hypot(near1.x - s.pos.x, near1.z - s.pos.z);
      const fwd = { x: s.pos.x + Math.cos(s.yaw) * k, z: s.pos.z + Math.sin(s.yaw) * k };
      const st = stepChaser(s, { layout, players: [hiddenP(1, '2-4-h1'), P(2, fwd.x, fwd.z)], dt: DT });
      s = st.state; events = events.concat(st.events);
      if (s.target !== 1) break;
    }
    // 바꾼 틱에 바로 잡았을 수도 있다(코앞이라) — 어느 쪽이든 은신처는 잊었고 열지 않았다
    expect(events).toContainEqual({ t: 'say', key: 'chaseStart' });
    expect(s.open).toBeNull();
    expect(s.target === 2 || events.some((e) => e.t === 'caught' && e.id === 2)).toBe(true);
    expect(events.some((e) => e.t === 'hideOpen')).toBe(false);
  });

  it('은신처를 여는 1.5초 동안에는 바꾸지 않는다', () => {
    const pl = [hiddenP(1, '2-4-h1')];
    const r = step1(seenHide(), { players: pl, hid: [1] });
    const { s: opening } = run(r.state, 60, { players: pl, onTick: (_s, ev) => ev.some((e) => e.t === 'hideOpen' && e.step === 'start') });
    expect(opening.open?.left).not.toBeNull();
    const fwd = { x: opening.pos.x + Math.cos(opening.yaw) * 0.9, z: opening.pos.z + Math.sin(opening.yaw) * 0.9 };
    const { events } = run(opening, 20, { players: [...pl, P(2, fwd.x, fwd.z)], onTick: (_s, ev) => ev.some((e) => e.t === 'caught') });
    expect(events.map((x) => x.e)).toContainEqual({ t: 'caught', id: 1, line: 'foundHide' });
    expect(events.some((x) => x.e.t === 'say' && x.e.key === 'chaseStart')).toBe(false);
  });
});

describe('chaser — 흔적은 한 번만 살핀다 (T5-121)', () => {
  it('학생이 열어 둔 교실 문: 들어가 보고 닫은 뒤 같은 방에 다시 들어가지 않는다', () => {
    const door = fl.objects.find((o) => o.kind === 'door' && o.roomId === '2-1')!, objs = new Map<string, ObjState>([[door.id, 'open']]);
    let looks = 0, on = false;
    run(createChaser(F, { x: door.pos.x - 8, z: 0 }, 3, 0), 700, { objs, players: [P(1, 100, 0, { state: 'hidden' })], onTick: (s) => { const now = s.tasks.some((t) => t.k === 'tidy' && t.roomId === '2-1'); if (now && !on) looks++; on = now; } });
    expect(objs.get(door.id) ?? 'closed').toBe('closed'); expect(looks).toBe(1);
  });
});
