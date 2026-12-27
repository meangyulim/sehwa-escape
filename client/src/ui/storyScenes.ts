// '그날 밤' 여덟 장면(T5-106, 12/24 선생님: "쪽지랑 정보가 너무 많은데 이걸 어떻게 정리해서 볼까"): 무엇이 어느 장면에 붙는가. 화면이 없는 순수 함수라 시험이 쉽다.
// 전에는 증거 13장 · 그림일기 8장 · 괴담 7개 · 체크리스트 7장이 저마다 다른 칸에 있었다. 이제 시간 순서의 장면 하나에 그 일과 얽힌 종이가 모두 붙는다. 버린 글은 없다.
import story from '../../../data/story.json';
import notes from '../../../data/notes.json';
import { TRACES } from '@sehwa/shared/story';

export interface Row { l: string; r: string; x?: boolean }
export interface Paper { title: string; by: string; head?: string; figure?: string; body: (string | Row)[]; sign?: string; memo?: string; stamp?: string; say: string[] }
export interface Note { title: string; text: string; sign?: string; say?: string[] }
interface Diary { id: string; /** 언제 이야기인가('오래전 축제 전날') */ era?: string; from: string; time: string; place: string; text: string; done?: string }
interface Tale { title: string; place: string; text: string; truth: string; from: string[] }
/** 퍼즐을 푼 순간 조원 모두에게 뜨는 것. art 가 없으면 그림 없이 말만(say) */
export interface Moment { art?: string; title?: string; text?: string; gain?: string; say?: string; now?: string }

export const PAPERS = story.papers as unknown as Record<string, Paper[]>;
export const NOTES = notes as Record<string, Note>;
export const TALES = story.tales as Tale[];
const DIARY = story.diary as Diary[];
const MOMENTS = story.moments as Record<string, Moment>;

/** 장면에 붙은 종이 한 장. label = 고르는 단추의 글자 */
export type Doc = { label: string } & ({ kind: 'paper'; puzzle: string; at: number } | { kind: 'note'; id: string } | { kind: 'tale'; at: number[] });
/** art = 그림일기 그림 id, 'roster' = 우리 조 이름표, null = 아직 모르는 장면 */
export interface Scene { id: string; /** 작은 칸에 적을 말(없으면 time) */ tab?: string; time: string; place: string; text: string; art: string | null; docs: Doc[] }
export interface Found { solved: readonly string[]; answered: boolean; /** 우리 방이 지난 판에 이미 찾은 장면 id(T5-143): 그림과 글은 남아 있다 */ before?(): readonly string[]; /** 그 퍼즐이 준 체크리스트 id */ noteOf(puzzle: string): string | undefined }

/** 퍼즐 → 장면: 그림일기의 from, 첫 장(사물함), 초승달의 흔적 셋은 마지막 장면('지금'). 이야기가 없는 퍼즐(회로판)은 null */
export function sceneOf(puzzle: string): string | null {
  if (puzzle === story.first.from) return story.first.id;
  if ((TRACES as readonly string[]).includes(puzzle)) return DIARY[DIARY.length - 1]!.id;
  return DIARY.find((d) => d.from === puzzle)?.id ?? null;
}

/** '퇴근 전 체크리스트 (3/7)' → '체크리스트 3/7'. 체크리스트가 아닌 쪽지는 제목 그대로 */
const noteLabel = (title: string): string => { const m = /\((\d+\/\d+)\)/.exec(title); return m ? `${story.cover.check} ${m[1]}` : title; };

/** 노트의 '그날 밤': 첫 장 + 시간 순서 여덟 장면. 아직 모르는 장면은 때만 있고 글·종이가 없다 */
export function scenes(f: Found): Scene[] {
  const docs = (id: string): Doc[] => {
    const from = f.solved.filter((p) => sceneOf(p) === id), out: Doc[] = [];
    for (const p of from) (PAPERS[p] ?? []).forEach((q, at) => { if (q.figure !== 'roster') out.push({ kind: 'paper', puzzle: p, at, label: q.title }); });      // 오늘 밤 명단은 첫 장의 그림 그 자체다
    for (const p of from) { const n = f.noteOf(p); if (n && NOTES[n]) out.push({ kind: 'note', id: n, label: noteLabel(NOTES[n]!.title) }); }
    const told = TALES.flatMap((t, at) => (from.some((p) => t.from.includes(p)) ? [at] : []));
    if (told.length) out.push({ kind: 'tale', at: told, label: story.cover.tale });
    return out;
  };
  const first = story.first, list = docs(first.id), before = f.before?.() ?? [];
  return [
    { id: first.id, tab: first.tab, time: first.time, place: first.place, text: list.length ? first.text : '', art: list.length ? 'roster' : null, docs: list },
    ...DIARY.map((d): Scene => {
      const own = docs(d.id), last = d.from === 'answer', got = (last ? f.answered : f.solved.includes(d.from)) || before.includes(d.id);
      return { id: d.id, time: d.time, place: d.place, text: got ? d.done ?? d.text : last ? d.text : '', art: got ? d.id : null, docs: own };
    }),
  ];
}
/** 펼 수 있는 장면인가: 그림이나 종이가 하나라도 있다 */
export const known = (s: Scene): boolean => s.art !== null || s.docs.length > 0;
/** 찾은 장면 수 / 전체(첫 장은 세지 않는다) */
export const sceneCount = (f: Found): { n: number; max: number } => { const l = scenes(f).slice(1); return { n: l.filter(known).length, max: l.length }; };

/** 푼 순간의 그림 한 장: 그림일기면 시간·장소·글을 그 장면에서 가져온다. 이야기가 없는 퍼즐은 null */
export function momentOf(puzzle: string): (Moment & { era?: string; scene: string | null }) | null {
  const m = MOMENTS[puzzle];
  if (!m) return null;
  const d = DIARY.find((q) => q.id === m.art);
  return { ...m, ...(d ? { era: d.era, title: `${d.time}, ${d.place}`, text: d.text } : {}), scene: sceneOf(puzzle) };
}
