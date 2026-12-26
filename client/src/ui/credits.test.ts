import { describe, expect, it } from 'vitest';
import type { PlayerInfo, TeamStatus } from '@sehwa/shared/protocol';
import { creditTeams, rollSpeed } from './credits';
import lines from '../../../data/lines.json';

const p = (id: number, team: number, name: string) => ({ id, team, name }) as unknown as PlayerInfo;
const t = (team: number, escapedRank: number | null) => ({ team, escapedRank }) as unknown as TeamStatus;
describe('credits (T5-98)', () => {
  it('lists teams in the order they got out, the rest by number, without empty or teamless', () => {
    const got = creditTeams([t(1, null), t(2, 2), t(3, 1), t(4, null)], [p(1, 1, '가'), p(2, 2, '나'), p(3, 3, '다'), p(4, 2, '라'), p(5, 0, '마'), p(6, 4, '바')]);
    expect(got).toEqual([{ team: 3, names: ['다'] }, { team: 2, names: ['나', '라'] }, { team: 1, names: ['가'] }, { team: 4, names: ['바'] }]);
  });
  it('opens with one name, the same as in the list of makers (T5-137)', () => {
    const { role, name } = lines.credits.director;
    expect(lines.credits.made[0]).toEqual([role, name]);
  });
  it('about 46 s for a usual roll, never a crawl or a blur', () => {
    expect(3000 / rollSpeed(3000)).toBeCloseTo(46, 5);
    expect(rollSpeed(500)).toBe(34); expect(rollSpeed(20000)).toBe(130);
  });
});
