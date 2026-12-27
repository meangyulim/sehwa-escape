import { describe, expect, it } from 'vitest';
import type { News } from '@sehwa/shared/protocol';
import lines from '../../../data/lines.json';
import story from '../../../data/story.json';
import { doneText, hints, josa, newsText, pages, PER_PAGE, timesLeft, type Left } from './frontText';

const time = new Map(story.diary.map(d => [d.id, d.time]));
const all: Left[] = story.diary.map(d => ({ id: d.id, time: d.time }));
const news = (n: Partial<News>): News => ({ kind: 'start', team: 3, name: '', at: 0, ...n });

describe('the words on the classroom TV (T5-143)', () => {
  it('Korean particles follow the last letter of a room name', () => {
    expect(josa('야자 지킴이', '이', '가')).toBe('야자 지킴이가');
    expect(josa('별똥별', '이', '가')).toBe('별똥별이');
    expect(josa('TEAM 7', '이', '가')).toBe('TEAM 7이(가)');
  });
  it('one line for each kind of news, with the number for a room without a name', () => {
    expect(newsText(news({ kind: 'scene', name: '야자 지킴이', id: 'd4' }), time)).toBe('야자 지킴이가 밤 12시의 장면을 찾았어요.');
    expect(newsText(news({ kind: 'teacher', name: '달빛', id: 'chem' }), time)).toBe('달빛이 화학 선생님을 찾았어요.');
    for (const kind of ['start', 'home', 'moon'] as const) expect(newsText(news({ kind }), time)).toMatch(/^3조가 .+\.$/);
  });
  it('the room list turns four at a time and never shows a half empty row', () => {
    const list = Array.from({ length: 9 }, (_, i) => i + 1);
    expect(pages(list)).toEqual([[1, 2, 3, 4], [5, 6, 7, 8], [6, 7, 8, 9]]);
    expect(pages([1, 2])).toEqual([[1, 2]]); expect(pages([])).toEqual([]);
    expect(pages(Array.from({ length: 30 }, (_, i) => i)).every(p => p.length === PER_PAGE)).toBe(true);
  });
  it('what is left is told by its time; the last one is not named', () => {
    expect(timesLeft(all, false)).toBe('아직 아무도 못 찾은 시간: 저녁 6시, 밤 9시, 밤 10시 …');
    expect(timesLeft(all.filter(l => l.id === 'd8'), false)).toBe(lines.ui.free.screen.lastOne);
    expect(timesLeft([], true)).toBe(lines.ui.free.screen.all);
    expect(hints(all, 3).length).toBeGreaterThan(3); expect(hints([], 0).length).toBeGreaterThan(0);
  });
  it('the end of the lesson', () => {
    expect(doneText(5, ['화학 선생님'])).toBe('다섯 장면과 화학 선생님을 찾았어요.');
    expect(doneText(6, ['화학 선생님', '지리 선생님'])).toBe('여섯 장면과 선생님 두 분을 찾았어요.');
    expect(doneText(1, [])).toBe('한 장면을 찾았어요.');
    expect(doneText(0, ['체육 선생님'])).toBe('체육 선생님을 찾았어요.');
    expect(doneText(0, [])).toBe(lines.ui.free.screen.doneNone);
  });
  it('nothing a class can see says that a game may end in another way, or where to look', () => {
    const words = JSON.stringify({ ...lines.ui.free, _note: '' }).replace(/"_note":"[^"]*"/g, '');
    expect(words).not.toMatch(/엔딩|결말|체육 교무실|화학실|에듀테크/);
  });
});
