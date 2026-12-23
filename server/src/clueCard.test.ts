import { describe, expect, it } from 'vitest';
import type { ClueCard, PuzzleVariant } from '@sehwa/shared/types';
import lines from '../../data/lines.json';
import { PUZZLES } from './data';

// T5-74: the clue picture must say exactly what the answer needs - the players never see the clue sentence any more.
const KDC = ['총류', '철학', '종교', '사회과학', '자연과학', '기술과학', '예술', '언어', '문학', '역사'];
/** the wall chart in the chemistry room (lines.json ui.clue.dyes): the same table the players look at */
const DYE = Object.fromEntries(lines.ui.clue.dyes.rows.map(([ind, ...c]) => [ind!, Object.fromEntries(lines.ui.clue.dyes.ph.map((ph, i) => [ph, c[i]!]))]));
/** the answer a player reads off the picture */
function read(c: ClueCard): string | string[] {
  switch (c.kind) {
    case 'calendar': return [...c.days].sort((a, b) => a - b).map((d) => String(d).padStart(2, '0')).join('');
    case 'staff': return c.notes;
    case 'program': return c.order;
    case 'tray': return c.slots;
    case 'books': return c.order.map((n) => String(KDC.indexOf(n))).join('');
    case 'beakers': return c.steps.map((s) => DYE[s.ind]![s.ph]!);
    case 'circuit': {
      const words = c.lines.join(' ').match(/위|아래|전체/g)!.filter((w, i, a) => a.indexOf(w) === i);
      const seq = words.map((w) => ({ 전체: 'S1', 위: 'S2', 아래: 'S3' })[w]!);
      return [...seq, ...['S1', 'S2', 'S3'].filter((s) => !seq.includes(s))];
    }
  }
}
const all = PUZZLES.flatMap((p) => (p.variants ?? []).map((v): [string, PuzzleVariant] => [`${p.id} ${String(v.answer)}`, v]));

describe('clue pictures (T5-74)', () => {
  it('the seven drawn clues have a picture for every variant', () => {
    for (const id of ['p-2f-keybox', 'p-4f-piano', 'p-1f-library', 'p-1f-indicator', 'p-b1-circuit', 'p-4f-hall', 'p-2f-tray'])
      for (const v of PUZZLES.find((p) => p.id === id)!.variants!) expect(v.card, `${id} ${String(v.answer)}`).toBeTruthy();
  });
  it.each(all.filter(([, v]) => v.card))('%s: the picture reads as the answer', (_, v) => { expect(read(v.card!)).toEqual(v.answer); });
  it('no hint spells out an answer', () => {
    for (const p of PUZZLES) for (const v of p.variants ?? []) {
      const h = v.hint ?? p.hint ?? '';
      if (typeof v.answer === 'string') expect(h).not.toContain(v.answer);
      else expect(v.answer.every((a) => h.includes(a)), `${p.id} ${String(v.answer)}: ${h}`).toBe(false);
    }
  });
});
