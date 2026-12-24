// 숨어서 교무부장님이 왔다 가는 것이 보이나(T5-106, 12/24 선생님: "틈 사이로 선생님이 왔다가 가는게 보여야"). 강당 막 틈과 식탁 밑은 문과 통로가 보여야 한다.
import { describe, expect, it } from 'vitest';
import building from '../data/building.json';
import footprints from '../data/footprints.json';
import { buildLayout } from '../shared/layout';
import type { BuildingDef, InteractableDef } from '../shared/types';
import { HIDE, hideProfile, type HideProfile } from '../client/src/player/hideView';
import { SLIT } from '../client/src/world/hallStage';

const layout = buildLayout(building as unknown as BuildingDef);
const boxesOf = (f: string) => (footprints.floors as unknown as Record<string, number[][]>)[f]!;
const FACE = 1.15;      // 교무부장님 얼굴 높이(m)

/** 눈에서 (x, z) 에 선 얼굴까지: 고개를 돌려 볼 수 있고(±YAW_RANGE), 사이의 가구가 그 선보다 낮다 */
function sees(p: HideProfile, boxes: number[][], x: number, z: number): boolean {
  const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
  let off = Math.atan2(-dx, -dz) - p.yaw; while (off > Math.PI) off -= 2 * Math.PI; while (off < -Math.PI) off += 2 * Math.PI;
  if (Math.abs(off) > (p.range ?? HIDE.YAW_RANGE)) return false;
  const inside = (b: number[], px: number, pz: number) => px >= b[0]! && px <= b[2]! && pz >= b[1]! && pz <= b[3]!;
  const other = boxes.filter((b) => !inside(b, p.x, p.z));
  for (let t = 0.1; t < d; t += 0.1) { const k = t / d, h = p.eye + (FACE - p.eye) * k; if (other.some((b) => b[4]! > h && inside(b, p.x + dx * k, p.z + dz * k))) return false; }
  return true;
}
const spots = (type: string) => layout.floors.flatMap((f) => f.hideSpots.map((h) => ({ f, room: f.rooms.find((r) => r.id === h.roomId)!, h }))).filter((q) => q.room.type === type);
const at = (q: ReturnType<typeof spots>[number]) => hideProfile({ id: q.h.id, pos: q.h.pos } as InteractableDef, q.room);

describe('from a hiding place one sees the chaser come and go (T5-106)', () => {
  it('auditorium: both slits look over the doors, the middle aisle, the stage front and the steps below', () => {
    const list = spots('hall');
    expect(list.length).toBe(2);
    for (const q of list) {
      const p = at(q), b = boxesOf(q.f.id), r = q.room.rect, cx = (r.x0 + r.x1) / 2, e = q.h.pos.x < cx ? 1 : -1;
      for (const d of q.room.doors) expect(sees(p, b, d.pos.x, r.z1 - 1), `${q.h.id} door`).toBe(true);
      for (const [x, z] of [[cx - 1.4, r.z1 - 6], [cx - 1.4, r.z0 + 8.2], [q.h.pos.x + e * 3, r.z0 + 7]] as const) expect(sees(p, b, x, z), `${q.h.id} ${x.toFixed(1)},${z.toFixed(1)}`).toBe(true);
    }
  });
  it('auditorium: the eye stands in the gap of the curtain itself, so no cloth hangs in front of it', () => {
    for (const q of spots('hall')) {
      const p = at(q), r = q.room.rect, wall = q.h.pos.x < (r.x0 + r.x1) / 2 ? r.x0 : r.x1, side = Math.abs(p.x - wall);
      const cloth = r.z0 + 5.6 - 0.55;      // where the legs hang (world/mezz.ts sd, hallStage.ts zc)
      expect(side, `${q.h.id} beside the gap`).toBeGreaterThan(SLIT[0] + 0.2); expect(side, `${q.h.id} beside the gap`).toBeLessThan(SLIT[1] - 0.2);
      expect(Math.abs(p.z - cloth), `${q.h.id} away from the cloth`).toBeLessThan(0.4);
    }
  });
  it('cafeterias: from under a table one sees the door and the aisle', () => {
    const list = spots('cafeteria');
    expect(list.length).toBe(6);
    for (const q of list) {
      const p = at(q), b = boxesOf(q.f.id);
      expect(q.room.doors.some((d) => sees(p, b, d.pos.x, q.room.rect.z1 - 1)), `${q.h.id} door`).toBe(true);
    }
  });
});
