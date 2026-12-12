// 품질 단계: high | low. URL ?q= > localStorage > 첫 5초 프레임 시간 자동 판정.
export type Tier = 'high' | 'low';

const KEY = 'sehwa.quality';
type Listener = (t: Tier) => void;
const listeners: Listener[] = [];

function initial(): { tier: Tier; locked: boolean } {
  const q = new URLSearchParams(location.search).get('q');
  if (q === 'high' || q === 'low') return { tier: q, locked: true };
  const saved = localStorage.getItem(KEY);
  if (saved === 'high' || saved === 'low') return { tier: saved, locked: true };
  return { tier: 'high', locked: false };
}

const init = initial();
let tier: Tier = init.tier;
let locked = init.locked;          // 수동/URL 지정이면 자동 판정하지 않음

export const quality = {
  get tier(): Tier { return tier; },
  set(t: Tier, persist = true): void {
    if (persist) { localStorage.setItem(KEY, t); locked = true; }
    if (t === tier) return;
    tier = t;
    for (const l of listeners) l(t);
  },
  onChange(l: Listener): void { listeners.push(l); },
  /** 매 프레임 호출. 첫 5초(앞 1초 워밍업 제외) 평균 프레임이 30fps보다 느리면 low로 내린다. */
  sample(dtMs: number, elapsedMs: number): void {
    if (locked) return;
    if (elapsedMs < 1000) return;
    acc += dtMs; n++;
    if (elapsedMs >= 5000) {
      locked = true;
      const avg = acc / Math.max(1, n);
      if (avg > 1000 / 30) quality.set('low', false);
    }
  },
};
let acc = 0, n = 0;
