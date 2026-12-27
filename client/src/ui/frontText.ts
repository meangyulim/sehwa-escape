// The words on the classroom TV (T5-143, frontScreen.ts), as pure functions so they can be tested without a page.
import type { News } from '@sehwa/shared/protocol';
import lines from '../../../data/lines.json';

const S = lines.ui.free.screen;
export const PER_PAGE = 4;
/** four rooms at a time. The last page is filled up from the one before it, so the row is never half empty */
export const pages = <T>(list: readonly T[]): T[][] => Array.from({ length: Math.ceil(list.length / PER_PAGE) }, (_, i) => { const at = Math.max(0, Math.min(i * PER_PAGE, list.length - PER_PAGE)); return list.slice(at, at + PER_PAGE); });

/** '야자 지킴이' + 가, '별똥별' + 이. A name that does not end in a Hangul syllable gets both */
export function josa(word: string, closed: string, open: string): string {
  const c = word.normalize('NFC').charCodeAt(word.normalize('NFC').length - 1) - 0xac00;
  return `${word}${c >= 0 && c < 11172 ? (c % 28 ? closed : open) : `${closed}(${open})`}`;
}
const byId = lines.ui.teachers.list as Record<string, { name: string }>;

export function newsText(n: News, time: ReadonlyMap<string, string>): string {
  const who = josa(n.name || lines.ui.teamName.replace('{n}', String(n.team)), '이', '가');
  const text = S.news[n.kind].replace('{who}', who);
  if (n.kind === 'scene') return text.replace('{time}', time.get(n.id ?? '') ?? '');
  return n.kind === 'teacher' ? text.replace('{what}', josa(byId[n.id ?? '']?.name ?? '', '을', '를')) : text;
}
export interface Left { id: string; time: string }
const LAST = 'd8';
/** the right end of the strip: the times nobody has found. The last picture is not named as a time: 'now' would read strangely */
export function timesLeft(left: readonly Left[], done: boolean): string {
  const times = left.filter(l => l.id !== LAST);
  if (!left.length) return S.all;
  if (!times.length) return S.lastOne;
  return done ? S.wonder.replace('{time}', times[0]!.time) : S.times.replace('{list}', times.slice(0, 3).map(l => l.time).join(', ') + (times.length > 3 ? ' …' : ''));
}
/** what to say while nothing new is found: never where, never how */
export function hints(left: readonly Left[], people: number): string[] {
  const times = left.filter(l => l.id !== LAST);
  return [
    ...times.slice(0, 3).map(l => S.wonder.replace('{time}', l.time)),
    ...(people ? [S.hintPeople.replace('{n}', S.count[people - 1] ?? String(people))] : []),
    ...(times.length ? [S.hintScene] : left.length ? [S.lastOne] : []),
    S.hintNote,
  ];
}
export function doneText(scenes: number, people: readonly string[]): string {
  if (!scenes && !people.length) return S.doneNone;
  const a = scenes ? S.doneScenes.replace('{n}', S.count[scenes - 1] ?? String(scenes)) : '';
  const b = people.length === 1 ? people[0]! : people.length ? S.donePeople.replace('{n}', S.count[people.length - 1] ?? String(people.length)) : '';
  return S.done.replace('{what}', josa(a && b ? `${josa(a, '과', '와')} ${b}` : a || b, '을', '를'));
}
