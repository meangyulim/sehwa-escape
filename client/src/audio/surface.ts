// Which floor the feet are on, for choosing shoe samples (SOUND.md: hall tile, room/stage wood, stairs).
import type { FloorId, RoomType } from '@sehwa/shared/types';
import { layout } from '../ui/session';
import type { Surface } from './gameAudio';

const TILE: ReadonlySet<RoomType> = new Set<RoomType>(['wc', 'cafeteria', 'store', 'storage', 'exit', 'elevator']);

/** Room floor under (x, z) on this floor; everything outside a room is the corridor (tile). Stairs are decided by the caller. */
export function surfaceAt(floor: FloorId, x: number, z: number): Surface {
  const rooms = layout.floors.find(f => f.id === floor)?.rooms;
  if (!rooms) return 'tile';
  for (const r of rooms) {
    const b = r.rect;
    if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return TILE.has(r.type) ? 'tile' : 'wood';
  }
  return 'tile';
}
