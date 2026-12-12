// 건물·퍼즐 데이터 타입. data/*.json 과 buildLayout() 결과의 모양.
export type FloorId = 'B1' | '1F' | '2F' | '3F' | '4F' | '5F' | '6F';
export type RoomType = 'classroom' | 'lab' | 'office' | 'library' | 'music' | 'study' | 'edutech' | 'computer'
  | 'broadcast' | 'art' | 'health' | 'store' | 'av' | 'lounge' | 'wc' | 'storage' | 'locked' | 'exit' | 'room';

export interface Vec2 { x: number; z: number }
export interface Segment { a: Vec2; b: Vec2 }
export interface Rect { x0: number; x1: number; z0: number; z1: number }

export interface RoomDef { id: string; name: string; type: RoomType; w?: number; x?: number; verified?: boolean; zone?: 'annex' | 'end' }
export interface FloorDef { id: FloorId; name: string; partial?: boolean; south: RoomDef[]; north: RoomDef[] }
export interface BuildingDef {
  floors: FloorDef[];
  stairs: {
    xRatio: number[];
    alignToRoom?: (string | null)[];   // [i]=방 id 이면 i번째 계단은 그 방(1층 현관) 안, 동쪽 끝에 붙는다 (남쪽 줄 계단)
    south?: number[];                  // 남쪽 줄에 있는 계단 index (나머지는 북쪽 줄)
    floors?: (FloorId[] | null)[];     // [i]=층 목록이면 i번째 계단은 그 층에만 있다 (null=전 층)
  };
  annex?: { widthM: number };                                       // 서쪽 별동(회색 건물, 1층만 복도 없음) 폭. zone='annex' 방이 서쪽부터 이 폭을 채운다
}

export interface Door { roomId: string; pos: Vec2; isExit: boolean }
export interface HideSpot { id: string; roomId: string; pos: Vec2 }
export interface NavNode { id: number; floor: FloorId; pos: Vec2; links: number[] }
export interface RoomLayout { id: string; name: string; type: RoomType; floor: FloorId; rect: Rect; doors: Door[]; annex?: boolean; deadEnd?: boolean }   // annex: 복도 없는 별동 방 / deadEnd: 복도 서쪽 끝 막다른 방(복도 폭까지 차지)
export interface FloorLayout { id: FloorId; y: number; rooms: RoomLayout[]; walls: Segment[]; stairs: Rect[]; hideSpots: HideSpot[] }
export interface Layout { floors: FloorLayout[]; nav: NavNode[] }

// ---- 퍼즐 ----
export type PuzzleKind = 'code' | 'sequence' | 'quiz' | 'sync';
export interface PuzzleVariant { answer: string | string[]; clue: string }   // code: "4817" / sequence: ["도","미","솔"]
export interface PuzzleDef {
  id: string; kind: PuzzleKind; roomId: string; title: string; prompt: string;
  clueRoomId?: string;            // 단서가 놓이는 방 (없으면 같은 방)
  variants?: PuzzleVariant[];     // code, sequence
  options?: string[];             // sequence: 누를 수 있는 물체 이름 전체
  quizTags?: string[]; quizCount?: number;   // quiz
  syncRoomIds?: [string, string]; // sync
  reward: { key?: 'A' | 'B' | 'C' | 'BONUS'; item?: string; noteId?: string; score?: number };
  requires?: string[];            // 먼저 풀어야 하는 퍼즐 id
}
export interface QuizItem { id: string; tags: string[]; q: string; choices: string[]; answer: number }
