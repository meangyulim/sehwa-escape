// 학생 머리 모양 검수 캡처(T3-58). 기준 장면 복도(view 8)에 학생 3명(단발·묶음·긴머리)을 세워 10m·2m, 등·정면을 고품질·저품질로 찍는다.
//   npx tsx tools/hair-capture.ts [--out <폴더>] [--url http://localhost:5173/]
// - dev 서버(5173)가 떠 있어야 한다. 결과: <out>/{shot}-{tier}.png, <out>/stats.json(드로콜·삼각형·콘솔 에러)
// - 3명은 원격 학생과 같은 창구(art.createCharacter('student', { team, hair, hoodie }))로 만든다.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const arg = (n: string, d: string) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : d; };
const out = resolve(process.cwd(), arg('out', join(root, 'tools', 'out', 't3-58')));
const base = arg('url', 'http://localhost:5173/');
const extra = arg('query', '');   // 예: --query &tod=day
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// 학생은 x=40 줄에 선다. 등 = ry +π/2(카메라 쪽 -x를 등지고), 정면 = -π/2
const SHOTS = [
  { name: 'corr10m-back', cam: [30, 0.0, -Math.PI / 2, -0.02], ry: Math.PI / 2 },
  { name: 'corr10m-front', cam: [30, 0.0, -Math.PI / 2, -0.02], ry: -Math.PI / 2 },
  { name: 'back2m', cam: [37.9, 0.0, -Math.PI / 2, -0.1], ry: Math.PI / 2 },
  { name: 'front2m', cam: [37.9, 0.0, -Math.PI / 2, -0.1], ry: -Math.PI / 2 },
] as const;

mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
const stats: Record<string, unknown> = {};
let errTotal = 0;
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  for (const tier of ['high', 'low']) {
    for (const s of SHOTS) {
      const page = await ctx.newPage();
      const errs: string[] = [];
      page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
      page.on('pageerror', (e) => errs.push(e.message));
      await page.goto(`${base}?view=8&q=${tier}&shot=1${extra}`, { waitUntil: 'load' });
      await page.waitForFunction('window.__ready === true', undefined, { timeout: 60_000 });
      const before = await page.evaluate(() => (window as unknown as { __stats: { calls: number; tris: number } }).__stats);
      await page.evaluate(({ cam, ry }) => {
        type V = { set(x: number, y: number, z: number): void; y: number };
        type Ch = { root: { position: V; rotation: { y: number }; visible: boolean }; setState(s: string): void };
        const d = (window as unknown as { __dbg: { art: { createCharacter(k: string, o: object): Ch }; scene: { add(o: unknown): void }; chaser: Ch;
          controls: { place(x: number, z: number, yaw: number, pitch: number): void } } }).__dbg;
        const fy = d.chaser.root.position.y;
        d.chaser.root.visible = false;
        ([[0, -0.62, 2], [1, 0, 5], [2, 0.62, 3]] as const).forEach(([hair, z, team], i) => {
          const c = d.art.createCharacter('student', { team, hair, hoodie: i });
          c.root.position.set(40, fy, z); c.root.rotation.y = ry; c.setState('idle');
          d.scene.add(c.root);
        });
        d.controls.place(cam[0], cam[1], cam[2], cam[3]);
      }, { cam: s.cam as unknown as number[], ry: s.ry });
      await sleep(1500);
      const file = `${s.name}-${tier}.png`;
      await page.screenshot({ path: join(out, file) });
      const after = await page.evaluate(() => (window as unknown as { __stats: { calls: number; tris: number } }).__stats);
      stats[`${s.name}-${tier}`] = { file, calls: after.calls, tris: after.tris, sceneOnly: before, errors: errs };
      errTotal += errs.length;
      console.log(`${s.name}-${tier} calls=${after.calls} tris=${after.tris} errors=${errs.length}`);
      await page.close();
    }
  }
} finally { await browser.close(); }
writeFileSync(join(out, 'stats.json'), JSON.stringify({ capturedAt: new Date().toISOString(), consoleErrorCount: errTotal, shots: stats }, null, 2));
console.log(`저장: ${out}, 콘솔 에러 ${errTotal}건`);
