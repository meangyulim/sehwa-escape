// 방 id → 꾸밈 상태 표(T3-46). 교실·화장실·현관·엘리베이터·반층 방을 뺀 모든 방 id 가 여기 있어야 한다(roomDecor.test.ts).
//  done    = id 전용 꾸밈이 있다(special.ts 의 DONE_ROOM_IDS 와 같아야 한다)
//  type    = type 별 특별실 꾸밈이 이미 있다(실험실·도서관 등)
//  pending = 아직 type 공통 꾸밈(다음 묶음 T3-46b~d 에서 id 전용으로)
export type DecorState = 'done' | 'type' | 'pending';
export const ROOM_DECOR: Record<string, DecorState> = {
  'b1-store': 'done', 'b1-pine': 'done', 'b1-ulti': 'done', 'b1-edutech': 'type', 'b1-art2': 'done', 'b1-pe-office': 'done', 'b1-av': 'type',
  'b1-earth': 'done', 'b1-physics': 'done', 'b1-sports': 'done', 'b1-pe-store': 'done', 'b1-recycle': 'done', 'b1-power': 'done', 'b1-archive': 'done', 'b1-tools': 'done',
  '1f-meeting': 'done', '1f-admin': 'done', '1f-library': 'done', '1f-counsel': 'done', '1f-health': 'done', '1f-broadcast': 'done', '1f-art': 'done', '1f-bio': 'done',
  '1f-sci-prep': 'done', '1f-chem': 'done', '1f-print': 'done', '1f-office': 'done', '1f-data': 'done',
  '2f-chair': 'done', '2f-principal': 'type', '2f-g2-office': 'done', '2f-computer': 'type', '2f-info': 'done', '2f-main-office': 'type', '2f-vice': 'type',
  '2f-lounge-m': 'done', '2f-lounge-f': 'done', '2f-g1-office': 'done', '2f-meeting': 'done', '2f-exam': 'done', '2f-teach-data': 'pending',
  '3f-blank1': 'pending', '3f-blank2': 'pending', '3f-rights': 'pending',
  '4f-music': 'type', '4f-g3-office': 'pending', '4f-council': 'pending',
  '5f-study': 'type', '5f-career': 'pending', '6f-study': 'type', '6f-cafe': 'type',
};
