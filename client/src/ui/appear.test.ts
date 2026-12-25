import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// T5-127: 붙이고 requestAnimationFrame 한 번 뒤에 클래스를 더하면 크롬에서는 전환이 시작되지 않아 그림이 퍽 떴다. appear() 를 쓴다(두 번 기다리는 것은 된다)
describe('fading in what was just added', () => {
  it('nobody adds the class one animation frame after appending', () => {
    const root = new URL('../', import.meta.url), bad: string[] = [];
    for (const f of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
      if (!f.endsWith('.ts') || f.endsWith('.test.ts')) continue;
      const src = readFileSync(new URL(f.replaceAll('\\', '/'), root), 'utf8');
      for (const m of src.matchAll(/(\(\) => )?requestAnimationFrame\(\(\) => [\w?.!]+classList\.(add|remove)\(/g)) if (!m[1]) bad.push(`${f}: ${m[0]}`);
    }
    expect(bad).toEqual([]);
  });
});
