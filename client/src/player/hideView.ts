// 숨기(T3-54): 가구 안으로 미끄러져 들어가는 카메라(0.4s), 안에서 보는 시야(가구 판 가리개 + 비네트), 고개 돌리기 제한, '어디에 숨었나' 꼬리표.
// 판정은 서버 몫이고 여기는 연출만 한다. DOM 은 attach() 를 불러야 생긴다(시험·서버에서는 없어도 된다).
import type { InteractableDef, RoomLayout } from '@sehwa/shared/types';
import lines from '../../../data/lines.json';
import { doorAngle, setDoorHidden, setStallDoor, stepStallDoors } from '../art/stallDoor';

export type HideKind = 'podium' | 'cabinet' | 'stall' | 'bench' | 'shelf' | 'curtain';
/** spot = 따로 움직이는 칸 문이 있으면 그 은신처 id(T3-62), range = 틈 방향 좌우 시선 한계(없으면 HIDE.YAW_RANGE) */
export interface HideProfile { kind: HideKind; x: number; z: number; eye: number; yaw: number; spot?: string; range?: number }
export interface CamPose { x: number; y: number; z: number; yaw: number; pitch: number }

export const HIDE = {
  ENTER_S: 0.4,          // ★ 들어가기·나오기 시간
  YAW_RANGE: Math.PI / 3, // ★ 틈 방향 ±60°
  PITCH_RANGE: 0.35,
  DIP: 0.22,             // 들어가는 동안 몸을 숙이는 시선 처짐(rad)
  WALL_IN: 0.1,          // 방 rect 에서 안쪽 벽면까지(벽 두께 절반)
  STALL_RANGE: 0.436,    // ★ 화장실 칸: 문틈 쪽으로 좁게 ±25°
  STALL_EXIT_HOLD: 0.18, // 나올 때 문이 먼저 활짝 열릴 때까지 카메라가 기다리는 시간(s)
} as const;

/** 시선 방향 (dx,dz) 를 카메라 yaw 로 (앞 = (-sin, -cos)) */
const yawTo = (dx: number, dz: number): number => Math.atan2(-dx, -dz);
const wrap = (a: number): number => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const ease = (t: number): number => t * t * (3 - 2 * t);

/** 은신처 점이 어떤 가구인지(shared/layout.ts hideSpotsFor 와 world/rooms.ts 배치를 따른다)와 그 안에서의 눈 자리·시선 */
export function hideProfile(def: InteractableDef, room: RoomLayout | undefined): HideProfile {
  const p = def.pos;
  const n = Number(def.id.slice(def.id.lastIndexOf('-h') + 2)) || 1;
  if (!room) return { kind: 'bench', x: p.x, z: p.z, eye: 0.6, yaw: 0 };
  const { x1 } = room.rect;
  const door = room.doors.find((d) => !d.isExit) ?? room.doors[0];
  const toDoor = door ? yawTo(door.pos.x - p.x, door.pos.z - p.z) : 0;
  switch (room.type) {
    case 'classroom':
      // 둘째 = 뒷벽(동쪽) 청소도구함(안쪽 깊이 0.47), 첫째 = 교탁(은신처 점에서 −z 0.95 에 교탁 중심)
      if (n >= 2) return { kind: 'cabinet', x: x1 - HIDE.WALL_IN - 0.24, z: p.z + 0.1, eye: 1.55, yaw: Math.PI / 2, spot: def.id };   // 양문(T3-71)
      return { kind: 'podium', x: p.x + 0.08, z: p.z - 0.7, eye: 0.72, yaw: -Math.PI / 2 };
    // 칸은 동쪽 벽 쪽, 문판이 서쪽(shared hideSpotsFor 의 칸 점 = 칸 가운데). 눈은 문 안쪽 0.8m·경첩 쪽으로 조금(닫히는 문짝이 쓸고 가는 반경 0.70m 밖),
    // 시선은 경첩 쪽 세로 문틈(칸 가운데 +0.355 지점)을 향한다(T3-62, prefabs STALL_DOOR)
    case 'wc': return { kind: 'stall', x: p.x + 0.25, z: p.z + 0.1, eye: 1.45, yaw: Math.PI / 2 + Math.atan2(0.255, 0.8), spot: def.id, range: HIDE.STALL_RANGE };
    case 'lab': return { kind: 'bench', x: p.x, z: p.z, eye: 0.55, yaw: toDoor };
    case 'library': return { kind: 'shelf', x: p.x, z: p.z, eye: 1.5, yaw: yawTo(0, door && door.pos.z < p.z ? -1 : 1) };
    case 'hall': return { kind: 'curtain', x: p.x, z: p.z, eye: 1.5, yaw: Math.PI };   // 무대 옆 커튼 통로(서쪽 벽과 무대 계단 사이), 트인 쪽 = 남쪽 홀
    default: return { kind: 'bench', x: p.x, z: p.z, eye: 0.6, yaw: toDoor };
  }
}

