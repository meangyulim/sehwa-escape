import { describe, expect, it } from 'vitest';
import { CHASER_STATE } from '@sehwa/shared/protocol';
import { chaseStartDue } from '../chaseLine';

describe('chaseStartDue (T5-42)', () => {
  const { CHASE, SEARCH } = CHASER_STATE;
  it('fires on entering CHASE', () => expect(chaseStartDue(SEARCH, CHASE, 0, 3)).toBe(true));
  it('fires when the target changes during CHASE', () => expect(chaseStartDue(CHASE, CHASE, 3, 5)).toBe(true));
  it('stays quiet while the same target is chased', () => expect(chaseStartDue(CHASE, CHASE, 3, 3)).toBe(false));
  it('stays quiet outside CHASE', () => expect(chaseStartDue(CHASE, SEARCH, 3, 0)).toBe(false));
});
