// T5-85: the sound table (client/src/audio/manifest.ts) and the files in client/public/audio must name the same things, and a music file must
// really be as long as its loop plus the 0.1 s it carries on both ends — otherwise the seam clicks.
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SAMPLES, SAMPLE_NAMES, isMusic } from '../client/src/audio/manifest';
import { epilogueAfterMs } from '../client/src/ui/sheetTime';

const dir = resolve(import.meta.dirname, '../client/public/audio');
/** length of an mp3 from its frames (MPEG-1/2 layer III) without the Info frame, in seconds */
function mp3Seconds(file: string): number {
  const b = readFileSync(resolve(dir, `${file}.mp3`));
  const RATE = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] } as Record<number, number[]>;
  const KB = { 3: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], 2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160] } as Record<number, number[]>;
  let i = 0, n = 0, rate = 1, per = 1152;
  if (b.toString('latin1', 0, 3) === 'ID3') i = 10 + ((b[6]! << 21) | (b[7]! << 14) | (b[8]! << 7) | b[9]!);
  while (i + 4 < b.length) {
    if (b[i] !== 0xff || (b[i + 1]! & 0xe0) !== 0xe0) { i++; continue; }
    const v = (b[i + 1]! >> 3) & 3, k = b[i + 2]! >> 4, s = (b[i + 2]! >> 2) & 3;
    rate = RATE[v]![s]!; per = v === 3 ? 1152 : 576;
    const len = Math.floor((v === 3 ? 144 : 72) * KB[v === 3 ? 3 : 2]![k]! * 1000 / rate) + ((b[i + 2]! >> 1) & 1);
    const info = b.toString('latin1', i, i + 60);
    if (!info.includes('Info') && !info.includes('Xing')) n++;
    i += len;
  }
  return n * per / rate;
}

describe('sound files (T5-85)', () => {
  it('every row has its file and every file its row', () => {
    expect(readdirSync(dir).filter((f) => f.endsWith('.mp3')).map((f) => f.slice(0, -4)).sort()).toEqual([...SAMPLE_NAMES].sort());
  });
  it('a music file holds the whole loop and its two ends', () => {
    for (const n of SAMPLE_NAMES.filter(isMusic)) {
      const d = SAMPLES[n] as { sec: number; lead?: number }, want = d.sec + (d.lead ?? 0) * 2, got = mp3Seconds(n);
      expect(got, n).toBeGreaterThan(want - 0.002);
      expect(got, n).toBeLessThan(want + 0.12);     // encoder delay and padding
    }
  });
  it('the epilogue tune begins after the last ✓ of the sheet', () => {
    expect(epilogueAfterMs(1)).toBe(1400 + 330 + 900 + 4200);
    expect(epilogueAfterMs(30)).toBe(1400 + 30 * 330 + 900 + 4200);
  });
});
