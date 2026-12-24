import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { STYLE } from '@sehwa/shared/constants';
import { POSTURE_CODE, wipeCode } from '@sehwa/shared/protocol';
import { bodyYaw, looksOf, sparkleLevel, studentY, wipeView } from './remote';

describe('remote student looks (T3-58)', () => {
  it('is stable per id and in range', () => {
    for (let id = 1; id <= 40; id++) {
      const a = looksOf(id), b = looksOf(id);
      expect(a).toEqual(b);
      expect([0, 1, 2]).toContain(a.hair);
      expect(a.hoodie).toBeGreaterThanOrEqual(0); expect(a.hoodie).toBeLessThan(3);
    }
  });
  it('a team filled round-robin (4~6 teams, 30 students) is not all one hair style', () => {
    for (const teams of [4, 5, 6]) for (let t = 0; t < teams; t++) {
      const styles = new Set<number>();
      for (let id = 1 + t; id <= 30; id += teams) styles.add(looksOf(id).hair);
      expect(styles.size, `teams=${teams} team=${t + 1}`).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('where another student stands (T5-106)', () => {
  const hall = (_x: number, _z: number, near?: number) => (near === undefined ? 12.6 : near);
  it('is the ground under them, not the height of the floor', () => {
    expect(studentY(hall, 16, -13, 10.8, null)).toBe(12.6);        // just walked in: the auditorium floor
    expect(studentY(hall, 16, -13, 10.8, 12.6)).toBe(12.6);        // already there
    expect(studentY(undefined, 16, -13, 10.8, 12.6)).toBe(10.8);
  });
  it('a height left over from another storey is not trusted', () => { expect(studentY(hall, 16, -13, 10.8, 3.6)).toBe(12.6); });
});

describe('remote wipe view (T5-5a)', () => {
  it('no code, not caught or nothing to wipe → plain look', () => {
    expect(wipeView(null, POSTURE_CODE.STAND, true, true, 0.1)).toBeNull();
    expect(wipeView(null, wipeCode(0.5, true), false, true, 0.1)).toBeNull();
    expect(wipeView(null, wipeCode(0.5, true), true, false, 0.1)).toBeNull();
  });
  it('held: hand up, fills smoothly between server steps; let go: hand down, amount kept', () => {
    let v = wipeView(null, wipeCode(0, true), true, true, 0.1);
    expect(v).toMatchObject({ hold: true });
    expect(v!.k).toBeCloseTo(Math.max(0.05, 0.1 / STYLE.WIPE_S));
    for (let i = 0; i < 20; i++) v = wipeView(v, wipeCode(0, true), true, true, 0.1);
    expect(v!.k).toBeCloseTo(0.1);                  // 서버가 단계를 안 올리면 한 단계 위에서 기다린다
    v = wipeView(v, wipeCode(0.3, false), true, true, 0.1);
    expect(v).toEqual({ k: 0.3, hold: false });
    expect(wipeView(v, wipeCode(1, true), true, true, 0.1)!.k).toBe(0.95);
  });
});

describe('remote student facing (T5-49)', () => {
  it('the model (+Z front) faces the pose yaw forward (-sin, -cos), not backwards', () => {
    const o = new THREE.Object3D(), d = new THREE.Vector3();
    for (const yaw of [0, 0.7, Math.PI / 2, Math.PI, -2.1]) {
      o.rotation.y = bodyYaw(yaw); o.updateMatrixWorld();
      o.getWorldDirection(d);
      expect(d.x).toBeCloseTo(-Math.sin(yaw)); expect(d.z).toBeCloseTo(-Math.cos(yaw));
    }
  });
});

describe('earring sparkle (T5-34)', () => {
  it('is on for ON_S of every PERIOD_S, peaks mid-way, and differs per student', () => {
    const { PERIOD_S, ON_S } = STYLE.SPARKLE;
    let on = 0; const N = 1600;
    for (let i = 0; i < N; i++) { const a = sparkleLevel(i * PERIOD_S / N, 0); expect(a).toBeGreaterThanOrEqual(0); expect(a).toBeLessThanOrEqual(1); if (a > 0) on++; }
    expect(on / N).toBeCloseTo(ON_S / PERIOD_S, 1);
    expect(sparkleLevel(ON_S / 2, 0)).toBeCloseTo(1);
    expect(sparkleLevel(ON_S / 2, 0)).not.toBeCloseTo(sparkleLevel(ON_S / 2, 3));
  });
});
