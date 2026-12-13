// 퍼즐 종이 캡처 (T4-2-1): ?mode=solo(서버가 이 탭 안에서 돈다)로 칠판 → 사물함 첫 퍼즐을 실제로 풀고, 나머지 종이(순서·퀴즈·스위치·쪽지)는 가짜 메시지로 그려 찍는다.
//   npx tsx tools/puzzle-capture.ts [--out tools/out/puzzle] [--sizes tablet,phone]
// 확인: 조사 → 종이(단서가 같이 보임) → 틀린 답 → 맞는 답 → 보상 종이 + lead → 띠에 ✓ → 다음 할 일, 종이 밖을 누르면 내려감, 다른 HUD와 겹침 없음, 콘솔 에러.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium, type Page } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const arg = (name: string, def: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : def; };
const out = resolve(process.cwd(), arg('out', join(root, 'tools', 'out', 'puzzle')));
const base = 'http://localhost:5173/';
const sizes = arg('sizes', 'tablet,phone').split(',');
const SIZE: Record<string, { width: number; height: number; touch: boolean }> = { tablet: { width: 1280, height: 800, touch: false }, phone: { width: 844, height: 390, touch: true } };
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

let dev: ChildProcess | null = null;
const isUp = async () => { try { return (await fetch(base, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } };
function stopDev() { if (dev?.pid !== undefined) { if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F'], { stdio: 'ignore' }); else dev.kill('SIGTERM'); } dev = null; }
process.on('exit', stopDev);
if (!(await isUp())) { dev = spawn('npm run dev -w client', [], { cwd: root, stdio: 'ignore', shell: true }); for (let i = 0; i < 150 && !(await isUp()); i++) await sleep(200); }

mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
const errors: string[] = [];
const text = (page: Page, sel: string) => page.locator(sel).first().innerText().catch(() => '');
try {
  for (const size of sizes) {
    const s = SIZE[size]!;
    const ctx = await browser.newContext({ viewport: { width: s.width, height: s.height }, deviceScaleFactor: 1, hasTouch: s.touch, isMobile: s.touch });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${size}: ${e}`));
    page.on('console', m => { if (m.type() === 'error') errors.push(`${size}: ${m.text()}`); });
    const shot = (name: string) => page.screenshot({ path: join(out, `${size}-${name}.png`) });
    await page.goto(`${base}?mode=solo&chaser=0&intro=0&debug=1`);
    await page.waitForFunction(() => (window as unknown as { __sehwa?: { night?: { active: boolean } } }).__sehwa?.night?.active === true, null, { timeout: 90000 });
    await sleep(3000);
    await shot('night');
    console.log(size, 'act button:', await text(page, '.tc-btn.act, .tc-act'));
    // 1. 조사 → 종이
    await page.keyboard.press('KeyE');
    await page.waitForSelector('.puzzle-sheet.open', { timeout: 5000 });
    await sleep(400);
    await shot('locker-open');
    const clue = await text(page, '.pz-clue');
    const nums = [...clue.matchAll(/(\d+)번/g)].map(m => m[1]!.padStart(2, '0')).join('');
    console.log(size, 'clue:', clue, '->', nums);
    // 2. 틀린 답 → 맞는 답
    const type = async (digits: string) => { for (const c of digits) await page.locator('.pz-pad .pz-key', { hasText: new RegExp(`^${c}$`) }).click(); };
    await type('0000');
    await page.locator('.pz-key.go').click();
    await sleep(900);
    await shot('locker-wrong');
    console.log(size, 'feedback:', await text(page, '.pz-feedback'));
    await type(nums);
    await shot('locker-typed');
    await sleep(900);
    await page.locator('.pz-key.go').click();
    await page.waitForSelector('.pz-solved', { timeout: 5000 });
    await sleep(500);
    await shot('locker-reward');
    console.log(size, 'reward:', (await text(page, '.pz-reward')).replace(/\n/g, ' / '), '| lead:', await text(page, '.pz-lead'));
    // 3. 겹침·내려감
    const report = await page.evaluate(`(() => {
      var r = function (q) { var e = document.querySelector(q); return e && e.getBoundingClientRect(); };
      var hit = function (a, b) { return !!a && !!b && b.width > 0 && !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top); };
      var parts = ['.tc-base', '.tc-btn', '.night-clock', '.minimap', '.fs-btn', '.team'];
      var sheet = r('.puzzle-sheet');
      return { overlaps: parts.filter(function (q) { return hit(sheet, r(q)); }), box: sheet && { l: Math.round(sheet.left), r: Math.round(sheet.right), t: Math.round(sheet.top), b: Math.round(sheet.bottom), w: Math.round(sheet.width), h: Math.round(sheet.height) } };
    })()`);
    console.log(size, JSON.stringify(report));
    await page.mouse.click(40, s.height - 40);
    await sleep(250);
    console.log(size, 'sheet open after outside press:', await page.locator('.puzzle-sheet.open').count());
    await sleep(1600);
    await shot('after-solve');
    console.log(size, 'band now:', await text(page, '.memo-band .mb-text'));
    // 4. 쪽지 뷰어 (보상 쪽지 n1)
    await page.evaluate(`window.__sehwa.night.puzzle.showNotes()`);
    await sleep(500);
    await shot('notes');
    await page.keyboard.press('Escape');
    // 5. 나머지 종이: 가짜 메시지
    const fake = async (name: string, msg: object) => { await page.evaluate(`window.__sehwa.night.puzzle.debugOpen(${JSON.stringify({ t: 'puzzle', ...msg })})`); await sleep(400); await shot(name); await page.keyboard.press('Escape'); await sleep(250); };
    await fake('sequence', { id: 'p-4f-piano', prompt: '피아노 건반 네 개에 스티커가 붙어 있다.', clue: '학생회실 메모: 순서가 적혀 있다', options: ['도', '레', '미', '솔'] });
    await page.evaluate(`window.__sehwa.night.puzzle.debugOpen({ t: 'puzzle', id: 'p-4f-piano', prompt: '건반', options: ['도', '레', '미', '솔'] })`);
    await page.locator('.pz-opts .pz-key').nth(2).click();
    await page.locator('.pz-opts .pz-key').nth(0).click();
    await sleep(300);
    await shot('sequence-picked');
    await page.keyboard.press('Escape');
    await fake('quiz', { id: 'p-2f-pc', prompt: '화면: 보안 질문 3개에 답하면 번호판이 켜집니다.', quiz: [{ q: '지구에서 가장 가까운 별은?', choices: ['태양', '시리우스', '북극성', '알파 센타우리'] }, { q: '물의 끓는점(1기압)은?', choices: ['50도', '80도', '100도', '120도'] }, { q: '빛의 삼원색이 아닌 것은?', choices: ['빨강', '초록', '파랑', '노랑'] }] });
    await page.evaluate(`window.__sehwa.night.puzzle.syncWait({ puzzle: 'p-3f-switch', room: '2-3', until: Date.now() + 2500 })`);
    await fake('sync', { id: 'p-3f-switch', prompt: "전등 스위치 옆에 쪽지: '2-3과 1-5에서 동시에 켜면 방화문 잠금이 풀림'." });
    await ctx.close();
    console.log(size, 'done');
  }
} finally {
  await browser.close();
  console.log(`console errors: ${errors.length}`, errors.slice(0, 5));
  stopDev();
}
