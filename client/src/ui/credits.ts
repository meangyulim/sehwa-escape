// The credits (T5-98): what used to be a black screen after the morning cut (STORY B7) is a slow roll over the night school.
// Names on it are the ones already on this device (the roster of the round); the rest is data/lines.json `credits`.
// A finger or the mouse button held down makes it faster. It stops on the last card and stays there.
import type { PlayerInfo, TeamStatus } from '@sehwa/shared/protocol';
import { teamName } from './session';
import lines from '../../../data/lines.json';
import story from '../../../data/story.json';
import { scenePicture } from './recap';
import type { Scene } from './storyScenes';
import { TEACHERS, teacherImage, teacherText } from './teacherList';
import type { DollId } from '../art/teacherDoll';
import './credits.css';

const C = lines.credits;
const ROLL_S = 46;                    // the ending tune has about 58 s left when the roll starts (scenes.ts endingMusic)
const MIN_PX_S = 34, MAX_PX_S = 130;  // a short list does not crawl, a long one can still be read
const FAST = 4;
/** the director's card before the roll (T5-137): alone in the middle of the screen, the largest letters of the credits, like the name that opens a film. ROLL_AT = when the roll sets off underneath: its first line comes in as the name goes out */
const CARD_MS = 5400, ROLL_AT = 5000;
/** how long the last card stands before the scene behind the credits (T5-139); a touch brings it at once */
const AFTER_MS = 3400;
const img = (n: string) => `${import.meta.env.BASE_URL}img/${n}.webp`;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

/** somebody this student did not find: the same plain shape for everyone, so it gives nobody away */
const SHADOW = '<svg viewBox="0 0 100 200" aria-hidden="true"><path d="M50 6C24 6 9 25 9 50c0 17 7 30 19 37-9 7-14 20-16 38-1 8 3 12 8 12 3 0 5-1 6-3l2 50c0 7 4 10 10 10h6c4 0 6-3 6-6s2 6 6 6h6c6 0 10-3 10-10l2-50c1 2 3 3 6 3 5 0 9-4 8-12-2-18-7-31-16-38 12-7 19-20 19-37C91 25 76 6 50 6z"/><text x="50" y="66" text-anchor="middle">?</text></svg>';

export interface CreditTeam { team: number; names: string[] }
/** teams in the order they got out (the rest by number), names as on the roster; empty teams are left out */
export function creditTeams(teams: readonly TeamStatus[], players: readonly PlayerInfo[]): CreditTeam[] {
  const rank = (t: number) => teams.find((q) => q.team === t)?.escapedRank ?? Infinity;
  return [...new Set(players.map((p) => p.team))].filter((t) => t > 0).sort((a, b) => (rank(a) === rank(b) ? a - b : rank(a) - rank(b)))
    .map((team) => ({ team, names: players.filter((p) => p.team === team).map((p) => p.name) }));
}
/** px per second so that the whole way takes about ROLL_S */
export const rollSpeed = (px: number): number => Math.min(MAX_PX_S, Math.max(MIN_PX_S, px / ROLL_S));

/** the scene behind the credits (T5-139): the teachers this student found wave, the others stay a shadow with a question mark */
function foundTeachers(friends: readonly DollId[]): HTMLElement {
  const box = el('div', 'cr-after'), row = el('div', 'cr-wave'), W = lines.ui.teachers, left = TEACHERS.filter((id) => !friends.includes(id)).length;
  for (const id of friends) { const f = el('figure'), i = el('img'); i.src = teacherImage(id, true); i.alt = ''; i.draggable = false; f.append(i, el('figcaption', undefined, teacherText(id).name)); row.append(f); }
  for (let k = 0; k < left; k++) { const f = el('figure', 'not'); f.innerHTML = SHADOW; f.append(el('figcaption', undefined, '?')); row.append(f); }
  [...row.children].forEach((f, k) => (f as HTMLElement).style.setProperty('--k', String(k)));
  row.style.setProperty('--n', String(Math.max(3, TEACHERS.length)));      // side by side on an upright phone too
  if (friends.length) box.append(el('h3', undefined, W.count.replace('{n}', String(friends.length)).replace('{all}', String(TEACHERS.length))));
  box.append(row); if (left) box.append(el('p', 'cr-left', friends.length ? W.some.replace('{n}', String(left)) : W.none));
  return box;
}

