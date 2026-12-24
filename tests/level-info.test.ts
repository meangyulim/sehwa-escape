// 난이도 설명(T5-110, data/lines.json ui.room.info)이 진짜 숫자와 맞는지: 숫자를 고치면 글도 고치게 한다
import { describe, expect, it } from 'vitest';
import lines from '../data/lines.json';
import { DIFFICULTIES, DIFFICULTY, PLAYER, WAY_LEVEL, type Difficulty } from '@sehwa/shared/constants';

const info = lines.ui.room.info, text = (d: Difficulty) => info[d].facts.join(' ');
describe('난이도 설명', () => {
  it('바닥 화살표는 그 난이도에만 적혀 있다', () => { for (const d of DIFFICULTIES) expect(text(d).includes('화살표'), d).toBe(d === WAY_LEVEL); });
  it('달려서 따돌린다고 적힌 난이도에서만 학생이 더 빠르다', () => { for (const d of DIFFICULTIES) { const outrun = DIFFICULTY[d].CHASE < PLAYER.RUN; expect(/따돌려요/.test(text(d)), d).toBe(outrun); expect(/잡혀요/.test(text(d)), d).toBe(!outrun); } });
  it('들키는 거리는 적힌 순서대로 멀어진다', () => {
    const words = ['가까이 와야 들켜요', '조금 멀리서도 들켜요', '멀리서도 들켜요', '아주 멀리서도 들켜요'];
    DIFFICULTIES.forEach((d, i) => { expect(info[d].facts, d).toContain(words[i]); if (i) expect(DIFFICULTY[d].SIGHT).toBeGreaterThan(DIFFICULTY[DIFFICULTIES[i - 1]!].SIGHT); });
  });
  it('가까운 데 숨으면 들킨다는 말은 숨은 곳을 가장 넓게 뒤지는 난이도에만', () => { const widest = DIFFICULTIES.reduce((a, b) => (DIFFICULTY[b].SEARCH_OPEN_R > DIFFICULTY[a].SEARCH_OPEN_R ? b : a)); for (const d of DIFFICULTIES) expect(text(d).includes('숨으면'), d).toBe(d === widest); });
  it('폰에서 네 칸이 나란히 들어가게 짧다', () => { for (const d of DIFFICULTIES) { expect(info[d].facts.length).toBeLessThanOrEqual(3); for (const f of info[d].facts) expect(f.length, f).toBeLessThanOrEqual(17); } });
});
