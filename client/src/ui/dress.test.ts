import { describe, expect, it } from 'vitest';
import { LOOKS, type Look } from '@sehwa/shared/look';
import { STYLE_BIT } from '@sehwa/shared/protocol';
import lines from '../../../data/lines.json';
import { summary, wearOf, withWear } from './dress';
import { HAIR_SWATCH, HOOD_SWATCH } from './dressColors';

const D = lines.ui.dress, plain: Look = { hair: 0, tone: 0, deco: 0, hoodie: 2 };
describe('거울 앞에서 (T5-118)', () => {
  it('고르는 칸의 글자와 색이 모델이 그릴 수 있는 가짓수와 같다', () => {
    expect(D.hair.of).toHaveLength(LOOKS.hair); expect(D.tone.of).toHaveLength(LOOKS.tone); expect(D.deco.of).toHaveLength(LOOKS.deco); expect(D.wear.of).toHaveLength(1 + LOOKS.hoodie);
    expect(HAIR_SWATCH).toHaveLength(LOOKS.tone); expect(HOOD_SWATCH).toHaveLength(LOOKS.hoodie);
  });
  it('겉옷: 후드를 고르면 후드를 입고, 교복을 고르면 벗는다. 틴트·귀걸이는 그대로', () => {
    const s = STYLE_BIT.TINT | STYLE_BIT.EARRING; expect(wearOf(plain, s)).toBe(0);
    for (let at = 1; at <= LOOKS.hoodie; at++) { const w = withWear(plain, s, at); expect(wearOf(w.look, w.style)).toBe(at); expect(w.style & s).toBe(s); expect({ ...w.look, hoodie: 2 }).toEqual(plain); }
    const off = withWear(plain, s | STYLE_BIT.HOOD, 0); expect(off.style).toBe(s); expect(off.look).toEqual(plain);
  });
  it('대기실의 한 줄은 고른 것만 적는다', () => {
    expect(summary(plain, 0)).toBe(D.hair.of[0]);
    expect(summary({ hair: 2, tone: 1, deco: 1, hoodie: 0 }, STYLE_BIT.HOOD | STYLE_BIT.EARRING)).toBe([D.hair.of[2], D.deco.of[1], D.wear.of[1], lines.ui.style.earring].join(' · '));
  });
});
