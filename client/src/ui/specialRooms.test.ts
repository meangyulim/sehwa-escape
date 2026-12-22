import { describe, expect, it } from 'vitest';
import puzzles from '../../../data/puzzles.json';
import { BROADCAST_ROOM, EXIT_ROOM } from './specialRooms';

describe('special rooms (T5-72)', () => {
  it('match puzzles.json specials', () => {
    const sp = puzzles.specials as { kind: string; roomId: string }[];
    expect(sp.find((s) => s.kind === 'exit')?.roomId).toBe(EXIT_ROOM);
    expect(sp.find((s) => s.kind === 'broadcast')?.roomId).toBe(BROADCAST_ROOM);
  });
});
