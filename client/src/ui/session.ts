import { RULES } from '@sehwa/shared/constants';
import { buildLayout } from '@sehwa/shared/layout';
import type { C2S, PlayerInfo, S2C } from '@sehwa/shared/protocol';
import type { BuildingDef } from '@sehwa/shared/types';
import type { GameNet } from '../net';
import building from '../../../data/building.json';
import lines from '../../../data/lines.json';

export type Message<K extends S2C['t']> = Extract<S2C, { t: K }>;
export type Phase = Message<'phase'>['phase'];
export type Hello = Extract<C2S, { t: 'hello' }>;
export interface Net {
  connect(url: string): void | Promise<void>;
  send(msg: C2S): void;
  on<K extends S2C['t']>(type: K, handler: (msg: Message<K>) => void): () => void;
}
// A new room reuses the socket. Only the entry listener survives the previous round.
export interface RoundNet extends Net {
  signal: AbortSignal;
  live?: GameNet;
}
export function roundNet(net: Net, signal: AbortSignal): RoundNet {
  return {
    signal, live: 'watch' in net ? net as GameNet : undefined,
    connect: url => net.connect(url),
    send: msg => { if (!signal.aborted) net.send(msg); },
    on(type, handler) {
      const off = net.on(type, handler);
      signal.addEventListener('abort', off, { once: true });
      return off;
    },
  };
}
/** one player alone, the server runs in this tab (?mode=solo) */
export const solo = typeof location !== 'undefined' && new URLSearchParams(location.search).get('mode') === 'solo';
export const ui = lines.ui;
export const layout = buildLayout(building as BuildingDef);
export const floor = layout.floors.find(f => f.id === '3F')!;
export const colors = ['#9DB8FF', '#E0463C', '#F08A2C', '#F2C94C', '#3FAE5A', '#3A78D8', '#8A58C8'];
export const label = (template: string, n: number) => template.replace('{n}', String(n));
export const teamName = (n: number) => n ? label(ui.teamName, n) : ui.unset;
export const teamOf = (id: string, count: number) => {
  const n = Number(/^2-([1-6])$/.exec(id)?.[1]);
  return n <= count ? n : 0;
};
export const members = (players: PlayerInfo[], n: number) => players.filter(p => p.team === n);
export const capacity = (players: PlayerInfo[], count: number) => Math.max(4, Math.ceil(players.length / count));
export const full = (players: PlayerInfo[], n: number, count: number) =>
  members(players, n).length >= capacity(players, count);

export function clock(seconds: number) {
  const s = Math.max(0, Math.ceil(seconds));
  return [Math.floor(s / 60), s % 60].map(v => String(v).padStart(2, '0')).join(':');
}
export const duration = RULES.GAME_MIN * 60;
