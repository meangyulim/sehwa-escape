// 심장 소리와 조임의 깊이 (GDD 4-3 ③, T3-70). 클라이언트만: 서버 신호 없이 snap 의 교무부장님 자리·대상으로 정한다. 본인 기기에서만 난다.
//   chase = 내가 추격 대상(14m 안), hide = 내가 숨어 있고 교무부장님이 6m 안(쫓기지 않아도). 조임은 chase 에서만 깊어진다.
// 박동에 맞춰 화면이 뛰거나 깜빡이지 않는다 — 소리만 박동이고 조임 깊이는 거리에 따라 천천히 변한다.
import { CHASER_STATE } from '@sehwa/shared/protocol';

export const HEART = {
  CHASE_R: 14,      // ★ 추격 대상일 때 먼 쪽 끝(m)
  HIDE_R: 6,        // ★ 숨어 있을 때 먼 쪽 끝(m) — GDD HEART_R
  NEAR_R: 3,        // 이 안은 가장 빠르고 크다
  BPM_FAR: 60, BPM_NEAR: 120,
  VOL_FAR: 0.3, VOL_NEAR: 1.0,
  FADE_S: 1,        // 조건이 끝나면 이 시간에 걸쳐 잦아든다
} as const;

export type HeartMode = 'chase' | 'hide';
export interface HeartParams { bpm: number; vol: number; depth: number }

/** 거리(m)에서 박동 값. 먼 쪽 끝 = 0, NEAR_R 이하 = 1 로 고르게. 범위 밖이면 null */
export function heartAt(mode: HeartMode, d: number): HeartParams | null {
  const far = mode === 'chase' ? HEART.CHASE_R : HEART.HIDE_R;
  if (d > far) return null;
  const k = Math.max(0, Math.min(1, (far - d) / (far - HEART.NEAR_R)));
  return {
    bpm: HEART.BPM_FAR + (HEART.BPM_NEAR - HEART.BPM_FAR) * k,
    vol: HEART.VOL_FAR + (HEART.VOL_NEAR - HEART.VOL_FAR) * k,
    depth: mode === 'chase' ? k : 0,
  };
}

/** 지금 어떤 심장인가. 교무부장님이 없거나 순찰·의심 중이고 내가 숨지도 않았으면 null */
export function heartMode(ci: { mode: number; target: number } | null, me: number, hidden: boolean): HeartMode | null {
  if (!ci || ci.mode === CHASER_STATE.DAY) return null;
  if (ci.mode === CHASER_STATE.CHASE && ci.target === me) return 'chase';
  return hidden ? 'hide' : null;
}

/** 박동 시계. update 를 매 프레임 부르면 박자마다 beat(음량 0..1) 를 부르고, 조임 깊이(0..1)를 돌려준다 */
export class Heart {
  private level = 0;           // 0..1, 조건이 끝나면 FADE_S 에 걸쳐 내려간다
  private last: HeartParams = { bpm: HEART.BPM_FAR, vol: HEART.VOL_FAR, depth: 0 };
  private lastMode: HeartMode | null = null;
  private wait = 0;
  constructor(private readonly beat: (vol: number) => void) {}

  update(dt: number, mode: HeartMode | null, dist: number): number {
    const p = mode ? heartAt(mode, dist) : null;
    if (p) { this.last = p; this.lastMode = mode; }
    this.level = p ? Math.min(1, this.level + dt / 0.25) : Math.max(0, this.level - dt / HEART.FADE_S);
    if (this.level <= 0) { this.wait = 0; return 0; }
    this.wait -= dt;
    if (this.wait <= 0) {
      this.wait += 60 / this.last.bpm;
      if (this.wait < 0) this.wait = 60 / this.last.bpm;
      this.beat(this.last.vol * this.level);
    }
    return this.lastMode === 'chase' ? this.last.depth * this.level : 0;
  }

  /** 잡힘·층 이동 등으로 곧바로 멈춘다 */
  stop(): void { this.level = 0; this.wait = 0; }
}
