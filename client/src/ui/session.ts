import { RULES, seatNo } from '@sehwa/shared/constants';
import { buildLayout } from '@sehwa/shared/layout';
import type { C2S, ClassState, PlayerInfo, S2C, TeamRoom } from '@sehwa/shared/protocol';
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
export const colors = ['#9DB8FF', '#E0463C', '#F08A2C', '#F2C94C', '#3FAE5A', '#3A78D8', '#8A58C8', '#1D9C9C', '#E86A9A', '#8A5A3C', '#5F7086'];
/** 방 번호의 색(0 = 미정). 열한 번째 방부터는 색과 시작 교실을 다시 쓴다(T5-143) */
export const colorOf = (n: number): string => colors[n > 0 ? seatNo(n) : 0]!;
export const label = (template: string, n: number) => template.replace('{n}', String(n));
/** 방 번호의 시작 교실('3-4반') */
export const classOf = (n: number): string => label(ui.classOf, seatNo(n));
/** 자유롭게 하는 수업인가와 그 상태(T5-143, S welcome.free·klass). entry.ts 가 가장 먼저 받아 적는다 */
export const klass: { free: boolean; name: string; state: ClassState; names: string[] } = { free: false, name: '', state: 'open', names: [] };
/** 열려 있는 방(조)들(T5-105): S welcome·setup 이 올 때마다 바뀐다(entry.ts 가 가장 먼저 받는다). 이름은 어디서나 teamName 으로 */
export const rooms = new Map<number, TeamRoom>();
export function setRooms(list: readonly TeamRoom[] | undefined) { rooms.clear(); for (const r of list ?? []) rooms.set(r.team, r); }
/** 지은 이름, 없으면 'N조' */
export const teamName = (n: number) => n ? rooms.get(n)?.name || label(ui.teamName, n) : ui.unset;
/** 학생이 지은 글을 innerHTML 에 넣기 전에 */
export const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
/** 문장 속에서: '별똥별 조'·'3조' — 뒤에 오는 조사가 늘 '조'에 붙는다 */
export const teamCall = (n: number) => { const s = rooms.get(n)?.name; return s && !s.endsWith('조') ? `${s} 조` : teamName(n); };
export const teamOf = (id: string, count: number) => {
  const n = Number(/^3-(\d+)$/.exec(id)?.[1]);      // the classrooms the teams wake up in (5F 3-1 .. 3-10)
  return n >= 1 && n <= count ? n : 0;
};
export const members = (players: PlayerInfo[], n: number) => players.filter(p => p.team === n);
export const full = (players: PlayerInfo[], n: number) => members(players, n).length >= RULES.MAX_PER_TEAM;

export function clock(seconds: number) {
  const s = Math.max(0, Math.ceil(seconds));
  return [Math.floor(s / 60), s % 60].map(v => String(v).padStart(2, '0')).join(':');
}
export const duration = RULES.GAME_MIN * 60;
