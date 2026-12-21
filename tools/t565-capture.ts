// T5-65: chaser look across time of day. Same spot, same distance, night / day / morning, high / low.
//   npx tsx tools/t565-capture.ts [--out <dir>] [--url http://localhost:5173/] [--tiers high,low] [--tods night,day,morning]
// - Needs the dev server (5173) running. Uses lookdev ?view=7 (chaser idle at x=40, facing the camera).
// - Shots: close (1.5m, full frame) + face crop (2x) + door distance (4m, like the start cut).
// - Output: <out>/{tod}-{shot}-{tier}.png, <out>/stats.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const arg = (n: string, d: string) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : d; };
const out = resolve(process.cwd(), arg('out', join(root, 'tools', 'out', 't565')));
const base = arg('url', 'http://localhost:5173/');
const tiers = arg('tiers', 'high,low').split(',');
const tods = arg('tods', 'night,day,morning').split(',');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// camera [x, z, yaw, pitch]; chaser stands at x=40 z=0
const SHOTS = [
  { name: 'close', cam: [38.5, 0.0, -Math.PI / 2, -0.14], clip: null },
  { name: 'face', cam: [38.5, 0.0, -Math.PI / 2, -0.14], clip: { x: 480, y: 285, width: 320, height: 280 } },
  { name: 'door4m', cam: [36.0, 0.0, -Math.PI / 2, -0.04], clip: null },
] as const;

mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
const stats: Record<string, unknown> = {};
let errTotal = 0;
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  for (const tod of tods) {
    for (const tier of tiers) {
      const page = await ctx.newPage();
      const errs: string[] = [];
      page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
      page.on('pageerror', (e) => errs.push(e.message));
      await page.goto(`${base}?view=7&q=${tier}&shot=1&tod=${tod}`, { waitUntil: 'load' });
      await page.waitForFunction('window.__ready === true', undefined, { timeout: 60_000 });
      await sleep(1200);
      for (const s of SHOTS) {
        await page.evaluate((cam) => {
          const d = (window as unknown as { __dbg: { controls: { place(x: number, z: number, yaw: number, pitch: number): void } } }).__dbg;
          d.controls.place(cam[0]!, cam[1]!, cam[2]!, cam[3]!);
        }, s.cam as unknown as number[]);
        await sleep(900);
        const file = `${tod}-${s.name}-${tier}.png`;
        if (s.clip) {
          const buf = await page.screenshot({ clip: s.clip });
          // upscale the crop 2x through the page so faces are readable side by side
          const big = await page.evaluate(async (b64) => {
            const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
            const c = document.createElement('canvas'); c.width = img.width * 2; c.height = img.height * 2;
            const g = c.getContext('2d')!; g.imageSmoothingEnabled = true; g.drawImage(img, 0, 0, c.width, c.height);
            return c.toDataURL('image/png').split(',')[1]!;
          }, buf.toString('base64'));
          writeFileSync(join(out, file), Buffer.from(big, 'base64'));
        } else {
          await page.screenshot({ path: join(out, file) });
        }
        const st = await page.evaluate(() => (window as unknown as { __stats: { calls: number; tris: number } }).__stats);
        stats[file] = { calls: st.calls, tris: st.tris, errors: errs.slice() };
        console.log(`${file} calls=${st.calls} tris=${st.tris} errors=${errs.length}`);
      }
      errTotal += errs.length;
      await page.close();
    }
  }
} finally {
  await browser.close();
}
writeFileSync(join(out, 'stats.json'), JSON.stringify(stats, null, 2));
console.log(`done -> ${out} (console errors ${errTotal})`);
