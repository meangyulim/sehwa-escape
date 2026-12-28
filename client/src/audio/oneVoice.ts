// One computer, one voice (T5-145). The teacher's desk and the front screen are two windows of the same machine: if both played, every tune would be
// heard twice, a few milliseconds apart. Each window says once a second how much right it has to sound (0 = it makes no sound now), and the
// others keep quiet while somebody ranks higher. Following a student > the front screen > the desk.
export const RANK = { desk: 1, front: 2, watch: 3 } as const;
const STALE_MS = 3500;
interface Word { id: string; rank: number }

/** does another window go first? heard = the last word of each other window. Same rank: the smaller id, so that exactly one of them sounds */
export function yields(me: Word, heard: Iterable<Word & { at: number }>, now: number): boolean {
  for (const o of heard) if (now - o.at < STALE_MS && (o.rank > me.rank || (o.rank === me.rank && o.rank > 0 && o.id < me.id))) return true;
  return false;
}

/** rank() is asked again at every beat. quiet(true) = another window sounds now. Returns a push for a change that should not wait for the beat (it does
 *  nothing while the rank is the same). */
export function oneVoice(rank: () => number, quiet: (on: boolean) => void, signal: AbortSignal): () => void {
  if (typeof BroadcastChannel !== 'function') return () => undefined;
  const line = new BroadcastChannel('sehwa-voice'), id = Math.random().toString(36).slice(2), heard = new Map<string, Word & { at: number }>();
  let said = -1;
  const judge = (): void => { quiet(yields({ id, rank: rank() }, heard.values(), performance.now())); };
  const say = (r = rank()): void => { if (r || said !== r) line.postMessage({ id, rank: r } satisfies Word); said = r; };
  const beat = (): void => { say(); judge(); };
  line.onmessage = (e: MessageEvent<Word>) => { const known = heard.has(e.data.id); heard.set(e.data.id, { ...e.data, at: performance.now() }); if (!known) say(); judge(); };
  const timer = setInterval(beat, 1000), bye = (): void => { say(0); };
  addEventListener('pagehide', bye, { signal }); document.addEventListener('visibilitychange', beat, { signal });
  signal.addEventListener('abort', () => { clearInterval(timer); bye(); line.close(); quiet(false); }, { once: true });
  beat();
  return () => { if (rank() !== said) beat(); };
}
