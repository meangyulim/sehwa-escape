import { describe, expect, it } from 'vitest';
import { simulate } from './simFloors';

describe('여러 층 시뮬(T3-2) — 짧은 판', () => {
  it('봇 30명 5분: 끼임 0, 교무부장님이 여러 층을 돈다', () => {
    const r = simulate(1, { bots: 30, minutes: 5 });
    expect(r.stuckSeconds).toBe(0);
    expect(Object.keys(r.floorTime).length).toBeGreaterThanOrEqual(3);
    expect(r.gaps.length).toBeGreaterThan(0);
  });
});

describe('퍼즐 앞 서 있기(T4-6) — 짧은 판', () => {
  it('standS 20: 봇이 퍼즐 방에 서 있고, 끼임 0', () => {
    const r = simulate(1, { bots: 30, minutes: 5, standS: 20 });
    expect(r.stands).toBeGreaterThan(0);
    expect(r.stuckSeconds).toBe(0);
    expect(r.standCatchesPerBot).toBeLessThanOrEqual(r.catchesPerBot);
  });
  it('standS 0(기본)이면 서 있기 없음', () => {
    expect(simulate(1, { bots: 10, minutes: 2 }).stands).toBe(0);
  });
});

describe('틴트 봐주기(T5-34) — 짧은 판', () => {
  it('tint 0.5: 봐주기가 일어나고 잡힘 사건 = 교무실행 + 봐주기, 틴트 없는 판은 봐주기 0', () => {
    const r = simulate(1, { bots: 30, minutes: 8, difficulty: 'easy', tint: 0.5 });
    expect(r.sparesPerBot).toBeGreaterThan(0);
    expect(r.catchesPerBot).toBeCloseTo(r.officePerBot + r.sparesPerBot, 9);
    expect(r.stuckSeconds).toBe(0);
    expect(simulate(1, { bots: 10, minutes: 2 }).sparesPerBot).toBe(0);
  });
});

describe('문 왕복 끼임(T5-59) — 6F 자기주도학습실 문', () => {
  it('예전에 왕복하던 판(보통 #3·어려움 #11·쉬움 #8): 문 왕복 0', () => {
    for (const [seed, difficulty] of [[3, 'normal'], [11, 'hard'], [8, 'easy']] as const) {
      const r = simulate(seed, { difficulty });
      expect(r.loopDoors).toEqual({});
      expect(r.doorLoopSeconds).toBe(0);
    }
  });
});
