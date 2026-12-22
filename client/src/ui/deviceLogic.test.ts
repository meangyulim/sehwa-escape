import { describe, expect, it } from 'vitest';
import { SAFE_STEP, fillTube, freshSafe, pianoRate, safeCode, toggleCard, turnSafe, wheelDigit, type SafeDial } from './deviceLogic';

const turn = (s: SafeDial, marks: number): SafeDial => { for (let i = 0; i < Math.abs(marks) * 4; i++) s = turnSafe(s, Math.sign(marks) * SAFE_STEP / 4); return s; };

describe('puzzle devices (T5-79)', () => {
  it('number wheel shows 0-9 whichever way it is dragged', () => { expect([-1, 0, 0.4, 9.6, 23, -12].map(wheelDigit)).toEqual([9, 0, 0, 0, 3, 8]); });
  it('safe: right to 7, back left to 22 = 722', () => { expect(safeCode(turn(turn(freshSafe(), 7), -15))).toBe('722'); });
  it('safe: no code before the direction changes; a small tremble does not lock the first number', () => {
    const s = turn(freshSafe(), 7);
    expect(safeCode(s)).toBe('');
    expect(turn(s, -1).first).toBeNull();
    expect(safeCode(turn(turn(turn(s, -1), 1), -15))).toBe('722');
  });
  it('safe: turning right again starts over', () => {
    const s = turn(turn(turn(freshSafe(), 5), -10), 4);
    expect(s.first).toBeNull();
    expect(safeCode(turn(turn(freshSafe(), 5), -10))).toBe('525');
  });
  it('index cards: in the order pulled, tapped again goes back, never more than three', () => {
    let p: string[] = [];
    for (const c of ['4', '9', '8', '1']) p = toggleCard(p, c, 3);
    expect(p).toEqual(['4', '9', '8']);
    expect(toggleCard(toggleCard(p, '9', 3), '2', 3)).toEqual(['4', '8', '2']);
  });
  it('test tubes fill left to right, an emptied one first', () => {
    expect(fillTube(['a', null, 'c'], 'b')).toEqual({ tubes: ['a', 'b', 'c'], at: 1 });
    expect(fillTube(['a', 'b', 'c'], 'd').at).toBe(-1);
  });
  it('piano pitches come from one recorded G', () => { expect(pianoRate(7)).toBe(1); expect(pianoRate(0)).toBeCloseTo(0.667, 2); });
});
