// T5-21 capture: central staff-room entrance (closed / half / open / inside). Uses the shared 5173 dev server (does not start it).
// npx tsx tools/t521-capture.ts --out tools/out/t521/after --q high|low
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const arg = (n: string, d: string): string => { const i = process.argv.indexOf(`--${n}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : d; };
const out = resolve(arg('out', join(root, 'tools', 'out', 't521')));
const tier = arg('q', 'high');
const only = arg('only', '');
const base = 'http://localhost:5173/';
const DOOR = '2f-main-office-door2';
type Shot = { name: string; x: number; z: number; yaw: number; pitch: number; door: 'closed' | 'half' | 'open' };
const shots: Shot[] = [
  { name: 'closed', x: 79.5, z: -1.25, yaw: Math.PI, pitch: 0.12, door: 'closed' },
  { name: 'half', x: 79.5, z: -1.25, yaw: Math.PI, pitch: 0.12, door: 'half' },
  { name: 'open', x: 79.5, z: -1.25, yaw: Math.PI, pitch: 0.12, door: 'open' },
  { name: 'diag-closed', x: 75.3, z: -1.1, yaw: -2.13, pitch: 0.04, door: 'closed' },
  { name: 'diag-open', x: 75.3, z: -1.1, yaw: -2.13, pitch: 0.04, door: 'open' },
  { name: 'stair-open', x: 78.4, z: -3.5, yaw: Math.PI, pitch: 0.02, door: 'open' },
  { name: 'inside-open', x: 77.0, z: 3.0, yaw: -1.0, pitch: 0.0, door: 'open' },
  { name: 'inside-near-open', x: 80.9, z: 3.0, yaw: 0.71, pitch: 0.0, door: 'open' },
  { name: 'inside-closed', x: 77.0, z: 3.0, yaw: -1.0, pitch: 0.0, door: 'closed' },
].filter((s) => !only || only.split(',').includes(s.name)) as Shot[];
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  await ctx.addInitScript('window.__name = (f) => f;');
  for (const s of shots) {
    const page = await ctx.newPage();
    const errs: string[] = [];
    page.on('pageerror', (e) => errs.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    const q = new URLSearchParams({ mode: 'world', floor: '2F', x: String(s.x), z: String(s.z), yaw: String(s.yaw), pitch: String(s.pitch), q: tier, shot: '1', tod: 'night' });
    if (s.door === 'open') q.set('open', DOOR);
    await page.goto(`${base}?${q.toString()}`, { waitUntil: 'load' });
    try { await page.waitForFunction('window.__ready === true', undefined, { timeout: 120_000 }); } catch { errs.push('timeout'); }
    await new Promise((r) => setTimeout(r, 1500));
    if (s.door === 'half') {
      // stop the loop, open the door, step the slide by a fixed dt and render one frame
      await page.evaluate((id) => {
        const d = (window as unknown as { __dbg: { renderer: { setAnimationLoop: (f: null) => void }; world: { setObjectState: (i: string, st: string) => void; update: (dt: number, t: number, p: unknown) => void }; art: { frame: (dt: number, t: number) => void }; controls: { pos: unknown } } }).__dbg;
        d.renderer.setAnimationLoop(null);
        d.world.setObjectState(id, 'open');
        d.world.update(0.2, 10, d.controls.pos);
        d.art.frame(0.0001, 10);
      }, DOOR);
      await new Promise((r) => setTimeout(r, 300));
    }
    const st = await page.evaluate(() => (window as unknown as { __stats?: { calls: number; tris: number } }).__stats ?? null);
    const file = `${s.name}-${tier}.png`;
    await page.screenshot({ path: join(out, file) });
    console.log(file, st ? `calls ${st.calls} tris ${(st.tris / 1000).toFixed(1)}k` : '', errs.length ? `ERR ${errs.join(' | ')}` : 'ok');
    await page.close();
  }
} finally { await browser.close(); }
