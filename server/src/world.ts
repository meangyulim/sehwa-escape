// 사물 상태(서버가 원본, GDD 4-1·CONTRACTS 3절 9). 방(또는 separate 모드의 조) 하나에 하나.
// 함수들은 시계(now, ms)를 인자로 받고 Node API 를 쓰지 않는다 — 단위 테스트가 그대로 돌린다.
import { NOISE_LOOP_S, OBJ, actionNoise, nextState, type LootKind, type NoiseKind } from '@sehwa/shared/interactables';
import type { ObjAction, ObjState } from '@sehwa/shared/types';
import type { ObjEntry } from './data';

export interface ObjWorld {
  /** 배치 때와 다른 상태만 들어 있다. 없으면 def.state */
  states: Map<string, ObjState>;
  changedAt: Map<string, number>;
  /** 쿨다운 끝 시각. 키: 사물 id, 또는 층 단위면 `floor|층|kind` */
  cooldown: Map<string, number>;
  /** 계속 나는 소리를 다음에 낼 시각 */
  loopAt: Map<string, number>;
}

export function createWorld(): ObjWorld {
  return { states: new Map(), changedAt: new Map(), cooldown: new Map(), loopAt: new Map() };
}

export function stateOf(w: ObjWorld, e: ObjEntry): ObjState {
  return w.states.get(e.def.id) ?? e.def.state;
}

/** 상태를 정한다(조작·저절로 돌아감·교무부장님). 바뀌었으면 true. */
export function setState(w: ObjWorld, e: ObjEntry, s: ObjState, now: number): boolean {
  const id = e.def.id;
  if (stateOf(w, e) === s) return false;
  if (s === e.def.state) {
    w.states.delete(id); w.changedAt.delete(id); w.loopAt.delete(id);
  } else {
    w.states.set(id, s); w.changedAt.set(id, now);
    if (OBJ[e.def.kind].loopNoise) w.loopAt.set(id, now + NOISE_LOOP_S * 1000);
  }
  return true;
}

function cooldownKey(e: ObjEntry): string {
  return OBJ[e.def.kind].cooldownScope === 'floor' ? `floor|${e.floor}|${e.def.kind}` : e.def.id;
}

export type InteractResult =
  | { ok: false; code: 'notAllowed' | 'cooldown' }
  | { ok: true; state: ObjState; changed: boolean; noise: NoiseKind | null; loot: LootKind | null };

/** 조작 판정과 반영. 거리·보유 판정은 호출자(validate)가 먼저 한다. */
export function interact(w: ObjWorld, e: ObjEntry, action: ObjAction, now: number, mods: { run: boolean; crouch: boolean }): InteractResult {
  const spec = OBJ[e.def.kind];
  if (spec.hide) return { ok: false, code: 'notAllowed' };
  const next = nextState(e.def.kind, stateOf(w, e), action);
  if (next === null) return { ok: false, code: 'notAllowed' };
  const key = cooldownKey(e);
  if ((w.cooldown.get(key) ?? 0) > now) return { ok: false, code: 'cooldown' };
  if (spec.cooldownS > 0) w.cooldown.set(key, now + spec.cooldownS * 1000);
  const changed = setState(w, e, next, now);
  return { ok: true, state: next, changed, noise: actionNoise(e.def.kind, mods), loot: spec.loot ?? null };
}

export interface WorldStep {
  changes: [string, ObjState][];
  noises: { e: ObjEntry; kind: NoiseKind }[];
}

/** 시간 경과: 저절로 돌아가는 사물(revertS), 계속 나는 소리(loopNoise). 배치 때와 다른 사물만 훑는다. */
export function stepWorld(w: ObjWorld, objects: ReadonlyMap<string, ObjEntry>, now: number): WorldStep {
  const out: WorldStep = { changes: [], noises: [] };
  for (const id of [...w.states.keys()]) {
    const e = objects.get(id);
    if (!e) continue;
    const spec = OBJ[e.def.kind];
    if (spec.revertS !== undefined && now - (w.changedAt.get(id) ?? now) >= spec.revertS * 1000) {
      setState(w, e, e.def.state, now);
      out.changes.push([id, e.def.state]);
      continue;
    }
    const at = w.loopAt.get(id);
    if (spec.loopNoise && spec.noise && at !== undefined && now >= at) {
      w.loopAt.set(id, at + NOISE_LOOP_S * 1000);
      out.noises.push({ e, kind: spec.noise });
    }
  }
  // 끝난 쿨다운은 지운다(메모리 고정)
  for (const [k, until] of w.cooldown) if (until <= now) w.cooldown.delete(k);
  return out;
}

/** 배치 때와 다른 상태 전부 (S2C objs) */
export function diffs(w: ObjWorld): [string, ObjState][] {
  return [...w.states];
}

/** 모두 처음 상태로. 돌려준 목록은 되돌린 사물 [id, 처음 상태] (S2C obj 로 알린다). */
export function resetWorld(w: ObjWorld, objects: ReadonlyMap<string, ObjEntry>): [string, ObjState][] {
  const out: [string, ObjState][] = [];
  for (const id of w.states.keys()) { const e = objects.get(id); if (e) out.push([id, e.def.state]); }
  w.states.clear(); w.changedAt.clear(); w.cooldown.clear(); w.loopAt.clear();
  return out;
}

