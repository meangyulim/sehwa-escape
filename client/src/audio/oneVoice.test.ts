import { describe, expect, it } from 'vitest';
import { RANK, yields } from './oneVoice';

describe('one computer, one voice (T5-145)', () => {
  const o = (id: string, rank: number, at = 1000) => ({ id, rank, at });
  it('the higher right sounds, the others keep quiet', () => {
    expect(yields({ id: 'desk', rank: RANK.desk }, [o('front', RANK.front)], 1500)).toBe(true);
    expect(yields({ id: 'front', rank: RANK.front }, [o('desk', RANK.desk)], 1500)).toBe(false);
    expect(yields({ id: 'front', rank: RANK.front }, [o('desk', RANK.watch)], 1500)).toBe(true);
  });
  it('a window that is switched off, hidden or gone holds nobody back', () => {
    expect(yields({ id: 'desk', rank: RANK.desk }, [o('front', 0)], 1500)).toBe(false);
    expect(yields({ id: 'desk', rank: RANK.desk }, [o('front', RANK.front)], 9000)).toBe(false);
  });
  it('of two equal windows exactly one sounds', () => {
    expect([yields({ id: 'a', rank: 2 }, [o('b', 2)], 1500), yields({ id: 'b', rank: 2 }, [o('a', 2)], 1500)]).toEqual([false, true]);
  });
});
