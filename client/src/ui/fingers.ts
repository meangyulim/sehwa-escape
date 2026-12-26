// 화면에 닿은 손가락들(T5-111). 왼쪽 = 걷기(조이스틱), 오른쪽 = 둘러보기. 화면이 없는 순수 계산이라 시험이 쉽다.
// 전에는 구역마다 먼저 닿은 손가락 하나가 독차지했다. 그 손가락이 떠난 신호를 놓치면(아이폰에서 지도나 이름표를 톡 누를 때마다) 새로고침할 때까지 그쪽이 먹통이었고,
// 손바닥이 먼저 닿아 있기만 해도 엄지가 무시됐다(12/24 선생님: "왼쪽 오른쪽 동시 조작시 한쪽이 먹통", "지도나 작동키를 누르고 나면 또 먹통이돼").
// → 아무도 독차지하지 않는다. 둘러보기는 움직이는 손가락이면 누구든, 걷기는 밀고 있는 손가락이 잡고, 떠난 손가락은 터치 목록과 맞춰 버린다.
import { FEEL } from '../player/tuning';

export type Side = 'walk' | 'look';
interface Finger { side: Side; /** 닿은 자리 = 조이스틱의 가운데 */ cx: number; cy: number; x: number; y: number; /** 마지막으로 움직인 때(ms) */ at: number; /** 이만큼 밀기 전에는 시점을 안 돌린다(단추나 종이 위에서 시작한 손가락) */ slop: number; /** 미는 빠르기(px/ms, 고르게 편 값, T5-129) */ v: number }

export const FINGER = {
  /** 다른 손가락이 조이스틱을 넘겨받으려면 이만큼(px) 밀어야 한다 */
  TAKE: 12,
  /** 잡지 않은 손가락이 이만큼(ms) 가만히 있었으면 있던 자리부터 다시 잰다 */
  REST_MS: 400,
  /** 내가 아는 자리와 터치 목록의 자리가 이만큼(px) 안이면 같은 손가락이다 */
  NEAR: 120,
  /** 이만큼(px) 떨어진 손가락은 다른 손이다 */
  APART: 120,
  /** 미는 빠르기를 이만큼(ms)에 걸쳐 고르게 편다: 손가락 신호 하나가 튀어도 시점이 튀지 않게 */
  EVEN_MS: 30,
  /** 이보다 빠른 것(px/ms)은 신호가 뭉쳐 온 것이다 */
  FASTEST: 4,
} as const;

export class Fingers {
  private readonly all = new Map<number, Finger>();
  private holder: number | null = null;

  get size(): number { return this.all.size; }
  has(id: number): boolean { return this.all.has(id); }
  private walker(): Finger | null { return this.holder === null ? null : this.all.get(this.holder) ?? null; }
  private pushing(f: Finger): boolean { return Math.hypot(f.x - f.cx, f.y - f.cy) > FEEL.DEADZONE * FEEL.JOY_R; }

  /** 손가락이 닿았다. zone = 닿은 구역, width = 화면 너비. 가운데쯤에 닿으면 이미 닿아 있는 다른 손을 보고 정한다: 왼손이 걷고 있으면 그다음 손가락은 둘러보기, 오른손이 둘러보고 있으면 걷기 */
  down(id: number, zone: Side, x: number, y: number, now: number, width: number, slop = 0): Side {
    const w = this.walker(); let side = zone;
    if (side === 'walk' && w && this.pushing(w) && x > width * .35 && x - w.x > FINGER.APART) side = 'look';
    else if (side === 'look' && !w && x < width * .58 && [...this.all.values()].some(f => f.side === 'look' && f.x - x > FINGER.APART)) side = 'walk';
    this.all.set(id, { side, cx: x, cy: y, x, y, at: now, slop, v: 0 });
    if (side === 'walk' && (!w || !this.pushing(w))) this.holder = id;      // 아무도 밀고 있지 않으면 새로 댄 손가락이 잡는다(손바닥이 먼저 닿아 있어도)
    return side;
  }
  /** 움직였다. 둘러보는 손가락이면 돌아볼 만큼(px)과 미는 빠르기(px/ms) */
  move(id: number, x: number, y: number, now: number): { dx: number; dy: number; v: number } | null {
    const f = this.all.get(id);
    if (!f) return null;
    if (f.side === 'look') {
      const dt = Math.max(4, now - f.at);
      f.v += (Math.min(FINGER.FASTEST, Math.hypot(x - f.x, y - f.y) / dt) - f.v) * (1 - Math.exp(-dt / FINGER.EVEN_MS));      // 가만히 있던 손가락은 dt 가 길어 저절로 느린 것이 된다
      if (f.slop) { if (Math.hypot(x - f.cx, y - f.cy) < f.slop) return null; f.slop = 0; f.x = x; f.y = y; f.at = now; return null; }
      const d = { dx: x - f.x, dy: y - f.y, v: f.v }; f.x = x; f.y = y; f.at = now; return d;
    }
    if (id !== this.holder && now - f.at > FINGER.REST_MS) { f.cx = f.x; f.cy = f.y; }      // 가만히 있던 손가락은 있던 자리부터 다시 잰다: 조금씩 밀린 손바닥이 엄지에게서 넘겨받지 않게
    if (x !== f.x || y !== f.y) f.at = now;
    f.x = x; f.y = y;
    const w = this.walker();
    if (id !== this.holder && Math.hypot(x - f.cx, y - f.cy) >= FINGER.TAKE && (!w || !this.pushing(w))) this.holder = id;      // 밀고 있는 엄지에게서는 빼앗지 않는다: 앞으로 걷는 엄지는 몇 초씩 가만히 있다
    return null;
  }
  up(id: number): void {
    this.all.delete(id);
    if (this.holder !== id) return;
    this.holder = null;      // 남은 손가락이 저절로 이어받지 않는다: 그 자리에서 새로 밀어야 걷는다(엄지를 떼었는데 손바닥 때문에 계속 걷지 않게)
    for (const f of this.all.values()) if (f.side === 'walk') { f.cx = f.x; f.cy = f.y; }
  }
  clear(): void { this.all.clear(); this.holder = null; }
  /** 지금 화면에 정말 닿아 있는 자리들(터치 이벤트의 목록)과 가까운 것부터 하나씩 짝짓고, 짝이 없는 손가락은 버린다: 떠난 신호를 놓친 것이다. 같은 자리면 나중에 댄 손가락이 진짜다 */
  sync(points: readonly { x: number; y: number }[]): void {
    if (!points.length) return this.clear();
    const pairs: { d: number; id: number; i: number; n: number }[] = []; let n = 0;
    for (const [id, f] of this.all) { n++; points.forEach((p, i) => { const d = Math.hypot(p.x - f.x, p.y - f.y); if (d <= FINGER.NEAR) pairs.push({ d: d < 2 ? 0 : d, id, i, n }); }); }
    const kept = new Set<number>(), used = new Set<number>();
    for (const q of pairs.sort((a, b) => a.d - b.d || b.n - a.n)) if (!kept.has(q.id) && !used.has(q.i)) { kept.add(q.id); used.add(q.i); }
    for (const id of [...this.all.keys()]) if (!kept.has(id)) this.up(id);
  }
  /** 조이스틱: 가운데와 민 만큼(px). 잡은 손가락이 없으면 null */
  get stick(): { cx: number; cy: number; dx: number; dy: number } | null { const w = this.walker(); return w && { cx: w.cx, cy: w.cy, dx: w.x - w.cx, dy: w.y - w.cy }; }
}
