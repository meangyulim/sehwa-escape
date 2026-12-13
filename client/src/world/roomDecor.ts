// 방 id → 꾸밈 상태 표(T3-46). 교실·화장실·현관·엘리베이터·반층 방을 뺀 모든 방 id 가 여기 있어야 한다(roomDecor.test.ts).
//  done    = id 전용 꾸밈이 있다(special.ts 의 DONE_ROOM_IDS 와 같아야 한다)
//  type    = type 별 특별실 꾸밈이 이미 있다(실험실·도서관 등)
//  pending = 아직 type 공통 꾸밈(다음 묶음 T3-46b~d 에서 id 전용으로)
export type DecorState = 'done' | 'type' | 'pending';
export const ROOM_DECOR: Record<string, DecorState> = {
  'b1-store': 'type', 'b1-pine': 'pending', 'b1-ulti': 'pending', 'b1-edutech': 'type', 'b1-art2': 'pending', 'b1-pe-office': 'pending', 'b1-av': 'type',
  'b1-earth': 'type', 'b1-physics': 'type', 'b1-sports': 'pending', 'b1-pe-store': 'pending', 'b1-recycle': 'pending', 'b1-power': 'pending', 'b1-archive': 'pending', 'b1-tools': 'pending',
  '1f-meeting': 'pending', '1f-admin': 'pending', '1f-library': 'type', '1f-counsel': 'pending', '1f-health': 'type', '1f-broadcast': 'type', '1f-art': 'type', '1f-bio': 'type',
  '1f-sci-prep': 'pending', '1f-chem': 'type', '1f-print': 'pending', '1f-office': 'pending', '1f-data': 'pending',
  '2f-chair': 'done', '2f-principal': 'type', '2f-g2-office': 'done', '2f-computer': 'type', '2f-info': 'done', '2f-main-office': 'type', '2f-vice': 'type',
  '2f-lounge-m': 'done', '2f-lounge-f': 'done', '2f-g1-office': 'done', '2f-meeting': 'done', '2f-exam': 'done', '2f-teach-data': 'pending',
  '3f-blank1': 'pending', '3f-blank2': 'pending', '3f-rights': 'pending',
  '4f-music': 'type', '4f-g3-office': 'pending', '4f-council': 'pending',
  '5f-study': 'type', '5f-career': 'pending', '6f-study': 'type', '6f-cafe': 'type',
};
