// 임의 시점 몇 장 캡처(검수용): 공용 개발 서버(5173)가 켜져 있어야 한다(끄거나 켜지 않음).
// npx tsx tools/spot-capture.ts --out tools/out/spot --q high|low --shots "name:floor:x:z:yaw:pitch[:eye];..." [--extra "&open=a"]
// 각 장의 renderer 통계(calls·tris, 그림자 패스 포함)를 stats.json 에 남긴다.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const arg = (n: string, d: string): string => { const i = process.argv.indexOf(`--${n}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : d; };
const out = resolve(arg('out', join(root, 'tools', 'out', 'spot')));
const tier = arg('q', 'high');
const extra = arg('extra', '');
const base = 'http://localhost:5173/';
const shots = arg('shots', '').split(';').filter(Boolean).map((s) => {
  const [name, floor, x, z, yaw, pitch, eye] = s.split(':');
  return { name: name!, floor: floor!, x: x!, z: z!, yaw: yaw!, pitch: pitch ?? '-0.1', eye };
});
const up = await fetch(base, { signal: AbortSignal.timeout(2000) }).then((r) => r.ok, () => false);
if (!up) { console.error('5173 개발 서버가 꺼져 있다(총괄에게 알릴 것)'); process.exit(1); }
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
const stats: Record<string, unknown> = {};
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  await ctx.addInitScript('window.__name = (f) => f;');
  for (const s of shots) {
    const page = await ctx.newPage();
    const errs: string[] = [];
    page.on('pageerror', (e) => errs.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    const q = new URLSearchParams({ mode: 'world', floor: s.floor, x: s.x, z: s.z, yaw: s.yaw, pitch: s.pitch, q: tier, shot: '1', tod: 'night' });
    if (s.eye) q.set('eye', s.eye);
    await page.goto(`${base}?${q.toString()}${extra}`, { waitUntil: 'load' });
    try { await page.waitForFunction('window.__ready === true', undefined, { timeout: 120_000 }); } catch { errs.push('timeout'); }
    await new Promise((r) => setTimeout(r, 1500));
    const file = `${s.name}-${tier}.png`;
    await page.screenshot({ path: join(out, file) });
    const st = await page.evaluate(() => (window as unknown as { __stats?: { fps: number; calls: number; tris: number } }).__stats ?? null);
    stats[file] = { ...st, errors: errs };
    console.log(file, st ? `콜 ${st.calls} 삼각형 ${(st.tris / 1000).toFixed(1)}k fps ${st.fps?.toFixed?.(0)}` : '', errs.length ? `오류 ${errs.join(' | ')}` : 'ok');
    await page.close();
  }
} finally { await browser.close(); }
writeFileSync(join(out, `stats-${tier}.json`), JSON.stringify(stats, null, 2));