// ───────── 가리개: 화면 비율 사각형 [left, top, right, bottom] (0..1) ─────────
type R = [number, number, number, number];
function slits(x0: number, x1: number, y0: number, count: number, h: number, gap: number, yEnd = 1): { bars: R[] } {
  // 첫 틈 위(0..y0)·틈 사이·마지막 틈 아래를 가로로 가득 막고, 좌우 가장자리는 따로 막는다
  const bars: R[] = [[0, 0, 1, y0]];
  let y = y0;
  for (let i = 0; i < count; i++) { y += h; bars.push([0, y, 1, y + gap]); y += gap; }
  bars.pop(); bars.push([0, y - gap, 1, yEnd]);
  bars.push([0, y0, x0, y - gap], [x1, y0, 1, y - gap]);
  return { bars };
}

/** 안에서 본 양문(청소도구함): 왼쪽·오른쪽 문짝(경첩 = 바깥 가장자리), 가운데 맞닿는 곳이 '틈'이다. 문 환기 틈 가로 4줄은 문짝마다 */
const LEAF_SLITS: R[] = slits(0.16, 0.92, 0.33, 4, 0.034, 0.03).bars;
/** 문짝 뒤에 남는 도구함 몸통(문이 열려도 보이는 안쪽 벽 테두리) */
const CAB_FRAME: R[] = [[0, 0, 1, 0.07], [0, 0.07, 0.035, 0.95], [0.965, 0.07, 1, 0.95], [0, 0.95, 1, 1]];

const COVER: Record<HideKind, { cls: string; bars: R[] }> = {
  // 청소도구함: 어두운 철판 양문(문짝 그림은 paint 에서 따로), 여기 bars = 몸통 테두리
  cabinet: { cls: 'hv-steel', bars: CAB_FRAME },
  // 교탁 밑: 위·양옆·아래를 판이 가리고 앞만 트인다
  podium: { cls: 'hv-wood', bars: [[0, 0, 1, 0.3], [0, 0.3, 0.12, 1], [0.88, 0.3, 1, 1], [0.12, 0.84, 0.88, 1]] },
  // 화장실 칸: 문은 3D 로 닫히니 가리개는 문 아래 틈으로 새는 바닥 빛 한 줄뿐
  stall: { cls: 'hv-stall', bars: [[0.06, 0.962, 0.94, 1]] },
  // 실험대 밑: 대 상판 아래면이 위를 덮고 다리가 양옆
  bench: { cls: 'hv-lab', bars: [[0, 0, 1, 0.3], [0, 0.3, 0.07, 1], [0.93, 0.3, 1, 1]] },
  // 서가 사이: 책장 옆면이 양옆
  shelf: { cls: 'hv-books', bars: [[0, 0, 0.24, 1], [0.76, 0, 1, 1], [0.24, 0, 0.76, 0.07]] },
  // 강당 커튼: 천 자락이 양옆
  curtain: { cls: 'hv-cloth', bars: [[0, 0, 0.16, 1], [0.84, 0, 1, 1], [0.16, 0, 0.84, 0.07]] },   // T5-55: opening 46% -> 68% of the width (was 70% covered at phone width)
};

