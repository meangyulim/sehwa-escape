// 교체하기 쉬운 독립 부품 (P-7 4): 돌출형 반 팻말 · 미닫이 창 · 엘리베이터 앞 · 화장실(신식 리모델링).
// SPACES의 (확인) 항목은 선생님 사진으로 다시 고칠 예정이라, 모양이 바뀌면 이 파일의 함수만 고친다.
// 좌표: 부품 목록(Part[])은 바닥 높이 0 기준. 놓는 쪽이 P.place(batch, parts, x, FY, z, ry)로 옮긴다.
import * as THREE from 'three';
import type { Segment } from '@sehwa/shared/types';
import { rbox, box, cyl, paint, at } from './geo';
import type { Part } from './props';
import { paperQuad } from './paper';

const P = (key: string, g: THREE.BufferGeometry): Part => ({ key, g });
const ALU = 0xc3c7cc, ALU_D = 0x9ea3aa;

/**
 * 알루미늄 틀 미닫이 창 (복도 양쪽 벽, SPACES 복도 v0.2). 폭 w(x 방향), 높이 h, 바닥 = 창턱(y=0), 벽면 z=0.
 * frost: 아래에서부터 시트지가 덮은 비율(0 = 투명 유리). deco: 반에서 붙인 종이 장식 개수.
 */
export function slidingWindow(w: number, h: number, frost = 0, deco = 0, seed = 1): Part[] {
  const p: Part[] = [];
  const f = 0.05, t = 0.1;
  // 바깥 틀 + 창턱
  p.push(P('props', at(paint(rbox(w + 2 * f, f, t, 0.008), ALU, ALU_D), 0, f / 2 - f, 0)));
  p.push(P('props', at(paint(rbox(w + 2 * f, f, t, 0.008), ALU), 0, h + f / 2, 0)));
  for (const sx of [-1, 1]) p.push(P('props', at(paint(rbox(f, h, t, 0.008), ALU, ALU_D), sx * (w / 2 + f / 2), h / 2, 0)));
  // 미닫이 창짝: 두 레일에 번갈아(앞뒤 0.025) 겹쳐 놓는다
  const n = Math.max(2, Math.round(w / 0.95));
  const sw = w / n + 0.03, s = 0.035;
  for (let i = 0; i < n; i++) {
    const cx = -w / 2 + (w / n) * (i + 0.5), z = i % 2 ? 0.022 : -0.022;
    p.push(P('props', at(paint(box(sw, s, 0.03), ALU), cx, s / 2, z)));
    p.push(P('props', at(paint(box(sw, s, 0.03), ALU), cx, h - s / 2, z)));
    for (const sx of [-1, 1]) p.push(P('props', at(paint(box(s, h, 0.03), ALU, ALU_D), cx + sx * (sw / 2 - s / 2), h / 2, z)));
    const gh = h - 2 * s, fh = gh * frost;
    if (fh > 0.01) p.push(P('frost', at(box(sw - 2 * s, fh, 0.006), cx, s + fh / 2, z)));
    if (gh - fh > 0.01) p.push(P('glass', at(box(sw - 2 * s, gh - fh, 0.006), cx, s + fh + (gh - fh) / 2, z)));
    if (i % 2 === 0) p.push(P('props', at(paint(rbox(0.03, 0.05, 0.02, 0.006), 0x7a8088), cx + sw / 2 - 0.03, h * 0.5, z + 0.02)));   // 걸쇠
  }
  // 반에서 붙인 종이 (r2: 큰 단색 도형은 '기술 데모'처럼 보였다) → 실내 쪽 시트지 위에 인쇄물 한두 장 + 손바닥만 한 색종이 조각.
  //   인쇄물은 게시판 아틀라스(글자·괘선), 색종이는 채도를 낮춘 작은 하트·별 대신 둥근 조각과 흰 테두리.
  let r = seed;
  const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
  const cols = [0xe8c66a, 0xd9776c, 0x7fb08a, 0x7f9fd0, 0xe6a065, 0xeab9c4];
  const top = Math.max(0.35, h * frost - 0.05);
  for (let i = 0; i < deco; i++) {
    const x = -w / 2 + 0.25 + rnd() * (w - 0.5), y = 0.2 + rnd() * Math.max(0.05, top - 0.4);
    if (i % 3 === 0) {
      const pw = 0.21, ph = 0.28;
      p.push(P('paper', at(paperQuad([1, 3, 6, 4][Math.floor(rnd() * 4)]!, pw, ph).rotateY(-Math.PI / 2).rotateZ((rnd() - 0.5) * 0.08), x, y + ph / 2, 0.046)));
    } else {
      const rr = 0.028 + rnd() * 0.016;
      const back = new THREE.CircleGeometry(rr + 0.008, i % 2 ? 5 : 16); back.rotateZ(rnd() * 3);
      p.push(P('props', at(paint(back, 0xf4f1e8), x, y, 0.045)));
      const g = new THREE.CircleGeometry(rr, i % 2 ? 5 : 16); g.rotateZ(rnd() * 3);
      p.push(P('props', at(paint(g, cols[Math.floor(rnd() * cols.length)]!), x, y, 0.047)));
    }
  }
  return p;
}

/**
 * 돌출형 반 팻말 (P-7 1): 문 위에서 복도로 직각으로 튀어나온 양면 판. 벽면 z=0, 복도 = +z.
 * 글자 면은 놓는 쪽이 같은 아틀라스로 양면(±x)에 붙인다(signFace). 판 중심 = (0, 0, SIGN_OUT).
 */
