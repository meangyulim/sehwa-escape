import { describe, expect, it } from 'vitest';
import { COACH, CoachState } from './coach';

const run = (s: CoachState, sec: number, push: number, rate: number) => { for (let t = 0; t < sec; t += 1 / 30) s.step(1 / 30, push, rate / 30); };
describe('조작 연습 (T5-109)', () => {
  it('걷기만 해서는 끝나지 않는다: 둘러보기는 그대로 남는다', () => {
    const s = new CoachState(); run(s, 30, 1, 0);
    expect(s.walk).toBe(1); expect(s.look).toBe(0); expect(s.phase).toBe('two');
  });
  it('둘러보기만 해도 마찬가지', () => {
    const s = new CoachState(); run(s, 30, 0, 1);
    expect(s.look).toBe(1); expect(s.walk).toBe(0); expect(s.phase).toBe('two');
  });
  it('따로따로 해 보면 두 엄지를 같이 쓸 차례, 같이 쓰면 끝', () => {
    const s = new CoachState(); run(s, 2, 1, 0); run(s, 2, 0, 1);
    expect(s.phase).toBe('both');
    run(s, COACH.BOTH_S + .2, 1, 1); expect(s.phase).toBe('done');
  });
  it('글쇠와 마우스는 둘 다 해 보면 바로 끝', () => {
    const s = new CoachState(false); run(s, 2, 1, 0); run(s, 2, 0, 1); expect(s.phase).toBe('done');
  });
  it('이미 할 줄 아는 학생은 처음부터 같이 써서 몇 초면 끝난다', () => {
    const s = new CoachState(); run(s, 2.5, 1, .8);
    expect(s.phase).toBe('done');
  });
  it('끝내 같이 못 쓰면 정해진 시간 뒤에 넘어간다', () => {
    const s = new CoachState(); run(s, 2, 1, 0); run(s, 2, 0, 1); run(s, COACH.BOTH_MAX_S - 1, 1, 0);
    expect(s.phase).toBe('both'); run(s, 1.5, 1, 0); expect(s.phase).toBe('done');
  });
  it('손가락 신호가 세 프레임에 한 번만 와도 같이 쓴 것으로 친다', () => {
    const s = new CoachState(); run(s, 2, 1, 0); run(s, 2, 0, 1);
    for (let i = 0; i < 90; i++) s.step(1 / 60, 1, i % 3 ? 0 : .05);
    expect(s.phase).toBe('done');
  });
  it('손을 떨거나 살짝 건드린 것은 세지 않는다', () => {
    const s = new CoachState(); run(s, 10, .1, .02);
    expect(s.walk).toBe(0); expect(s.look).toBeLessThan(.3); expect(s.both).toBe(0);
  });
});