const CSS = `
.hv-root{position:fixed;inset:0;z-index:18;pointer-events:none;opacity:0;perspective:60vw;perspective-origin:50% 50%}
.hv-root>i{position:absolute;display:block}
.hv-root>b{position:absolute;top:0;bottom:0;width:50%;display:block;backface-visibility:hidden}
.hv-root>b.l{left:0;transform-origin:0 50%}
.hv-root>b.r{right:0;transform-origin:100% 50%}
.hv-root>b>i{position:absolute;display:block}
.hv-steel>b>i{background:linear-gradient(90deg,#14181c,#222a30 50%,#14181c);box-shadow:inset 0 0 14px #000}
.hv-root>.hv-vig{inset:0;box-shadow:none;background:radial-gradient(ellipse at 50% 50%,rgba(0,0,0,0) 38%,rgba(0,0,0,.72) 100%)}
.hv-steel>i{background:linear-gradient(90deg,#14181c,#222a30 50%,#14181c);box-shadow:inset 0 0 14px #000}
.hv-wood>i{background:linear-gradient(180deg,#2b1f16,#3b2a1c);box-shadow:inset 0 0 18px #000}
.hv-stall>i:not(.hv-vig){background:linear-gradient(0deg,rgba(222,234,244,.55),rgba(222,234,244,.16) 35%,rgba(222,234,244,0));-webkit-mask-image:linear-gradient(90deg,transparent,#000 18%,#000 82%,transparent);mask-image:linear-gradient(90deg,transparent,#000 18%,#000 82%,transparent)}
.hv-lab>i{background:linear-gradient(180deg,#1d2124,#2d3236);box-shadow:inset 0 0 16px #000}
.hv-books>i{background:repeating-linear-gradient(180deg,transparent 0 calc(20vh - 7px),#17110c calc(20vh - 7px) 20vh),repeating-linear-gradient(90deg,#2e231b 0 9px,#3a3026 9px 14px,#252f3a 14px 22px,#432427 22px 27px);box-shadow:inset 0 0 22px #000}
.hv-cloth>i{background:repeating-linear-gradient(90deg,rgba(0,0,0,.42) 0,rgba(0,0,0,0) 22px,rgba(255,255,255,.04) 34px,rgba(0,0,0,.42) 62px),#3c1016;box-shadow:inset 0 0 26px #000}
.hv-tag{position:fixed;z-index:26;left:max(16px,env(safe-area-inset-left));top:calc(max(32px,env(safe-area-inset-top)) + 44px);padding:0 12px;
  font:var(--hand-bold,700) 22px/34px var(--hand,sans-serif);white-space:nowrap;pointer-events:none;opacity:0;transition:opacity .2s;transform:rotate(-1.2deg)}
.hv-tag.on{opacity:1}
`;

const labelOf = (kind: HideKind): string => (lines.ui.act as Record<string, string>)[`hideIn.${kind}`] ?? '';

export class HideView {
  /** 0 = 밖, 1 = 안. 들어가는 동안 올라가고 나오는 동안 내려간다 */
  w = 0;
  private profile: HideProfile | null = null;
  private hidden = false;
  private from: CamPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  private inYaw = 0;
  private root: HTMLElement | null = null;
  private tag: HTMLElement | null = null;
  private shownKind: HideKind | null = null;
  /** 칸 문 진행: in = 들어가는 중(활짝), shut = 닫음, out = 나오는 중(활짝→조금 열림) */
  private door: 'in' | 'shut' | 'out' | null = null;
  private hold = 0;
  /** 양문 가리개(청소도구함): 3D 문 각도를 따라 돈다 */
  private leaves: HTMLElement[] = [];

  /** 화면에 가리개·꼬리표를 붙인다(한 번). 게임 화면 쪽에서 부른다 */
  attach(): void {
    if (this.root || typeof document === 'undefined') return;
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
    this.root = document.createElement('div'); this.root.className = 'hv-root';
    this.tag = document.createElement('div'); this.tag.className = 'paper hv-tag';
    document.body.append(this.root, this.tag);
  }

  detach(): void { this.root?.remove(); this.tag?.remove(); this.root = null; this.tag = null; this.shownKind = null; }

  begin(p: HideProfile, from: CamPose, yaw: number): void {
    this.profile = p; this.hidden = true; this.from = { ...from }; this.inYaw = p.yaw; void yaw;
    this.hold = 0;
    if (p.spot) { this.door = 'in'; setStallDoor(p.spot, 'wide'); }   // 드나들 길을 활짝 열고, 다 들어오면 닫는다
  }
  end(): void {
    if (this.hidden && this.profile?.spot) { this.door = 'out'; this.hold = HIDE.STALL_EXIT_HOLD; setStallDoor(this.profile.spot, 'wide'); }
    this.hidden = false;
  }
  /** T5-41: 서버가 은신 중인 나를 옮길 때(잡힘) 연출을 한 번에 푼다. 잡힌 동안은 step(dt>0)이 안 돌아 w 가 1 에 머물렀다 */
  reset(): void {
    const sp = this.profile?.spot;
    if (sp && (this.hidden || this.w > 0 || this.door)) setStallDoor(sp, 'ajar');
    this.hidden = false; this.w = 0; this.hold = 0; this.door = null;
    this.paint();
  }
  get kind(): HideKind | null { return this.hidden || this.w > 0 ? this.profile?.kind ?? null : null; }
  get base(): number { return this.profile?.yaw ?? 0; }

  /** 숨은 동안 시선을 틈 방향 ±60°·위아래 제한 안으로 */
  clampLook(yaw: number, pitch: number): { yaw: number; pitch: number } {
    const b = this.base, rg = this.profile?.range ?? HIDE.YAW_RANGE;
    const d = Math.max(-rg, Math.min(rg, wrap(yaw - b)));
    return { yaw: b + d, pitch: Math.max(-HIDE.PITCH_RANGE, Math.min(HIDE.PITCH_RANGE, pitch)) };
  }