export const SIGN = { w: 0.36, h: 0.16, t: 0.03, out: 0.26 } as const;
/** 파란 팻말 판 색(바탕·아래) — 모든 층·모든 방 같은 디자인(T5-17 2층 → T5-20 전 층, SPACES 복도 절) */
export const BLUE_SIGN: [number, number] = [0x1d3b86, 0x172f6c];
/** plate = 판 색(기본 파란 판) */
export function protrudingSign(plate: [number, number] = BLUE_SIGN): Part[] {
  return [
    P('props', at(paint(rbox(0.03, 0.2, 0.1, 0.006), 0xd8dade), 0, 0, 0.015)),                                 // 벽 받침
    P('props', at(paint(box(0.02, 0.02, SIGN.out - SIGN.w / 2 + 0.02), 0xb8bcc2), 0, SIGN.h / 2 - 0.02, (SIGN.out - SIGN.w / 2) / 2 + 0.01)),   // 팔
    P('props', at(paint(rbox(SIGN.t, SIGN.h + 0.02, SIGN.w + 0.02, 0.008), plate[0], plate[1]), 0, 0, SIGN.out)),
  ];
}
const ENG: Record<string, string> = {
  교무실: "Teachers' Office", 교감실: 'Vice Principal', 교장실: 'Principal', 이사장실: 'Chairman', '휴게실(남)': 'Staff Lounge (M)', '휴게실(여)': 'Staff Lounge (W)',
  '1학년부실': '1st Grade Office', '2학년부실': '2nd Grade Office', 종합강의실1: 'Lecture Room 1', 종합강의실2: 'Lecture Room 2', 컴퓨터실습실: 'Computer Lab',
  교육정보실: 'IT Office', 회의실: 'Meeting Room', 평가관리실: 'Exam Office', 교무자료실: 'Records Room',
  // T5-20: 모든 층이 같은 파란 팻말 — 다른 층 방의 작은 영문
  화장실: 'Restroom', 도서관: 'Library', 상담실: 'Counseling', 보건실: 'Health Room', 방송실: 'Broadcasting', 미술실: 'Art Room', 음악실: 'Music Room',
  생물실험실: 'Biology Lab', 화학실험실: 'Chemistry Lab', 물리실험실: 'Physics Lab', 지구과학실험실: 'Earth Science Lab', 화학준비실: 'Chem Prep',
  인쇄실: 'Print Room', '1층 교무실': "Teachers' Office", 자료실: 'Archive', 행정실: 'Admin Office', 시청각실: 'AV Room', 에듀테크실: 'EduTech Room',
  예능실: 'Arts Room', 체육교과실: 'P.E. Office', 운동부실: 'Athletics', 체육기재실: 'P.E. Storage', '재활용품 보관실': 'Recycling', 변전실: 'Electrical',
  자료보관실: 'Storage', 교구보관실: 'Supplies', 현관: 'Entrance', '현관(서)': 'West Entrance', '현관(동)': 'East Entrance', 중앙현관: 'Main Entrance',
  '3학년부 교무실': '3rd Grade Office', 종합강의실3: 'Lecture Room 3', 학생회실: 'Student Council', 진학상담실: 'Career Counseling',
  '교권보호 상담실': 'Counseling', '6층 수업나눔카페': 'Class Cafe', 소나무방: 'Sonamu Room', 멀티룸: 'Multi Room',
};
const engOf = (l: string): string | undefined => ENG[l] ?? (/^\d-\d+$/.test(l) ? `Class ${l}` : undefined);
/** 파란 팻말 글자 아틀라스(짙은 파랑 바탕 · 흰 글씨 · 아래 작은 영문 · 아래 귀퉁이 연두·남색 곡선 띠). 모든 층 같은 디자인(T5-20) */
export function blueSignTexture(labels: string[]): THREE.CanvasTexture {
  const rows = labels.length, cv = document.createElement('canvas'); cv.width = 256; cv.height = 64 * rows;
  const g = cv.getContext('2d') as CanvasRenderingContext2D;
  const F = "'Pretendard', 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif";
  labels.forEach((l, i) => {
    const y = 64 * i;
    g.fillStyle = '#1d3b86'; g.fillRect(0, y, 256, 64);
    // 아래 귀퉁이 곡선 띠
    g.save(); g.beginPath(); g.rect(0, y, 256, 64); g.clip();
    g.fillStyle = '#9ccc4a'; g.beginPath(); g.ellipse(250, y + 74, 120, 22, -0.12, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#16275a'; g.beginPath(); g.ellipse(262, y + 80, 110, 20, -0.12, 0, Math.PI * 2); g.fill();
    g.restore();
    g.fillStyle = '#f4f6fa'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `700 ${l.length > 5 ? 24 : l.length > 3 ? 30 : 34}px ${F}`; g.fillText(l, 128, y + 26);
    const e = engOf(l);
    if (e) { g.font = `500 11px ${F}`; g.fillStyle = 'rgba(230,236,248,0.85)'; g.fillText(e, 118, y + 50); }
  });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** 팻말 글자 면 한 장(아틀라스 rows 줄 중 i번째). side = +1(+x 면) / -1(-x 면). 위치는 팻말 중심 기준 */
export function signFace(i: number, rows: number, side: 1 | -1): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(SIGN.w - 0.03, SIGN.h - 0.02);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (i + (1 - uv.getY(k))) / rows);
  g.rotateY(side * Math.PI / 2);
  g.translate(side * (SIGN.t / 2 + 0.002), 0, SIGN.out);
  return g;
}

/**
 * 엘리베이터 앞 (SPACES 복도 v0.2): 스테인리스 문 + 문 주변 벽과 틀이 주황색, 문에 안내문 한 장. 벽면 z=0, 복도 = +z, 폭 2.6.
 */
