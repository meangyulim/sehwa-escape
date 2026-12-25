import { describe, expect, it } from 'vitest';
import { LOOKS, lookOf, lookOfId, packLook, readLook, type Look } from './look';

describe('학생의 모습 (T5-118)', () => {
  it('고를 수 있는 것은 모두 숫자 하나로 갔다가 그대로 돌아온다', () => {
    const seen = new Set<number>();
    for (let hair = 0; hair < LOOKS.hair; hair++) for (let tone = 0; tone < LOOKS.tone; tone++) for (let deco = 0; deco < LOOKS.deco; deco++) for (let hoodie = 0; hoodie < LOOKS.hoodie; hoodie++) {
      const l = { hair, tone, deco, hoodie } as Look, n = packLook(l); expect(readLook(n)).toEqual(l); expect(n).toBeLessThan(256); seen.add(n);
    }
    expect(seen.size).toBe(LOOKS.hair * LOOKS.tone * LOOKS.deco * LOOKS.hoodie);
  });
  it('없는 값은 받지 않는다', () => { for (const bad of [undefined, null, '3', -1, 1.5, 256, NaN, 3, 3 << 6]) expect(readLook(bad)).toBeNull(); });
  it('고르지 않았으면 id 로 정한다: 늘 같고, 골랐으면 고른 대로', () => {
    for (let id = 1; id <= 40; id++) { expect(readLook(packLook(lookOfId(id)))).toEqual(lookOfId(id)); expect(lookOf({ id })).toEqual(lookOfId(id)); }
    const mine: Look = { hair: 1, tone: 2, deco: 1, hoodie: 2 }; expect(lookOf({ id: 7, look: packLook(mine) })).toEqual(mine);
  });
  it('조를 번갈아 채워도 한 조에 머리 모양이 섞인다', () => {
    for (const teams of [4, 5, 6]) for (let t = 0; t < teams; t++) { const s = new Set<number>(); for (let id = 1 + t; id <= 30; id += teams) s.add(lookOfId(id).hair); expect(s.size).toBeGreaterThan(1); }
  });
});
