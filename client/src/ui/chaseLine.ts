import { CHASER_STATE } from '@sehwa/shared/protocol';

/** T5-42: chaseStart is due when the chaser enters CHASE, or while in CHASE its target id changes (normal/hard switch without a state change). */
export function chaseStartDue(prevMode: number, mode: number, prevTarget: number, target: number): boolean {
  if (mode !== CHASER_STATE.CHASE) return false;
  return prevMode !== CHASER_STATE.CHASE || target !== prevTarget;
}
