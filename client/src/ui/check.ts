import type { GameAudio } from '../audio/gameAudio';
// The ✓ stroke (STYLE 6 / ART_SIGNATURE 4: the memo's ✓ and the result checklist's ✓ are the same part: one 0.14 s ink stroke + the same pen sound).
// Used by memo.ts (T4-2a) and, later, the result checklist (T4-3). Styles live in memo.css (.chk).
const NS = 'http://www.w3.org/2000/svg';

/** An ink ✓ drawn over a box. draw = true plays the 0.14 s stroke; false = already on the paper. */
export function checkMark(draw: boolean): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', draw ? 'chk draw' : 'chk');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', 'M3.2 13.4 C5.2 14.6 7.4 17 9 19.6 C11.6 12.4 16 6.6 21.4 3.4');
  p.setAttribute('pathLength', '1');
  svg.append(p);
  return svg;
}

/** Pen sound for a ✓ (alternates the two samples so a quick pair does not repeat). */
export function penSound(audio: GameAudio) {
  penFlip = !penFlip;
  audio.sample(penFlip ? 'check-a' : 'check-b', undefined, { db: -4 });
}
let penFlip = false;
