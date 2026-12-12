// T1-6b 통신 계약 테스트. 타입 검사(tsc -p shared)도 이 파일을 본다: @ts-expect-error 줄은 계약이 느슨해지면 typecheck 가 깨진다.
import { describe, expect, it } from 'vitest';
import building from '../data/building.json';
import { RULES } from './constants';
import { buildLayout } from './layout';
import {
  CHASER_STATE, NO_TARGET, POSTURE_CODE, STATE_CODE, TEACHER_ID, type C2S, type ChaserTuple, type PoseTuple, type S2C,
} from './protocol';
import type { BuildingDef } from './types';

describe('protocol contract (T1-6b)', () => {
  it('posture codes are distinct small integers, STAND = 0', () => {
    const v = Object.values(POSTURE_CODE);
    expect(new Set(v).size).toBe(v.length);
    expect(POSTURE_CODE.STAND).toBe(0);
    for (const c of v) expect(Number.isInteger(c) && c >= 0).toBe(true);
  });

  it('state codes are distinct', () => {
    const v = Object.values(STATE_CODE);
    expect(new Set(v).size).toBe(v.length);
  });

  it('pose tuple carries state and posture codes', () => {
    const t: PoseTuple = [1, 10, 0, 0, STATE_CODE.free, POSTURE_CODE.CROUCH];
    expect(t).toHaveLength(6);
  });

  it('teacher id is not a player id (players start at 1)', () => {
    expect(TEACHER_ID).toBe(0);
  });

  it('teacher hello carries a pin; room "" creates a room with mode', () => {
    const m: C2S = { t: 'hello', room: '', name: '선생님', role: 'teacher', pin: '0000', mode: 'shared' };
    expect(m.t).toBe('hello');
    // @ts-expect-error 방 생성은 admin 이 아니라 교사 hello(room '')로 한다
    const bad: C2S = { t: 'admin', cmd: 'create' };
    expect(bad).toBeDefined();
  });

  it('forced moves and reconnect carry floor + position', () => {
    const c: S2C = { t: 'correct', f: '2F', x: 10, z: -4, yaw: 0, why: 'caught' };
    const w: S2C = {
      t: 'welcome', you: 3, role: 'student', token: 't', room: 'ABCD', phase: 'playing', players: [], endsAt: null,
      pos: { f: '5F', x: 20, z: 0, yaw: Math.PI }, teams: 6,
    };
    const auto: S2C = { t: 'rescued', id: 3, by: null };
    // @ts-expect-error 조 전멸 복귀(revive)는 없앴다(P-23). 풀려남은 release
    const revive: S2C = { t: 'correct', f: '3F', x: 0, z: 0, yaw: 0, why: 'revive' };
    expect(revive).toBeDefined();
    expect([c.t, w.t, auto.t]).toEqual(['correct', 'welcome', 'rescued']);
    // @ts-expect-error correct 에는 층 f 가 반드시 있다
    const noFloor: S2C = { t: 'correct', x: 1, z: 2, yaw: null, why: 'speed' };
    // @ts-expect-error welcome 에는 pos(교사는 null)가 반드시 있다
    const noPos: S2C = { t: 'welcome', you: 1, role: 'student', token: 't', room: 'A', phase: 'lobby', players: [], endsAt: null };
    expect([noFloor, noPos]).toHaveLength(2);
  });
});

describe('caught / release contract (T1-6c, P-23)', () => {
  it('self release after SELF_RELEASE_S (60s); team-wipe respawn is gone', () => {
    expect(RULES.SELF_RELEASE_S).toBe(60);
    expect('TEAM_WIPE_RESPAWN_S' in RULES).toBe(false);
    const caught: S2C = { t: 'caught', id: 4, line: '', releaseAt: 1000 + RULES.SELF_RELEASE_S * 1000 };
    const up: C2S = { t: 'standUp' };
    const back: S2C = { t: 'correct', f: '3F', x: 1, z: 2, yaw: 0, why: 'release' };
    expect([caught.t, up.t, back.t]).toEqual(['caught', 'standUp', 'correct']);
    // @ts-expect-error caught 에는 코코아 머그용 releaseAt 이 반드시 있다
    const noRelease: S2C = { t: 'caught', id: 4, line: '' };
    expect(noRelease).toBeDefined();
  });

  it('snapshot chaser carries the chase target id (NO_TARGET when not chasing)', () => {
    const chasing: S2C = { t: 'snap', f: '3F', ts: 0, p: [], c: [1, 2, 0, CHASER_STATE.CHASE, 7] };
    const patrol: ChaserTuple = [1, 2, 0, CHASER_STATE.PATROL, NO_TARGET];
    expect(NO_TARGET).toBe(TEACHER_ID); // 플레이어 id 는 1부터라 0 은 대상이 될 수 없다
    expect([chasing.t, patrol[4]]).toEqual(['snap', 0]);
    // @ts-expect-error 추격 대상 id 칸이 빠지면 안 된다(T1-8b 본인만 조임)
    const old: S2C = { t: 'snap', f: '3F', ts: 0, p: [], c: [1, 2, 0, 0] };
    expect(old).toBeDefined();
  });

  it('hold room comes from building data and names a real room', () => {
    const def = building as unknown as BuildingDef;
    const room = buildLayout(def).floors.flatMap((f) => f.rooms).find((r) => r.id === def.holdRoomId);
    expect(room?.name).toBeTruthy();
  });
});
