import { describe, expect, it } from 'vitest';
import type { PuzzleDef } from '@sehwa/shared/types';
import { PUZZLES } from './data';
import { hash32, startClue, variantIndex } from './variant';

describe('team variants (ARCHITECTURE 7절, T3-20)', () => {
  it('variantIndex is deterministic, in range, and depends on room, team and puzzle', () => {
    expect(hash32('abc')).toBe(hash32('abc'));
    expect(hash32('abc')).not.toBe(hash32('abd'));
    for (let t = 1; t <= 6; t++) {
      const i = variantIndex('1234', t, 'p-5f-locker', 3);
      expect(i).toBe(variantIndex('1234', t, 'p-5f-locker', 3));
      expect(i >= 0 && i < 3).toBe(true);
    }
    const spread = new Set(Array.from({ length: 60 }, (_, k) => variantIndex(String(1000 + k), 1, 'p-5f-locker', 3)));
    expect(spread.size).toBe(3);
    expect(variantIndex('1234', 1, 'x', 0)).toBe(-1);
  });
  it('startClue: the @start puzzle clue of that team; empty without one', () => {
    const p = PUZZLES.find((q) => q.roomId === '@start')!;
    const c = startClue(PUZZLES, '4321', 2);
    expect(c).toBe(p.variants![variantIndex('4321', 2, p.id, p.variants!.length)]!.clue);
    expect(startClue([] as PuzzleDef[], '4321', 2)).toBe('');
    expect(startClue([{ ...p, variants: [] }], '4321', 2)).toBe('');
  });
});
