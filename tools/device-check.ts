// 퍼즐 장치 검사(T5-79): 혼자하기 실제 판에서 장치를 손가락처럼 만져(포인터 이벤트) 한 번 틀리고 한 번 맞혀 본다. 정답은 서버와 같은 함수로 고른다.
//   npx tsx tools/device-check.ts [--size 1180x820] [--out DIR] [--only p-6f-cafe,...]
// 실패 = 장치로 답을 넣을 수 없거나, 틀린 뒤 다시 못 하거나, 맞혀도 그림 한 장이 안 뜨거나(T5-106), 콘솔 오류.
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { PUZZLES } from '../server/src/data';
import { pickVariant } from '../server/src/puzzles';
import { TRAY } from '../client/src/art/storyArt';

const arg = (name: string, def: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : def; };
const [w, h] = arg('size', '1180x820').split('x').map(Number) as [number, number];
const out = resolve(arg('out', join(import.meta.dirname, 'out', 'devices'))), only = arg('only', '').split(',').filter(Boolean);
mkdirSync(out, { recursive: true });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const NOHMR = `(() => { const W = window.WebSocket; const F = function (u, p) { if (p === 'vite-hmr' || (Array.isArray(p) && p.includes('vite-hmr'))) return { addEventListener() {}, removeEventListener() {}, send() {}, close() {}, readyState: 1 }; return new W(u, p); }; F.prototype = W.prototype; Object.assign(F, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 }); window.WebSocket = F; })();`;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11'] });
const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
await ctx.addInitScript('window.__name = (f) => f;'); await ctx.addInitScript(NOHMR);
const page = await ctx.newPage();
const errs: string[] = [];
page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await page.goto(`${arg('base', 'http://localhost:5173/')}?mode=solo&chaser=0&intro=0&debug=1`);
await page.waitForFunction('window.__sehwa && window.__sehwa.night.active', undefined, { timeout: 90_000 });
await sleep(2000);
const me = await page.evaluate(`(() => { var r = window.__solo.room; return { code: r.code, team: Array.from(r.players.values())[0].team }; })()`) as { code: string; team: number };
const PLACE: Record<string, [string, string, number, number]> = {   // 층, 방, 물건에서 얼마나 떨어져 서나(dx, dz)
  'p-5f-locker': ['5F', `3-${me.team}`, -1.3, 0], 'p-4f-piano': ['4F', '4f-music', -1.5, 0], 'p-4f-hall': ['4F', 'm45-hall', 0, 1.0], 'p-3f-switch': ['3F', '2-3', 0, 0], 'p-2f-keybox': ['2F', '2f-main-office', 1.4, 0], 'p-2f-tray': ['2F', 'm25-cafeteria', 0, 1.0],
  'p-1f-library': ['1F', '1f-library', 1.2, 0], 'p-1f-indicator': ['1F', '1f-chem', -1.3, 0], 'p-b1-circuit': ['B1', 'b1-physics', -1.4, 0], 'p-6f-cafe': ['6F', '6f-study', 1.2, 0],
};
const place = (f: string, x: number, z: number) => page.evaluate(`(() => { var r = window.__solo.room, p = Array.from(r.players.values())[0]; r.place(p, { f: '${f}', x: ${x}, z: ${z}, yaw: 0 }, 'spawn', performance.now()); })()`);
/** 그림 좌표(560×300) → 화면 좌표 */
async function at(x: number, y: number): Promise<{ x: number; y: number }> {
  const b = await page.evaluate(`(() => { var b = document.querySelector('.puzzle-sheet.open .dv svg, .puzzle-sheet.open .dv canvas').getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`) as { x: number; y: number; w: number; h: number };
  if (Math.abs(b.w / b.h - 560 / 300) > 0.03) throw new Error(`장치 그림의 비율이 틀어졌다: ${b.w}x${b.h}`);
  return { x: b.x + x * b.w / 560, y: b.y + y * b.h / 300 };
}
const click = async (x: number, y: number) => { const p = await at(x, y); await page.mouse.click(p.x, p.y); await sleep(130); };
async function drag(pts: [number, number][]): Promise<void> {
  const a = await at(...pts[0]!); await page.mouse.move(a.x, a.y); await page.mouse.down();
  for (const q of pts.slice(1)) { const p = await at(...q); await page.mouse.move(p.x, p.y, { steps: 2 }); }
  await page.mouse.up(); await sleep(120);
}
const go = () => page.locator('.puzzle-sheet.open .dv-go').click();
const NOTE_X: Record<string, number> = { 도: 0, 레: 1, 미: 2, 솔: 4 };
/** 다이얼: 지금 자리에서 marks 눈금만큼(+ = 오른쪽) 여러 번에 나눠 돌린다 */
async function spin(marks: number): Promise<void> {
  let left = Math.abs(marks) * 12; const dir = Math.sign(marks);
  while (left > 0.01) { const d = Math.min(left, 96), pts: [number, number][] = []; for (let k = 0; k <= 16; k++) { const a = (-90 + dir * d * k / 16) * Math.PI / 180; pts.push([168 + Math.cos(a) * 90, 158 + Math.sin(a) * 90]); } await drag(pts); left -= d; }
}
/** 답을 장치로 넣는다 */
const ENTER: Record<string, (a: string | string[]) => Promise<void>> = {
  'p-5f-locker': async (a) => {
    for (let i = 0; i < 4; i++) {
      const now = Number(await page.locator('.dv-wheel').nth(i).getAttribute('aria-valuenow')), up = (Number(a[i]) - now + 10) % 10, x = 175 + i * 70;
      if (up <= 5 && up > 1) await drag([[x, 250], [x, 250 - up * 46]]); else for (let k = 0; k < (up > 5 ? 10 - up : up); k++) await click(x, up > 5 ? 180 : 250);   // 끌기와 톡톡 누르기를 다 써 본다
    }
    await go();
  },
  'p-2f-keybox': async (a) => { for (const c of a as string) { const i = c === '0' ? 10 : Number(c) - 1; await click(190 + (i % 3) * 90, 107 + Math.floor(i / 3) * 52); } },
  'p-1f-library': async (a) => { for (const c of a as string) await click(66 + (Number(c) % 5) * 106, (Number(c) < 5 ? 76 : 188) + 40); await go(); },
  'p-6f-cafe': async (a) => { const first = Number((a as string)[0]), second = Number((a as string).slice(1)); await spin(first); await spin(-((first - second + 30) % 30)); await click(400, 232); },
  'p-4f-piano': async (a) => { for (const n of a) await click(14 + 66.5 * (NOTE_X[n]! + 0.5), 250); },
  'p-1f-indicator': async (a) => { const op = PUZZLES.find((p) => p.id === 'p-1f-indicator')!.options!; for (const n of a) { await click(64 + op.indexOf(n) * 108, 74); await sleep(420); } },
  'p-4f-hall': async (a) => { const op = PUZZLES.find((p) => p.id === 'p-4f-hall')!.options!; for (const n of a) { await click(85 + op.indexOf(n) * 130, 200); await sleep(200); } },
  'p-2f-tray': async (a) => { const op = PUZZLES.find((p) => p.id === 'p-2f-tray')!.options!; for (let i = 0; i < a.length; i++) { await click(502, 30 + op.indexOf(a[i]!) * 59); const w = TRAY.wells[i]!; await click(w[0] + 16, w[1] + 4); } await go(); },
  'p-b1-circuit': async (a) => { const X: Record<string, [number, number]> = { S1: [167, 46], S2: [331, 114], S3: [331, 212] }; for (const s of a) await click(...X[s]!); },
};
const WRONG: Record<string, string | string[]> = { 'p-5f-locker': '9999', 'p-2f-keybox': '4444', 'p-1f-library': '012', 'p-6f-cafe': '525', 'p-4f-piano': ['도', '도', '도', '도'], 'p-1f-indicator': ['보라', '보라', '보라'], 'p-b1-circuit': [], 'p-4f-hall': [], 'p-2f-tray': [] };
let bad = 0;
/** 이야기 그림을 다 읽지 않고 넘긴다(T5-125). 건너뛴 퍼즐의 그림이 다음 물건의 손 버튼을 덮지 않게 한다(T5-142: --only 로 돌리면 열쇠함에서 멈췄다) */
const skipStory = async () => { await page.evaluate(`(() => { window.__solo.room['tells'].clear(); window.__sehwa.night.tell.clear(); })()`); await sleep(400); };
const shot = (name: string) => page.screenshot({ path: join(out, `${w}-${name}.png`) });
for (const q of PUZZLES) {
  if (!PLACE[q.id]) continue;
  if (only.length && !only.includes(q.id)) { await page.evaluate(`(() => { var r = window.__solo.room, p = Array.from(r.players.values())[0]; r.solve(p, ${JSON.stringify(q)}); })()`); await sleep(1400); await page.evaluate('window.__sehwa.night.puzzle.close()'); await skipStory(); continue; }
  for (const id of q.requires ?? []) if (!(await page.evaluate(`window.__solo.room.prog(${me.team}).solved.includes('${id}')`))) { await page.evaluate(`(() => { var r = window.__solo.room, p = Array.from(r.players.values())[0]; r.solve(p, ${JSON.stringify(PUZZLES.find((x) => x.id === id))}); })()`); await sleep(1300); await page.evaluate('window.__sehwa.night.puzzle.close()'); await skipStory(); }
  const [f, room, dx, dz] = PLACE[q.id]!;
  try {
    await place(f, 40, 0.5);
    await page.waitForFunction(`window.__sehwa.world.floorId === '${f}'`, undefined, { timeout: 30_000 });
    const s = await page.evaluate(q.kind === 'sync'
      ? `(() => { var o = window.__sehwa.player.floor.objects.find(function (o) { return o.kind === 'lightSwitch' && o.roomId === '${room}'; }), r = window.__sehwa.player.floor.rooms.find(function (r) { return r.id === '${room}'; }).rect; return { x: o.pos.x, z: o.pos.z, sx: o.pos.x + Math.sign((r.x0 + r.x1) / 2 - o.pos.x) * 0.6, sz: o.pos.z + Math.sign((r.z0 + r.z1) / 2 - o.pos.z) * 0.9 }; })()`
      : `(() => { var s = window.__sehwa.world.puzzleSpot('${q.id}|${room}').at; return { x: s.x, z: s.z, sx: s.x + ${dx}, sz: s.z + ${dz} }; })()`) as { x: number; z: number; sx: number; sz: number };
    await place(f, s.sx, s.sz); await sleep(900);
    await page.evaluate(`(() => { var p = window.__sehwa.player; p.yaw = Math.atan2(-(${s.x} - p.pos.x), -(${s.z} - p.pos.z)); p.pitch = -0.1; })()`); await sleep(700);
    await page.locator('.tc-act').click({ timeout: 4000 });
    await page.waitForSelector('.puzzle-sheet.open .dv', { timeout: 5000 }); await sleep(500);
    await shot(`${q.id}-1`);
    const fit = await page.evaluate(`(() => { var e = document.querySelector('.puzzle-sheet.open'), b = e.getBoundingClientRect(); return { inside: b.top >= -1 && b.bottom <= innerHeight + 1 && b.left >= -1 && b.right <= innerWidth + 1, scroll: e.scrollHeight - e.clientHeight }; })()`) as { inside: boolean; scroll: number };
    if (!fit.inside || fit.scroll > 2) throw new Error(`종이가 화면을 넘친다 ${JSON.stringify(fit)}`);
    if (q.kind === 'sync') { await click(280, 150); }   // 혼자뿐인 조: 한 번 누르면 풀린다
    else {
      const right = pickVariant(q, me.code, me.team)!.answer, wrong = WRONG[q.id]!.length ? WRONG[q.id]! : [...(right as string[])].reverse();
      await ENTER[q.id]!(wrong);
      await page.waitForFunction(`(document.querySelector('.puzzle-sheet.open .pz-feedback') || {}).textContent`, undefined, { timeout: 5000 });
      await shot(`${q.id}-2-wrong`); await sleep(1300);
      await ENTER[q.id]!(right); await shot(`${q.id}-3-done`);
    }
    if (q.id === 'p-4f-hall') { await page.waitForFunction(`!document.querySelector('.puzzle-sheet.open')`, undefined, { timeout: 16000 }); await sleep(500); await shot(`${q.id}-3b-visit`); await place('4F', 40, 0.5); }   // the picture waits until the visitor has left, or until I have
    // T5-106: the paper goes down by itself and one picture comes up (the circuit board has only a line to say)
    await page.waitForFunction(`!document.querySelector('.puzzle-sheet.open') && (${q.id === 'p-b1-circuit'} ? !!document.querySelector('.speech').textContent : !!document.querySelector('.st.on'))`, undefined, { timeout: 16000 }); await sleep(600);
    await shot(`${q.id}-4-moment`);
    console.log('OK  ', q.id);
  } catch (e) { bad++; await shot(`${q.id}-FAIL`); console.log('FAIL', q.id, String(e).split('\n')[0]); }
  await skipStory();
}
console.log(bad ? `실패 ${bad}` : '통과', '· 콘솔 오류', errs.length, errs.slice(0, 3));
await browser.close();
process.exit(bad || errs.length ? 1 : 0);
