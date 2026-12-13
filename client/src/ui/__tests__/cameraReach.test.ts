import { describe, expect, it } from 'vitest';
import { cameraReach } from '../cameraReach';

const origin = {x:0,z:0};
const wall = {a:{x:1,z:1},b:{x:1,z:-1}};
const panel = {a:{x:-.5,z:-1.5},b:{x:.5,z:-1.5}};

describe('spectator camera clearance', () => {
  it('stops before the nearest wall in either direction and ignores walls behind', () => {
    expect(cameraReach([wall,panel],origin,1,0,3)).toBeCloseTo(.81);
    expect(cameraReach([wall,panel],origin,-1,0,3)).toBe(3);
    expect(cameraReach([wall,panel],origin,0,-1,3)).toBeCloseTo(1.31);
    expect(cameraReach([wall],origin,0,-1,3)).toBe(3);
  });
  it('keeps the near plane clear of jambs even at oblique angles', () => {
    expect(cameraReach([wall],origin,.6,.8,3)).toBeCloseTo(1.35);
    expect(cameraReach([wall],origin,.8,.6,.5)).toBe(.5);
    expect(cameraReach([wall],{x:.9,z:0},1,0,3)).toBe(0);
  });
});
