// 열리는 은신처 컷 캡처(T3-71, STORY B1a · ART 3-5): 교실 청소도구함에 '보는 앞에서' 숨고, 교무부장님이 와서 여는 장면.
// 안에서 3장(틈의 빛 / 반쯤 열림 / 다 열려 손을 내밂) + 바깥에서 1장(같은 장면을 옆에서, 카메라만 옮김).
// npx tsx tools/hide-open-capture.ts [--out <폴더>] [--floor 3F] [--kind cabinet|podium|stall] [--low]   (dev 서버 5173)
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium, type Page } from 'playwright';
import { buildLayout } from '../shared/layout';

const root = resolve(import.meta.dirname, '..');
const arg = (k: string, d: string) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1]! : d; };
const out = resolve(arg('--out', join(root, 'tools', 'out', 't3-71')));
const floor = arg('--floor', '3F');
const kind = arg('--kind', 'cabinet');
const low = process.argv.includes('--low');
const pitch = Number(arg('--pitch', '-0.12'));
mkdirSync(out, { recursive: true });
const layout = buildLayout(JSON.parse(readFileSync(join(root, 'data', 'building.json'), 'utf8')));
const base = 'http://localhost:5173/';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const fl = layout.floors.find((f) => f.id === floor)!;
const type = kind === 'stall' ? 'wc' : 'classroom';
const n = kind === 'cabinet' ? 2 : 1;
const spot = fl.hideSpots.find((h) => { const r = fl.rooms.find((q) => q.id === h.roomId)!; return r.type === type && h.id.endsWith(`-h${n}`) && (r.dy ?? 0) === 0; })!;
const room = fl.rooms.find((r) => r.id === spot.roomId)!;
const def = fl.objects.find((o) => o.id === spot.id)!;
const dir = def.dir;
// 은신처 안 눈 자리와 트인 쪽(client player/hideView.ts hideProfile 과 같은 식 — 도구함만)
const stallYaw = Math.PI / 2 + Math.atan2(0.255, 0.8);
const eye = kind === 'cabinet' ? { x: room.rect.x1 - 0.1 - 0.24, z: spot.pos.z + 0.1 } : kind === 'stall' ? { x: spot.pos.x + 0.25, z: spot.pos.z + 0.1 } : { x: spot.pos.x, z: spot.pos.z };
const fwd = kind === 'cabinet' ? { x: -1, z: 0 } : kind === 'stall' ? { x: -Math.sin(stallYaw), z: -Math.cos(stallYaw) } : { x: dir.x, z: dir.z };
// 화장실 칸: 입구가 꺾여 들어가 '보는 앞에서 숨기'를 세우기 어렵다 → 숨은 뒤 서버 두뇌에 '본 은신처 열기'를 바로 건다(연출만 보는 캡처)
const direct = kind === 'stall';
const rc = { x: (room.rect.x0 + room.rect.x1) / 2, z: (room.rect.z0 + room.rect.z1) / 2 };
console.log('spot', spot.id, room.id, 'pos', spot.pos, 'dir', dir);

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
const errs: string[] = [];
const tag = `${kind}${low ? '-low' : ''}`;

async function shot(page: Page, name: string) { const calls = await page.evaluate('window.__calls'); await page.screenshot({ path: join(out, `${tag}-${name}.png`) }); console.log('shot', name, 'calls', calls); }

