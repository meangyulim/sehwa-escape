import { describe, expect, it } from 'vitest';
import { getFloor, getRoom, segmentsBlock, stairGeom } from '@sehwa/shared/layout';
import { FLOORS, LAYOUT } from './data';
import { SRV } from './tuning';
import { MAX_BUDGET, MAX_SPEED, autoAssign, canReach, checkMove, checkTeacherMove, checkTeam, cleanName, cleanTeamName, freshMove, parseC2S } from './validate';

describe('parseC2S', () => {
  it('accepts well-formed messages and copies only known fields', () => {
    expect(parseC2S({ t: 'pose', f: '3F', x: 1, z: 0, yaw: 0, run: 0, crouch: 1, evil: 1 })).toEqual({ t: 'pose', f: '3F', x: 1, z: 0, yaw: 0, run: 0, crouch: 1 });
    expect(parseC2S({ t: 'interact', id: 'd1', action: 'open' })).toEqual({ t: 'interact', id: 'd1', action: 'open' });
    // room 은 옛 클라 호환으로 받기만 하고 버린다(T3-17). 없어도 된다
    expect(parseC2S({ t: 'hello', room: '1234', name: 'a', role: 'student' })).toMatchObject({ t: 'hello', name: 'a', role: 'student' });
    expect(parseC2S({ t: 'hello', room: '1234', name: 'a', role: 'student' })).not.toHaveProperty('room');
    expect(parseC2S({ t: 'hello', name: 'a', role: 'student' })).toMatchObject({ t: 'hello', name: 'a' });
    expect(parseC2S({ t: 'hello', room: 12, name: 'a', role: 'student' })).toBeNull();
    expect(parseC2S({ t: 'admin', cmd: 'new', arg: 4 })).toEqual({ t: 'admin', cmd: 'new', arg: 4 });
  });
  it('rejects garbage', () => {
    for (const m of [null, 1, 'x', [], {}, { t: 'nope' },
      { t: 'pose', f: '9F', x: 1, z: 0, yaw: 0, run: 0, crouch: 0 },
      { t: 'pose', f: '3F', x: '1', z: 0, yaw: 0, run: 0, crouch: 0 },
      { t: 'pose', f: '3F', x: 1, z: 0, yaw: 0, run: 2, crouch: 0 },
      { t: 'pose', f: '3F', x: Infinity, z: 0, yaw: 0, run: 0, crouch: 0 },
      { t: 'team', team: 1.5 },
      { t: 'interact', id: 'd1', action: 'explode' },
      { t: 'hello', room: '1234', name: 'a', role: 'admin' },
      { t: 'admin', cmd: 'shutdown' },
    ]) expect(parseC2S(m)).toBeNull();
  });
});

describe('cleanName', () => {
  it('strips spaces and enforces 1..8 chars', () => {
    expect(cleanName(' 김 세하 ')).toBe('김세하');
    expect(cleanName('가나다라마바사아')).toBe('가나다라마바사아');
    expect(cleanName('가나다라마바사아자')).toBeNull();
    expect(cleanName('   ')).toBeNull();
    expect(cleanName('a\u0000b')).toBeNull();
  });
  it('rejects bad words even when split by spaces, digits or symbols', () => {
    expect(cleanName('시 발')).toBeNull();
    expect(cleanName('시1발')).toBeNull();
    expect(cleanName('ㅅ.ㅂ')).toBeNull();
    expect(cleanName('FUCK')).toBeNull();
  });
});

