// T5-36 캡처: 4층 음악실 전실·층 색·3층 복도. npx tsx tools/t536-capture.ts  → tools/out/t536
import { mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright';
const root = resolve(import.meta.dirname, '..');
const out = join(root, 'tools', 'out', 't536'); mkdirSync(out, { recursive: true });
const PI = Math.PI;
const shots: [string, string, number, number, number, number, number][] = [
  ['4f-vest-west', '4F', 24, 0, 0, PI / 2, 0],
  ['4f-vest-leaf', '4F', 10, 0, 0, -PI / 2, 0],
  ['4f-stair-door', '4F', 16, 0.2, 0, 0, 0],
  ['4f-wc', '4F', 26.5, 0.6, 0, 0, 0],
  ['3f-corr', '3F', 40, 0, 0, PI / 2, 0],
  ['1f-stair', '1F', 78.4, -2.2, 0, 0, 0.05],
  ['2f-stair', '2F', 78.4, -2.2, 0, 0, 0.05],
  ['3f-stair', '3F', 78.4, -2.2, 0, 0, 0.05],
  ['5f-stair', '5F', 78.4, -2.2, 0, 0, 0.05],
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
