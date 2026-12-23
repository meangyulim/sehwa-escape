// ?mode=solo (T3-45): the latest game alone, no server or PIN. Loaded only on this path (main.ts dynamic import).
import { createNet } from '../net';
import { enterWith } from '../ui/entry';
import { browserClock, createSolo, parseSolo, SOLO_NAME } from './host';

export function enterSolo(query: URLSearchParams) {
  const solo = createSolo({ ...parseSolo(query), waitLoad: true }, browserClock());
  const net = createNet({
    socket: solo.socket,
    storage: null,   // the seat comes from the in-tab host, never from a saved class token
    now: () => performance.now(),
    later: (fn, ms) => setTimeout(fn, ms),
    cancel: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
  });
  if (query.get('debug') === '1') Object.assign(window, { __solo: solo });
  return enterWith(net, { t: 'hello', role: 'student', name: SOLO_NAME, token: solo.token }, query);
}
