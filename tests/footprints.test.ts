// T3-52: data/footprints.json(서버가 읽는 가구 발자국)이 지금 월드(client/src/world)의 충돌 상자와 같은가.
// 실패하면 가구가 바뀐 것: `npx tsx tools/footprints.ts` 로 다시 뽑아 함께 커밋한다.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { FOOTPRINTS_PATH, extractFootprints, formatFootprints } from '../tools/footprints';

it('data/footprints.json matches the world colliders (regenerate: npx tsx tools/footprints.ts)', async () => {
  const fresh = formatFootprints(await extractFootprints());
  expect(readFileSync(FOOTPRINTS_PATH, 'utf8') === fresh, 'data/footprints.json 이 오래됐다 → npx tsx tools/footprints.ts').toBe(true);
}, 120_000);
