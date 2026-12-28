// 한 반이 함께 찾은 것(T5-143): 방마다 '그날 밤' 장면·숨은 선생님·현관의 대답. 앞 화면이 이것을 보여 주고, 반 이름을 적어 두면 다음 시간에 이어진다.
// 남기는 것은 방 번호·방 이름·찾은 것뿐이다. 학생 별명은 넣지 않는다.
import type { News, TeamRoom } from '@sehwa/shared/protocol';
import { HIDDEN, SCENES, sceneFrom } from '@sehwa/shared/story';
import { DIFFICULTIES, RULES, type Difficulty } from '@sehwa/shared/constants';

export interface Rec { team: number; name: string; s: string[]; t: string[]; moon?: true }
export interface Saved { name: string; at: number; rooms: Rec[] }
/** 반 기록을 두는 곳(미니PC 의 파일, shelf.ts). 없으면 그 수업 동안만 기억한다 */
/** 지금 열려 있는 수업(T5-146): 서버가 다시 켜져도 교사가 닫을 때까지 열려 있게 */
export interface Opened { name: string; held?: true; level: Difficulty }
export interface Shelf { opened?(): Opened | null; setOpened?(v: Opened | null): void; names(): string[]; load(name: string): Saved | null; save(v: Saved): void; drop(name: string): void }

const same = (a: string, b: string) => a.normalize('NFC').toLowerCase() === b.normalize('NFC').toLowerCase();
const SCENE_IDS = new Set(SCENES.map(([id]) => id));

/** 파일에서 읽은 것을 그대로 믿지 않는다: 모양이 맞는 방만, 아는 id 만 */
export function readSaved(raw: unknown): Saved | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const v = raw as { name?: unknown; at?: unknown; rooms?: unknown };
  if (typeof v.name !== 'string' || !Array.isArray(v.rooms)) return null;
  const rooms: Rec[] = [], ids = (a: unknown, ok: (x: string) => boolean) => (Array.isArray(a) ? [...new Set(a.filter((x): x is string => typeof x === 'string' && ok(x)))] : []);
  for (const q of v.rooms as Partial<Rec>[]) {
    if (typeof q !== 'object' || q === null || !Number.isInteger(q.team) || q.team! < 1 || q.team! > RULES.ROOM_NO_MAX || typeof q.name !== 'string' || rooms.some((r) => r.team === q.team)) continue;
    rooms.push({ team: q.team!, name: q.name, s: ids(q.s, (x) => SCENE_IDS.has(x)), t: ids(q.t, (x) => Object.hasOwn(HIDDEN, x)), ...(q.moon === true ? { moon: true as const } : {}) });
  }
  return { name: v.name, at: typeof v.at === 'number' ? v.at : 0, rooms };
}

export function readOpened(raw: unknown): Opened | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const v = raw as Partial<Opened>;
  if (typeof v.name !== 'string' || !DIFFICULTIES.includes(v.level as Difficulty)) return null;
  return { name: v.name, level: v.level!, ...(v.held === true ? { held: true as const } : {}) };
}

export class Board {
  /** 반 이름. '' = 아직 안 적음(이 수업이 끝나면 잊는다) */
  name = '';
  readonly recs = new Map<number, Rec>();
  last: News | null = null;
  private dirty = false;
  private savedAt = -Infinity;
  constructor(private readonly shelf: Shelf | null, private readonly gap: number) {}

  names(): string[] { return this.shelf?.names() ?? []; }
  found(team: number): TeamRoom['found'] {
    const r = this.recs.get(team);
    return r ? { s: [...r.s], t: [...r.t], ...(r.moon ? { moon: true as const } : {}) } : undefined;
  }
  /** 이름을 지은 방의 기록(이름이 없는 방은 번호로만 찾는다) */
  byName(name: string): Rec | undefined { return name ? [...this.recs.values()].find((r) => r.name && same(r.name, name)) : undefined; }

  private rec(team: number, name: string): Rec {
    let r = this.recs.get(team);
    if (!r) this.recs.set(team, (r = { team, name, s: [], t: [] }));
    r.name = name; this.dirty = true;
    return r;
  }
  /** 그 방이 처음 찾은 것이면 소식 한 줄, 이미 찾은 것이면 null. from = 퍼즐 id 또는 'answer', 'teacher:id' */
  add(team: number, name: string, from: string, at: number): News | null {
    const who = from.startsWith('teacher:') ? from.slice(8) : '', id = who || sceneFrom(from);
    if (!id || (who && !Object.hasOwn(HIDDEN, who))) return null;
    const r = this.recs.get(team);
    if (r && (who ? r.t : r.s).includes(id)) return null;
    const q = this.rec(team, name);
    (who ? q.t : q.s).push(id);
    if (from === 'answer') q.moon = true;
    return (this.last = { kind: who ? 'teacher' : from === 'answer' ? 'moon' : 'scene', team, name, id, at });
  }
  rename(team: number, name: string): void { if (this.recs.has(team)) this.rec(team, name); }

  /** 반 이름을 적었다: 남아 있던 기록을 지금 것에 더한다. 같은 이름의 방(둘 다 이름이 없으면 같은 번호)은 한 방으로, 나머지는 빈 번호로.
   *  taken = 지금 열려 있는 방의 번호와 이름: 아직 아무것도 못 찾은 방도 제 이름의 지난 기록을 잇는다 */
  open(name: string, taken: ReadonlyMap<number, string>): void {
    this.name = name; this.dirty = this.recs.size > 0;
    const moved: Rec[] = [];
    for (const o of this.shelf?.load(name)?.rooms ?? []) {
      const twin = o.name ? this.byName(o.name) : [this.recs.get(o.team)].find((r) => r && !r.name);
      if (twin) {
        for (const x of o.s) if (!twin.s.includes(x)) twin.s.push(x);
        for (const x of o.t) if (!twin.t.includes(x)) twin.t.push(x);
        if (o.moon) twin.moon = true;
        continue;
      }
      const mine = o.name ? [...taken].find(([t, n]) => n && same(n, o.name) && !this.recs.has(t))?.[0] : taken.get(o.team) === '' && !this.recs.has(o.team) ? o.team : undefined;
      if (mine !== undefined) { this.recs.set(mine, { ...o, team: mine, s: [...o.s], t: [...o.t] }); this.dirty = true; continue; }
      if (this.recs.has(o.team) || taken.has(o.team)) moved.push(o); else this.recs.set(o.team, { ...o, s: [...o.s], t: [...o.t] });
    }
    for (const o of moved) {      // 자기 번호를 지킨 방들이 다 앉은 다음에
      let t = 1;
      while (t <= RULES.ROOM_NO_MAX && (this.recs.has(t) || taken.has(t))) t++;
      if (t <= RULES.ROOM_NO_MAX) this.recs.set(t, { ...o, team: t, s: [...o.s], t: [...o.t] });
    }
  }
  clear(): void { this.recs.clear(); this.last = null; this.dirty = false; if (this.name) this.shelf?.drop(this.name); }
  /** 바뀐 것이 있으면 파일에(now 를 안 주면 바로) */
  flush(now?: number): void {
    if (!this.dirty || !this.name || !this.shelf || (now !== undefined && now - this.savedAt < this.gap)) return;
    this.dirty = false; this.savedAt = now ?? this.savedAt;
    this.shelf.save({ name: this.name, at: now ?? this.last?.at ?? 0, rooms: [...this.recs.values()] });
  }
}
