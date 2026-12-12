import { describe, expect, it } from 'vitest';
import lines from '../../../../data/lines.json';
import { formatNotice } from '../particles';

describe('night notices', () => {
  it.each([
    ['가람', '교실', '가람이 잡혔다! 교실로!'],
    ['토끼', '강당', '토끼가 잡혔다! 강당으로!'],
    ['A', '교무실(행정부)', 'A가 잡혔다! 교무실(행정부)로!'],
    ['별3', '1층', '별3이 잡혔다! 1층으로!'],
  ])('declines %s and %s', (name, room, expected) => {
    expect(formatNotice(lines.teamCaught[0]!, { name, room })).toBe(expected);
  });
  it('chooses the subject and object independently', () => {
    expect(formatNotice(lines.rescued[0]!, { by: '달', name: '별' })).toBe('달이 별을 데리고 나왔다!');
    expect(formatNotice(lines.rescued[0]!, { by: '나비', name: '하루' })).toBe('나비가 하루를 데리고 나왔다!');
  });
  it('keeps nicknames literal', () => {
    expect(formatNotice(lines.rescued[0]!, { by: '{name}', name: '$&별' })).toBe('{name}가 $&별을 데리고 나왔다!');
  });
});
