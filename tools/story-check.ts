// '스토리만 보기'(?mode=story, T5-112)를 사람처럼 눌러 가며 확인한다: 열네 장면 → 세 결말 → 크레딧.
//   npx tsx tools/story-check.ts [--base http://localhost:5173/] [--size 874x402] [--webkit] [--shots DIR] [--fast]   (--fast = 강당 장면은 건너뛰고 결말 하나만)
// 공용 개발 서버 5173(또는 실제 주소)이 떠 있어야 한다. 도는 동안 client/src 를 고치지 않는다(고치면 화면이 새로 열린다).
import { mkdirSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { chromium, webkit, type Page } from 'playwright';
import story from '../data/story.json';

const { values: a } = parseArgs({ options: { base: { type: 'string', default: 'http://localhost:5173/' }, size: { type: 'string', default: '874x402' }, webkit: { type: 'boolean', default: false }, fast: { type: 'boolean', default: false }, shots: { type: 'string' } } });
const [W, H] = a.size.split('x').map(Number) as [number, number], touch = W < 1200;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let fails = 0, errors = 0, shots = 0;
const check = (ok: boolean, what: string) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); };
if (a.shots) mkdirSync(a.shots, { recursive: true });
const browser = a.webkit ? await webkit.launch({ headless: true }) : await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11'] });
const page: Page = await (await browser.newContext({ viewport: { width: W, height: H }, hasTouch: touch, ...(a.webkit ? {} : { isMobile: touch }) })).newPage();
page.on('pageerror', (e) => { errors++; console.log('  page error', e.message); });
page.on('console', (m) => { if (m.type() === 'error') { errors++; console.log('  console', m.text().slice(0, 160)); } });
const shot = async (name: string) => { if (a.shots) await page.screenshot({ path: `${a.shots}/${String(shots++).padStart(2, '0')}-${name}.png` }); };
const press = (sel: string) => (touch ? page.locator(sel).tap({ timeout: 8000 }) : page.locator(sel).click({ timeout: 8000 }));
const text = (sel: string) => page.locator(sel).first().innerText({ timeout: 1500 }).then((t) => t.replace(/\s+/g, ' ').trim(), () => '');
const until = async (fn: () => Promise<boolean>, ms: number) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(150)) if (await fn()) return true; return false; };
const seen = (sel: string, ms = 9000) => page.waitForSelector(sel, { timeout: ms }).then(() => true, () => false);
const scene = async () => Number(/^(\d+)\//.exec(await text('.tell-bar:not([hidden]) .tell-name'))?.[1] ?? 0);
/** 화면 밖으로 나갔거나 서로 겹친 단추가 없나 */
const tidy = async (what: string, sels: string[]) => {
  const boxes = [];
  for (const s of sels) for (const l of await page.locator(s).all()) { const b = await l.isVisible() ? await l.boundingBox() : null; if (b) boxes.push({ s, ...b }); }      // 낮은 폰에서는 그림이 떠 있는 동안 할 일 띠가 숨는다
  const out = boxes.filter((b) => b.x < 0 || b.y < 0 || b.x + b.width > W + 1 || b.y + b.height > H + 1), small = boxes.filter((b) => b.s.startsWith('.tell') && (b.height < 43 || b.width < 43));
  const over = boxes.flatMap((p, i) => boxes.slice(i + 1).filter((q) => p.x < q.x + q.width - 1 && q.x < p.x + p.width - 1 && p.y < q.y + q.height - 1 && q.y < p.y + p.height - 1).map((q) => `${p.s}×${q.s}`));
  check(!out.length && !small.length && !over.length, `${what}: buttons inside the screen, big enough, apart ${[...out.map((b) => `out ${b.s}`), ...small.map((b) => `small ${b.s}`), ...over].join(', ')}`);
};

const M = story.moments as Record<string, { art?: string; title?: string; say?: string }>, D = story.diary;
const title = (p: string) => { const d = D.find((q) => q.id === M[p]!.art); return d ? `${d.time}, ${d.place}` : M[p]!.title ?? ''; };
const ORDER = [null, 'p-5f-locker', 'p-4f-piano', 'p-4f-hall', 'p-3f-switch', 'p-2f-keybox', 'p-2f-tray', 'p-1f-indicator', null, 'p-1f-library', 'p-b1-earth', 'p-2f-pc', 'p-6f-cafe', null];

const go = async (q: string) => { await page.goto(`${a.base}?${q}`); if (touch && !(await seen('.tell-bar:not([hidden]), .iv', 60000))) console.log('  nothing came up'); if (await page.locator('.iv button').count()) await page.locator('.iv button').last().tap().catch(() => undefined); };
await go('mode=story');
check(await seen('.tell-bar:not([hidden])', 60000), 'the day cut has the button'); await sleep(1500); await shot('cut'); await press('.tell-next');
check(await until(async () => (await scene()) === 1, 20000), 'skipped to the night, scene 1');
await sleep(800); await shot('1'); check((await page.locator('.coach').count()) === 0 || !(await page.locator('.coach').isVisible()), 'no practice, no walking buttons'); check(!(await page.locator('.tc-act').isVisible()), 'the hand button is out of the way');
for (let n = 2; n <= ORDER.length; n++) {
  await sleep(400); await press('.tell-next'); check(await until(async () => (await scene()) === n, 3000), `scene ${n}`);
  const p = ORDER[n - 1];
  if (p === 'p-4f-hall') {
    if (a.fast) { await sleep(1500); await press('.tell-next'); }
    else {
      const said = new Set<string>(); const lit = await until(async () => { const s = await text('.speech'); if (s) said.add(s); if (said.size === 1) await shot('hall'); return (await page.locator('.st.on').count()) > 0; }, 75000);
      check(lit && [...said].some((s) => s.includes('오랜만에')) && [...said].some((s) => s.includes('숨어 봐서')), `the hall: she came, spoke twice and left (${[...said].join(' | ')})`);
    }
  }
  if (p) { check(await seen('.st.on') && (await text('.st-side b')).includes(title(p)) && (await text('.st .st-say')) === M[p]!.say, `  picture '${title(p)}' with its line`); await sleep(500); await shot(p); }
  if (n === 3) await tidy('scene', ['.st-page', '.tell-letter', '.tell-back', '.tell-next']);
  if (p === 'p-3f-switch') {
    await press('.tell-letter'); check(await seen('.note-sheet.open'), '  the letters open'); await sleep(700); await shot('letter'); await tidy('notebook', ['.note-sheet.open .nb-shut', '.tell-next']);
    await press('.nb-shut'); check(await seen('.st.on'), '  the picture is back after the notebook'); await sleep(300); await press('.tell-back'); check(await until(async () => (await scene()) === n - 1, 3000), '  back'); await sleep(700);
    if (a.fast || !(await page.locator('.st.on').count())) await press('.tell-next');      // 강당을 처음부터: 다녀가는 것을 건너뛰면 그림
    check(await seen('.st.on'), '  skipping the visit shows the picture'); await sleep(400); await press('.tell-next'); await until(async () => (await scene()) === n, 3000); await seen('.st.on'); await press('.tell-letter'); await seen('.note-sheet.open');
  }
  if (n === 9) { check(await seen('.st-list.blank', 12000), "  tonight's list, one line left"); await sleep(900); await shot('list'); }
  if (n === ORDER.length) { check(await seen('.xa.on'), '  the voice at the door'); await until(async () => { if (await page.locator('.xa-yes').count()) return true; await page.locator('.xa p').click({ timeout: 1000 }).catch(() => undefined); return false; }, 12000); await sleep(300); await shot('door'); await tidy('door', ['.xa-yes', '.xa-no', '.tell-low', '.tell-back']); }
}
const ending = async (k: 'full' | 'mid' | 'low') => {
  const want = (k === 'full' ? story.endings.full.before : story.endings[k].lines).map((l) => l.text), got = new Set<string>(); let drawn = false;
  const all = await until(async () => { for (const l of await page.locator('.fin-line.show').allInnerTexts()) got.add(l); if (!drawn && await page.locator('.fin-moon.tap').count()) { drawn = true; await press('.fin-moon.tap').catch(() => undefined); } return want.every((w) => got.has(w)) && (k !== 'full' || got.has(story.endings.full.after[0]!.text)); }, 45000);
  check(all, `ending '${story.endings[k].name}': every line`); await shot(`end-${k}`);
};
await press('.xa-yes'); await ending('full');
if (!a.fast) { check(await until(async () => (await page.locator('.credits').count()) > 0, 90000), 'the credits roll'); await sleep(1500); await shot('credits'); }
for (const [name, k] of a.fast ? [] : [['알아차림', 'mid'], ['탈출', 'low']] as const) {
  await press('.tell-other'); await sleep(300); await tidy('other endings', ['.tell-other', '.tell-list button']); await shot('other');
  await (touch ? page.locator('.tell-list button', { hasText: name }).tap() : page.locator('.tell-list button', { hasText: name }).click()); await sleep(1500);
  if (await page.locator('.iv button').count()) await page.locator('.iv button').last().tap().catch(() => undefined);
  await ending(k);
}
check(errors === 0, `errors ${errors}`);
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
await browser.close(); process.exit(fails ? 1 : 0);
