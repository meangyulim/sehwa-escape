// 사물 상호작용 효과표 (GDD 4-1, P-13, 점프 착지 Q-1, 엘리베이터 호출 Q-2).
// 서버 판정과 클라 연출이 같은 표를 읽는다. 사물 배치는 shared/layout.ts(buildLayout → FloorLayout.objects).
// ★ 표시는 GDD 값, '임시'는 GDD에 없어 정한 값(1단계 시험 후 조정).
import { CHASER, WORLD } from './constants';
import type { FloorLayout, InteractableDef, InteractableKind, ObjAction, ObjState, Segment } from './types';

/** 소리 종류. S2C noise 의 kind. */
export type NoiseKind = 'run' | 'puzzleFail' | 'land' | 'door' | 'doorSlam' | 'blind' | 'faucet' | 'smartBoard'
  | 'chair' | 'chalk' | 'elevator';

/** 소리 종류별 교무부장님 청각 반경(m). */
export const NOISE_RADIUS: Record<NoiseKind, number> = {
  run: CHASER.HEAR_RUN,          // 달리기 발소리 ★
  puzzleFail: CHASER.HEAR_FAIL,  // 퍼즐 실패음 ★
  land: 6,                       // 점프 착지 ★ (Q-1)
  door: 4,                       // 보통 걸음으로 문 여닫기 (임시)
  doorSlam: 10,                  // 달리다 문 '드르륵 쾅' ★
  blind: 3,                      // 블라인드 (임시)
  faucet: 8,                     // 물소리 ★ (틀어 둔 동안 계속)
  smartBoard: 8,                 // 전자칠판 대기음 (임시, 켜 둔 동안 계속)
  chair: 10,                     // 의자 넘어지는 '쿵' ★
  chalk: 8,                      // 던진 분필 '톡' ★
  elevator: 20,                  // 엘리베이터 '딩' ★
};
/** 계속 나는 소리(물소리·대기음)를 서버가 noise 로 다시 보내는 간격 */
export const NOISE_LOOP_S = 2;

export type LootKind = 'chalk' | 'stamina';

export interface KindSpec {
  initial: ObjState;
  /** 동작 → [그 동작이 가능한 현재 상태, 바뀐 상태] */
  actions: Partial<Record<ObjAction, readonly [ObjState, ObjState]>>;
  noise: NoiseKind | null;           // 동작할 때 나는 소리 (null = 조용)
  loudNoise?: NoiseKind;             // 달리면서(pose.run=1) 조작하면 이 소리
  quietCrouch?: boolean;             // 웅크려서(pose.crouch=1) 조작하면 소리 없음
  loopNoise?: boolean;               // initial 과 다른 동안 noise 가 계속 난다(NOISE_LOOP_S 간격)
  span?: number;                     // 시야를 막는 판의 폭(dir 에 수직, pos 중심). blocksSightWhen 상태에서 sightWalls 에 들어간다
  blocksSightWhen?: readonly ObjState[];
  hide?: boolean;                    // 은신처. 조작은 interact 가 아니라 기존 C2S hide 메시지
  loot?: LootKind;                   // 동작하면 얻는 것 (분필은 1개만 소지)
  cooldownS: number;                 // 재조작 대기
  cooldownScope: 'object' | 'floor'; // floor = 같은 층의 같은 kind 전체가 쿨다운 공유
  revertS?: number;                  // 바뀐 뒤 이 시간이 지나면 initial 로 저절로 돌아감
  trace?: boolean;                   // initial 과 다른 상태 = 흔적. 교무부장님이 그 방을 먼저 살핀다 ★
  chaserReverts?: boolean;           // 교무부장님이 initial 로 되돌린다(CHASER.REVERT_S)
  lightWhen?: ObjState;              // 이 상태면 방이 밝고 복도 창으로 빛이 보인다
}

