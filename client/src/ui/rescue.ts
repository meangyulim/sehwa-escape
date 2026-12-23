// Rescue hand button target (T5-56, CONTRACTS 3절 6번): pure, so it can be unit-tested without the night UI.
import { STATE_CODE, type PoseTuple } from '@sehwa/shared/protocol';

/**
 * The caught teammate to rescue: the nearest one in the snapshot, at any distance, while I stand free inside the waiting room.
 * The server checks only that the rescuer is inside the room (no distance), so the button must not either.
 * keep = the one being rescued right now: stays the target while it is still caught, even if another teammate is nearer now (T5-92).
 * Returns 0 when there is none.
 */
export function pickRescueTarget(
  pose: readonly PoseTuple[], me: number, myTeam: number, teamOf: (id: number) => number | undefined,
  at: { x: number; z: number }, inHoldRoom: boolean, keep = 0,
): number {
  if (!inHoldRoom || !myTeam) return 0;
  let best = 0, bd = Infinity;
  for (const [id, x, z, , state] of pose) {
    if (id === me || state !== STATE_CODE.caught || teamOf(id) !== myTeam) continue;
    if (id === keep) return keep;
    const d = Math.hypot(x - at.x, z - at.z);
    if (d < bd) { best = id; bd = d; }
  }
  return best;
}
