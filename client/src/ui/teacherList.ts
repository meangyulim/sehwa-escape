// 숨은 선생님의 목록(T5-130): 자리·글·그림 이름과 찾은 것의 기억. 3D 와 화면이 없어 노트·크레딧·시험이 가볍게 쓴다. 선생님을 더할 때는 여기와 art/teacherDoll.ts(받침), models/teachers/{id}.glb(tools/figurine), lines.json ui.teachers, img/teachers/ 두 장.
import type { Rect } from '@sehwa/shared/types';
import type { DollId } from '../art/teacherDoll';
import lines from '../../../data/lines.json';

const T = lines.ui.teachers;
/** 숨은 자리: 방 왼쪽 위 모서리에서 x·z(m), 바닥에서 높이(m), 보는 쪽(rad, 0 = +z). 방 너비를 따라 움직이는 가구 위면 x 를 너비로 센다
 *  (T5-145: 중앙계단을 옮겨 화학실이 1.2m 넓어지자 실험대만 밀리고 인형은 허공에 남았다) */
export const SPOTS: Record<DollId, { room: string; x: number | ((width: number) => number); z: number; h: number; ry: number }> = {
  chem: { room: '1f-chem', x: (w) => (2 * w) / 3 + 0.045, z: 6.37, h: 0.925, ry: -2.2 },
  pe: { room: 'b1-pe-office', x: 1.44, z: 6.9, h: 0.76, ry: Math.PI - 0.2 },
  geo: { room: 'b1-edutech', x: 16.6, z: 3.8, h: 1.16, ry: -1.72 },
};
export const TEACHERS = Object.keys(SPOTS) as DollId[];
/** 건물 좌표의 숨은 자리 */
export const spotAt = (id: DollId, r: Rect): { x: number; z: number } => { const s = SPOTS[id]; return { x: r.x0 + (typeof s.x === 'number' ? s.x : s.x(r.x1 - r.x0)), z: r.z0 + s.z }; };
export const teacherImage = (id: string, wave = false): string => `${import.meta.env.BASE_URL}img/teachers/${id}${wave ? '-wave' : ''}.webp`;
/** say = 찾았을 때 뜨는, 실제로 자주 하시는 말(없는 분은 없다) */
export const teacherText = (id: DollId): { name: string; text: readonly string[]; say?: string } => T.list[id];
/** 찾은 선생님(화면이 없는 순수 상태). 판이 바뀌면 처음부터 */
export class Finds {
  private ids: DollId[] = [];
  constructor(private readonly store: Pick<Storage, 'getItem' | 'setItem'> | null, private readonly round: string) {
    try { const v = JSON.parse(store?.getItem(KEY) ?? 'null') as { round?: unknown; ids?: unknown } | null; if (v && v.round === round && Array.isArray(v.ids)) this.ids = TEACHERS.filter((t) => (v.ids as unknown[]).includes(t)); } catch { /* 저장을 막은 브라우저이거나 깨진 값 */ }
  }
  get list(): readonly DollId[] { return this.ids; }
  get all(): boolean { return this.ids.length === TEACHERS.length; }
  has(id: DollId): boolean { return this.ids.includes(id); }
  /** 처음 찾았으면 true */
  add(id: DollId): boolean { if (this.has(id)) return false; this.ids.push(id); try { this.store?.setItem(KEY, JSON.stringify({ round: this.round, ids: this.ids })); } catch { /* 이번 화면만 */ } return true; }
}
const KEY = 'sehwa.teachers';
