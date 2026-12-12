// 서버가 시작할 때 한 번 읽는 데이터: 건물 레이아웃(buildLayout), 대사(data/lines.json), 사물 색인.
import { buildLayout } from '@sehwa/shared/layout';
import type { BuildingDef, FloorId, FloorLayout, InteractableDef, Layout } from '@sehwa/shared/types';
import building from '../../data/building.json' with { type: 'json' };
import linesJson from '../../data/lines.json' with { type: 'json' };

export const BUILDING = building as unknown as BuildingDef;
export const LAYOUT: Layout = buildLayout(BUILDING);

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
