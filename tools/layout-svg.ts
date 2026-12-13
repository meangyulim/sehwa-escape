// 층별 평면도 SVG 출력 (선생님 확인용). 실행: npx tsx tools/layout-svg.ts
// 결과: tools/out/floor-<id>.svg 와 한눈에 보는 tools/out/index.html
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { annexEdge, buildLayout, floorExtent } from '../shared/layout';
import type { BuildingDef, FloorLayout, RoomType } from '../shared/types';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const def = JSON.parse(readFileSync(join(root, 'data', 'building.json'), 'utf8')) as BuildingDef;
const layout = buildLayout(def);
const outDir = join(root, 'tools', 'out');
mkdirSync(outDir, { recursive: true });

const S = 10;                  // px per m
const PAD = 20, TOP = 40;
const COLOR: Partial<Record<RoomType, string>> = {
  classroom: '#dbe8f7', lab: '#d9f0d4', office: '#f3e7c9', library: '#e6dcf3', music: '#f7dce8', study: '#e1ecee',
  edutech: '#d4eef0', computer: '#d4eef0', broadcast: '#f7d9d0', art: '#f5e3d0', health: '#ffe0e0', store: '#f3efc8',
  av: '#e0e0f0', lounge: '#eaf3d8', wc: '#cfe6f2', storage: '#e4e4e4', locked: '#c9a9a9', exit: '#9ae59a', room: '#f4f4f4',
  elevator: '#f2b36b', cafeteria: '#fde9c4', hall: '#c8ece6',
};
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function floorSvg(f: FloorLayout, title: string): string {
  const ext = floorExtent(f);
  const W = ext * S + PAD * 2;
  const zmin = Math.min(-7.5, ...f.rooms.map((r) => r.rect.z0)), zmax = 9;   // 반층 방(북쪽 별도 건물)이 있으면 위로 넓힌다
  const H = (zmax - zmin) * S + TOP + PAD;
  const X = (x: number) => PAD + x * S;
  const Z = (z: number) => TOP + (z - zmin) * S;
  const o: string[] = [];
  o.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Malgun Gothic, Apple SD Gothic Neo, sans-serif">`);
  o.push(`<rect width="${W}" height="${H}" fill="#fff"/>`);
  o.push(`<text x="${PAD}" y="22" font-size="16" font-weight="bold">${esc(title)}  (서 ← → 동, 길이 ${ext.toFixed(1)}m / 위=북쪽 화장실 줄, 아래=남쪽 교실 줄)</text>`);
  const A = annexEdge(f);
  o.push(`<rect x="${X(A)}" y="${Z(-1.5)}" width="${(ext - A) * S}" height="${3 * S}" fill="#fafaf0"/>`);
  for (const r of f.rooms) {
    const { x0, x1, z0, z1 } = r.rect;
    o.push(`<rect x="${X(x0)}" y="${Z(z0)}" width="${(x1 - x0) * S}" height="${(z1 - z0) * S}" fill="${COLOR[r.type] ?? '#eee'}"/>`);
    if (r.annex) o.push(`<rect x="${X(x0)}" y="${Z(z0)}" width="${(x1 - x0) * S}" height="${(z1 - z0) * S}" fill="#777" fill-opacity="0.35"/>`);
    const cx = X((x0 + x1) / 2), cy = Z((z0 + z1) / 2);
    if (r.dy !== undefined) o.push(`<rect x="${X(x0)}" y="${Z(z0)}" width="${(x1 - x0) * S}" height="${(z1 - z0) * S}" fill="none" stroke="#a0522d" stroke-width="1.5" stroke-dasharray="6 4"/>`);
    const label = r.dy !== undefined ? `${r.name} · 반층 +${r.dy}m` : `${r.name}`;
    const narrow = (x1 - x0) * S < label.length * 11 + 6;
    const fs = narrow ? 10 : 12;
    o.push(narrow
      ? `<text transform="translate(${cx},${cy}) rotate(-90)" text-anchor="middle" font-size="${fs}" dominant-baseline="middle">${esc(label)}</text>`
      : `<text x="${cx}" y="${cy}" text-anchor="middle" font-size="${fs}" dominant-baseline="middle">${esc(label)}</text>`);
    o.push(`<text x="${X(x0) + 2}" y="${Z(z0) + 9}" font-size="7" fill="#888">${x0.toFixed(0)}</text>`);
  }
  for (const s of f.stairs) {
    o.push(`<rect x="${X(s.x0)}" y="${Z(s.z0)}" width="${(s.x1 - s.x0) * S}" height="${(s.z1 - s.z0) * S}" fill="#ffd966" fill-opacity="0.8"/>`);
    for (let k = 1; k < 10; k++) o.push(`<line x1="${X(s.x0)}" x2="${X(s.x1)}" y1="${Z(s.z0) + k * (s.z1 - s.z0) * S / 10}" y2="${Z(s.z0) + k * (s.z1 - s.z0) * S / 10}" stroke="#b8860b" stroke-width="0.6"/>`);
    o.push(`<text x="${X((s.x0 + s.x1) / 2)}" y="${s.z0 > 0 ? Z(s.z1) - 3 : Z(s.z0) - 3}" text-anchor="middle" font-size="9" fill="#8a6500">계단 x=${((s.x0 + s.x1) / 2).toFixed(1)}</text>`);
  }
  for (const w of f.walls) o.push(`<line x1="${X(w.a.x)}" y1="${Z(w.a.z)}" x2="${X(w.b.x)}" y2="${Z(w.b.z)}" stroke="#222" stroke-width="2" stroke-linecap="square"/>`);
  for (const r of f.rooms) for (const d of r.doors) {
    o.push(`<circle cx="${X(d.pos.x)}" cy="${Z(d.pos.z)}" r="${d.isExit ? 5 : 3}" fill="${d.isExit ? '#0a0' : '#c33'}"/>`);
  }
  for (const ob of f.objects) if (ob.id.endsWith('-westlink')) {
    o.push(`<rect x="${X(ob.pos.x) - 3}" y="${Z(ob.pos.z) - 6}" width="6" height="12" fill="#555"/>`);
    o.push(`<text x="${X(ob.pos.x) + 5}" y="${Z(ob.pos.z) - 8}" font-size="8" fill="#555">잠긴 연결문(세하고)</text>`);
  }
  for (const h of f.hideSpots) o.push(`<circle cx="${X(h.pos.x)}" cy="${Z(h.pos.z)}" r="2.5" fill="#60a"/>`);
  o.push(`<text x="${PAD}" y="${H - 5}" font-size="9" fill="#666">빨강 점=문, 초록 큰 점=탈출구, 보라 점=숨기 지점, 노랑=계단실, 진한 회색=서쪽 별동(회색 건물, 복도 없음), 주황=엘리베이터(못 탐), 갈색 점선=반층 방(계단참에서 북쪽), 검은 막대=잠긴 연결문, 작은 숫자=방 서쪽 끝 x(m)</text>`);
  o.push('</svg>');
  return o.join('\n');
}

const names = new Map(def.floors.map((f) => [f.id, f.name]));
const parts: string[] = [];
for (const f of layout.floors) {
  const svg = floorSvg(f, `${f.id} ${names.get(f.id) ?? ''}`);
  writeFileSync(join(outDir, `floor-${f.id}.svg`), svg);
  parts.push(`<div style="margin:0 0 24px;overflow-x:auto">${svg}</div>`);
}
writeFileSync(join(outDir, 'index.html'), `<!doctype html><meta charset="utf-8"><title>세하여고 평면도</title><body style="margin:12px;background:#fff">${parts.join('\n')}</body>`);
console.log(`wrote ${layout.floors.length} floors to ${outDir}`);
