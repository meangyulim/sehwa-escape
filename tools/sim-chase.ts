// From the repository root: npx tsx tools/sim-chase.ts --games 200 --seed 1 [--difficulty easy|normal|hard]
import { mkdirSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { CHASER, DIFFICULTIES, DIFFICULTY, NET, PLAYER, RULES, type Difficulty } from '@sehwa/shared/constants';
import { floor, HIDE_RANGE } from './sim/bots';
import { BOT_COUNT, GAME_S, play, summarize } from './sim/game';

const { values } = parseArgs({ options: {
  games: { type: 'string', default: '200' }, seed: { type: 'string', default: '1' }, difficulty: { type: 'string', default: 'normal' },
} });
const count = Number(values.games), seed = Number(values.seed);
if (!Number.isSafeInteger(count) || count < 1 || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff || values.seed.trim() === '') {
  throw new Error('Usage: npx tsx tools/sim-chase.ts --games <positive integer> --seed <uint32>');
}

const difficulty = values.difficulty as Difficulty;
if (!DIFFICULTIES.includes(difficulty)) throw new Error(`--difficulty: ${DIFFICULTIES.join('|')}`);
// Target escape rate per difficulty (T3-28).
const TARGET: Record<Difficulty, [number, number]> = { easy: [0.65, 0.8], normal: [0.4, 0.6], hard: [0.25, 0.4] };
const [lo, hi] = TARGET[difficulty];
const games = Array.from({ length: count }, (_, i) => play((seed + i) >>> 0, difficulty));
const summary = summarize(games);
const { escapeRate, capturesPerBotPerGame, stuckSeconds } = summary;
const suggestions: string[] = [];
if (escapeRate === null) suggestions.push('완료된 추격 없음. CHASER.SIGHT 확대 검토');
else if (escapeRate < lo) suggestions.push('따돌림 부족. CHASER.CHASE 감소 또는 PLAYER.RUN 증가');
else if (escapeRate > hi) suggestions.push('따돌림 과다. CHASER.CHASE 증가 또는 PLAYER.RUN 감소');
if (capturesPerBotPerGame < 1) suggestions.push('잡힘 부족. CHASER.SIGHT 증가');
if (capturesPerBotPerGame > 3) suggestions.push('잡힘 과다. CHASER.SIGHT 감소');
if (stuckSeconds > 0) suggestions.push('벽·문 경로 확인 후 CHASER.STUCK_S 감소 검토');

const config = {
  floor: floor.id, difficulty, tune: DIFFICULTY[difficulty], games: count, seed, bots: BOT_COUNT, seconds: GAME_S, tickHz: NET.TICK_HZ,
  hideRange: HIDE_RANGE, hideSeconds: CHASER.SEARCH_S, rescueDelaySeconds: RULES.RESCUE_HOLD_S,
  respawn: 'random room after simulated rescue', chaser: CHASER, player: PLAYER,
  escape: 'No pursuit of the same bot for SEARCH_S. Unresolved pursuits excluded from rate.',
  stuck: 'Stationary movement at a wall or door for at least STUCK_S, excluding intentional waits.',
};
const dir = new URL('./out/', import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL(difficulty === 'normal' ? 'sim-chase.json' : `sim-chase-${difficulty}.json`, dir), JSON.stringify({ config, summary, suggestions, games }, null, 2) + '\n');

const pct = (rate: number | null) => rate === null ? '—' : (rate * 100).toFixed(2) + '%';
console.log(`3층 · 난이도 ${difficulty} · ${count}판 × ${GAME_S}초 · 봇 ${BOT_COUNT}명 · 시드 ${seed} · tools/out/${difficulty === 'normal' ? 'sim-chase.json' : `sim-chase-${difficulty}.json`}`);
console.log(`추격 ${summary.starts}회 · 따돌림 ${summary.escaped}회 · 잡힘 ${summary.captures}회 · 미결 ${summary.unresolved}회`);
for (const suggestion of suggestions) console.log(suggestion);
console.table([
  { 지표: '따돌림 성공률', 측정값: pct(escapeRate), 목표: `${lo * 100}~${hi * 100}%` },
  { 지표: '판별 성공률 평균', 측정값: pct(summary.meanGameEscapeRate), 목표: '—' },
  { 지표: '봇 1명당 판별 잡힘', 측정값: capturesPerBotPerGame.toFixed(3), 목표: '1~3회' },
  { 지표: '끼임 합계(초)', 측정값: stuckSeconds.toFixed(1), 목표: '0초' },
  { 지표: '판별 평균 끼임(초)', 측정값: summary.stuckSecondsPerGame.toFixed(4), 목표: '0초' },
]);