export const OBJ: Record<InteractableKind, KindSpec> = {
  // 교실 미닫이문. 잠긴 방(type locked)의 문은 state 'locked'(동작 없음, 시야 막음)
  door: {
    initial: 'closed', actions: { open: ['closed', 'open'], close: ['open', 'closed'] },
    noise: 'door', loudNoise: 'doorSlam', quietCrouch: true,
    span: WORLD.DOOR_W, blocksSightWhen: ['closed', 'locked'],
    cooldownS: 0.5, cooldownScope: 'object', trace: true, chaserReverts: true,
  },
  lightSwitch: {
    initial: 'off', actions: { on: ['off', 'on'], off: ['on', 'off'] },
    noise: null, cooldownS: 0.5, cooldownScope: 'object', trace: true, chaserReverts: true, lightWhen: 'on',
  },
  hideSpot: { initial: 'idle', actions: {}, noise: null, hide: true, cooldownS: 0, cooldownScope: 'object' },
  // 내리면 창으로 방 안을 들여다보지 못한다(교무부장님 '창 엿보기' 차단, T1-3). 2D 벽은 이미 불투명이라 sightWalls 에는 넣지 않는다
  blind: {
    initial: 'up', actions: { lower: ['up', 'down'], raise: ['down', 'up'] },
    noise: 'blind', quietCrouch: true, blocksSightWhen: ['down'], cooldownS: 1, cooldownScope: 'object',
  },
  faucet: {
    initial: 'off', actions: { on: ['off', 'on'], off: ['on', 'off'] },
    noise: 'faucet', loopNoise: true, revertS: 20 /* ★ */, cooldownS: 1, cooldownScope: 'object', trace: true, chaserReverts: true,
  },
  smartBoard: {
    initial: 'off', actions: { on: ['off', 'on'], off: ['on', 'off'] },
    noise: 'smartBoard', loopNoise: true, cooldownS: 1, cooldownScope: 'object', trace: true, chaserReverts: true, lightWhen: 'on',
  },
  // 넘어뜨리기. 달리다 부딪혀도 넘어진다 — 클라가 충돌을 감지해 interact push 를 보낸다
  chair: {
    initial: 'upright', actions: { push: ['upright', 'fallen'] },
    noise: 'chair', revertS: 30 /* ★ */, cooldownS: 0, cooldownScope: 'object',
  },
  chalk: { initial: 'present', actions: { pickup: ['present', 'taken'] }, noise: null, loot: 'chalk', cooldownS: 0, cooldownScope: 'object' },
  snack: { initial: 'present', actions: { eat: ['present', 'taken'] }, noise: null, loot: 'stamina', cooldownS: 0, cooldownScope: 'object' },
  // 못 타는 엘리베이터. 누르면 '딩', 문은 안 열린다. 쿨다운은 층마다 30초 ★
  elevatorCall: { initial: 'idle', actions: { press: ['idle', 'idle'] }, noise: 'elevator', cooldownS: 30, cooldownScope: 'floor' },
};

/** kind 사물이 state 에서 action 을 받으면 바뀐 상태, 불가능하면 null. */
export function nextState(kind: InteractableKind, state: ObjState, action: ObjAction): ObjState | null {
  const t = OBJ[kind].actions[action];
  return t && t[0] === state ? t[1] : null;
}

/** 조작할 때 나는 소리. 웅크림이 달리기보다 우선. */
export function actionNoise(kind: InteractableKind, mods: { run: boolean; crouch: boolean }): NoiseKind | null {
  const s = OBJ[kind];
  if (!s.noise) return null;
  if (mods.crouch && s.quietCrouch) return null;
  if (mods.run && s.loudNoise) return s.loudNoise;
  return s.noise;
}

/** 이 사물이 지금 흔적인가 (열린 문·켜진 불·틀어진 물·켜진 전자칠판) */
export function isTrace(def: InteractableDef, state: ObjState): boolean {
  return !!OBJ[def.kind].trace && state !== def.state;
}

/** 시야를 막는 판(문짝): pos 중심, dir 에 수직, 폭 span */
export function panelSegment(def: InteractableDef): Segment | null {
  const span = def.span ?? OBJ[def.kind].span;
  if (!span || !OBJ[def.kind].span) return null;
  const h = span / 2, tx = -def.dir.z, tz = def.dir.x;
  return { a: { x: def.pos.x - tx * h, z: def.pos.z - tz * h }, b: { x: def.pos.x + tx * h, z: def.pos.z + tz * h } };
}

/** 서버 시야 판정용 벽: 층의 벽 + 지금 닫히거나 잠긴 문. segmentsBlock(sightWalls(...), a, b) 로 쓴다.
 *  stateOf 가 undefined 를 돌려주면 배치 때 상태(def.state)로 본다. */
export function sightWalls(floor: FloorLayout, stateOf: (id: string) => ObjState | undefined): Segment[] {
  const out = [...floor.walls];
  for (const o of floor.objects) {
    const block = OBJ[o.kind].blocksSightWhen;
    if (!block || !OBJ[o.kind].span) continue;
    if (!block.includes(stateOf(o.id) ?? o.state)) continue;
    const seg = panelSegment(o);
    if (seg) out.push(seg);
  }
  return out;
}
