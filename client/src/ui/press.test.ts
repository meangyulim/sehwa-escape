import { describe, expect, it } from 'vitest';
import { isTap } from './press';

describe('톡 누름과 끌기 (T5-92)', () => {
  it('짧게 누르며 손이 떨린 것은 누름이다', () => { expect(isTap(120, 0, 46)).toBe(true); expect(isTap(120, 15, 46)).toBe(true); expect(isTap(200, -20, 46)).toBe(true); });
  it('반 칸 넘게 끌거나 천천히 끈 것은 끌기다', () => { expect(isTap(120, 30, 46)).toBe(false); expect(isTap(800, 15, 46)).toBe(false); expect(isTap(800, 2, 46)).toBe(true); });
});
