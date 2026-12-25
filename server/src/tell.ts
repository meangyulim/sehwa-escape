// 스토리 시간(T5-125, 12/25 선생님: "중간중간 스토리 뜰 때 스토리만 볼 수 있게 읽을 수 밖에 없게 해야", "스토리를 보여주는 타이밍이 있어야할듯").
// 문제를 푸는 순간 그 조 모두에게 같은 때 그림 한 장이 화면 가득 뜨고, 그동안 교무부장님은 그 조를 건드리지 않는다. 언제 무엇을 보여 줄지는 서버가 정한다(S story).
// 여기에는 차례와 시간만 있다. 방(room.ts)이 TellHost 로 물음에 답하고, 보내고, 교무부장님을 세운다. 시계는 바깥에서 넣는다.
import { CHASER, STORY } from '@sehwa/shared/constants';
import { LIST, readS } from '@sehwa/shared/story';
import story from '../../data/story.json' with { type: 'json' };

interface Moment { art?: string; title?: string; text?: string; gain?: string; say?: string }
const MOMENTS = story.moments as Record<string, Moment>;
const DIARY = story.diary as { id: string; time: string; place: string; text: string }[];
/** 그림이 있는 문제 → 읽는 시간(s). 그림이 없는 문제(회로판)는 없다: 말 한마디뿐이라 멈추지 않는다 */
export const TELL_S: ReadonlyMap<string, number> = new Map([
  ...Object.entries(MOMENTS).flatMap(([id, m]): [string, number][] => {
    if (!m.art) return [];
    const d = DIARY.find((q) => q.id === m.art), text = d ? d.time + d.place + d.text : `${m.title ?? ''}${m.text ?? ''}`;
    return [[id, readS(`${text}${m.say ?? ''}`.replace(/\s/g, '').length)]];
  }),
  [LIST, STORY.LIST_S],
]);

/** 강당: in = 교무부장님이 안에 계신다, coming = 오시는 중, no = 오실 일이 없다, empty = 강당에 우리 조가 없다 */
export type VisitNow = 'in' | 'coming' | 'no' | 'empty';
export interface TellHost {
  /** 지금 띄워도 되는가: 조원이 방금 잡혀 그 장면을 보는 중이거나 은신처가 열리는 중이면 잠깐 기다린다 */
  ready(team: number): boolean;
  visit(team: number): VisitNow;
  /** '명단에 한 명 더'를 보여 줄 때인가(남은 시간이 모자라면 말하지 않는다) */
  lists(team: number): boolean;
  /** 띄운다. walk = 교무부장님은 서지 않고 가던 길을 간다(강당에서 나가시는 중) */
  show(team: number, id: string, t: Readonly<Tell>): void;
  /** 셋째 열쇠 뒤의 이야기가 끝났다: 이제 달려오신다(T5-96) */
  rush(team: number): void;
}
interface Wait { id: string; since: number; visit: boolean; came: boolean; gone: number; idle: number }
export interface Tell {
  wait: Wait[]; id: string | null; at: number; until: number;
  /** 이때까지 교무부장님이 이 조를 건드리지 않는다 */
  calm: number; walk: boolean; rush: boolean;
}
/** 기다리는 데에도 끝이 있다(ms): 잡히는 컷 / 강당(기다렸다 와서 다녀가기까지) */
const HOLD_MS = 8000, VISIT_MS = (CHASER.VISIT_WAIT_S + CHASER.VISIT_S + 25) * 1000;
/** 강당 문을 나선 지, 또는 오실 일이 없어진 지 이만큼(s) */
const GONE_S = 1.2, IDLE_S = 2;

export class Tells {
  private readonly teams = new Map<number, Tell>();
  clear(): void { this.teams.clear(); }
  drop(team: number): void { this.teams.delete(team); }
  /** 문제를 풀었다. visit = 교무부장님이 강당을 보러 오신다(다녀가신 뒤에 띄운다) */
  add(team: number, id: string, now: number, visit = false): void {
    if (!TELL_S.has(id)) return;
    this.of(team).wait.push({ id, since: now, visit, came: false, gone: 0, idle: 0 });
  }
  /** 셋째 열쇠: 이야기가 끝난 뒤에 달려오시게 한다 */
  rushAfter(team: number): void { this.of(team).rush = true; }
  /** 지금 화면에 떠 있는 것(다시 붙은 학생에게) */
  now(team: number, now: number): Tell | null { const t = this.teams.get(team); return t?.id && now < t.until ? t : null; }
  /** 교무부장님이 서 계셔야 하는가 */
  still(team: number, now: number): boolean { const t = this.teams.get(team); return !!t && !t.walk && now < t.calm; }
  /** 일시정지가 ms 만큼 이어졌다. 떠 있던 조 번호들 */
  shift(ms: number, since: number): number[] {
    const up: number[] = [];
    for (const [team, t] of this.teams) {
      for (const w of t.wait) w.since += ms;
      if (t.id && since < t.until) { t.at += ms; t.until += ms; up.push(team); }
      if (since < t.calm) t.calm += ms;
    }
    return up;
  }
  step(now: number, dt: number, h: TellHost): void {
    for (const [team, t] of this.teams) {
      for (const w of t.wait) if (w.visit) this.look(w, h.visit(team), dt);
      if (t.id && now < t.until) continue;
      t.id = null;
      while (t.wait[0]?.id === LIST && !h.lists(team)) t.wait.shift();
      const i = this.pick(team, t, now, h);
      if (i >= 0) {
        const [w] = t.wait.splice(i, 1), next = now < t.calm;      // 앞 장에 바로 이어지면 뜸을 들이지 않는다
        t.id = w!.id; t.at = now + (next ? 0 : STORY.LEAD_S * 1000); t.until = t.at + TELL_S.get(w!.id)! * 1000;
        t.walk = w!.came || (t.walk && next);
        h.show(team, w!.id, t);
        t.calm = t.until + STORY.CALM_S * 1000;
      } else if (!t.wait.length) {
        if (t.rush) { t.rush = false; h.rush(team); }
        if (now >= t.calm) this.teams.delete(team);
      }
    }
  }
  private of(team: number): Tell {
    let t = this.teams.get(team);
    if (!t) this.teams.set(team, (t = { wait: [], id: null, at: 0, until: 0, calm: 0, walk: false, rush: false }));
    return t;
  }
  private look(w: Wait, v: VisitNow, dt: number): void {
    if (v === 'in') { w.came = true; w.gone = 0; w.idle = 0; return; }
    if (w.came) w.gone += dt;
    w.idle = v === 'coming' ? 0 : w.idle + dt * (v === 'empty' ? 10 : 1);
  }
  /** 지금 띄울 것의 번호, 없으면 -1. 강당에 와 계신 동안에는 아무것도 띄우지 않는다(그 장면이 이야기다) */
  private pick(team: number, t: Tell, now: number, h: TellHost): number {
    if (t.wait.some((w) => w.came && w.gone < GONE_S && now - w.since < VISIT_MS)) return -1;
    const i = t.wait.findIndex((w) => !w.visit || w.came || w.idle > IDLE_S || now - w.since >= VISIT_MS);
    if (i < 0 || (t.wait[i]!.id === LIST && i > 0)) return i > 0 ? -1 : i;      // 명단은 앞의 그림을 다 본 뒤에
    return h.ready(team) || now - t.wait[i]!.since >= HOLD_MS ? i : -1;
  }
}
