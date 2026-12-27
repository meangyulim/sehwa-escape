// node tools/figurine/stand.mjs [http://localhost:5173/] : take the three stands (shape, colours, the drawn name and floor) out of the running game, for export.py
/* global process, document, Buffer, console */
import { chromium } from 'playwright'; import { writeFileSync } from 'node:fs';
const base = process.argv[2] ?? 'http://localhost:5173/', b = await chromium.launch({ channel: 'chrome', headless: true }), p = await b.newPage(); await p.goto(base); await p.waitForTimeout(1500);
for (const id of ['chem', 'pe', 'geo']) {
  const s = await p.evaluate(async (id) => {
    await document.fonts.load("700 60px 'Sehwa Sans'", '화학체육지리선생님').catch(() => undefined); const { teacherDoll } = await import('/src/art/teacherDoll.ts'), out = [];
    teacherDoll(id).traverse((m) => { if (!m.isMesh || m.name === 'outline') return; const g = m.geometry, a = (k) => Array.from(g.getAttribute(k).array), n = g.getAttribute('position').count; out.push({ p: a('position'), uv: a('uv'), c: a('color'), f: g.index ? Array.from(g.index.array) : Array.from({ length: n }, (_, i) => i), img: m.material.map ? m.material.map.image.toDataURL('image/png') : null }); });
    return out;
  }, id);
  const pic = s.find((m) => m.img); writeFileSync(`tools/figurine/${id}/stand.png`, Buffer.from(pic.img.split(',')[1], 'base64')); writeFileSync(`tools/figurine/${id}/stand.json`, JSON.stringify(s.map(({ p, uv, c, f, img }) => ({ p, uv, c, f, img: !!img })))); console.log(id, s.map((m) => m.f.length / 3));
}
await b.close();
