// T5-61 capture: waiting screen style paper at low landscape heights; reports scroll overflow and paper bounds.
//   npx tsx tools/t561-capture.ts   (dev server 5173 must be running)
import { mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const out = join(root, 'tools', 'out', 't561');
mkdirSync(out, { recursive: true });
const sizes: [number, number, boolean][] = [[844, 400, true], [740, 360, true], [932, 430, true], [1180, 820, true], [1366, 1024, false]];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--hide-scrollbars'] });
for (const [w, h, touch] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
  await ctx.addInitScript('window.__name = (f) => f;');
  const page = await ctx.newPage();
  const errs: string[] = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('http://localhost:5173/?mode=solo&debug=1&chaser=0&teams=5', { waitUntil: 'load' });
  await page.waitForSelector('.sty-toggles:not([hidden])', { timeout: 30000 });
  // lines.json tag keys come from Neon (H-44); until then inject GDD 4-2 texts so the layout is measured with them
  await page.evaluate(() => {
    const tx = ['걸리면 한 번 봐줘요', '그냥 멋이에요', '우리 조 눈에 반짝여요'];
    document.querySelectorAll('.sty-item').forEach((it, i) => { if (!it.querySelector('.sty-tag')) { const t = document.createElement('span'); t.className = 'sty-tag'; t.textContent = tx[i]!; it.append(t); } });
    const g = document.querySelector('.sty-gain'); if (g) g.lastChild!.textContent = '틴트·귀걸이는 지킨 채 나가면 +50점과 별. 대신 더 멀리서 들켜요';
  });
  await new Promise(r => setTimeout(r, 800));
  const m = await page.evaluate(() => {
    const wv = document.querySelector('.wait2d') as HTMLElement, s = document.querySelector('.sty-toggles') as HTMLElement, r = s.getBoundingClientRect();
    return { scroll: wv.scrollHeight - wv.clientHeight, paper: [Math.round(r.top), Math.round(r.bottom), Math.round(r.width)], vh: innerHeight, tags: document.querySelectorAll('.sty-tag').length, cost: !!document.querySelector('.sty-cost') };
  });
  console.log(`${w}x${h}`, JSON.stringify(m), 'errors', errs.length);
  await page.screenshot({ path: join(out, `${w}x${h}.png`) });
  await ctx.close();
}
await browser.close();