describe('checkMove', () => {
  const fl = getFloor(LAYOUT, '3F');
  const start = freshMove('3F', 60, 0, 0);
  it('accepts running speed and rejects teleports', () => {
    const v = checkMove(FLOORS, { ...start, budget: 0 }, '3F', 60 + 4.2 * 0.1, 0, 100);
    expect(v.ok).toBe(true);
    const w = checkMove(FLOORS, { ...start, budget: 0 }, '3F', 60 + MAX_SPEED * 0.1 + 0.05, 0, 100);
    expect(w).toMatchObject({ ok: false, why: 'speed' });
    expect(checkMove(FLOORS, start, '3F', 60 + MAX_BUDGET + 1, 0, 0)).toMatchObject({ ok: false, why: 'speed' });
  });
  it('tolerates bunched-up poses within the budget', () => {
    let s = { ...start, t: 0 };
    // 1초 동안 아무것도 안 오다가 몰려서 도착
    for (let i = 1; i <= 10; i++) {
      const v = checkMove(FLOORS, s, '3F', 60 + 0.42 * i, 0, 1000 + i);
      expect(v.ok).toBe(true);
      if (v.ok) s = v.next;
    }
  });
  it('rejects walking through a wall but allows a doorway', () => {
    const room = getRoom(LAYOUT, '2-1')!;
    const door = room.doors[0]!;
    // 문 중심을 지나면 통과
    const s = freshMove('3F', door.pos.x, 0.5, 0);
    expect(checkMove(FLOORS, s, '3F', door.pos.x, 2.5, 1000).ok).toBe(true);
    // 문에서 2m 옆은 벽
    const wallX = room.doors.length > 1 ? (room.doors[0]!.pos.x + room.doors[1]!.pos.x) / 2 : door.pos.x + 2;
    const t = freshMove('3F', wallX, 0.5, 0);
    expect(checkMove(FLOORS, t, '3F', wallX, 2.5, 1000)).toMatchObject({ ok: false, why: 'wall' });
    expect(fl.walls.length).toBeGreaterThan(0);
  });
  it('allows floor change only inside a stairwell between adjacent floors', () => {
    const f4 = getFloor(LAYOUT, '4F');
    const r = fl.stairs.find((a) => f4.stairs.some((b) => Math.abs(a.x0 - b.x0) < 0.01 && Math.abs(a.z0 - b.z0) < 0.01))!;
    expect(r).toBeDefined();
    const c = { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 };
    const s = freshMove('3F', c.x, c.z, 0);
    expect(checkMove(FLOORS, s, '4F', c.x, c.z, 100).ok).toBe(true);
    expect(checkMove(FLOORS, s, '5F', c.x, c.z, 100)).toMatchObject({ ok: false, why: 'floor' });
    const far = freshMove('3F', 60, 0, 0);
    expect(checkMove(FLOORS, far, '4F', 60, 0, 100)).toMatchObject({ ok: false, why: 'floor' });
  });
  it('rejects stepping through the stairwell centre wall (T3-1c), allows going round it via the landing', () => {
    const r = fl.stairs[0]!, g = stairGeom(r), zMid = (g.zEntry + g.zLand) / 2;
    const s = freshMove('3F', g.xUp, zMid, 0);
    expect(checkMove(FLOORS, s, '3F', g.xDown, zMid, 1000)).toMatchObject({ ok: false, why: 'wall' });
    expect(checkMove(FLOORS, s, '3F', g.cx, g.zLandNode, 1000).ok).toBe(true);
  });
});