try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  await ctx.addInitScript('window.__name = (f) => f;');
  // 시계 조절(캡처 전용): 서버(탭 안 solo)·클라가 같은 시계를 쓰므로 정확한 순간에 멈춰 찍는다. __timeScale(0) = 멈춤(화면은 계속 그림)
  await ctx.addInitScript(`(() => { const rn = performance.now.bind(performance), dOff = Date.now() - rn(); let scale = 1, aR = rn(), aV = aR;
    const v = () => aV + (rn() - aR) * scale;
    window.__timeScale = (s) => { aV = v(); aR = rn(); scale = s; };
    performance.now = v; Date.now = () => Math.round(v() + dOff);
    const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (cb) => raf(() => cb(v()));
    // 그리기 호출 수(프레임당, 후처리 포함): WebGL draw* 를 센다
    let n = 0; window.__calls = 0; const tick = () => { window.__calls = n; n = 0; raf(tick); }; raf(tick);
    for (const P of [WebGL2RenderingContext.prototype, WebGLRenderingContext.prototype])
      for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) {
        const f = P[k]; if (f) P[k] = function (...a) { n++; return f.apply(this, a); };
      } })()`);
  for (const pass of (direct ? ['inside'] : ['inside', 'outside']) as ('inside' | 'outside')[]) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const page = await ctx.newPage();
      try {
        page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
        page.on('pageerror', (er) => errs.push(er.message));
        await page.goto(`${base}?mode=solo&debug=1&difficulty=normal&floor=${floor}${low ? '&q=low' : ''}`, { waitUntil: 'load' });
        await page.waitForFunction(`(() => { const w = window; return !!w.__solo && !!w.__sehwa && w.__sehwa.night.active && w.__sehwa.world.floorId === '${floor}'; })()`, undefined, { timeout: 120_000 });
        await sleep(2500);
        // 학생: 은신처 앞 0.8m, 은신처를 본다
        let sx = spot.pos.x + dir.x * 0.8, sz = spot.pos.z + dir.z * 0.8;
        if (direct) { const d = Math.hypot(rc.x - spot.pos.x, rc.z - spot.pos.z) || 1; sx = spot.pos.x + (rc.x - spot.pos.x) / d * 0.7; sz = spot.pos.z + (rc.z - spot.pos.z) / d * 0.7; }
        const yaw = direct ? Math.atan2(-(spot.pos.x - sx), -(spot.pos.z - sz)) : Math.atan2(dir.x, dir.z);   // camera yaw: forward = (-sin, -cos) → toward the spot = -dir
        await page.evaluate(`(() => { const w = window; w.__ho = []; w.__sehwa.net.on('hideOpen', (m) => w.__ho.push({ step: m.step, at: performance.now() }));
          const pl = [...w.__solo.room.players.values()][0]; w.__solo.room.place(pl, { f: '${floor}', x: ${sx}, z: ${sz}, yaw: 0 }, 'spawn', Date.now()); })()`);
        await sleep(1200);
        await page.evaluate(`(() => { const p = window.__sehwa.player; p.yaw = ${yaw}; p.pitch = -0.05;
          window.__sehwa.remote.chaser.root.traverse((o) => { if (o.isSprite) o.visible = false; }); })()`);   // ?debug=1 머리 위 아이콘은 캡처에서 뺀다
        await sleep(400);
        // 교무부장님: 방 안, 학생 뒤쪽 4.5m 에서 학생을 보고 선다(순찰)
        const cx = sx + dir.x * 4.5, cz = sz + dir.z * 4.5;
        if (direct) await page.evaluate(`(() => { const c = window.__solo.room.chasers.get(0); c.floor = '${floor}'; c.lvl = 0; c.pos = { x: ${rc.x}, z: ${rc.z} }; c.mode = 'PATROL'; c.tasks = []; c.pauseS = 30; })()`);
        else await page.evaluate(`(() => { const c = window.__solo.room.chasers.get(0); c.floor = '${floor}'; c.pos = { x: ${cx}, z: ${cz} }; c.lvl = 0;
          c.yaw = Math.atan2(${sz - cz}, ${sx - cx}); c.mode = 'PATROL'; c.tasks = []; c.target = null; c.lure = null; c.leaving = null; c.pauseS = 0; c.spot = null; c.door = null; c.floorSince = c.t; })()`);
        await sleep(350);
        await page.evaluate('window.__sehwa.input.pressInteract()');
        await sleep(600);
        await page.evaluate(`(() => { const p = window.__sehwa.player; p.pitch = ${pitch}; })()`);
        if (direct) {
          await sleep(900);
          const hid = await page.evaluate('window.__sehwa.player.hiddenIn');
          console.log('hidden in', hid);
          await page.evaluate(`(() => { const w = window; const c = w.__solo.room.chasers.get(0); const pl = [...w.__solo.room.players.values()][0];
            c.pos = { x: ${spot.pos.x + dir.x * 0.5}, z: ${spot.pos.z + dir.z * 0.5} }; c.mode = 'CHASE'; c.target = pl.id; c.chaseS = 0; c.tasks = []; c.door = null; c.pauseS = 0; c.spot = null;
            c.open = { id: pl.id, spot: '${spot.id}', why: 'seen', f: '${floor}', left: null }; })()`);
        }
        await page.waitForFunction('window.__ho.length > 0', undefined, { timeout: 15_000 });
        const t0 = await page.evaluate('window.__ho[0].at') as number;
        const vnow = async () => await page.evaluate('performance.now()') as number;
        /** 가상 시각 t0+ms 에 멈추고 찍은 뒤 다시 흐르게 */
        const freezeShot = async (ms: number, name: string, base = t0) => {
          for (;;) {
            const left = base + ms - await vnow();
            if (left <= 8) break;
            await page.evaluate(`window.__timeScale(${left > 250 ? 1 : 0.1})`);
            await sleep(left > 250 ? Math.min(100, left - 200) : 15);
          }
          await page.evaluate('window.__timeScale(0)');
          await sleep(300);
          await shot(page, name);
          await page.evaluate('window.__timeScale(1)');
        };
        const endAt = async () => { await page.waitForFunction('window.__ho.length > 1', undefined, { timeout: 8000 }); return await page.evaluate('window.__ho[1].at') as number; };
        if (pass === 'inside') {
          await freezeShot(direct ? 300 : 170, '1-slit');
          await freezeShot(820, '2-half');
          const e = await endAt();
          await freezeShot(550, '3-open', e);
        } else {
          // 바깥: 카메라만 옮긴다(은신처 옆 2.6m, 몸높이) — 가리개·빛 막은 끈다
          const side = { x: -fwd.z, z: fwd.x };
          const ox = eye.x + fwd.x * 1.6 + side.x * 2.7, oz = eye.z + fwd.z * 1.6 + side.z * 2.7;
          const tx = eye.x + fwd.x * 0.9, tz = eye.z + fwd.z * 0.9;
          await page.evaluate(`(() => { const p = window.__sehwa.player; const hv = p.hideView;
            const y0 = p.footY; hv.pose = () => ({ x: ${ox}, y: y0 + 1.3, z: ${oz}, yaw: Math.atan2(-(${tx} - ${ox}), -(${tz} - ${oz})), pitch: -0.14 });
            for (const s of ['.hv-root', '.ho-light', '.hv-tag']) document.querySelectorAll(s).forEach((e) => { e.style.display = 'none'; }); })()`);
          await freezeShot(900, '4-outside-opening');
          const e = await endAt();
          await freezeShot(550, '4b-outside-open', e);
        }
        break;
      } catch (e) { console.log('retry', pass, String(e).slice(0, 160)); } finally { await page.close().catch(() => undefined); }
    }
  }
} finally { await browser.close(); }
console.log(`콘솔 오류 ${errs.length}건`, errs.slice(0, 5));
