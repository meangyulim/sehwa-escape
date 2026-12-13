// T3-55 world prompt capture: 7 targets x (phone 812x375, tablet 1024x768) + tap-to-act check.
// npx tsx tools/worldprompt-capture.ts   (dev server 5173 must be running)
import { mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium, type Page } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const out = join(root, 'tools', 'out', 'worldprompt');
mkdirSync(out, { recursive: true });
const base = 'http://localhost:5173/';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type T = { id: string; kind: string; pos: { x: number; z: number }; dir: { x: number; z: number }; room: string };
// name, floor, kind, room type, id suffix ('' = any)
const wants: [string, string, string, string, string][] = [
  ['door', '5F', 'door', 'classroom', ''], ['chair', '5F', 'chair', 'classroom', ''],
  ['podium', '5F', 'hideSpot', 'classroom', '-h1'], ['cabinet', '5F', 'hideSpot', 'classroom', '-h2'],
  ['board', '5F', 'smartBoard', 'classroom', ''], ['elevator', '5F', 'elevatorCall', '', ''],
  ['piano', '4F', '*', 'music', ''],
];
const vps = [['phone', 812, 375], ['tablet', 1024, 768]] as const;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
const errs: string[] = [];
const ev = (page: Page, s: string) => page.evaluate(s);
try {
  for (const [vn, w, h] of vps) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: vn === 'phone' });
    await ctx.addInitScript('window.__name = (f) => f;');
    for (const fid of ['5F', '4F']) {
      const page = await ctx.newPage();
      page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
      page.on('pageerror', (er) => errs.push(er.message));
      await page.goto(`${base}?mode=solo&chaser=0&debug=1&difficulty=easy&floor=${fid}`, { waitUntil: 'load' });
      await page.waitForFunction(`(() => { const w = window; return !!w.__sehwa && w.__sehwa.night.active && w.__sehwa.world.floorId === '${fid}'; })()`, undefined, { timeout: 120_000 });
      await sleep(2500);
      const objs = (await ev(page, `(() => { const s = window.__sehwa; return s.player.objs.map(o => ({ id:o.id, kind:o.kind, pos:o.pos, dir:o.dir, room:s.world.roomAt(o.pos.x,o.pos.z).type })); })()`)) as T[];
      for (const [name, , kind, room, suf] of wants.filter((x) => x[1] === fid)) {
        const o = name === 'door' ? objs.filter((q) => q.kind === 'door' && q.room === 'classroom').sort((a, b) => Math.hypot(a.pos.x - 67.6, a.pos.z) - Math.hypot(b.pos.x - 67.6, b.pos.z))[0] : objs.find((q) => (kind === '*' ? q.kind !== 'door' : q.kind === kind) && (!room || q.room === room) && q.id.endsWith(suf));
        if (!o) { console.log(vn, name, 'NO OBJECT', objs.slice(0, 6).map((q) => `${q.id}:${q.room}`).join(' ')); continue; }
        let ok = false;
        for (const side of [1, -1]) {
          const sx = o.pos.x + o.dir.x * 0.9 * side, sz = o.pos.z + o.dir.z * 0.9 * side;
          const yaw = Math.atan2(-(o.pos.x - sx), -(o.pos.z - sz));
          await ev(page, `(() => { const s = window.__solo; const q = s.room.players.values().next().value; s.room.place(q, {f:'${fid}', x:${sx}, z:${sz}, yaw:${yaw}}, 'spawn', performance.now()); })()`);
          await sleep(900);
          await ev(page, `(() => { const p = window.__sehwa.player; p.yaw = ${yaw}; p.pitch = -0.05; })()`);
          await sleep(500);
          const id = await ev(page, 'window.__sehwa.player.prompt && window.__sehwa.player.prompt.id');
          if (id === o.id || (kind === '*' && id)) { ok = true; break; }
        }
        await sleep(400);
        await page.screenshot({ path: join(out, `${name}-${vn}.png`) });
        console.log(vn, name, o.id, ok ? 'prompt-on-target' : 'NO-TARGET-PROMPT');
        if (name === 'door' && ok) {
          const before = await ev(page, 'window.__sehwa.player.prompt.key');
          const box = await page.locator('.wp-tag.on').boundingBox();
          if (box) { if (vn === 'phone') await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); else await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); }
          await sleep(1200);
          const after = await ev(page, 'window.__sehwa.player.prompt && window.__sehwa.player.prompt.key');
          if (after === before) { await ev(page, 'window.__sehwa.input.pressInteract()'); await sleep(1200); console.log('direct press ->', await ev(page, 'window.__sehwa.player.prompt && window.__sehwa.player.prompt.key')); }
          console.log('TAP', vn, box ? 'tag found' : 'NO TAG', before, '->', after);
          await page.screenshot({ path: join(out, `door-after-tap-${vn}.png`) });
        }
      }
      await page.close();
    }
    await ctx.close();
  }
} finally { await browser.close(); }
console.log(`console errors ${errs.length}`, errs.slice(0, 5));
