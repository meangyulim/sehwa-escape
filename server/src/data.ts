// 서버가 시작할 때 한 번 읽는 데이터: 건물 레이아웃(buildLayout + 가구 발자국), 대사(data/lines.json), 사물 색인.
import { buildLayout } from '@sehwa/shared/layout';
import type { BuildingDef, FloorId, FloorLayout, InteractableDef, Layout, PuzzleDef, QuizItem } from '@sehwa/shared/types';
import building from '../../data/building.json' with { type: 'json' };
import linesJson from '../../data/lines.json' with { type: 'json' };
import puzzlesJson from '../../data/puzzles.json' with { type: 'json' };
import footprintsJson from '../../data/footprints.json' with { type: 'json' };
import quizJson from '../../data/quiz.json' with { type: 'json' };
import { loadFootprints } from '@sehwa/shared/furniture';

export const BUILDING = building as unknown as BuildingDef;
/** 건물 + 가구 발자국(T3-52, data/footprints.json — 월드에서 뽑는다: npx tsx tools/footprints.ts) */
export const LAYOUT: Layout = { ...buildLayout(BUILDING), furniture: loadFootprints(footprintsJson) };

export interface ObjEntry { def: InteractableDef; floor: FloorId }

/** 사물 id → 정의·층. 서버 판정은 이 색인만 본다(클라가 보낸 id 는 여기 없으면 거부). */
export function indexObjects(layout: Layout): Map<string, ObjEntry> {
  const m = new Map<string, ObjEntry>();
  for (const f of layout.floors) for (const def of f.objects) m.set(def.id, { def, floor: f.id });
  return m;
}
export const OBJECTS = indexObjects(LAYOUT);

export const FLOORS = new Map<FloorId, FloorLayout>(LAYOUT.floors.map((f) => [f.id, f]));

type Lines = { prologue?: string[] } & Record<string, unknown>;
export const LINES = linesJson as unknown as Lines;

/** puzzles.json specials(방송실·현관·대기석). 방송실: roomId 방 안에서 requiresItem 을 가진 사람만 C broadcast */
export interface SpecialDef { id: string; kind: string; roomId: string; requiresItem?: string }
export const SPECIALS: SpecialDef[] = ((puzzlesJson as unknown as { specials?: SpecialDef[] }).specials ?? []);
/** puzzles.json puzzles. T3-20은 시작 교실 사물함(roomId '@start')의 조별 clue 만 쓴다(variant.ts startClue). 판정은 T4-1 */
export const PUZZLES: PuzzleDef[] = ((puzzlesJson as unknown as { puzzles?: PuzzleDef[] }).puzzles ?? []);
/** quiz.json items: 퀴즈 퍼즐 문제은행(T4-1). 서버만 싣는다 — 클라는 S puzzle.quiz 로 문제·보기만 받는다(정답 없음) */
export const QUIZ: QuizItem[] = ((quizJson as unknown as { items?: QuizItem[] }).items ?? []);
/** puzzles.json startRooms: n조 시작 교실 방 id(roomId '@start' 퍼즐의 방, CONTRACTS 4절) */
export const START_ROOMS: string[] = ((puzzlesJson as unknown as { startRooms?: string[] }).startRooms ?? []);
