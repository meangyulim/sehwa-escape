import { describe, expect, it } from 'vitest';
import { tellSpan } from './storyTime';

describe('story time on the device (T5-125)', () => {
  it('only the differences between the server times count, never the clock of the device', () => {
    expect(tellSpan({ ts: 1000, at: 2500, until: 9000 })).toEqual({ wait: 1500, hold: 6500 });
  });
  it('back in the middle of it: what is left; almost over: not at all', () => {
    expect(tellSpan({ ts: 5000, at: 2500, until: 9000 })).toEqual({ wait: 0, hold: 4000 });
    expect(tellSpan({ ts: 8000, at: 2500, until: 9000 })).toBeNull();
  });
});