export function elevatorFront(ceil: number): Part[] {
  const OR = 0xe07a34, OR_D = 0xb85f26, ST = 0xc2c7cc, ST_D = 0x8e949a;
  const p: Part[] = [
    P('props', at(paint(box(2.6, ceil, 0.037), OR, OR_D), 0, ceil / 2, 0.0185)),
    P('props', at(paint(rbox(1.3, 0.1, 0.06, 0.01), OR_D), 0, 2.2, 0.04)),                        // 문틀 위
    P('props', at(paint(rbox(0.08, 2.2, 0.06, 0.01), OR_D), -0.61, 1.1, 0.04)),
    P('props', at(paint(rbox(0.08, 2.2, 0.06, 0.01), OR_D), 0.61, 1.1, 0.04)),
  ];
  for (const sx of [-1, 1]) {
    p.push(P('props', at(paint(rbox(0.565, 2.12, 0.03, 0.004), ST, ST_D), sx * 0.285, 1.06, 0.035)));
    for (let k = 0; k < 6; k++) p.push(P('props', at(paint(box(0.004, 2.05, 0.002), 0xd6dadf), sx * (0.06 + k * 0.08), 1.06, 0.051)));   // 헤어라인
  }
  p.push(P('props', at(paint(box(0.004, 2.12, 0.004), 0x55595f), 0, 1.06, 0.052)));                // 문 사이 틈
  p.push(P('paper', at(paint(paperQuad(1, 0.21, 0.28).rotateY(-Math.PI / 2), 0xf3ecdc), -0.29, 1.45, 0.054)));   // 안내문 한 장
  // 호출 버튼 판 + 층 표시 창
  p.push(P('props', at(paint(rbox(0.1, 0.22, 0.02, 0.006), ST, ST_D), 0.86, 1.15, 0.035)));
  for (const y of [1.2, 1.1]) p.push(P('props', at(paint(cyl(0.022, 0.022, 0.012, 12), 0xdedfe2).rotateX(Math.PI / 2), 0.86, y, 0.05)));
  p.push(P('props', at(paint(rbox(0.36, 0.12, 0.02, 0.006), 0x1a1d22), 0, 2.4, 0.035)));
  return p;
}

export interface WcRoom {
  parts: Part[];
  walls: Segment[];
  boxes: THREE.Box3[];
  /** 거울 간접조명 점광 위치(바닥 0 기준) */
  light: THREE.Vector3;
  /** 바깥 벽 높은 가로 창 (북쪽 벽 구멍: x0, x1, y0, y1) */
  highWindow: [number, number, number, number];
  /** 숨기 칸 문(T3-62): 정적 부품에 굽지 않고 따로 돌린다. 경첩 기준 로컬 부품 + 월드(바닥 0) 경첩 자리 */
  stallDoors: StallDoor[];
}

/** 칸 문 치수(T3-62). 경첩 = 칸 가운데에서 +z 쪽 HINGE, 문 폭 W(경첩에서 −z 방향), 문 아래 틈 GAP_LOW */
export const STALL_DOOR = { HINGE: 0.32, W: 0.70, GAP_LOW: 0.12, AJAR: 1.1, WIDE: 1.5 } as const;
export interface StallDoor { spot: number; x: number; z: number; ajar: number; parts: Part[] }

/** 닫힌 자세의 칸 문(경첩이 원점, 문은 −z 쪽으로 뻗음, 안쪽 면 = +x). 경첩 쪽 틈이 7cm 비도록 앞판보다 좁다 */
function stallDoorParts(ceil: number): Part[] {
  const W = STALL_DOOR.W, y0 = STALL_DOOR.GAP_LOW, y1 = ceil - 0.04, h = y1 - y0, cy = (y0 + y1) / 2;
  const p: Part[] = [];
  p.push(P('stall', at(paint(box(0.04, h, W), 0x8f959f, 0x737982), 0, cy, -W / 2)));   // T5-2a: 밤에 문틈 윤곽이 묻혀 한 단 밝게(Neon 1단계)
  const fx = -0.021;   // 바깥(방 쪽) 면
  for (const y of [0.4, 1.05, ceil - 0.3]) p.push(P('props', at(paint(box(0.006, 0.012, W - 0.05), 0x4a4f57), fx, y, -W / 2)));
  p.push(P('props', at(paint(box(0.006, 0.16, W - 0.05), 0x9aa0a8, 0x888e96), fx, y0 + 0.1, -W / 2)));
  const hz = -W + 0.12;   // 손잡이·걸쇠는 경첩 반대쪽
  p.push(P('props', at(paint(cyl(0.009, 0.009, 0.16, 8), 0xc8cdd2, 0x9aa0a6), fx - 0.025, 1.05, hz)));
  for (const dy of [-0.06, 0.06]) p.push(P('props', at(paint(cyl(0.005, 0.005, 0.03, 6).rotateZ(Math.PI / 2), 0x9aa0a6), fx - 0.01, 1.05 + dy, hz)));
  // 안쪽 면: 걸쇠와 빨간 '사용 중' 표시(숨은 사람 눈앞에 보인다)
  p.push(P('props', at(paint(rbox(0.03, 0.03, 0.1, 0.008), 0xa8adb3), 0.034, 1.0, hz)));
  p.push(P('props', at(paint(box(0.01, 0.03, 0.03), 0xc85050), 0.052, 1.0, hz)));
  return p;
}

/**
 * 신식 화장실 (SPACES wc v0.2, P-7 2). rect = 방(월드 x·z), 복도 쪽 벽 z = rect.z1, 입구 x = doorX(폭 1.0).
 * 문짝 없이 꺾여 들어가는 입구: 들어서면 가림벽이 앞을 막고 왼쪽(서쪽)으로 돌아 세면 공간에 닿는다.
 * 세면 공간: 크림색 세로 줄무늬 타일 벽, 3×1.2 거울 + 뒤 간접조명, 흰 일체형 세면대(타원 볼 3), 그레이지 하부장, 오픈 선반.
 * 칸: 바닥부터 천장까지 닿는 짙은 회색 문 3칸(하나는 조금 열림). 바닥 연회색 60cm 타일, 천장 흰 격자 + 원형 매입등(꺼짐).
 */
