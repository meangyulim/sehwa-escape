import { describe, expect, it } from 'vitest';
import { barsShown, barsTall, canSwipe, menuOf, safariMajor, shellOf } from './iosView';

const S = (v: string) => `Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${v} Mobile/15E148 Safari/604.1`;
const IN = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
describe('iPhone view guide (T5-99)', () => {
  it('names the browser', () => {
    expect(shellOf(S('26.1'))).toBe('safari');
    expect(shellOf(`${IN} KAKAOTALK 11.0.0`)).toBe('kakao');
    expect(shellOf(`${IN} Instagram 300.0`)).toBe('inapp');
    expect(shellOf(IN)).toBe('inapp');                                     // an unknown app's web view has no Version/
    expect(shellOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0 Mobile/15E148 Safari/604.1')).toBe('other');
  });
  it('menu order by Safari version, not by the frozen OS number', () => {
    expect(safariMajor(S('26.1'))).toBe(26);
    expect([S('16.6'), S('17.5'), S('18.6'), S('26.0'), S('27.0'), 'x'].map((u) => menuOf(safariMajor(u)))).toEqual(['aa', 'aa', 'more', 'more', 'page', 'more']);
  });
  it('only Safari before 26 folds its bars at a push (T5-126); an unknown version is not promised that', () => {
    expect(['15.6', '16.6', '17.5', '18.6', '26.0', '27.0'].map((v) => canSwipe(safariMajor(S(v))))).toEqual([true, true, true, true, false, false]); expect(canSwipe(safariMajor('x'))).toBe(false);
  });
  it('bars are in the way only in landscape and only when they take real room', () => {
    expect(barsShown(844, 340, 390, 844)).toBe(true);
    expect(barsShown(844, 390, 390, 844)).toBe(false);
    expect(barsShown(844, 370, 390, 844)).toBe(true);
    expect(barsShown(390, 664, 390, 844)).toBe(false);
  });
  it('upright the guide comes too (T5-108): bars take a fifth of the height, a home-screen app or a hidden bar does not', () => {
    expect(barsTall(390, 664, 390, 844)).toBe(true);
    expect(barsTall(375, 548, 375, 667)).toBe(true);
    expect(barsTall(390, 797, 390, 844)).toBe(false);
    expect(barsTall(844, 340, 390, 844)).toBe(false);
  });
});