describe('teams (GDD 3-1)', () => {
  it('team names (T5-105): trimmed, one space between words, TEAM_NAME_MAX letters, no bad words; empty = no name of its own', () => {
    expect(cleanTeamName('  별똥별   수비대 ')).toBe('별똥별 수비대');
    expect(cleanTeamName('\u3164별\u115f')).toBe('별'); expect(cleanTeamName('번개'.normalize('NFD'))).toBe('번개'); expect(cleanName('\u3164')).toBeNull();
    expect(cleanTeamName('')).toBe(''); expect(cleanTeamName('   ')).toBe('');
    expect(cleanTeamName('가나다라마바사아자차')).toBe('가나다라마바사아자차'); expect(cleanTeamName('가나다라마바사아자차카')).toBeNull();
    expect(cleanTeamName('별\u0007똥')).toBeNull();
    expect(cleanTeamName('야자 지킴이')).toBe('야자 지킴이'); expect(cleanTeamName('야자자지')).toBeNull(); expect(cleanName('야자지옥')).toBe('야자지옥');
    expect(parseC2S({ t: 'makeTeam', name: '별', level: 'easy', team: 3 })).toEqual({ t: 'makeTeam', name: '별', level: 'easy', team: 3 });
    expect(parseC2S({ t: 'makeTeam', name: '별', level: 'super' })).toBeNull(); expect(parseC2S({ t: 'editTeam', team: 1, level: 'gentle' })).toEqual({ t: 'editTeam', team: 1, level: 'gentle' });
  });
  it('auto-assigns to the smallest team first, lower number on ties', () => {
    expect(autoAssign([2, 0, 1], 4)).toEqual([2, 2, 3, 1]);
    expect(autoAssign([0, 0, 0, 0], 0)).toEqual([]);
  });
  it('team rooms exist on the lobby floor', () => {
    for (const id of SRV.TEAM_ROOMS) expect(getRoom(LAYOUT, id)?.floor).toBe(SRV.LOBBY_FLOOR);
  });
  it('team card (T3-20): any position, only the team range and the capacity; teacher moves ignore capacity', () => {
    expect(checkTeam(3, 6, 0)).toEqual({ ok: true });
    expect(checkTeam(3, 6, 5)).toEqual({ ok: true });
    expect(checkTeam(3, 6, 6)).toEqual({ ok: false, code: 'full' });   // 정원 = RULES.MAX_PER_TEAM
    expect(checkTeam(7, 6, 0)).toEqual({ ok: false, code: 'notAllowed' });
    expect(checkTeam(3, 2, 0)).toEqual({ ok: false, code: 'notAllowed' });   // 조 수 밖
    expect(checkTeam(1.5, 6, 0)).toEqual({ ok: false, code: 'notAllowed' });
    expect(checkTeacherMove(3, 6)).toEqual({ ok: true });
    expect(checkTeacherMove(0, 6)).toEqual({ ok: false, code: 'notAllowed' });
    expect(checkTeacherMove(5, 4)).toEqual({ ok: false, code: 'notAllowed' });
  });
  it('admin teams·mode commands parse (T3-20)', () => {
    expect(parseC2S({ t: 'admin', cmd: 'teams', arg: 4 })).toEqual({ t: 'admin', cmd: 'teams', arg: 4 });
    expect(parseC2S({ t: 'admin', cmd: 'mode', arg: 'separate' })).toEqual({ t: 'admin', cmd: 'mode', arg: 'separate' });
    expect(parseC2S({ t: 'admin', cmd: 'teams', arg: { n: 4 } })).toBeNull();
  });
  it('reach is checked on the same floor only', () => {
    const def = { id: 'x', kind: 'door' as const, roomId: 'r', pos: { x: 10, z: 1.5 }, dir: { x: 0, z: 1 }, state: 'closed' as const };
    expect(canReach({ f: '3F', x: 10, z: 0.5 }, '3F', def)).toBe(true);
    expect(canReach({ f: '4F', x: 10, z: 0.5 }, '3F', def)).toBe(false);
    expect(canReach({ f: '3F', x: 14, z: 0.5 }, '3F', def)).toBe(false);
  });
});

describe('checkMove — 반층 문턱(T3-10 ④)', () => {
  // 5층(반층 방 없음, 계단 뒷벽이 막혀 있다) → 4~5층 층참(4층 소속) → 4.5층 강당(4층 소속) 문
  const g = stairGeom(getFloor(LAYOUT, '5F').stairs[0]!);
  it('위층 층참에서 한 pose 에 아래층 반층 방 문을 넘으며 층을 바꿔도 되돌리지 않는다', () => {
    expect(segmentsBlock(getFloor(LAYOUT, '5F').walls, { x: g.xDown, z: -7.2 }, { x: g.xDown, z: -8.3 })).toBe(true);   // 위층 벽만 보면 막힌다
    for (const x of [g.xUp, g.xDown]) {
      const s = freshMove('5F', x, -7.2, 0);
      expect(checkMove(FLOORS, s, '4F', x, -8.3, 1000).ok).toBe(true);
    }
  });
  it('층을 바꾸면서 벽(문 아닌 곳)을 뚫지는 못한다', () => {
    const s = freshMove('5F', g.cx, -7.2, 0);
    expect(checkMove(FLOORS, s, '4F', g.cx, -8.3, 1000)).toMatchObject({ ok: false, why: 'floor' });
  });
});
