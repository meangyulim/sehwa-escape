import { describe, expect, it } from 'vitest';
import { nameAlpha, nameSize } from './nameTags';

describe('names above heads (T5-124)', () => {
  it('clear up close, gone far away', () => { expect(nameAlpha(2)).toBe(1); expect(nameAlpha(13)).toBe(1); expect(nameAlpha(17)).toBeCloseTo(.5); expect(nameAlpha(21)).toBe(0); expect(nameAlpha(30)).toBe(0); });
  it('larger when near', () => { expect([1, 6, 15].map(nameSize)).toEqual(['near', 'mid', 'far']); });
});
