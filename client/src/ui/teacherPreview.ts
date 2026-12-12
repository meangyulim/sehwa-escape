import { WORLD } from '@sehwa/shared/constants';
import { floorExtent } from '@sehwa/shared/layout';
import { CHASER_STATE } from '@sehwa/shared/protocol';
import { layout, type Message, type Phase } from './session';

// Keep the shared lobby positions. At night distribute the preview roster across
// the building, including the west landings, without changing the student demo.
export function previewOverview({ ts, f, p, c }: Message<'snap'>, phase: Phase): Message<'overview'> {
  if (phase === 'lobby') return {
    t: 'overview', ts,
    // The sample seats are spaced 3 m apart. Fit extra rows in the classroom
    // for a full 30-person preview while preserving the live student's pose.
    p: p.map(([id,x,z]) => [id,f,x,id === 1 ? z : Math.min(z,WORLD.CORRIDOR_HALF+WORLD.SOUTH_DEPTH-1),0]),
    c: c ? [[f,0,c[0],c[1],c[2],CHASER_STATE.DAY,c[4]]] : []
  };
  const floors = layout.floors;
  return {
    t: 'overview', ts,
    p: p.map(([id], i) => {
      const floor = floors[i % floors.length]!;
      const mezz = floor.rooms.find(r => r.dy);
      const slot = Math.floor(i / floors.length);
      if (mezz && slot < (floor.id === '3F' ? 3 : 1)) {
        const { x0, x1, z0, z1 } = mezz.rect;
        return [id,floor.id,x0+(x1-x0)*(.2+.3*slot),(z0+z1)/2,0];
      }
      return [id,floor.id,floorExtent(floor)*(.08+((i*13)%83)/100),0,0];
    }),
    c: c ? [['4F',0,...c]] : []
  };
}
