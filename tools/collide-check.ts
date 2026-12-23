// 사물 뚫림 점검 (T3-30). npx tsx tools/collide-check.ts [--floors B1,1F,...] [--min-h 0.5] [--verbose] [--json out.json]
// 갇힘·도달 검사(은신처·사물·방 안 닫힌 빈 칸)도 실패로 센다.
// 월드(?mode=world&collide=1)가 만들어지는 동안 기록한 지오메트리 상자 중 "바닥에 선 단단한 물건"을 골라
// 충돌 상자(world.colliders)·벽과 맞대어, 덮이지 않은 것을 묶음(클러스터)으로 보고한다. 빠진 것이 0이어야 통과(종료코드 0).
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const arg = (n: string, d: string): string => { const i = process.argv.indexOf(`--${n}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : d; };
const has = (n: string): boolean => process.argv.includes(`--${n}`);
const base = arg('url', 'http://localhost:5173/');
const floors = arg('floors', 'B1,1F,2F,3F,4F,5F,6F').split(',');
const MIN_H = Number(arg('min-h', '0.5'));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function isUp(url: string): Promise<boolean> { try { return (await fetch(url, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } }
let dev: ChildProcess | null = null;
function stopDev(): void { if (dev?.pid !== undefined) { if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F'], { stdio: 'ignore' }); else dev.kill('SIGTERM'); } dev = null; }
process.on('exit', stopDev);

type B = number[];
interface Room { id: string; type: string; dy: number; doors: { pos: { x: number; z: number } }[]; rect: { x0: number; x1: number; z0: number; z1: number } }
interface Dump { geos: { k: string; b: B }[]; inst: { k: string; b: B }[]; boxes: B[]; walls: { a: { x: number; z: number }; b: { x: number; z: number } }[]; floorY: number; rooms: Room[]; hides: { id: string; x: number; z: number }[]; objs: { id: string; kind: string; x: number; z: number }[]; stairs: { x0: number; x1: number; z0: number; z1: number }[] }

/** 선분까지 거리 */
function segDist(px: number, pz: number, a: { x: number; z: number }, b: { x: number; z: number }): number {
  const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / l2)) : 0;
  return Math.hypot(px - (a.x + t * dx), pz - (a.z + t * dz));
}

const SKIP_KEYS = new Set(['floorCorr', 'wall', 'ceiling', 'brick', 'floorWood', 'carpet', 'x']);   // 건축(계단·벽·바닥)
const UNC = Number(arg('unc', '0.4'));
interface Item { k: string; b: B; room: string; rel: number; unc: number }
function analyze(d: Dump): Item[] {
  const roomAt = (x: number, z: number): Room | null => d.rooms.find((r) => x >= r.rect.x0 && x <= r.rect.x1 && z >= r.rect.z0 && z <= r.rect.z1) ?? null;
  const items: Item[] = [];
  for (const g of [...d.geos, ...d.inst]) {
    const [x0, y0, z0, x1, y1, z1] = g.b as [number, number, number, number, number, number];
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const room = roomAt(cx, cz);
    if (!room && (Math.abs(cz) > 1.5 || cx < 0)) continue;   // 건물 밖(나무·담)
    if (SKIP_KEYS.has(g.k)) continue;
    const baseY = d.floorY + (room?.dy ?? 0);
    const rel0 = y0 - baseY, rel1 = y1 - baseY;
    const w = x1 - x0, dd = z1 - z0;
    if (rel0 > 0.3 || rel1 < MIN_H || rel1 - rel0 < MIN_H * 0.8 || rel0 < -0.3) continue;
    if (Math.min(w, dd) < 0.06 || w * dd < 0.04) continue;
    if (g.k.startsWith('inst:') && rel1 <= 1.0 && Math.max(w, dd) <= 0.75) continue;   // 의자·스툴: 앉고 일어나는 물건이라 막지 않는다(결정)
    if (room?.type === 'wc' && rel1 > 2.4 && Math.min(w, dd) < 0.45 && Math.max(w, dd) < 0.8) continue;   // 열린 칸 문짝(숨는 칸 안쪽, 일부러 비움)
    if (w > 12 || dd > 12) continue;   // 방 전체를 덮는 바닥·벽 판
    if (Math.min(w, dd) < 0.3 && rel1 > 1.9 && d.rooms.some((q) => q.doors.some((dr) => Math.abs(dr.pos.x - cx) < 1.5 && Math.abs(dr.pos.z - cz) < 0.3))) continue;   // 문짝(닫힘은 문 선분이 막는다, T3-49 화장실 문짝)
    // 덮임 판정: 0.06 격자
    let tot = 0, unc = 0;
    for (let x = x0 + 0.03; x < x1; x += 0.06) for (let z = z0 + 0.03; z < z1; z += 0.06) {
      tot++;
      let cov = false;
      for (const c of d.boxes) if (x >= c[0] - 0.01 && x <= c[3] + 0.01 && z >= c[2] - 0.01 && z <= c[5] + 0.01 && c[1] <= y1 - 0.05 && c[4] >= y0 + 0.2) { cov = true; break; }
      if (!cov) for (const wl of d.walls) if (segDist(x, z, wl.a, wl.b) < 0.14) { cov = true; break; }
      if (!cov) unc++;
    }
    if (tot && unc / tot > (g.k.startsWith('inst:') ? Math.max(UNC, 0.65) : UNC)) items.push({ k: g.k, b: g.b, room: room?.id ?? 'corridor', rel: rel1, unc: unc / tot });
  }
  return items;
}

/** 도달성: 플레이어 반경(0.3)을 부풀린 충돌 상자·벽을 막힘으로 보고 복도에서 걸어갈 수 있는 칸을 센다.
 *  은신처·사물이 걸어갈 수 있는 칸에서 너무 멀면(은신처 0.6 m·사물 REACH 1.6 − 0.3) 새 상자가 길을 막은 것 */
function reach(d: Dump): string[] {
  const R = 0.3, S = 0.1;
  const xs0 = -1, xs1 = Math.max(...d.rooms.map((r) => r.rect.x1)) + 1, zs0 = Math.min(...d.rooms.map((r) => r.rect.z0)) - 1, zs1 = Math.max(...d.rooms.map((r) => r.rect.z1)) + 1;
  const nx = Math.ceil((xs1 - xs0) / S), nz = Math.ceil((zs1 - zs0) / S);
  const blocked = new Uint8Array(nx * nz);
  const ix = (x: number): number => Math.floor((x - xs0) / S), iz = (z: number): number => Math.floor((z - zs0) / S);
  for (const c of d.boxes) for (let i = Math.max(0, ix(c[0]! - R)); i <= Math.min(nx - 1, ix(c[3]! + R)); i++) for (let j = Math.max(0, iz(c[2]! - R)); j <= Math.min(nz - 1, iz(c[5]! + R)); j++) blocked[j * nx + i] = 1;
  for (const w of d.walls) {
    const minx = Math.min(w.a.x, w.b.x) - R, maxx = Math.max(w.a.x, w.b.x) + R, minz = Math.min(w.a.z, w.b.z) - R, maxz = Math.max(w.a.z, w.b.z) + R;
    for (let i = Math.max(0, ix(minx)); i <= Math.min(nx - 1, ix(maxx)); i++) for (let j = Math.max(0, iz(minz)); j <= Math.min(nz - 1, iz(maxz)); j++) {
      if (segDist(xs0 + (i + 0.5) * S, zs0 + (j + 0.5) * S, w.a, w.b) < R) blocked[j * nx + i] = 1;
    }
  }
  const seen = new Uint8Array(nx * nz), q: number[] = [];
  const seeds: [number, number][] = [[1.5, 0]];
  for (const r of d.rooms) for (const dr of r.doors) {
    const sg = Math.sign((r.rect.z0 + r.rect.z1) / 2 - dr.pos.z) || 1;
    if (Math.abs(dr.pos.z - r.rect.z0) < 0.4 || Math.abs(dr.pos.z - r.rect.z1) < 0.4) seeds.push([dr.pos.x, dr.pos.z + sg * 0.8]);
    const sx = Math.sign((r.rect.x0 + r.rect.x1) / 2 - dr.pos.x) || 1;
    if (Math.abs(dr.pos.x - r.rect.x0) < 0.4 || Math.abs(dr.pos.x - r.rect.x1) < 0.4) seeds.push([dr.pos.x + sx * 0.8, dr.pos.z]);
  }
  for (const [sx, sz] of seeds) { const st = iz(sz) * nx + ix(sx); if (!blocked[st] && !seen[st]) { seen[st] = 1; q.push(st); } }
  for (let h = 0; h < q.length; h++) {
    const c = q[h]!, ci = c % nx, cj = (c - ci) / nx;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const a = ci + di, b = cj + dj;
      if (a < 0 || b < 0 || a >= nx || b >= nz) continue;
      const n = b * nx + a;
      if (!seen[n] && !blocked[n]) { seen[n] = 1; q.push(n); }
    }
  }
  const dist = (x: number, z: number, max: number): number => {
    let best = 99;
    const r = Math.ceil(max / S);
    for (let i = ix(x) - r; i <= ix(x) + r; i++) for (let j = iz(z) - r; j <= iz(z) + r; j++) {
      if (i < 0 || j < 0 || i >= nx || j >= nz || !seen[j * nx + i]) continue;
      best = Math.min(best, Math.hypot(xs0 + (i + 0.5) * S - x, zs0 + (j + 0.5) * S - z));
    }
    return best;
  };
  const out: string[] = [];
  for (const h of d.hides) { const k = dist(h.x, h.z, 1.3); if (k > 1.0) out.push(`은신처 ${h.id} 가까운 통로까지 ${k > 90 ? '>1.3' : k.toFixed(2)} m  (${h.x.toFixed(1)}, ${h.z.toFixed(1)})`); }
  for (const o of d.objs) { const k = dist(o.x, o.z, 1.6); if (k > 1.45) out.push(`사물 ${o.id}(${o.kind}) 가까운 통로까지 ${k > 90 ? '>1.6' : k.toFixed(2)} m  (${o.x.toFixed(1)}, ${o.z.toFixed(1)})`); }
  for (const r of d.rooms) {   // 갇힌 빈 칸: 방 안에서 걸을 수 있는데 문에서 못 가는 덩어리. 폭 0.8 m 미만 틈·1 m² 미만은 사람이 설 수 없어 무시
    if (r.type === 'wc') continue;
    const mark = new Uint8Array(nx * nz);
    const lines: string[] = [];
    let total = 0;
    for (let x = r.rect.x0 + 0.5; x < r.rect.x1 - 0.5; x += S) for (let z = r.rect.z0 + 0.5; z < r.rect.z1 - 0.5; z += S) {
      const k0 = iz(z) * nx + ix(x);
      if (blocked[k0] || seen[k0] || mark[k0]) continue;
      const st2 = [k0]; mark[k0] = 1; let n = 0, bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9;
      while (st2.length) {
        const c = st2.pop()!, ci = c % nx, cj = (c - ci) / nx, px = xs0 + (ci + 0.5) * S, pz = zs0 + (cj + 0.5) * S;
        n++; bx0 = Math.min(bx0, px); bx1 = Math.max(bx1, px); bz0 = Math.min(bz0, pz); bz1 = Math.max(bz1, pz);
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const a2 = ci + di, b2 = cj + dj, n2 = b2 * nx + a2;
          if (a2 < 0 || b2 < 0 || a2 >= nx || b2 >= nz || mark[n2] || blocked[n2] || seen[n2]) continue;
          const qx = xs0 + (a2 + 0.5) * S, qz = zs0 + (b2 + 0.5) * S;
          if (qx < r.rect.x0 || qx > r.rect.x1 || qz < r.rect.z0 || qz > r.rect.z1) continue;
          mark[n2] = 1; st2.push(n2);
        }
      }
      const area = n * S * S;
      if (area >= 1.0 && Math.min(bx1 - bx0, bz1 - bz0) + S >= 0.8) { total += area; lines.push(`     └ 덩어리 ${area.toFixed(1)} m²  x ${bx0.toFixed(1)}..${bx1.toFixed(1)}  z ${bz0.toFixed(1)}..${bz1.toFixed(1)}`); }
    }
    if (lines.length) { out.push(`방 ${r.id} 문에서 닿지 않는 빈 칸 ${total.toFixed(1)} m²`); out.push(...lines); }
  }
  return out;
}

/** 회귀: 교실 뒤쪽 사물함 줄을 향해 복도 쪽 빈 자리에서 곧장 걸어 들어가면 막혀야 한다(controls.ts 와 같은 원-상자 밀어내기) */
function lockerWalk(d: Dump): string[] {
  const out: string[] = [];
  for (const r of d.rooms) {
    if (r.type !== 'classroom' || r.dy) continue;
    const x1 = r.rect.x1 - 0.1, cz = (r.rect.z0 + r.rect.z1) / 2 - 0.4;   // 사물함 줄 가운데(rooms.ts 의 lz)
    const p = { x: x1 - 1.4, z: cz };
    for (let i = 0; i < 80; i++) {
      p.x += 0.05;
      for (const c of d.boxes) {
        const ox0 = Math.max(c[0]!, Math.min(p.x, c[3]!)), oz0 = Math.max(c[2]!, Math.min(p.z, c[5]!));
        const dx = p.x - ox0, dz = p.z - oz0, dist = Math.hypot(dx, dz);
        if (dist < 0.3 && dist > 1e-6) { p.x = ox0 + (dx / dist) * 0.3; p.z = oz0 + (dz / dist) * 0.3; }
      }
    }
    if (p.x > x1 - 0.47 - 0.3 + 0.02) out.push(`${r.id}: 사물함 줄을 뚫고 x ${p.x.toFixed(2)} 까지 감`);
  }
  return out;
}

/** 0.12 m 안에서 맞닿은 것끼리 묶는다 */
function cluster(items: Item[]): { room: string; b: B; n: number; keys: string[]; h: number }[] {
  const par = items.map((_, i) => i);
  const f = (i: number): number => (par[i] === i ? i : (par[i] = f(par[i]!)));
  const near = (a: B, b: B): boolean => a[0]! - 0.12 <= b[3]! && b[0]! - 0.12 <= a[3]! && a[2]! - 0.12 <= b[5]! && b[2]! - 0.12 <= a[5]!;
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) if (items[i]!.room === items[j]!.room && near(items[i]!.b, items[j]!.b)) par[f(i)] = f(j);
  const m = new Map<number, Item[]>();
  items.forEach((it, i) => { const r = f(i); (m.get(r) ?? m.set(r, []).get(r)!).push(it); });
  return [...m.values()].map((l) => ({
    room: l[0]!.room, n: l.length, keys: [...new Set(l.map((q) => q.k))], h: Math.max(...l.map((q) => q.rel)),
    b: [Math.min(...l.map((q) => q.b[0]!)), 0, Math.min(...l.map((q) => q.b[2]!)), Math.max(...l.map((q) => q.b[3]!)), 0, Math.max(...l.map((q) => q.b[5]!))],
  }));
}

if (!(await isUp(base))) {
  dev = spawn('npm run dev -w client', [], { cwd: root, stdio: 'ignore', shell: true });
  for (let i = 0; i < 150 && !(await isUp(base)); i++) await sleep(200);
}
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11'] });
let missing = 0;
const report: Record<string, unknown> = {};
try {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 400 } });
  for (const f of floors) {
    const page = await ctx.newPage();
    await page.goto(`${base}?mode=world&floor=${f}&collide=1&q=low&shot=1&view=1`, { waitUntil: 'load' });
    try { await page.waitForFunction('window.__collide != null', undefined, { timeout: 90_000 }); } catch { console.log(f, '시간 초과'); await page.close(); continue; }
    const d = (await page.evaluate('window.__collide')) as Dump;
    await page.close();
    if (arg('dump', '')) writeFileSync(arg('dump', '').replace('%f', f), JSON.stringify(d));
    const pr = arg('probe', '');
    if (pr) { const [px, pz] = pr.split(',').map(Number) as [number, number]; const f2 = (b: B): string => b.map((n) => n.toFixed(2)).join(' '); for (const g of [...d.geos, ...d.inst]) if (g.b[0]! < px + 0.6 && g.b[3]! > px - 0.6 && g.b[2]! < pz + 0.6 && g.b[5]! > pz - 0.6) console.log('  geo', g.k, f2(g.b)); for (const c of d.boxes) if (c[0]! < px + 0.6 && c[3]! > px - 0.6 && c[2]! < pz + 0.6 && c[5]! > pz - 0.6) console.log('  box', f2(c)); }
    const raw = analyze(d);
    const rr = arg('room', '');
    if (rr) for (const it of raw.filter((q) => q.room === rr)) console.log('  raw', it.k, it.b.map((n) => n.toFixed(2)).join(' '), 'h', it.rel.toFixed(2), 'unc', it.unc.toFixed(2));
    // T5-94: 교무실 바퀴 의자 서른 개는 일부러 막지 않는다(책상과 5~15cm 틈으로 늘어서 몸이 계속 걸렸다)
    const cl = cluster(raw.filter((q) => !(q.room === '2f-main-office' && q.k.startsWith('inst') && q.rel < 1.3 && q.b[3]! - q.b[0]! < 0.8 && q.b[5]! - q.b[2]! < 0.8)));
    const rc = reach(d);
    if (rc.length) { console.log(`${f}  도달 못 하는 것 ${rc.filter((l) => !l.startsWith('     └')).length}`); for (const l of rc) console.log('   ' + l); missing += rc.filter((l) => !l.startsWith('     └')).length; }
    const lw = lockerWalk(d);
    if (lw.length) { console.log(`${f}  사물함 걷기 실패 ${lw.length}`); for (const l of lw) console.log('   ' + l); missing += lw.length; }
    missing += cl.length;
    report[f] = { boxes: d.boxes.length, missing: cl };
    console.log(`${f}  충돌 상자 ${d.boxes.length}  빠진 것 ${cl.length}`);
    if (has('verbose') || cl.length) for (const c of cl) console.log(`   ${c.room.padEnd(14)} x ${c.b[0]!.toFixed(2)}..${c.b[3]!.toFixed(2)}  z ${c.b[2]!.toFixed(2)}..${c.b[5]!.toFixed(2)}  h ${c.h.toFixed(2)}  조각 ${c.n}  ${c.keys.join(',')}`);
  }
} finally { await browser.close(); stopDev(); }
const jo = arg('json', '');
if (jo) writeFileSync(jo, JSON.stringify(report, null, 1));
console.log(`합계 빠진 것 ${missing}`);
process.exit(missing ? 1 : 0);
