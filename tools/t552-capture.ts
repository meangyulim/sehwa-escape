// T5-52 캡처: 4층 음악실 이동(전실 정면·통로·음악실 안). npx tsx tools/t552-capture.ts  → tools/out/t552
import { mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright';
const root = resolve(import.meta.dirname, '..');
const out = join(root, 'tools', 'out', 't552'); mkdirSync(out, { recursive: true });
const PI = Math.PI;
const shots: [string, string, number, number, number, number, number][] = [
  ['vest-front', '4F', 26, 0, 0, PI / 2, 0],
  ['vest-front-near', '4F', 18, 0, 0, PI / 2, 0],
  ['passage', '4F', 12, 0, 0, PI / 2, 0],
  ['music-in', '4F', 7, 0.5, 0, PI / 2, 0],
  ['music-piano', '4F', 7, 0.5, 0, PI / 2 + 0.9, 0.05],
  ['music-back', '4F', 1.5, 1, 0, -PI / 2, 0],
  ['vest-from-room', '4F', 6, 0, 0, -PI / 2, 0],
];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
try {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 }, deviceScaleFactor: 1 });
  for (const [name, floor, x, z, y, yaw, pitch] of shots) {
    const page = await ctx.newPage();
    const errs: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    page.on('pageerror', (e) => errs.push(e.message));
    const q = new URLSearchParams({ mode: 'world', floor, x: String(x), z: String(z), yaw: String(yaw), pitch: String(pitch), y: String(y), q: 'high', shot: '1', tod: 'day' });
    await page.goto(`http://localhost:5173/?${q}`, { waitUntil: 'load' });
    try { await page.waitForFunction('window.__ready === true', undefined, { timeout: 90_000 }); } catch { errs.push('timeout'); }
    await new Promise((r) => setTimeout(r, 1200));
    await page.screenshot({ path: join(out, `${name}.png`) });
    console.log(name, errs.length ? errs.slice(0, 3) : 'ok');
    await page.close();
  }
} finally { await browser.close(); }
