import { describe, expect, it } from 'vitest';
import type { ClueCard } from '@sehwa/shared/types';
import { MomentQueue, holdFor } from './moment';

const card = { kind: 'staff', title: '', notes: [] } as unknown as ClueCard;
const names = (q: MomentQueue) => { const out: string[] = []; for (let i = q.next(); i; i = q.next()) out.push(i.kind === 'clue' ? `clue ${i.id}` : i.text); return out; };

describe('조원이 찾은 단서의 차례 (T5-106)', () => {
  it('들어온 차례대로, 밀리면 가장 새 것 둘만', () => {
    const q = new MomentQueue(); for (const id of ['a', 'b', 'c', 'd']) q.clue(id, '메모', card);
    expect(names(q)).toEqual(['clue c', 'clue d']); expect(q.size).toBe(0);
  });
  it('같은 단서는 한 번만 알린다', () => {
    const q = new MomentQueue(); q.clue('a', '메모', card); q.clue('a', '메모', card);
    expect(names(q)).toEqual(['clue a']);
  });
  it('쫓기는 동안 조원이 찾아서 풀기까지 했으면 쓸데없어진 단서는 알리지 않는다. 그림이 없는 문제는 말 한마디', () => {
    const q = new MomentQueue(); q.clue('a', '메모', card); q.clue('b', '달력', card); q.solved('a', '불이 들어왔다');
    expect(names(q)).toEqual(['clue b', '불이 들어왔다']);
    q.clue('c', '칠판', card); q.solved('c'); expect(q.size).toBe(0);
  });
  it('덜 읽고 거둔 것은 맨 먼저 다시, 거의 다 읽은 것은 그만', () => {
    const q = new MomentQueue(); q.clue('a', '메모', card); q.clue('b', '메모', card);
    const a = q.next()!; q.back(a, 4, 6); expect(names(q)).toEqual(['clue a', 'clue b']);
    q.clue('c', '메모', card); const c = q.next()!; q.back(c, 1, 6); expect(names(q)).toEqual([]);
  });
  it('글이 길면 더 오래 머문다', () => { expect(holdFor(10)).toBe(5); expect(holdFor(45)).toBe(7.5); expect(holdFor(200)).toBe(9); });
});
