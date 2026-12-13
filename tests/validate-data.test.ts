// T3-64: data/*.json 검사(tools/validate-data.ts). 실패하면 표의 파일·키·이유를 고친다(글꼴이면 npx tsx tools/fonts.ts).
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import { formatIssues, validateData } from '../tools/validate-data';

const tmp = mkdtempSync(join(tmpdir(), 'sehwa-data-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mutated(name: string, file: string, edit: (o: Record<string, any>) => void): string {
  const dir = join(tmp, name);
  cpSync(join(__dirname, '../data'), dir, { recursive: true });
  const f = join(dir, file);
  const o = JSON.parse(readFileSync(f, 'utf8'));
  edit(o);
  writeFileSync(f, JSON.stringify(o), 'utf8');
  return dir;
}
const errors = (dataDir?: string) => validateData({ dataDir }).filter((i) => i.level === 'error');

it('current data passes', () => {
  const e = errors();
  expect(e, '\n' + formatIssues(e)).toEqual([]);
});

it('fails when a key used by code is removed from lines.json', () => {
  const e = errors(mutated('lines-key', 'lines.json', (o) => { delete o.rescued; }));
  expect(e.some((i) => i.file === 'lines.json' && i.key === 'rescued')).toBe(true);
});

it('fails on broken puzzle references and quiz answers', () => {
  const p = errors(mutated('puzzle', 'puzzles.json', (o) => { o.puzzles[1].requires = ['p-nope']; o.puzzles[0].memoLine = 'Z'; }));
  expect(p.some((i) => i.key === 'p-4f-piano.requires[0]')).toBe(true);
  expect(p.some((i) => i.key === 'p-5f-locker.memoLine')).toBe(true);
  const q = errors(mutated('quiz', 'quiz.json', (o) => { o.items[0].answer = 7; }));
  expect(q.some((i) => i.file === 'quiz.json' && i.key.endsWith('.answer'))).toBe(true);
});
