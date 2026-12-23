import { describe, expect, it } from 'vitest';
import { SONG_S, songOf } from './song';

describe('songOf', () => {
  it('starts with the four notes the team played and always reaches the end', () => {
    const s = songOf(['솔', '레', '미', '도']);
    expect(s.filter((n) => n.db === -3).slice(0, 4).map((n) => n.semi)).toEqual([7, 2, 4, 0]);
    expect(Math.max(...s.map((n) => n.at + n.len))).toBeLessThanOrEqual(SONG_S + 0.5);
    expect(s.every((n) => n.semi >= -12 && n.semi <= 16)).toBe(true);
  });
  it('falls back to a fixed opening when the four notes are not known on this device', () => {
    expect(songOf([])).toEqual(songOf(['미', '도', '레', '솔']));
  });
});
