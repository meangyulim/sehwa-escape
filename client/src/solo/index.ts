// ?mode=solo (T3-45): the latest game alone, no server or PIN. Loaded only on this path (main.ts dynamic import).
import { createNet } from '../net';
import { enterWith } from '../ui/entry';
import { browserClock, createSolo, parseSolo, SOLO_NAME } from './host';

export async function enterSolo(query: URLSearchParams) {
  const clock = browserClock();
  // &story=1 (main.ts ?mode=story, T5-112): the scenes one after another with a button instead of walking and solving
  const told = query.get('story') === '1' ? await import('./story') : null;
  const solo = createSolo({ ...parseSolo(query), ...told?.storyOptions(query), waitLoad: true }, clock);
  const net = createNet({
    socket: solo.socket,
    storage: null,   // the seat comes from the in-tab host, never from a saved class token
    now: () => performance.now(),
    later: (fn, ms) => setTimeout(fn, ms),
    cancel: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
  });
  if (query.get('debug') === '1') Object.assign(window, { __solo: solo });
  return enterWith(net, { t: 'hello', role: 'student', name: SOLO_NAME, token: solo.token }, query, told?.tellStory(solo, clock, query));
}