/** a button on the last card: alone = play again, a free class = one more game in this room / pick a room (T5-143) */
export interface CreditAct { text: string; run(): void }
/** Fill the (black) ending layer with the roll. acts = the buttons on the last card (none in a class that ends together); note = a line above them. Returns a way to go straight to that card. night = that night's eight pictures as far as this team knows them (T5-106). friends = the hidden teachers this student has found (T5-130): once the credits are over they come out one by one, like the scene hidden behind a film's credits (T5-139). Left out = no such scene. chime = sounds when it opens */
export function rollCredits(layer: HTMLElement, teams: readonly CreditTeam[], signal: AbortSignal, acts: readonly CreditAct[] = [], night: readonly Scene[] = [], friends?: readonly DollId[], chime?: () => void, note = ''): () => void {
  layer.classList.add('credits'); layer.setAttribute('aria-live', 'off');
  const back = el('img', 'cr-back'); back.src = img('title'); back.alt = ''; back.draggable = false;
  const roll = el('div', 'cr-roll');
  let pics = 0;
  const section = (cls: string, head: string | null, body: (Node | string)[], pic = true) => {
    const s = el('section', `cr-sec ${cls}`), col = el('div', 'cr-col');
    if (head) col.append(el('h3', undefined, head));
    for (const b of body) col.append(typeof b === 'string' ? el('p', undefined, b) : b);
    s.append(col);
    if (pic && pics < 6) {
      const f = el('figure', `cr-pic ${pics % 2 ? 'r' : 'l'}`), i = el('img');
      i.src = img(`credits-${++pics}`); i.alt = ''; i.draggable = false;
      f.append(i); s.append(f);
    }
    roll.append(s);
  };
  const rows = (list: readonly (readonly string[])[]) => {
    const d = el('dl');
    for (const [a, b] of list) d.append(el('dt', undefined, a), el('dd', undefined, b));
    return d;
  };
  const director = () => { const d = el('div', 'cr-director'); d.append(el('p', undefined, C.director.role), el('h2', undefined, C.director.name)); return d; };
  section('cr-title', null, [el('h2', undefined, C.title), el('p', undefined, C.sub)], false);
  if (night.length) {
    const grid = el('div', 'cr-night');
    for (const s of night) { const f = el('figure'); f.append(scenePicture(s), el('figcaption', undefined, s.art ? `${s.time}, ${s.place}` : s.time)); grid.append(f); }
    section('cr-story', story.recap.title, [grid], false);
  }
  section('', C.castHead, [rows(C.cast)]);
  if (teams.length) section('cr-teams', C.teamsHead, teams.map((t) => {
    const d = el('div', 'cr-team'), n = el('p', 'cr-names');
    d.append(el('b', undefined, teamName(t.team)));
    for (const name of t.names) n.append(el('span', 'nickname', name));
    d.append(n);
    return d;
  }));
  section('', C.madeHead, [rows(C.made)]);
  section('', C.musicHead, [el('p', 'cr-big', C.musicBy), ...C.albums, el('p', 'cr-note', C.musicNote)]);
  section('', C.soundHead, [...C.sounds, el('p', 'cr-note', C.soundNote)]);
  section('', C.toolsHead, [rows(C.tools)]);
  section('cr-thanks', null, [...C.thanks]);
  const last = el('section', 'cr-sec cr-last'), card = el('div', 'cr-col');
  card.append(...C.last.map((t, i) => el('p', i ? 'cr-bow' : undefined, t)), el('h2', undefined, C.title));
  const after = friends ? foundTeachers(friends) : null;
  if (acts.length) {
    const box = el('div', 'cr-acts');
    for (const a of acts) { const b = el('button', 'cr-home', a.text); b.type = 'button'; b.addEventListener('click', a.run); box.append(b); }
    if (note) box.prepend(el('p', undefined, note));
    (after ?? card).append(box);
  }
  last.append(card); roll.append(last);
  const tip = el('p', 'cr-tip', C.faster);
  const opening = director();
  layer.replaceChildren(back, roll, opening, ...(after ? [after] : []), tip);

  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !roll.animate) { layer.classList.add('still'); roll.prepend(opening); if (after) roll.append(after); return () => { layer.scrollTop = layer.scrollHeight; }; }
  const h = layer.clientHeight, end = last.offsetTop + last.offsetHeight / 2 - h / 2, way = h + end;
  const run = roll.animate([{ transform: `translateY(${h}px)` }, { transform: `translateY(${-end}px)` }], { duration: (way / rollSpeed(way)) * 1000, delay: ROLL_AT, fill: 'both' });
  const card0 = opening.animate([{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'scale(.985)', offset: 0.24 }, { opacity: 1, transform: 'scale(1.015)', offset: 0.76 }, { opacity: 0, transform: 'scale(1.03)' }], { duration: CARD_MS, fill: 'both' });
  const fast = (on: boolean) => () => { for (const a of [run, card0]) if (a.playState === 'running') a.playbackRate = on ? FAST : 1; };
  layer.addEventListener('pointerdown', fast(true), { signal });
  for (const e of ['pointerup', 'pointercancel', 'pointerleave'] as const) layer.addEventListener(e, fast(false), { signal });
  let wait = 0;
  const meet = () => { clearTimeout(wait); if (layer.classList.contains('after')) return; layer.classList.add('after'); chime?.(); };
  signal.addEventListener('abort', () => { clearTimeout(wait); run.cancel(); card0.cancel(); }, { once: true });
  run.finished.then(() => { layer.classList.add('done'); if (after) { wait = window.setTimeout(meet, AFTER_MS); layer.addEventListener('pointerdown', meet, { signal, once: true }); } }, () => { /* cancelled */ });
  return () => { card0.finish(); run.finish(); layer.classList.add('done'); if (after) meet(); };
}
