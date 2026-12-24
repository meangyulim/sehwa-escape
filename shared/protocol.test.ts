// T1-6b 통신 계약 테스트. 타입 검사(tsc -p shared)도 이 파일을 본다: @ts-expect-error 줄은 계약이 느슨해지면 typecheck 가 깨진다.
import { describe, expect, it } from 'vitest';
import building from '../data/building.json';
import { CHASER, DIFFICULTIES, DIFFICULTY, DIFFICULTY_DEFAULT, PLAYER, RULES } from './constants';
import { buildLayout } from './layout';
import {
  CHASER_STATE, NO_TARGET, POSTURE_CODE, STATE_CODE, TEACHER_ID, WIPE_CODE, readWipe, wipeCode, type C2S, type ChaserTuple, type PoseTuple, type S2C,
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

describe('start flow contract (T3-20, P-26)', () => {
  it('day cut: phase intro, intro signal with server clock + clue, INTRO_S 20 / INTRO_LATE_S 10', () => {
    expect(RULES.INTRO_S).toBe(20);
    expect(RULES.INTRO_LATE_S).toBe(10);     // before the dusk (12 s), so a late tablet still sees the day turn into night (T5-85)
    const ph: S2C = { t: 'phase', phase: 'intro', endsAt: null };
    const at = 5000;
    const intro: S2C = { t: 'intro', ts: at + 4000, at, nightAt: at + RULES.INTRO_S * 1000, clue: "칠판 구석: '오늘 주번 12번, 15번'" };
    const teacherIntro: S2C = { t: 'intro', ts: at, at, nightAt: at + RULES.INTRO_S * 1000 };
    const setup: S2C = { t: 'setup', teams: 4, mode: 'separate', difficulty: 'easy' };
    const cmds: C2S[] = [{ t: 'admin', cmd: 'teams', arg: 4 }, { t: 'admin', cmd: 'mode', arg: 'shared' }];
    const late: S2C = { t: 'welcome', you: 9, role: 'student', token: 't', room: '1234', phase: 'playing', players: [], endsAt: 1, pos: { f: '5F', x: 1, z: 1, yaw: 0 }, teams: 6, mode: 'shared', late: true };
    expect([ph.t, intro.t, teacherIntro.t, setup.t, cmds.length, late.t]).toEqual(['phase', 'intro', 'intro', 'setup', 2, 'welcome']);
    // @ts-expect-error intro 에는 밤 시계 0초(nightAt)가 반드시 있다
    const noNight: S2C = { t: 'intro', ts: 0, at: 0 };
    // @ts-expect-error 판 단계는 정해진 다섯 가지뿐
    const badPhase: S2C = { t: 'phase', phase: 'day', endsAt: null };
    expect([noNight, badPhase]).toHaveLength(2);
  });
});

describe('difficulty contract (T3-28)', () => {
  it('admin difficulty, setup/welcome carry it, DIFFICULTY normal = current CHASER·PLAYER, default easy', () => {
    const cmd: C2S = { t: 'admin', cmd: 'difficulty', arg: 'hard' };
    const w: S2C = { t: 'welcome', you: 1, role: 'student', token: 't', room: '1', phase: 'lobby', players: [], endsAt: null, pos: null, teams: 6, difficulty: 'normal' };
    expect([cmd.t, w.t]).toEqual(['admin', 'welcome']);
    expect(DIFFICULTY_DEFAULT).toBe('easy');
    expect(DIFFICULTIES).toEqual(['gentle', 'easy', 'normal', 'hard']);
    expect(DIFFICULTY.normal).toMatchObject({ CHASE: CHASER.CHASE, SIGHT: CHASER.SIGHT, FOV_DEG: CHASER.FOV_DEG, HEAR_RUN: CHASER.HEAR_RUN,
      MAX_CHASE_SAME_S: CHASER.MAX_CHASE_SAME_S, SPEEDUP_MAX: CHASER.SPEEDUP_MAX, CATCH_DIST: CHASER.CATCH_DIST, STAMINA_S: PLAYER.STAMINA_S, STAMINA_REGEN_S: PLAYER.STAMINA_REGEN_S, SPOT_PAUSE_S: CHASER.SPOT_PAUSE_S,
      HIDE_SEEN_S: CHASER.HIDE_SEEN_S, SEARCH_OPEN_R: CHASER.SEARCH_OPEN_R });
    // 쉬움은 들켜도 달아날 수 있다: 추격이 학생 달리기보다 느리다. 어려움은 더 빠르다
    expect(DIFFICULTY.easy.CHASE).toBeLessThan(PLAYER.RUN);
    expect(DIFFICULTY.hard.CHASE).toBeGreaterThan(DIFFICULTY.normal.CHASE);
    // @ts-expect-error setup 에는 난이도가 반드시 있다
    const noDiff: S2C = { t: 'setup', teams: 4, mode: 'shared' };
    // @ts-expect-error 난이도는 정해진 세 가지뿐
    const badDiff: S2C = { t: 'setup', teams: 4, mode: 'shared', difficulty: 'insane' };
    expect([noDiff, badDiff]).toHaveLength(2);
  });
});

describe('hide-open contract (T3-68, GDD 4-3)', () => {
  it('hideOpen start carries doneAt, end carries found; values match GDD', () => {
    const start: S2C = { t: 'hideOpen', f: '3F', spot: '3f-x-hide0', why: 'seen', step: 'start', doneAt: 1500 };
    const empty: S2C = { t: 'hideOpen', f: '3F', spot: '3f-x-hide0', why: 'search', step: 'end', found: NO_TARGET };
    const say: S2C = { t: 'chaserSay', f: '3F', key: 'sawHide', line: '', to: 1 };
    expect([start.t, empty.t, say.t]).toEqual(['hideOpen', 'hideOpen', 'chaserSay']);
    // @ts-expect-error start 에는 found 가 없고 doneAt 이 있다
    const badStart: S2C = { t: 'hideOpen', f: '3F', spot: 's', why: 'seen', step: 'start', found: 1 };
    // @ts-expect-error why 는 seen·search 뿐
    const badWhy: S2C = { t: 'hideOpen', f: '3F', spot: 's', why: 'noise', step: 'end', found: 0 };
    // @ts-expect-error foundHide 는 chaserSay 가 아니라 caught.line 으로 간다
    const badSay: S2C = { t: 'chaserSay', f: '3F', key: 'foundHide', line: '', to: 1 };
    expect([badStart, badWhy, badSay]).toHaveLength(3);
    expect(CHASER.HIDE_OPEN_S).toBe(CHASER.DOOR_OPEN_S);
    expect([DIFFICULTY.easy.HIDE_SEEN_S, DIFFICULTY.normal.HIDE_SEEN_S, DIFFICULTY.hard.HIDE_SEEN_S]).toEqual([0.5, 1.0, 1.0]);
    expect([DIFFICULTY.easy.SEARCH_OPEN_R, DIFFICULTY.normal.SEARCH_OPEN_R, DIFFICULTY.hard.SEARCH_OPEN_R]).toEqual([3, 4, 6]);
  });
});

describe('wipe in the snap posture slot (T5-5a)', () => {
  it('round-trips amount (STEPS) and hold, never collides with POSTURE_CODE', () => {
    expect(WIPE_CODE.BASE).toBeGreaterThan(Math.max(...Object.values(POSTURE_CODE)));
    for (const v of Object.values(POSTURE_CODE)) expect(readWipe(v)).toBeNull();
    expect(readWipe(wipeCode(0, true))).toEqual({ k: 0, hold: true });
    expect(readWipe(wipeCode(0.34, false))).toEqual({ k: 0.3, hold: false });
    expect(readWipe(wipeCode(1.7, true))).toEqual({ k: 1, hold: true });
    expect(wipeCode(-1, false)).toBe(WIPE_CODE.BASE);
  });
});
