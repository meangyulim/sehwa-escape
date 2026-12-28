// 여러 층 추격 시뮬(T3-2). 저장소 루트에서: npx tsx server/scripts/sim-floors.ts --games 5 --seed 1 [--bots 30] [--minutes 35] [--difficulty easy|normal|hard] [--stand 20] [--stand-rate 0.5] [--tint 0.5] [--no-retint]
import { parseArgs } from 'node:util';
import { DIFFICULTIES, RULES, type Difficulty } from '@sehwa/shared/constants';
import { simulate } from '../src/simFloors';

const { values } = parseArgs({ options: {
  games: { type: 'string', default: '5' }, seed: { type: 'string', default: '1' }, bots: { type: 'string', default: '30' }, minutes: { type: 'string', default: String(RULES.GAME_MIN) },
  difficulty: { type: 'string', default: 'normal' }, stand: { type: 'string', default: '0' }, 'stand-rate': { type: 'string', default: '0.5' },
  tint: { type: 'string', default: '0' }, 'no-retint': { type: 'boolean', default: false },
} });
const games = Number(values.games), seed = Number(values.seed), bots = Number(values.bots), minutes = Number(values.minutes);
const difficulty = values.difficulty as Difficulty;
const standS = Number(values.stand), standRate = Number(values['stand-rate']);
if (!DIFFICULTIES.includes(difficulty)) throw new Error(`--difficulty: ${DIFFICULTIES.join('|')}`);
const t0 = Date.now();
const rs = Array.from({ length: games }, (_, i) => simulate(seed + i, { bots, minutes, difficulty, standS, standRate, tint: Number(values.tint), retint: !values['no-retint'] }));
const gaps = rs.flatMap((r) => r.gaps).sort((a, b) => a - b);
const med = gaps.length ? gaps[Math.floor(gaps.length / 2)]! : 0;
const cpb = rs.reduce((s, r) => s + r.catchesPerBot, 0) / rs.length;
const stuck = rs.reduce((s, r) => s + r.stuckSeconds, 0);
const floorTime: Record<string, number> = {};
for (const r of rs) for (const [f, v] of Object.entries(r.floorTime)) floorTime[f] = (floorTime[f] ?? 0) + (v ?? 0) / rs.length;
console.log(`난이도 ${difficulty} · 봇 ${bots}명 · ${minutes}분 · ${games}판 ·${standS > 0 ? ` 퍼즐 앞 ${standS}초(확률 ${standRate}) ·` : ''}${Number(values.tint) > 0 ? ` 틴트 ${values.tint}${values['no-retint'] ? '' : '(다시 바름)'} ·` : ''} 시드 ${seed} · ${((Date.now() - t0) / 1000).toFixed(1)}초`);
console.table([
  { 지표: '1인당 잡힘 사건(교무실행+봐주기)', 측정값: cpb.toFixed(2), 목표: '1~3' },
  { 지표: '그중 교무실행(T5-34)', 측정값: (rs.reduce((s, r) => s + r.officePerBot, 0) / rs.length).toFixed(2), 목표: Number(values.tint) > 0 ? '≥ 0.8' : '-' },
  { 지표: '그중 틴트 봐주기(T5-34)', 측정값: (rs.reduce((s, r) => s + r.sparesPerBot, 0) / rs.length).toFixed(2), 목표: '-' },
  { 지표: '그중 은신처에서(T3-69)', 측정값: (rs.reduce((s, r) => s + r.hideCatchesPerBot, 0) / rs.length).toFixed(2), 목표: '-' },
  { 지표: '그중 퍼즐 앞에서(T4-6)', 측정값: (rs.reduce((s, r) => s + r.standCatchesPerBot, 0) / rs.length).toFixed(2), 목표: '-' },
  { 지표: '퍼즐 앞 서 있기(판 평균)', 측정값: (rs.reduce((s, r) => s + r.stands, 0) / rs.length).toFixed(0), 목표: '-' },
  { 지표: '은신처 열기 본/수색(판 평균)', 측정값: `${(rs.reduce((s, r) => s + r.opens.seen, 0) / rs.length).toFixed(1)} / ${(rs.reduce((s, r) => s + r.opens.search, 0) / rs.length).toFixed(1)}`, 목표: '-' },
  { 지표: '긴장 공백 중앙값(초)', 측정값: med.toFixed(1), 목표: '≤ 240' },
  { 지표: '끼임 합계(초)', 측정값: stuck.toFixed(1), 목표: '0' },
]);
console.log('판별:', rs.map((r) => `#${r.seed} 잡힘 ${r.catchesPerBot.toFixed(2)} 공백중앙 ${r.gapMedian.toFixed(0)}s 끼임 ${r.stuckSeconds.toFixed(1)}s(문 왕복 ${r.doorLoopSeconds.toFixed(1)}s)`).join(' | '));
const loops: Record<string, number> = {};
for (const r of rs) for (const [id, v] of Object.entries(r.loopDoors)) loops[id] = (loops[id] ?? 0) + v;
if (Object.keys(loops).length) console.log('문 왕복(초, 합계):', Object.entries(loops).sort((a, b) => b[1] - a[1]).map(([id, v]) => `${id} ${v.toFixed(1)}`).join(' · '));
console.log('층별 체류(초, 판 평균):', Object.entries(floorTime).map(([f, v]) => `${f} ${v.toFixed(0)}`).join(' · '));