export function wcRoom(rect: { x0: number; x1: number; z0: number; z1: number }, doorX: number, ceil: number, T: number): WcRoom {
  const { x0, x1, z0, z1 } = rect;
  const p: Part[] = [];
  const walls: Segment[] = [];
  const boxes: THREE.Box3[] = [];
  const CREAM = 0xeee3cf, CREAM_D = 0xd9ccb4, GRAY_T = 0x9a9c9e, STALL = 0x838993, GREIGE = 0xb7afa3, WHITE = 0xf3f2ef;
  const ix0 = x0 + T / 2, ix1 = x1 - T / 2, iz0 = z0 + T / 2, iz1 = z1 - T / 2;
  const W = ix1 - ix0, D = iz1 - iz0;

  // 바닥: 연회색 60cm 타일 + 줄눈, 배수구
  p.push(P('props', at(paint(box(W, 0.02, D), 0xcfd1d3), (ix0 + ix1) / 2, 0.005, (iz0 + iz1) / 2)));
  for (let x = ix0 + 0.6; x < ix1 - 0.05; x += 0.6) p.push(P('props', at(paint(box(0.008, 0.004, D), 0x9a9da1), x, 0.016, (iz0 + iz1) / 2)));
  for (let z = iz1 - 0.6; z > iz0 + 0.05; z -= 0.6) p.push(P('props', at(paint(box(W, 0.004, 0.008), 0x9a9da1), (ix0 + ix1) / 2, 0.016, z)));
  p.push(P('props', at(paint(box(0.16, 0.004, 0.16), 0x4a4e54), (ix0 + ix1) / 2 - 0.4, 0.017, (iz0 + iz1) / 2 - 0.6)));
  // 천장: 흰 격자 텍스 + 원형 매입등(꺼짐)
  p.push(P('props', at(paint(box(W, 0.02, D), 0xeceae5), (ix0 + ix1) / 2, ceil - 0.01, (iz0 + iz1) / 2)));
  for (let x = ix0 + 0.6; x < ix1 - 0.05; x += 0.6) p.push(P('props', at(paint(new THREE.PlaneGeometry(0.018, D).rotateX(Math.PI / 2), 0xbcb8b0), x, ceil - 0.024, (iz0 + iz1) / 2)));
  for (let z = iz1 - 0.6; z > iz0 + 0.05; z -= 0.6) p.push(P('props', at(paint(new THREE.PlaneGeometry(W, 0.018).rotateX(Math.PI / 2), 0xbcb8b0), (ix0 + ix1) / 2, ceil - 0.025, z)));
  // 원형 매입등: 세면대 쪽 두 개만 켜 둔다(밤 당직용). 실내 점광은 이 둘 사이 바로 아래(r2: 등기구와 빛 위치가 어긋났다)
  for (const [fx, fz] of [[0.3, 0.3], [0.3, 0.7], [0.7, 0.3], [0.7, 0.7]] as const) {
    p.push(P('props', at(paint(cyl(0.1, 0.1, 0.012, 16), 0xd9d9d4), ix0 + W * fx, ceil - 0.028, iz0 + D * fz)));
    if (fx < 0.5) p.push(P('wcGlow', at(cyl(0.075, 0.075, 0.012, 16), ix0 + W * fx, ceil - 0.034, iz0 + D * fz)));
  }

  // 꺾인 입구: 가림벽(복도 벽에서 1.35m 안쪽). 서쪽 끝에 통로
  const zp = z1 - 1.35, gapX = x0 + 1.9;
  p.push(P('props', at(paint(box(ix1 - gapX, ceil, 0.12), CREAM, CREAM_D), (gapX + ix1) / 2, ceil / 2, zp)));
  walls.push({ a: { x: gapX, z: zp }, b: { x: x1, z: zp } });
  // 입구 표지는 바깥(복도) 쪽 돌출형 팻말이 맡는다. 가림벽 복도 쪽 면에는 통로(서쪽)를 가리키는 작은 안내판
  //   (T3-74: 예전 2cm 짙은 띠는 문 앞에서 보면 용도 모를 검은 가로 띠로 읽혔다 → 밝은 판 + 화살표로 '안내판'임이 읽히게)
  {
    const sy = 1.5, sz = zp + 0.06;
    p.push(P('props', at(paint(rbox(0.4, 0.15, 0.012, 0.01), 0xf2efe6, 0xd8d3c6), doorX - 0.1, sy, sz + 0.006)));
    p.push(P('props', at(paint(box(0.17, 0.028, 0.004), 0x4a5058), doorX - 0.1 + 0.03, sy, sz + 0.014)));
    p.push(P('props', at(paint(cyl(0.045, 0.045, 0.004, 3).rotateX(Math.PI / 2).rotateZ(-Math.PI / 2), 0x4a5058), doorX - 0.1 - 0.07, sy, sz + 0.014)));
  }

  // 세면 공간 벽: 크림색 세로 줄무늬(플루티드) 타일 — 서쪽 벽 전체와 가림벽 북쪽 면
  const flutes = (ax: number, az: number, bx: number, bz: number, nx: number, nz: number) => {
    const L = Math.hypot(bx - ax, bz - az), n = Math.floor(L / 0.06);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const g = new THREE.CylinderGeometry(0.026, 0.026, ceil - 0.04, 6, 1, true, -Math.PI / 2, Math.PI);
      g.rotateY(Math.atan2(nx, nz));
      p.push(P('props', at(paint(g, CREAM, CREAM_D), ax + (bx - ax) * t + nx * 0.005, ceil / 2, az + (bz - az) * t + nz * 0.005)));
    }
  };
  flutes(ix0, zp - 0.06, ix0, iz0, 1, 0);
  flutes(gapX + 0.1, zp - 0.06, ix1, zp - 0.06, 0, -1);
  // 나머지 벽(칸 쪽·바깥 벽·현관 쪽): 회색·크림 평 타일 판
  p.push(P('props', at(paint(box(0.012, ceil - 0.04, D), GRAY_T), ix1 - 0.006, ceil / 2, (iz0 + iz1) / 2)));
  // 바깥 벽(높은 가로 창 둘레를 비워 둔다)
  const hw: [number, number, number, number] = [x0 + 0.8, x1 - 1.8, 2.0, 2.45];
  const nwall = (a: number, b: number, y0: number, y1: number) => p.push(P('props', at(paint(box(b - a, y1 - y0, 0.012), CREAM, CREAM_D), (a + b) / 2, (y0 + y1) / 2, iz0 + 0.006)));
  nwall(ix0, ix1, 0.02, hw[2]); nwall(ix0, ix1, hw[3], ceil - 0.02); nwall(ix0, hw[0], hw[2], hw[3]); nwall(hw[1], ix1, hw[2], hw[3]);
  p.push(P('props', at(paint(box(0.012, ceil - 0.04, iz1 - zp), CREAM, CREAM_D), ix0 + 0.006, ceil / 2, (zp + iz1) / 2)));
  // 창 둘레 마감(T5-84): 타일 판과 창틀 사이 벽 구멍 속이 어둡게 들여다보이고 모서리가 어긋나 보였다 → 구멍 안쪽을 감싸는 흰 틀 + 타일 위 몰딩 + 창턱
  {
    const [wa, wb, ya, yb] = hw, zo = z0 + 0.045, zi = iz0 + 0.03, dz = zi - zo, zm = (zo + zi) / 2, xm = (wa + wb) / 2, WT = 0xf1f0ec, WD = 0xd6d4cd;
    for (const s of [-1, 1]) p.push(P('props', at(paint(box(0.03, yb - ya + 0.04, dz), WT, WD), s > 0 ? wb + 0.003 : wa - 0.003, (ya + yb) / 2, zm)), P('props', at(paint(rbox(0.055, yb - ya + 0.13, 0.022, 0.006), WT, WD), s > 0 ? wb + 0.03 : wa - 0.03, (ya + yb) / 2, iz0 + 0.022)));
    p.push(P('props', at(paint(box(wb - wa + 0.03, 0.03, dz), WT, WD), xm, yb + 0.003, zm)), P('props', at(paint(rbox(wb - wa + 0.13, 0.055, 0.022, 0.006), WT, WD), xm, yb + 0.03, iz0 + 0.0225)));
    p.push(P('props', at(paint(rbox(wb - wa + 0.16, 0.032, dz + 0.07, 0.008), WT, WD), xm, ya - 0.004, zm + 0.035)), P('props', at(paint(rbox(wb - wa + 0.1, 0.05, 0.02, 0.006), WD), xm, ya - 0.045, iz0 + 0.022)));
    // 창턱 위: 작은 화분과 방향제(칸 반대쪽)
    p.push(P('props', at(paint(cyl(0.032, 0.026, 0.055, 14), 0xd98a6a, 0xb06a4c), wa + 0.5, ya + 0.04, zi + 0.012)), P('props', at(paint(cyl(0.022, 0.024, 0.07, 12), 0x9fc4d8, 0x7aa0b6), wa + 0.75, ya + 0.047, zi + 0.012)));
    for (let k = 0; k < 7; k++) { const a = k * 0.9; p.push(P('props', at(paint(cyl(0.004, 0.009, 0.075 + (k % 3) * 0.012, 5), 0x5f9a5a, 0x3f7042), wa + 0.5 + Math.cos(a) * 0.014, ya + 0.095, zi + 0.012 + Math.sin(a) * 0.014, 0, Math.sin(a) * 0.4, -Math.cos(a) * 0.4))); }
  }

  // 세면대: 흰 인조대리석 일체형 상판(타원 언더볼 3) + 그레이지 하부장 + 크롬 수전·물비누
  const cz0 = zp - 0.4, cz1 = cz0 - 3.1, cd = 0.55, ch = 0.82, ccz = (cz0 + cz1) / 2;
  p.push(P('props', at(paint(rbox(cd, 0.05, cz0 - cz1, 0.012), WHITE), ix0 + cd / 2, ch, ccz)));
  p.push(P('props', at(paint(rbox(cd - 0.04, ch - 0.17, cz0 - cz1 - 0.04, 0.01), GREIGE, 0x9c958a), ix0 + cd / 2 - 0.02, 0.12 + (ch - 0.17) / 2, ccz)));
  p.push(P('props', at(paint(box(0.4, 0.1, cz0 - cz1 - 0.1), 0x6f6a63), ix0 + 0.2, 0.05, ccz)));                // 걸레받이(들어간 받침)
  for (let i = 1; i < 4; i++) p.push(P('props', at(paint(box(0.004, ch - 0.2, 0.006), 0x8f887d), ix0 + cd - 0.018, 0.12 + (ch - 0.17) / 2, cz0 - (cz0 - cz1) * i / 4)));   // 문 틈(손잡이 없음)
  const CHROME = 0xd4d8dc, CHROME_D = 0x9aa0a6;
  for (let i = 0; i < 3; i++) {
    const bz = cz0 - (cz0 - cz1) * (i + 0.5) / 3, bx = ix0 + 0.3;
    // 볼(T1-0k): 둥근 테두리 + 안쪽 오목한 어두운 면(두 겹 그라디언트로 깊이) + 배수구. 타원 언더볼이라 테두리는 상판에 닿게 낮게
    const oval = (g: THREE.BufferGeometry) => g.scale(0.85, 1.2, 1).rotateX(-Math.PI / 2);
    p.push(P('props', at(paint(oval(new THREE.TorusGeometry(0.2, 0.011, 6, 32)), WHITE, 0xdcdbd6), bx, ch + 0.03, bz)));
    p.push(P('props', at(paint(oval(new THREE.CircleGeometry(0.192, 32)), 0xcfd0cc), bx, ch + 0.0268, bz)));
    p.push(P('props', at(paint(oval(new THREE.CircleGeometry(0.135, 28)), 0xb4b7b6), bx + 0.012, ch + 0.0274, bz)));
    p.push(P('props', at(paint(oval(new THREE.CircleGeometry(0.03, 14)), 0x5a5e64), bx + 0.02, ch + 0.028, bz)));
    // 수전: 받침 + 기둥 + 위로 솟았다 볼 쪽으로 꺾인 주둥이 + 옆 레버
    const fx = ix0 + 0.085;
    p.push(P('props', at(paint(cyl(0.03, 0.034, 0.02, 12), CHROME, CHROME_D), fx, ch + 0.035, bz)));
    p.push(P('props', at(paint(cyl(0.016, 0.019, 0.2, 10), CHROME, CHROME_D), fx, ch + 0.14, bz)));
    p.push(P('props', at(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(fx, ch + 0.235, bz), new THREE.Vector3(fx + 0.025, ch + 0.272, bz), new THREE.Vector3(fx + 0.1, ch + 0.272, bz), new THREE.Vector3(fx + 0.14, ch + 0.235, bz)]), 12, 0.0125, 8, false), CHROME), 0, 0, 0)));
    p.push(P('props', at(paint(cyl(0.015, 0.012, 0.04, 8), CHROME_D), fx + 0.14, ch + 0.21, bz)));            // 분사구
    p.push(P('props', at(paint(rbox(0.012, 0.012, 0.07, 0.004), CHROME), fx + 0.005, ch + 0.2, bz + 0.045, 0, 0, 0)));  // 레버(옆으로)
  }
  // 물비누 펌프(세면기 사이 두 곳): 반투명 연두 통 + 목 + 흰 펌프 머리(볼 쪽으로 코)
  for (let k = 1; k <= 2; k++) {
    const sz = cz0 - (cz0 - cz1) * k / 3, sx = ix0 + 0.1;
    p.push(P('props', at(paint(cyl(0.032, 0.036, 0.15, 12), 0xbfe0d2, 0x9cc4b6), sx, ch + 0.1, sz)));
    p.push(P('props', at(paint(cyl(0.01, 0.01, 0.05, 8), 0xf2f0ea), sx, ch + 0.2, sz)));
    p.push(P('props', at(paint(rbox(0.06, 0.02, 0.026, 0.008), 0xf2f0ea, 0xd6d5d0), sx + 0.02, ch + 0.235, sz)));
  }
  boxes.push(new THREE.Box3(new THREE.Vector3(ix0 - 0.1, -1, cz1), new THREE.Vector3(ix0 + cd, ch + 0.1, cz0)));
  // 거울 3×1.2 + 뒤에서 새어 나오는 간접조명(테두리 빛)
  const my = 1.62;
  p.push(P('props', at(paint(box(0.02, 1.2, 3.0), 0x2a2826), ix0 + 0.04, my, ccz)));          // 거울 받침(줄무늬 타일 앞으로 띄움)
  p.push(P('wcGlow', at(box(0.01, 1.25, 3.05), ix0 + 0.055, my, ccz)));
  p.push(P('mirror', at(paint(box(0.02, 1.2, 3.0), 0xc8d0da, 0x5c6674), ix0 + 0.075, my, ccz)));   // 위가 밝은 반사 그라디언트(r2: 무광 단색 판)
  for (const [dz, wd] of [[-0.75, 0.09], [-0.5, 0.03]] as const) p.push(P('mirror', at(paint(box(0.004, 1.05, wd), 0xb4bfcc, 0x6a7584), ix0 + 0.087, my, ccz + dz, 0, 0.45, 0)));   // 사선으로 스친 반사 띠 두 줄(T5-2a: 더 옅고 가늘게 — 흰 막대 두 개처럼 도형적으로 읽혔다)
  // 거울에 비친 방(T1-0k, 가짜 반사): 맞은편 칸 문 윗부분(어두운 회색 판 + 짙은 틈) · 천장 매입등 번짐 · 위쪽 밝은 천장 띠. 판은 거울면(+x 0.085) 바로 앞 2mm
  {
    const rx = ix0 + 0.0865, zlo = ccz - 1.5, zhi = ccz + 1.5;
    const clampZ = (a: number, b: number) => [Math.max(zlo + 0.01, Math.min(a, b)), Math.min(zhi - 0.01, Math.max(a, b))] as const;
    const strip = (za: number, zb: number, y0: number, y1: number, c: number, c2: number) => {
      const [a, b] = clampZ(za, zb); if (b - a < 0.02) return;
      p.push(P('mirror', at(paint(box(0.002, y1 - y0, b - a), c, c2), rx, (y0 + y1) / 2, (a + b) / 2)));
    };
    const s0m = zp - 0.08, sLm = (s0m - iz0) / 3;
    for (let i = 0; i < 3; i++) {
      const za = s0m - sLm * i, zb = za - sLm;
      strip(za - 0.04, zb + 0.04, 1.04, 2.2, i === 1 ? 0x2a3142 : 0x566078, 0x3e4860);     // 문(가운데 칸은 열려 어두운 안쪽)
      strip(za - 0.04, za + 0.04, 1.04, 2.2, 0x8f99aa, 0x7a8496);                          // 칸 사이 틈(밝은 앞판 모서리)
    }
    strip(iz0, s0m - sLm * 3, 1.04, 2.2, 0xb4bccb, 0x9aa3b3);                              // 맨 끝 벽
    // 천장 등 번짐 원판은 뺐다(T3-74: 거울 윗변 LED 테두리에 걸쳐 회색 단추처럼 읽히고, 한쪽은 거울 밖 타일로 나갔다). 등 반사는 점광 하이라이트가 맡는다
    strip(zlo, zhi, 2.18, 2.22, 0xe6e4dc, 0xe6e4dc);                                       // 천장 가장자리 띠
  }
  // 오픈 선반 (그레이지, 칸 6개): 거울 옆
  const sz0 = cz1 - 0.2, sw = 0.72;
  //   뒤판은 줄무늬 타일 앞으로 띄우고(r2: 같은 면에 겹쳐 빗살 z-fighting), 칸막이·선반은 판으로 조립
  const sx0 = ix0 + 0.07, sd = 0.28, sy0 = 1.0, sh = 0.9;
  p.push(P('props', at(paint(box(0.02, sh, sw), 0x7a746b), sx0 + 0.01, sy0 + sh / 2, sz0 - sw / 2)));
  for (let k = 0; k <= 3; k++) p.push(P('props', at(paint(box(sd, 0.022, sw + 0.02), GREIGE), sx0 + sd / 2, sy0 + k * sh / 3, sz0 - sw / 2)));
  for (let k = 0; k <= 2; k++) p.push(P('props', at(paint(box(sd - 0.008, sh - 0.01, 0.022), GREIGE, 0x9c958a), sx0 + sd / 2 - 0.004, sy0 + sh / 2, sz0 - k * sw / 2)));
  p.push(P('props', at(paint(rbox(0.16, 0.06, 0.2, 0.02), 0xf4f4f0), sx0 + 0.14, sy0 + sh / 3 + 0.04, sz0 - sw / 4)));          // 두루마리 휴지 묶음
  p.push(P('props', at(paint(rbox(0.12, 0.16, 0.08, 0.02), 0xe8a0b0, 0xc07888), sx0 + 0.12, sy0 + 2 * sh / 3 + 0.09, sz0 - 3 * sw / 4)));   // 누가 두고 간 화장품 파우치

  // 이야기 소품: 세면대 위 빗 하나 + 칸 앞 노란 '청소 중' A자 표지(글자 없이 그림 띠만)
  p.push(P('props', at(paint(rbox(0.04, 0.012, 0.18, 0.005), 0x2f3a4a), ix0 + 0.45, ch + 0.032, ccz + 0.55, 0.3)));
  {
    const ax = x1 - 1.55 - 0.75, az = iz0 + D * 0.62;
    for (const sgn of [-1, 1]) p.push(P('props', at(paint(box(0.015, 0.62, 0.3), 0xf0c020, 0xc89a10), ax + sgn * 0.09, 0.3, az, 0, 0, sgn * 0.28)));
    p.push(P('props', at(paint(box(0.012, 0.1, 0.16), 0x1e2228), ax + 0.1, 0.38, az, 0, 0, 0.28)));   // 미끄럼 그림 띠
  }

  // 칸 3개: 바닥부터 천장까지 닿는 짙은 회색 문, 칸 사이 회색 타일 벽. 둘째·셋째 칸 문은 조금 열림(숨기 지점)
  const stallDoors: StallDoor[] = [];
  const xs = x1 - 1.55, n = 3, s0 = zp - 0.08, sL = (s0 - iz0) / n;
  for (let i = 0; i <= n; i++) {
    const z = s0 - sL * i;
    if (i > 0 && i < n) { p.push(P('props', at(paint(box(ix1 - xs, ceil - 0.04, 0.06), GRAY_T, 0x7e8082), (xs + ix1) / 2, ceil / 2, z))); }
  }
  for (let i = 0; i < n; i++) {
    const za = s0 - sL * i, zb = za - sL, zc = (za + zb) / 2, dw = 0.78;
    // 문 양옆 앞판
    p.push(P('stall', at(paint(box(0.05, ceil - 0.04, (sL - dw) / 2), STALL, 0x6a7078), xs, ceil / 2, za - (sL - dw) / 4)));
    p.push(P('stall', at(paint(box(0.05, ceil - 0.04, (sL - dw) / 2), STALL, 0x6a7078), xs, ceil / 2, zb + (sL - dw) / 4)));
    // 문 양옆 알루미늄 몰딩(T5-2a): 밤에 짙은 회색 앞판·문·문틈이 한 덩어리로 묻혀 칸 윤곽이 안 읽혔다(Neon 1단계) → 밝은 세로 선 두 줄
    for (const ez of [zc + dw / 2 + 0.008, zc - dw / 2 - 0.008]) p.push(P('stall', at(paint(box(0.06, ceil - 0.06, 0.03), 0xd4d8dc, 0xa8adb3), xs, ceil / 2 - 0.01, ez)));
    const open = i >= 1;   // 둘째·셋째 칸 문이 조금 열림(숨기 지점 2곳 = shared/layout.ts hideSpotsFor wc). 이 문은 따로 움직인다(T3-62)
    const dcy = ceil / 2 - 0.01;
    if (open) {
      stallDoors.push({ spot: i, x: xs, z: zc + STALL_DOOR.HINGE, ajar: STALL_DOOR.AJAR, parts: stallDoorParts(ceil) });
      // 문 양옆 틈: 경첩 쪽은 비워 문틈으로 밖이 보이게(T3-62), 반대쪽만 어두운 판으로 막는다
      p.push(P('props', at(paint(box(0.054, ceil - 0.06, 0.01), 0x24272c), xs, dcy, zc - (dw / 2 - 0.005))));
      walls.push({ a: { x: xs, z: za }, b: { x: xs, z: zc + dw / 2 } }, { a: { x: xs, z: zc - dw / 2 }, b: { x: xs, z: zb } });
      walls.push({ a: { x: xs, z: za }, b: { x: x1, z: za } }, { a: { x: xs, z: zb }, b: { x: x1, z: zb } });
    } else {
      const door = paint(box(0.04, ceil - 0.06, dw - 0.02), 0x8f959f, 0x737982);   // 문은 앞판보다 한 톤 밝게
      // 문 면 디테일(T1-0k, 문 로컬 좌표 = 문 중심 기준 / 복도 쪽 면 x=-0.02): 가로 구분선 3줄 + 하단 킥플레이트 + 당김 손잡이
      const dd: THREE.BufferGeometry[] = [];
      const dwi = dw - 0.05, fx = -0.021, rel = (y: number) => y - dcy;
      for (const y of [0.3, 1.05, ceil - 0.3]) dd.push(paint(box(0.006, 0.012, dwi), 0x4a4f57).translate(fx, rel(y), 0));
      dd.push(paint(box(0.006, 0.16, dwi), 0x9aa0a8, 0x888e96).translate(fx, rel(0.16), 0));
      const hz = dw / 2 - 0.2;
      dd.push(paint(cyl(0.009, 0.009, 0.16, 8), 0xc8cdd2, 0x9aa0a6).translate(fx - 0.025, rel(1.05), hz));
      for (const dy of [-0.06, 0.06]) dd.push(paint(cyl(0.005, 0.005, 0.03, 6).rotateZ(Math.PI / 2), 0x9aa0a6).translate(fx - 0.01, rel(1.05) + dy, hz));
      p.push(P('stall', at(door, xs, dcy, zc)));
      for (const g of dd) p.push(P('props', at(g, xs, dcy, zc)));
      for (const e of [-1, 1]) p.push(P('props', at(paint(box(0.054, ceil - 0.06, 0.01), 0x24272c), xs, ceil / 2 - 0.01, zc + e * (dw / 2 - 0.005))));   // 문틈(r2: 경계 없는 판)
      p.push(P('props', at(paint(rbox(0.03, 0.03, 0.08, 0.008), 0xa8adb3), xs - 0.035, 1.0, zc + dw / 2 - 0.1)));     // 잠금 표시
      p.push(P('props', at(paint(box(0.01, 0.03, 0.03), 0x58b878), xs - 0.052, 1.0, zc + dw / 2 - 0.1)));            // 비어 있음 초록 표시
      walls.push({ a: { x: xs, z: za }, b: { x: xs, z: zb } });
    }
    // 변기 (흰색, 칸 안쪽 벽에 붙음)
    p.push(P('props', at(paint(rbox(0.2, 0.4, 0.4, 0.05), WHITE, 0xd6d5d0), ix1 - 0.12, 0.65, zc)));
    const bowl = cyl(0.19, 0.15, 0.38, 14); bowl.scale(1.25, 1, 1);
    p.push(P('props', at(paint(bowl, WHITE, 0xd6d5d0), ix1 - 0.42, 0.19, zc)));
    p.push(P('props', at(paint(rbox(0.46, 0.03, 0.36, 0.015), 0xeeeeea), ix1 - 0.42, 0.395, zc)));
    p.push(P('props', at(paint(cyl(0.06, 0.06, 0.1, 12).rotateZ(Math.PI / 2), 0xf4f4f0), ix1 - 0.03, 0.75, zc + 0.35)));   // 휴지걸이
  }
  // 안쪽 벽: 핸드드라이어 + 종이 수건함 + 손 씻기 안내 종이(글자 없는 그림 칸) — 빈 벽이 '사람이 쓰는 곳'으로 읽히게
  const bx = ix0 + 1.25;
  p.push(P('props', at(paint(rbox(0.34, 0.42, 0.16, 0.05), 0xeeeeea, 0xc9c8c3), bx, 1.35, iz0 + 0.09)));
  p.push(P('props', at(paint(rbox(0.2, 0.03, 0.08, 0.01), 0x3a3d42), bx, 1.15, iz0 + 0.12)));
  p.push(P('props', at(paint(rbox(0.3, 0.38, 0.12, 0.03), 0xd9dbde, 0xb0b3b8), bx + 0.6, 1.3, iz0 + 0.07)));
  p.push(P('props', at(paint(box(0.2, 0.012, 0.06), 0xf4f2ea), bx + 0.6, 1.11, iz0 + 0.1)));
  // 손 씻기 안내(창틀 아래, r2: 창틀을 덮었다): 그림 칸 3 + 인쇄 줄
  //   T3-74: 손건조기(윗변 1.56, 오른쪽 끝 bx+0.17)와 종이(왼쪽 아래 bx+0.15·1.49)가 겹쳤다 → 종이를 건조기·수건함 사이 위로(아래 1.60, 위 1.94 — 창 아래 2.0과도 떨어짐)
  const nx = bx + 0.31, ny = 1.77;
  p.push(P('props', at(paint(box(0.26, 0.34, 0.005), 0xf3efe2), nx, ny, iz0 + 0.015)));
  for (let k = 0; k < 3; k++) p.push(P('props', at(paint(box(0.07, 0.07, 0.004), [0x7fb2d8, 0x9fcf9a, 0xf2c27a][k]!), nx - 0.08 + k * 0.08, ny + 0.08, iz0 + 0.019)));
  for (let k = 0; k < 4; k++) p.push(P('props', at(paint(box(0.19 - (k % 2) * 0.05, 0.008, 0.004), 0x8a8a8a), nx - (k % 2) * 0.025, ny - 0.02 - k * 0.035, iz0 + 0.019)));
  const light = new THREE.Vector3(ix0 + W * 0.3, ceil - 0.55, iz0 + D * 0.5);
  const highWindow = hw;
  return { parts: p, walls, boxes, light, highWindow, stallDoors };
}
