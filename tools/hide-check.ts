// 은신처 점 ↔ 실제 가구 맞춤 검사(T3-59). npx tsx tools/hide-check.ts   (어긋남이 있으면 exit 1)
// 가구 상자는 data/footprints.json(월드 충돌 상자), 화장실 칸은 prefabs.wcRoom 과 같은 식. 점마다 '그 가구가 있나' + 숨었을 때 바라보는 쪽 열린 거리를 표로 낸다.
import { readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { buildLayout } from '../shared/layout';
import { hideProfile } from '../client/src/player/hideView';

const root = resolve(import.meta.dirname, '..');
const layout = buildLayout(JSON.parse(readFileSync(join(root, 'data', 'building.json'), 'utf8')));
const fp = JSON.parse(readFileSync(join(root, 'data', 'footprints.json'), 'utf8')).floors as Record<string, number[][]>;
type Box = number[];   // x0 z0 x1 z1 h
const inside = (b: Box, x: number, z: number, m = 0): boolean => x >= b[0]! - m && x <= b[2]! + m && z >= b[1]! - m && z <= b[3]! + m;

/** (x,z)·눈높이 eye 에서 방향 (dx,dz) 으로 눈높이에 닿는 첫 상자 또는 방 벽까지 거리. 숨어 있는 그 가구는 뺀다(T5-106) */
function openAhead(all: Box[], rect: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number, dx: number, dz: number, eye: number): number {
  const boxes = all.filter((b) => b[4]! >= Math.max(0.5, eye - 0.1) && !inside(b, x, z));
  for (let d = 0.05; d < 12; d += 0.05) {
    const px = x + dx * d, pz = z + dz * d;
    if (px < rect.x0 || px > rect.x1 || pz < rect.z0 || pz > rect.z1) return d;
    if (boxes.some((b) => inside(b, px, pz))) return d;
  }
  return 12;
}

interface Row { floor: string; id: string; type: string; what: string; ok: boolean; ahead: number }
const rows: Row[] = [];
for (const f of layout.floors) {
  const boxes = fp[f.id] ?? [];
  for (const h of f.hideSpots) {
    const room = f.rooms.find((r) => r.id === h.roomId)!;
    const n = Number(h.id.slice(h.id.lastIndexOf('-h') + 2));
    const { x, z } = h.pos;
    const near = boxes.filter((b) => inside(b, x, z, 1.4));
    let what: string, ok: boolean;
    switch (room.type) {
      case 'classroom':
        if (n === 1) { const b = near.find((q) => q[4]! >= 0.9 && inside(q, x + 0.08, z - 0.7)); ok = !!b; what = b ? `교탁 h${b[4]}` : '교탁 없음'; }
        else { const b = near.find((q) => q[4]! >= 1.5 && inside(q, room.rect.x1 - 0.34, z + 0.1)); ok = !!b; what = b ? `청소도구함 h${b[4]}` : '청소도구함 없음'; }
        break;
      case 'wc': {   // prefabs.wcRoom: 칸 3개(문판 x1-1.55), 둘째·셋째 문 열림
        const r = room.rect, s0 = r.z1 - 1.35 - 0.08, sL = (s0 - (r.z0 + 0.09)) / 3;
        const i = Math.floor((s0 - z) / sL);
        ok = x > r.x1 - 1.55 + 0.1 && x < r.x1 - 0.7 && i >= 1 && i <= 2 && Math.abs(z - (s0 - sL * (i + 0.5))) < 0.05;
        what = ok ? `칸 ${i + 1}(문 열림)` : `칸 밖 (x ${(r.x1 - x).toFixed(2)} 서쪽, z ${z.toFixed(2)})`;
        break;
      }
      case 'lab': { const b = near.find((q) => q[4]! >= 0.8 && inside(q, x, z)); ok = !!b; what = b ? `실험대 안 h${b[4]}` : '실험대 없음'; break; }
      case 'library': {
        const l = near.find((q) => q[4]! >= 1.7 && q[2]! <= x && x - q[2]! < 0.9 && z > q[1]! + 1.0 && z < q[3]! - 0.4);
        const r = near.find((q) => q[4]! >= 1.7 && q[0]! >= x && q[0]! - x < 0.9 && z > q[1]! + 1.0 && z < q[3]! - 0.4);
        ok = !!l && !!r; what = ok ? `서가 사이(양옆 ${(x - l!.at(2)!).toFixed(2)}/${(r!.at(0)! - x).toFixed(2)} 길이 ${(l!.at(3)! - l!.at(1)!).toFixed(1)})` : '서가 사이 아님'; break;
      }
      case 'hall': { const st = near.find((q) => q[4]! >= 1 && q[0]! < x - 0.3 && q[2]! > x + 0.3 && q[3]! < z && z - q[3]! < 0.8 && q[2]! - q[0]! < 2); ok = !!st; what = ok ? '무대 옆 계단 발치(위 = 막 틈)' : '계단 앞 아님'; break; }
      case 'cafeteria': { const b = near.find((q) => q[4]! >= 0.7 && inside(q, x, z)); ok = !!b; what = b ? `식탁 끝 h${b[4]}` : '식탁 없음'; break; }
      default: what = '(종류 미지정)'; ok = true;
    }
    const p = hideProfile({ id: h.id, pos: h.pos } as never, room);
    rows.push({ floor: f.id, id: h.id, type: room.type, what, ok, ahead: openAhead(boxes, room.rect, p.x, p.z, -Math.sin(p.yaw), -Math.cos(p.yaw), p.eye) });
  }
}
const bad = rows.filter((r) => !r.ok);
const byType = new Map<string, { n: number; bad: number }>();
for (const r of rows) { const e = byType.get(r.type) ?? { n: 0, bad: 0 }; e.n++; if (!r.ok) e.bad++; byType.set(r.type, e); }
console.log('종류별 점 수 / 어긋남:', [...byType].map(([t, e]) => `${t} ${e.n}/${e.bad}`).join(' · '));
console.log('종류 | 앞 열린 거리 최소~최대 (m) — 숨어서 바라보는 쪽');
for (const t of byType.keys()) { const a = rows.filter((r) => r.type === t).map((r) => r.ahead); console.log(`  ${t}: ${Math.min(...a).toFixed(2)} ~ ${Math.max(...a).toFixed(2)}`); }
if (bad.length) { console.log('\n어긋난 점:'); for (const r of bad) console.log(`  ${r.floor} ${r.id} (${r.type}) ${r.what}`); }
else console.log(`어긋남 0 (점 ${rows.length}개)`);
if (process.argv.includes('--all')) for (const r of rows) console.log(`${r.floor}\t${r.id}\t${r.type}\t${r.what}\t앞 ${r.ahead.toFixed(2)}m`);
process.exit(bad.length ? 1 : 0);
