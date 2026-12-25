// 1단계(로컬) 사물 상태. 2단계에서 서버가 같은 일을 하고 이 클래스는 net 어댑터로 바뀐다(같은 인터페이스).
import { PLAYER } from '@sehwa/shared/constants';
import { actionNoise, nextState, NOISE_LOOP_S, OBJ, type NoiseKind } from '@sehwa/shared/interactables';
import type { FloorId, FloorLayout, InteractableDef, ObjAction, ObjState, Vec2 } from '@sehwa/shared/types';
import { FEEL } from './tuning';

export interface NoiseEvent { f: FloorId; x: number; z: number; kind: NoiseKind }
export type RequestResult = 'ok' | 'cooldown' | 'notAllowed' | 'far';

export interface ObjectSync {
  stateOf(id: string): ObjState;
  request(def: InteractableDef, action: ObjAction, from: Vec2, mods: { run: boolean; crouch: boolean }): RequestResult;
}

export class LocalObjects implements ObjectSync {
  private readonly state = new Map<string, ObjState>();
  private readonly defs = new Map<string, InteractableDef>();
  private readonly cool = new Map<string, number>();       // 쿨다운 키 → 끝나는 시각
  private readonly revert = new Map<string, number>();     // id → 되돌아갈 시각
  private now = 0;
  private loopAt = 0;
  version = 0;                                              // 충돌에 영향 주는 사물(문)이 바뀔 때마다 +1
  onChange: (id: string, state: ObjState, def: InteractableDef) => void = () => {};
  onNoise: (n: NoiseEvent) => void = () => {};

  constructor(floors: readonly FloorLayout[]) {
    for (const fl of floors) for (const o of fl.objects) { this.defs.set(o.id, o); this.state.set(o.id, o.state); }
    this.floorOf = new Map(floors.flatMap((fl) => fl.objects.map((o) => [o.id, fl.id] as const)));
  }
  private readonly floorOf: Map<string, FloorId>;

  stateOf(id: string): ObjState { return this.state.get(id) ?? 'idle'; }

  /** 배치 때와 다른 사물만(추격자 두뇌 입력 objs) */
  changed(): Map<string, ObjState> {
    const out = new Map<string, ObjState>();
    for (const [id, st] of this.state) if (st !== this.defs.get(id)!.state) out.set(id, st);
    return out;
  }

  /** 교무부장님이 사물을 바꿨다(문 열기·닫기, 불 끄기 …). 소리·쿨다운 없이 상태만 바꾼다 */
  setByChaser(id: string, s: ObjState): void {
    const def = this.defs.get(id);
    if (!def || this.state.get(id) === s) return;
    this.revert.delete(id);
    this.set(def, s);
  }

  private set(def: InteractableDef, s: ObjState): void {
    this.state.set(def.id, s);
    if (def.kind === 'door') this.version++;
    this.onChange(def.id, s, def);
  }

  request(def: InteractableDef, action: ObjAction, from: Vec2, mods: { run: boolean; crouch: boolean }): RequestResult {
    const cur = this.stateOf(def.id);
    const next = nextState(def.kind, cur, action);
    if (!next) return 'notAllowed';
    if (Math.hypot(def.pos.x - from.x, def.pos.z - from.z) > (def.reach ?? PLAYER.REACH) + FEEL.REACH_SLACK) return 'far';
    const spec = OBJ[def.kind];
    const f = this.floorOf.get(def.id)!;
    const key = spec.cooldownScope === 'floor' ? `${f}:${def.kind}` : def.id;
    if ((this.cool.get(key) ?? 0) > this.now) return 'cooldown';
    if (spec.cooldownS > 0) this.cool.set(key, this.now + spec.cooldownS);
    this.set(def, next);
    if (spec.revertS && next !== spec.initial) this.revert.set(def.id, this.now + spec.revertS);
    else this.revert.delete(def.id);
    const kind = actionNoise(def.kind, mods);
    if (kind) this.onNoise({ f, x: def.pos.x, z: def.pos.z, kind });
    return 'ok';
  }

  /** 저절로 돌아가는 사물(수도꼭지 20초·의자 30초)과 계속 나는 소리 */
  update(dt: number): void {
    this.now += dt;
    for (const [id, at] of this.revert) {
      if (at > this.now) continue;
      this.revert.delete(id);
      const def = this.defs.get(id)!;
      this.set(def, OBJ[def.kind].initial);
    }
    if (this.now >= this.loopAt) {   // 틀어 둔 물·켜 둔 전자칠판은 계속 소리를 낸다
      this.loopAt = this.now + NOISE_LOOP_S;
      for (const [id, st] of this.state) {
        const def = this.defs.get(id)!, spec = OBJ[def.kind];
        if (spec.loopNoise && spec.noise && st !== spec.initial) this.onNoise({ f: this.floorOf.get(id)!, x: def.pos.x, z: def.pos.z, kind: spec.noise });
      }
    }
  }
}
