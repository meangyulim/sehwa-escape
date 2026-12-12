// 1단계 마감 스모크 (T1-9). 명령 한 번: npx tsx tools/smoke-stage1.ts [--out <폴더>] [--url <주소>]
// - ?mode=player(추격자 켜짐)·?mode=world 에서 콘솔 에러 0 확인(요청 중단 requestfailed 는 따로 셈)
// - 교무부장님 순찰·의심·추격을 실제 게임 화면(?mode=player)에서 캡처: window.__player.chaser 의 두뇌 step 을 멈추고 상태를 직접 놓는다
// - 머리 위 아이콘: 기본 숨김, ?debug=1 에서 보임을 확인
// - 결과: <out>/{patrol,suspect,chase}[-debug].png, world.png, result.json. dev 서버(5173)가 없으면 스스로 띄우고 끈다.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium, type Page } from 'playwright';

const root = resolve(import.meta.dirname, '..');
function arg(name: string, def: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : def;
}
const out = resolve(process.cwd(), arg('out', join(root, 'tools', 'out', 'smoke-stage1')));
const base = arg('url', 'http://localhost:5173/');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
mkdirSync(out, { recursive: true });

async function isUp(url: string): Promise<boolean> {
  try { return (await fetch(url, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; }
}
let dev: ChildProcess | null = null;
function stopDev(): void {
  if (!dev || dev.pid === undefined) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F'], { stdio: 'ignore' });
  else { try { process.kill(-dev.pid, 'SIGTERM'); } catch { dev.kill('SIGTERM'); } }
  dev = null;
}
process.on('exit', stopDev);
async function ensureServer(): Promise<void> {
  if (await isUp(base)) return;
  dev = spawn('npm run dev -w client', [], { cwd: root, stdio: 'ignore', shell: true, detached: process.platform !== 'win32' });
  for (let i = 0; i < 150; i++) { if (await isUp(base)) return; await sleep(200); }
  throw new Error(`dev 서버가 30초 안에 뜨지 않음: ${base}`);
}

interface Row { check: string; ok: boolean; detail: string }
const rows: Row[] = [];
const add = (check: string, ok: boolean, detail = '') => { rows.push({ check, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${check}  ${detail}`); };

interface Logs { errors: string[]; aborted: string[] }
function watch(page: Page): Logs {
  const l: Logs = { errors: [], aborted: [] };
  page.on('console', (m) => { if (m.type() === 'error') l.errors.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => l.errors.push(`pageerror: ${String(e.message).slice(0, 200)}`));
  page.on('response', (r) => { if (r.status() >= 400) l.errors.push(`HTTP ${r.status()} ${r.url().slice(0, 120)}`); });
  page.on('requestfailed', (r) => l.aborted.push(`${r.url().slice(0, 120)} ${r.failure()?.errorText ?? ''}`));
  return l;
}

type Mode = 'PATROL' | 'SUSPECT' | 'CHASE';

async function stage(page: Page, mode: Mode): Promise<{ iconVisible: boolean; alert: string; chaserVisible: boolean }> {
  return page.evaluate((m) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = window as any, pl = w.__player, ch = pl.chaser;
    ch.step = () => {};                                   // 두뇌를 멈추고 상태만 놓는다
    const pc = pl.pc;
    for (const [id, def] of pl.objs.defs) if (def.kind === 'door' && pl.objs.floorOf.get(id) === pl.pc.floorId) pl.objs.setByChaser(id, 'open');   // 시야를 가리는 닫힌 문을 연다
    pc.pitch = 0;                                        // yaw 는 시작 방향(문 밖 복도 쪽) 그대로
    const fx = -Math.sin(pc.yaw), fz = -Math.cos(pc.yaw);
    const d = m === 'CHASE' ? 3.5 : 5;
    ch.state = { ...ch.state, mode: m, floor: pc.floorId, pos: { x: pc.pos.x + fx * d, z: pc.pos.z + fz * d }, yaw: Math.atan2(-fz, -fx), target: m === 'CHASE' ? 0 : null };
    ch.view.set(ch.pose3(), true);
    return { iconVisible: !!ch.view.icon.visible, alert: m, chaserVisible: true };
  }, mode);
}

async function playerShots(page: Page, tag: string, expectIcon: boolean, logs: Logs): Promise<void> {
  const modes: Mode[] = ['PATROL', 'SUSPECT', 'CHASE'];
  for (const m of modes) {
    const r = await stage(page, m);
    await sleep(900);
    const info = await page.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const ch = (window as any).__player.chaser;
      const v = ch.view;
      return { iconVisible: !!v.icon.visible, rootVisible: !!v.root.visible, pos: [v.x, v.z], squeeze: document.querySelector('.edge-squeeze, [class*="squeeze"], [class*="edge"]')?.className ?? null };
    });
    const file = `${m.toLowerCase()}${tag}.png`;
    await page.screenshot({ path: join(out, file) });
    add(`${tag || 'default'} ${m} 캡처`, info.rootVisible, `${file} chaserVisible=${info.rootVisible} icon=${info.iconVisible}`);
    add(`${tag || 'default'} ${m} 머리 위 아이콘 ${expectIcon ? '보임' : '숨김'}`, info.iconVisible === expectIcon, `icon.visible=${info.iconVisible}`);
    void r;
  }
  add(`${tag || 'default'} player 콘솔 에러 0`, logs.errors.length === 0, logs.errors.slice(0, 3).join(' | '));
}

async function main(): Promise<void> {
  await ensureServer();
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const results: Record<string, unknown> = {};
  try {
    // ② + ③ player 기본(아이콘 숨김)
    for (const [tag, q, expectIcon] of [['', '?mode=player', false], ['-debug', '?mode=player&debug=1', true]] as const) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await ctx.newPage();
      const logs = watch(page);
      await page.goto(base + q, { waitUntil: 'load' });
      try { await page.waitForFunction(() => !!(window as any).__player?.chaser, null, { timeout: 30000 }); } // eslint-disable-line @typescript-eslint/no-explicit-any
      catch { add(`${tag || 'default'} player 로드(__player.chaser)`, false, '30초 안에 __player.chaser 없음'); await ctx.close(); continue; }
      await sleep(1500);
      add(`${tag || 'default'} player 로드`, true, q);
      await playerShots(page, tag, expectIcon, logs);
      results[`player${tag}`] = { errors: logs.errors, aborted: logs.aborted };
      if (logs.aborted.length) console.log(`  (요청 중단 ${logs.aborted.length}건: ${logs.aborted.slice(0, 2).join(' | ')})`);
      await ctx.close();
    }
    // ② world
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await ctx.newPage();
      const logs = watch(page);
      await page.goto(base + '?mode=world', { waitUntil: 'load' });
      await sleep(5000);
      await page.screenshot({ path: join(out, 'world.png') });
      add('world 콘솔 에러 0', logs.errors.length === 0, logs.errors.slice(0, 3).join(' | '));
      results.world = { errors: logs.errors, aborted: logs.aborted };
      await ctx.close();
    }
  } finally { await browser.close(); stopDev(); }
  writeFileSync(join(out, 'result.json'), JSON.stringify({ rows, results }, null, 2));
  const fail = rows.filter((r) => !r.ok).length;
  console.log(`\n${rows.length - fail}/${rows.length} 통과`);
  process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error(e); stopDev(); process.exit(2); });