  /** 진행도와 가리개 갱신 */
  step(dt: number, yaw: number): void {
    const dw = dt / HIDE.ENTER_S;
    if (this.hold > 0) this.hold -= dt;   // 나올 때 문이 열릴 때까지 안에서 기다린다
    else this.w = this.hidden ? Math.min(1, this.w + dw) : Math.max(0, this.w - dw);
    const sp = this.profile?.spot;
    if (sp) {
      if (this.door === 'in' && this.hidden && this.w >= 0.9) { this.door = 'shut'; setStallDoor(sp, 'closed'); }
      else if (this.door === 'out' && !this.hidden && this.hold <= 0 && this.w <= 0.55) { this.door = null; setStallDoor(sp, 'ajar'); }
    }
    stepStallDoors(dt);
    if (this.hidden) this.inYaw = yaw;
    this.paint();
  }

  /** 눈 위치·방향: 밖(들어갈 때 = 들어가기 직전 카메라, 나올 때 = 지금 보통 카메라)과 가구 안 사이를 섞는다 */
  pose(normal: CamPose, footY: number, jumpY: number): CamPose {
    const p = this.profile;
    if (!p || this.w <= 0) return normal;
    const e = ease(this.w);
    const o = this.hidden ? this.from : normal;
    const iy = footY + p.eye + jumpY;
    const yaw = o.yaw + wrap(this.inYaw - o.yaw) * e;
    const pitchIn = this.hidden ? normal.pitch : Math.max(-HIDE.PITCH_RANGE, Math.min(HIDE.PITCH_RANGE, normal.pitch));
    return {
      x: o.x + (p.x - o.x) * e, y: o.y + (iy - o.y) * e, z: o.z + (p.z - o.z) * e,
      yaw,
      pitch: o.pitch + (pitchIn - o.pitch) * e - HIDE.DIP * Math.sin(Math.PI * this.w),
    };
  }

  private paint(): void {
    const r = this.root, k = this.kind;
    if (!r || !this.tag) return;
    if (k !== this.shownKind) {
      this.shownKind = k;
      r.replaceChildren();
      this.leaves = [];
      if (k) {
        const c = COVER[k]; r.className = `hv-root ${c.cls}`;
        for (const [l, t, rr, b] of c.bars) {
          const el = document.createElement('i');
          el.style.cssText = `left:${l * 100}%;top:${t * 100}%;width:${(rr - l) * 100}%;height:${(b - t) * 100}%`;
          r.append(el);
        }
        if (k === 'cabinet') {
          // 문짝 둘: 화면 반씩, 환기 틈 그림은 문짝 안 좌표(가운데 맞닿는 쪽이 화면 가운데)
          for (const side of ['l', 'r'] as const) {
            const leaf = document.createElement('b'); leaf.className = side;
            for (const [l, t, rr, b] of LEAF_SLITS) {
              const [a0, a1] = side === 'l' ? [l, rr] : [1 - rr, 1 - l];
              const el = document.createElement('i');
              el.style.cssText = `left:${a0 * 100}%;top:${t * 100}%;width:${(a1 - a0) * 100}%;height:${(b - t) * 100}%`;
              leaf.append(el);
            }
            r.append(leaf); this.leaves.push(leaf);
          }
        }
        const v = document.createElement('i'); v.className = 'hv-vig'; r.append(v);
        this.tag.textContent = labelOf(k);
      }
    }
    if (this.leaves.length) {
      // 문짝은 바깥으로 열린다(안에서 보면 가운데 가장자리가 멀어지며 양옆으로): 3D 문 각도 그대로, 90°에 가까우면 옆면이라 지운다
      const a = this.hidden && this.profile?.spot ? (doorAngle(this.profile.spot) ?? 0) : 0;
      const deg = Math.min(89, a * 180 / Math.PI);
      this.leaves.forEach((el, i) => {
        el.style.transform = `rotateY(${i === 0 ? deg : -deg}deg)`;
        el.style.visibility = deg > 86 ? 'hidden' : '';
      });
    }
    if (this.profile?.kind === 'cabinet' && this.profile.spot) setDoorHidden(this.profile.spot, this.w > 0.3);
    // 가리개는 들어가는 길 후반에 나타나고, 나올 때는 먼저 사라진다
    r.style.opacity = String(Math.max(0, Math.min(1, (this.w - 0.35) / 0.65)));
    this.tag.classList.toggle('on', this.hidden && this.w > 0.9);
  }
}
