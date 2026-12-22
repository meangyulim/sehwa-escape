// 학교 가구·소품 (코드 저폴리, 베벨 + 버텍스 컬러). 치수·색은 docs/SPACES.md.
// 각 함수는 로컬 좌표(바닥 중심 원점, 앞 = -x)의 부품 목록을 돌려준다. 키는 materials.ts 이름.
import * as THREE from 'three';
import { PAL } from './palette';
import { rbox, box, cyl, sphere, paint, at, type Batch } from './geo';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paperQuad, PAPER_CELLS } from './paper';

export interface Part { key: string; g: THREE.BufferGeometry }
const P = (key: string, g: THREE.BufferGeometry): Part => ({ key, g });

export function place(batch: Batch, parts: Part[], x: number, y: number, z: number, ry = 0): void {
  const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
  for (const p of parts) batch.add(p.key, p.g.clone().applyMatrix4(m));
}

/** 부품을 하나의 버텍스 컬러 형상으로 합침(인스턴싱용). */
export function mergeColored(parts: Part[]): THREE.BufferGeometry {
  const gs = parts.map((p) => {
    const g = p.g.index ? p.g.toNonIndexed() : p.g;
    if (!g.getAttribute('color')) paint(g, 0xffffff);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    return g;
  });
  const m = mergeGeometries(gs, false);
  if (!m) throw new Error('mergeColored failed');
  return m;
}

const METAL = PAL.metal;
const DESK_LO = new THREE.Color(PAL.desk).multiplyScalar(0.74).getHex();

/** 학생 책상: 상판 크림, 연두 앞판·책 넣는 칸, 회색 철제 다리. 폭(z) 0.65, 깊이(x) 0.5, 높이 0.72. 앞=-x */
export function desk(): Part[] {
  const p: Part[] = [];
  p.push(P('props', at(paint(rbox(0.5, 0.03, 0.66, 0.012), PAL.deskTop), 0, 0.716, 0)));
  p.push(P('props', at(paint(rbox(0.508, 0.018, 0.668, 0.008), PAL.desk, DESK_LO), 0, 0.708, 0)));   // 상판 둘레 연두 몰딩(r2: 상판이 무늬 없는 판으로 보였다)
  p.push(P('props', at(paint(rbox(0.46, 0.012, 0.6, 0.004), 0xd8d0ba), 0, 0.696, 0)));          // 상판 아래 테두리 그림자 쪽
  p.push(P('props', at(paint(rbox(0.025, 0.34, 0.62, 0.008), PAL.desk, DESK_LO), -0.235, 0.52, 0)));       // 앞판 (아래로 어두워짐)
  p.push(P('props', at(paint(rbox(0.44, 0.012, 0.58, 0.004), PAL.desk), 0, 0.57, 0)));            // 책 넣는 칸 바닥
  p.push(P('props', at(paint(rbox(0.44, 0.1, 0.012, 0.004), PAL.desk, DESK_LO), 0, 0.63, 0.29)));
  p.push(P('props', at(paint(rbox(0.44, 0.1, 0.012, 0.004), PAL.desk, DESK_LO), 0, 0.63, -0.29)));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    p.push(P('props', at(paint(cyl(0.013, 0.013, 0.7, 6), METAL), sx * 0.21, 0.35, sz * 0.29)));
  }
  for (const sz of [-1, 1]) p.push(P('props', at(paint(cyl(0.01, 0.01, 0.42, 6), METAL), 0, 0.12, sz * 0.29, 0, 0, Math.PI / 2)));
  p.push(P('props', at(paint(cyl(0.006, 0.006, 0.05, 5), 0x8a8f96), 0.0, 0.6, 0.34, 0, Math.PI / 2)));  // 가방 고리
  return p;
}

/** 학생 의자: 연두 좌판·등받이, 철제 다리. 좌판 높이 0.43. 책상 뒤(+x)에 놓는다. */
export function chair(): Part[] {
  const p: Part[] = [];
  p.push(P('props', at(paint(rbox(0.4, 0.025, 0.4, 0.012), PAL.desk), 0, 0.43, 0)));
  p.push(P('props', at(paint(rbox(0.025, 0.28, 0.38, 0.012), PAL.desk, DESK_LO), 0.19, 0.7, 0, 0, 0, -0.08)));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    p.push(P('props', at(paint(cyl(0.011, 0.011, 0.43, 6), METAL), sx * 0.17, 0.215, sz * 0.17)));
  }
  for (const sz of [-1, 1]) p.push(P('props', at(paint(cyl(0.01, 0.01, 0.36, 6), METAL), 0.18, 0.57, sz * 0.17, 0, 0, -0.08)));
  return p;
}

/** 교탁 (숨기 지점). 나무색, 앞=-x(학생 쪽은 +x) */
export function podium(): Part[] {
  return [
    P('props', at(paint(rbox(0.6, 1.0, 1.1, 0.02), PAL.doorWood, 0x7d5d3f), 0, 0.5, 0)),
    P('props', at(paint(rbox(0.66, 0.035, 1.16, 0.012), 0xc9a27a), 0, 1.02, 0)),
    P('props', at(paint(rbox(0.02, 0.6, 0.9, 0.008), 0x9a7450), 0.31, 0.55, 0)),
  ];
}

/** 칠판 4×1.2 + 알루미늄 틀 + 분필받이. 벽면(x=0)에 붙고 +x를 향한다. */
export function blackboard(): Part[] {
  const fr = 0xb9bcc0;
  return [
    P('board', at(box(0.02, 1.2, 4.04), 0.012, 1.5, 0)),   // 옆 틀 안쪽(±2.02)까지 — 4.0 이면 2cm 틈으로 벽이 보였다(T5-73)
    P('props', at(paint(rbox(0.04, 0.04, 4.08, 0.01), fr), 0.02, 2.12, 0)),
    P('props', at(paint(rbox(0.04, 0.04, 4.08, 0.01), fr), 0.02, 0.88, 0)),
    P('props', at(paint(rbox(0.04, 1.24, 0.04, 0.01), fr), 0.02, 1.5, 2.04)),
    P('props', at(paint(rbox(0.04, 1.24, 0.04, 0.01), fr), 0.02, 1.5, -2.04)),
    // T5-24: 분필받이는 판·틀 맨 아래(아랫틀 밑면 0.86)에 윗면을 붙여 아래로 매단다 — 윗면 0.86, 두께 0.025
    P('props', at(paint(rbox(0.1, 0.025, 3.9, 0.008), fr), 0.06, 0.8475, 0)),                 // 분필받이
    P('props', at(paint(rbox(0.03, 0.012, 0.012, 0.003), 0xf2f0e8), 0.07, 0.866, 0.6)),       // 분필(받이 윗면 위)
    P('props', at(paint(rbox(0.03, 0.012, 0.012, 0.003), 0xf2c94c), 0.08, 0.866, 0.75, 0.4)),
    P('props', at(paint(rbox(0.06, 0.05, 0.14, 0.01), 0x4a4f58, 0x8a6a4a), 0.07, 0.885, -1.2)),  // 칠판지우개
  ];
}

/** 스마트TV형 전자칠판 1.6×0.9 (검은 화면) + 대기 LED */
export function smartTV(): Part[] {
  return [
    P('props', at(paint(rbox(0.06, 0.96, 1.66, 0.02), 0x1a1d22), 0.03, 1.55, 0)),
    P('screen', at(box(0.01, 0.88, 1.58), 0.065, 1.55, 0)),
    P('props', at(paint(rbox(0.3, 0.7, 0.5, 0.02), 0x2a2e35), 0.18, 0.35, 0)),              // 받침 장
    P('ledRed', at(box(0.01, 0.012, 0.012), 0.065, 1.08, 0.7)),
  ];
}

/** 벽시계: 흰 판, 검은 테, 시·분침. (h, m) 시각 */
export function clock(hh: number, mm: number): Part[] {
  const p: Part[] = [
    P('props', at(paint(cyl(0.16, 0.16, 0.04, 20), 0x24272c), 0.02, 0, 0, 0, 0, Math.PI / 2)),
    P('props', at(paint(cyl(0.14, 0.14, 0.045, 20), 0xf4f1ea), 0.025, 0, 0, 0, 0, Math.PI / 2)),
  ];
  const ha = ((hh % 12) + mm / 60) / 12 * Math.PI * 2, ma = mm / 60 * Math.PI * 2;
  const hand = (len: number, w: number, a: number) => {
    const g = paint(box(0.006, len, w), 0x15171a); g.translate(0, len / 2 - 0.015, 0); g.rotateX(-a); g.translate(0.05, 0, 0); return g;
  };
  p.push(P('props', hand(0.075, 0.012, ha)), P('props', hand(0.11, 0.008, ma)));
  return p;
}

/** 교실 뒤 사물함 (SPACES classroom v0.2): 2단 × n칸, 칸 폭 cw. 나무무늬 문 + 은색 세로 손잡이 + 문 위쪽 파란 원형 번호표. 벽면(x=0)에 등을 대고 +x를 향함 */
export function classLockers(n: number, cw: number): Part[] {
  const p: Part[] = [];
  const W = n * cw, D = 0.45, H = 0.9;
  const WOOD = 0xc39a6b, WOOD_D = 0xa47c52;
  p.push(P('props', at(paint(rbox(D, 0.1, W, 0.01), 0x6d5a44), D / 2, 0.05, 0)));
  p.push(P('props', at(paint(rbox(D, H, W, 0.015), 0xb08a60, 0x8c6c4a), D / 2, 0.1 + H / 2, 0)));
  for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) {
    const z = -W / 2 + cw * (i + 0.5), y = 0.1 + 0.03 + r * (H / 2) + (H / 2 - 0.05) / 2;
    const tone = (i * 7 + r * 3) % 5 === 0 ? 0xb88f62 : WOOD;
    p.push(P('props', at(paint(rbox(0.02, H / 2 - 0.06, cw - 0.03, 0.006), tone, WOOD_D), D + 0.006, y, z)));
    p.push(P('props', at(paint(rbox(0.014, 0.12, 0.016, 0.005), 0xc9ced4, 0x9aa0a6), D + 0.024, y - 0.02, z + cw / 2 - 0.06)));   // 은색 세로 손잡이
    p.push(P('props', at(paint(cyl(0.024, 0.024, 0.006, 14), 0x2f6fd0).rotateZ(Math.PI / 2), D + 0.02, y + (H / 2 - 0.06) / 2 - 0.05, z)));   // 파란 원형 번호표
    p.push(P('props', at(paint(box(0.002, 0.014, 0.02), 0xf4f6fa), D + 0.0235, y + (H / 2 - 0.06) / 2 - 0.05, z)));                         // 번호 자리(흰 글씨 느낌)
  }
  return p;
}

/** 사물함 문에 거는 4자리 번호 자물쇠 + 걸쇠(T5-12, 첫 퍼즐 '사물함 자물쇠'가 어느 칸인지 보이게).
 *  원점 = 문 앞면의 걸쇠 뿌리, 앞 = +x(classLockers 와 같은 로컬). 실물(5×7cm)보다 약 1.75배 — 태블릿 3m에서 읽히는 크기.
 *  놋쇠 몸통 + 은색 고리 + 앞면 검은 다이얼 4개(흰 눈금)라 나무 문·파란 번호표와 색으로 갈린다. 단서 빛(#FFC878)이 비춘다 */
export function comboPadlock(): Part[] {
  const BRASS = 0xd6a043, BRASS_D = 0x9a6a22, STEEL = 0xd4d8de, STEEL_D = 0x8e949c;
  const p: Part[] = [
    P('props', at(paint(rbox(0.012, 0.05, 0.034, 0.004), STEEL, STEEL_D), 0.006, 0.0, 0)),                 // 걸쇠 판(문에 붙음)
    P('props', at(paint(box(0.026, 0.008, 0.01), STEEL, STEEL_D), 0.018, 0.004, 0)),                         // 걸쇠 눈(문 앞으로 나온 쇠, 고리가 지나간다)
    // U자 고리: 반원 + 두 다리(몸통 속으로)
    P('props', at(paint(new THREE.TorusGeometry(0.02, 0.0055, 6, 14, Math.PI).rotateY(Math.PI / 2), STEEL, STEEL_D), 0.026, -0.012, 0)),
    P('props', at(paint(cyl(0.0055, 0.0055, 0.03, 6), STEEL, STEEL_D), 0.026, -0.027, 0.02)),
    P('props', at(paint(cyl(0.0055, 0.0055, 0.03, 6), STEEL, STEEL_D), 0.026, -0.027, -0.02)),
    P('props', at(paint(rbox(0.032, 0.075, 0.068, 0.008), BRASS, BRASS_D), 0.026, -0.078, 0)),             // 몸통
  ];
  // 앞면 다이얼 4개: 검은 바퀴 칸 + 가운데 흰 숫자 눈금 + 칸 사이 놋쇠 살
  for (let k = 0; k < 4; k++) {
    const z = -0.0225 + k * 0.015;
    p.push(P('props', at(paint(box(0.006, 0.026, 0.012), 0x17191d), 0.044, -0.088, z)));
    p.push(P('props', at(paint(box(0.002, 0.006, 0.006), 0xf2efe6), 0.0475, -0.088, z)));
  }
  p.push(P('props', at(paint(box(0.003, 0.004, 0.06), 0x5a3e18), 0.0425, -0.07, 0)));   // 다이얼 창 위 테두리(그늘선)
  for (const q of p) q.g.scale(1.25, 1.25, 1.25);   // 실물의 약 1.75배(3m 거리 20px 넘게)
  return p;
}

/** 청소도구함 (숨기 지점): 회색 철제 양문, 0.8×1.8×0.45. 앞면 = +x(벽면 x=0).
 *  doors=false: 몸통 + 열렸을 때 보이는 어두운 안쪽만(문짝은 cabinetLeaf 로 따로 돌린다, T3-71 은신처 열기) */
export function cleaningCabinet(doors = true): Part[] {
  const p: Part[] = [P('props', at(paint(rbox(0.45, 1.8, 0.8, 0.015), 0x9aa0a6, 0x7c8288), 0.225, 0.9, 0))];
  if (!doors) {
    // 안쪽: 어두운 판(바깥만 보는 한 면 — 안에 숨은 눈에는 안 보인다) + 뒷벽에 기댄 대걸레·파란 양동이(이야기 소품, 문이 열리면 보인다).
    //  소품은 안쪽 깊이 0.12m 안에 둔다(숨은 눈 = 앞면에서 약 0.2m 안, 시야를 가리지 않게)
    p.push(P('props', at(paint(new THREE.PlaneGeometry(0.77, 1.68), 0x1a1d22, 0x0e1014), 0.4515, 0.9, 0, Math.PI / 2)));
    p.push(P('props', at(paint(cyl(0.012, 0.012, 1.3, 6), 0xb08a5c), 0.06, 0.7, 0.24, 0, 0, 0.06)));
    p.push(P('props', at(paint(rbox(0.05, 0.14, 0.22, 0.01), 0xc9c4b8, 0x8a857a), 0.08, 0.08, 0.24)));
    p.push(P('props', at(paint(rbox(0.22, 0.24, 0.22, 0.02), 0x3a78d8, 0x2a5aa8), 0.13, 0.12, -0.2)));   // 파란 양동이
    return p;
  }
  for (const s of [1, -1] as const) for (const q of cabinetLeaf(s)) { q.g.translate(0.45, 0, s * CAB_LEAF.HINGE); p.push(q); }
  return p;
}

/** 도구함 문짝 하나: 경첩 = 원점, 문짝은 경첩에서 −side·z 쪽으로 뻗는다(side 1 = +z 경첩). 바깥면 = +x */
export const CAB_LEAF = { HINGE: 0.397, W: 0.394, WIDE: 1.85 } as const;
export function cabinetLeaf(side: 1 | -1): Part[] {
  const W = CAB_LEAF.W, zc = -side * W / 2;
  return [
    P('props', at(paint(rbox(0.012, 1.7, W, 0.003), 0x9ca2a8, 0x7e848a), 0.006, 0.9, zc)),
    P('props', at(paint(rbox(0.02, 0.12, 0.02, 0.005), 0x3a3f47), 0.02, 1.05, -side * (W - 0.05))),
    ...[0, 1, 2, 3, 4].map((i) => P('props', at(paint(box(0.005, 0.012, 0.26), 0x6a7077), 0.0125, 1.55 - i * 0.03, zc))),
  ];
}

/** 게시판 (코르크 + 종이 몇 장). 벽면(x=0)에서 +x. 종이 색은 바랜 파스텔 (포스터 그림은 Codex posters-atlas 대기) */
export function bulletin(w: number, h: number, seed = 1): Part[] {
  const p: Part[] = [
    P('props', at(paint(rbox(0.03, h + 0.06, w + 0.06, 0.01), 0x8a6a4a), 0.015, 0, 0)),
    P('props', at(paint(box(0.02, h, w), 0xb08a5c), 0.025, 0, 0)),
  ];
  // 인쇄물은 paper.ts 아틀라스(시간표·가정통신문·급식표…)를 칸마다 골라 붙인다. 버텍스 컬러 = 바랜 정도
  const fade = [0xffffff, 0xf3ecdc, 0xe9eef4, 0xf6efe6];
  let s = seed;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const n = Math.max(2, Math.round(w * 2.2));
  for (let i = 0; i < n; i++) {
    const pw = 0.21 + rnd() * 0.06, ph = pw * (340 / 256);
    const z = -w / 2 + (i + 0.5) * (w / n) + (rnd() - 0.5) * 0.08, y = (rnd() - 0.5) * (h - ph) * 0.7;
    const cellIdx = (seed * 3 + i * 5) % PAPER_CELLS;
    const g = paint(paperQuad(cellIdx, pw, ph), fade[i % fade.length]!);
    g.rotateX((rnd() - 0.5) * 0.08);
    p.push(P('paper', at(g, 0.037, y, z)));
    p.push(P('props', at(paint(sphere(0.008, 6, 4), [0xd04040, 0x3a78d8, 0xf2c94c][i % 3]!), 0.042, y + ph / 2 - 0.02, z)));
  }
  return p;
}

/** 형광등. 천장에 붙음. 길이 방향 = x. 확산판은 'lampTube'(밤 꺼짐 / 낮 켜짐). 정점색 r = 등마다 다른 씨앗(전환 때 꺼지는 순서) */
let lampSeed = 0;
export function fluorescent(len: number): Part[] {
  const seed = ((lampSeed++ * 0.618034) % 1) * 0.96 + 0.02;
  return [
    P('props', at(paint(rbox(len, 0.06, 0.22, 0.01), 0xdedad2), 0, -0.03, 0)),
    P('lampTube', at(paint(box(len - 0.06, 0.012, 0.16), new THREE.Color(seed, seed, seed)), 0, -0.065, 0)),
  ];
}

/** 비상구 유도등 (천장 매달림 또는 벽). 양면, 길이 방향 = z. 탈출 방향 화살표는 흰 막대 조합 */
export function exitSign(dir: 1 | -1 = 1): Part[] {
  const p: Part[] = [
    P('props', at(paint(rbox(0.06, 0.16, 0.42, 0.01), 0xe6e6e0), 0, 0, 0)),
    P('exitGlow', at(box(0.066, 0.13, 0.39), 0, 0, 0)),
  ];
  for (const sx of [-1, 1]) {
    const x = sx * 0.035;
    p.push(P('exitWhite', at(box(0.004, 0.02, 0.12), x, 0, 0.06 * dir)));
    p.push(P('exitWhite', at(box(0.004, 0.02, 0.06), x, 0.018, 0.1 * dir, 0, dir * 0.75)));
    p.push(P('exitWhite', at(box(0.004, 0.02, 0.06), x, -0.018, 0.1 * dir, 0, -dir * 0.75)));
    p.push(P('exitWhite', at(sphere(0.02, 8, 6).scale(0.2, 1, 1), x, 0.03, -0.1 * dir)));
    p.push(P('exitWhite', at(box(0.004, 0.05, 0.03), x, -0.01, -0.1 * dir)));
  }
  return p;
}

/** 교실 미닫이문 0.98×2.05: 나무 + 상부 유리창. open = 옆으로 밀린 거리(m). 길이 방향 = x */
export function slidingDoor(): Part[] {
  const w = 0.98, h = 2.05, t = 0.04;
  return [
    P('props', at(paint(rbox(w, 1.1, t, 0.01), PAL.doorWood, 0x8c6a48), 0, 0.55, 0)),
    P('props', at(paint(rbox(0.1, h - 1.1, t, 0.01), PAL.doorWood), -w / 2 + 0.05, 1.1 + (h - 1.1) / 2, 0)),
    P('props', at(paint(rbox(0.1, h - 1.1, t, 0.01), PAL.doorWood), w / 2 - 0.05, 1.1 + (h - 1.1) / 2, 0)),
    P('props', at(paint(rbox(w, 0.1, t, 0.01), PAL.doorWood), 0, h - 0.05, 0)),
    P('glass', at(box(w - 0.2, h - 1.2, 0.01), 0, 1.1 + (h - 1.2) / 2, 0)),
    P('props', at(paint(rbox(0.03, 0.18, 0.05, 0.01), 0x6a7078), -w / 2 + 0.08, 1.0, 0)),
  ];
}

/** 화장실 문 (닫힘) 0.9×2.05, 연회색 */
export function wcDoor(): Part[] {
  return [
    P('props', at(paint(rbox(0.9, 2.05, 0.05, 0.012), 0xa9bcc6, 0x8ea2ad), 0, 1.025, 0)),
    P('props', at(paint(box(0.86, 0.22, 0.056), 0x7d8f99), 0, 0.13, 0)),                       // 발판
    ...[0, 1, 2, 3, 4].map((i) => P('props', at(paint(box(0.5, 0.012, 0.058), 0x6f8089), 0, 0.32 + i * 0.03, 0))),  // 통풍 그릴
    P('props', at(paint(rbox(0.04, 0.04, 0.16, 0.01), 0x8a9098), 0.34, 1.0, 0.04)),
    P('props', at(paint(rbox(0.04, 0.04, 0.16, 0.01), 0x8a9098), 0.34, 1.0, -0.04)),
  ];
}

/** 창틀: 폭 w, 높이 h, 세로 살 nv개 칸, 가로 살 위치(비율) */
export function windowFrame(w: number, h: number, nv: number, transoms: number[], t = 0.06): Part[] {
  const p: Part[] = [];
  const f = PAL.frame, s = 0.045;
  p.push(P('props', at(paint(rbox(w, s, t, 0.006), f), 0, s / 2, 0)));
  p.push(P('props', at(paint(rbox(w, s, t, 0.006), f), 0, h - s / 2, 0)));
  for (let i = 0; i <= nv; i++) p.push(P('props', at(paint(rbox(s, h, t, 0.006), f), -w / 2 + (w * i) / nv + (i === 0 ? s / 2 : i === nv ? -s / 2 : 0), h / 2, 0)));
  for (const tr of transoms) p.push(P('props', at(paint(rbox(w, s * 0.8, t, 0.006), f), 0, h * tr, 0)));
  p.push(P('glass', at(box(w - 0.02, h - 0.02, 0.008), 0, h / 2, 0)));
  return p;
}

/** 흰 블라인드: 폭 w, 내려온 길이 drop, 살 각도 tilt(0=수평 열림, 1.3=거의 닫힘). 길이 방향 = x, 창은 +z쪽 */
export function blinds(w: number, drop: number, tilt: number): Part[] {
  const p: Part[] = [P('props', at(paint(rbox(w + 0.04, 0.05, 0.06, 0.01), PAL.blind), 0, 0, 0))];
  const gap = 0.045;
  const n = Math.floor(drop / gap);
  const slat = mergeColored([P('props', paint(box(w, 0.004, 0.048), PAL.blind))]);
  for (let i = 0; i < n; i++) {
    const g = slat.clone(); g.rotateX(tilt); g.translate(0, -0.05 - i * gap, 0);
    p.push(P('props', g));
  }
  p.push(P('props', at(paint(rbox(w + 0.02, 0.025, 0.05, 0.008), PAL.blind), 0, -0.06 - n * gap, 0)));
  return p;
}

/** 복도 사물함 한 칸 묶음: 폭 0.9 × 높이 1.8 × 깊이 0.45, 문 2단. 벽(x=0)에서 +x */
export function corridorLocker(): Part[] {
  const p: Part[] = [P('props', at(paint(rbox(0.45, 1.8, 0.9, 0.012), PAL.corrLocker, 0xa9a496), 0.225, 0.9, 0))];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) {
    const y = 0.15 + r * 0.56 + 0.27, z = -0.225 + c * 0.45;
    p.push(P('props', at(paint(rbox(0.015, 0.52, 0.42, 0.004), r === 1 && c === 0 ? 0xc0bbac : PAL.corrLocker), 0.455, y, z)));
    p.push(P('props', at(paint(box(0.008, 0.06, 0.012), 0x55595f), 0.467, y + 0.1, z + 0.16)));
    for (let v = 0; v < 3; v++) p.push(P('props', at(paint(box(0.004, 0.008, 0.16), 0x8f8b80), 0.464, y + 0.2 - v * 0.022, z - 0.06)));
  }
  return p;
}

/** 반 팻말 (흰 판 0.3×0.15). 글자 면은 별도 텍스처 평면 */
export function classPlate(): Part[] {
  return [P('props', at(paint(rbox(0.32, 0.16, 0.02, 0.006), 0xf4f2ee), 0, 0, 0))];
}

// ---- 이야기 소품 (ART 2절 3번) ----
/** 펼친 문제집 + 샤프 */
export function workbook(): Part[] {
  const a = paint(rbox(0.2, 0.012, 0.26, 0.003), 0xf6f2e6); a.rotateZ(0.05); a.translate(-0.1, 0.006, 0);
  const b = paint(rbox(0.2, 0.012, 0.26, 0.003), 0xf6f2e6); b.rotateZ(-0.05); b.translate(0.1, 0.006, 0);
  const cover = paint(rbox(0.42, 0.006, 0.27, 0.002), 0x3a78d8); cover.translate(0, 0.001, 0);
  const pen = paint(cyl(0.004, 0.004, 0.14, 6), 0xe0463c); pen.rotateZ(Math.PI / 2); pen.rotateY(0.6); pen.translate(0.12, 0.02, 0.05);
  const lines: Part[] = [];
  for (let i = 0; i < 7; i++) {
    const l = paint(box(0.14, 0.0015, 0.004), 0x9aa0b0); l.translate(-0.1, 0.0135 + 0.007 * (-0.05), -0.09 + i * 0.03); lines.push(P('props', l));
  }
  return [P('props', cover), P('props', a), P('props', b), P('props', pen), ...lines];
}

/** 의자 등받이에 걸친 체육복 상의 (회색) */
export function gymJacket(): Part[] {
  const c = 0x8d9298, d = 0x6f747a;
  return [
    P('props', at(paint(rbox(0.06, 0.32, 0.36, 0.03), c, d), 0.23, 0.68, 0, 0, 0, -0.08)),
    P('props', at(paint(rbox(0.12, 0.04, 0.38, 0.02), c), 0.21, 0.86, 0)),
    P('props', at(paint(rbox(0.05, 0.22, 0.34, 0.025), d), 0.15, 0.73, 0, 0, 0, 0.05)),
    P('props', at(paint(capsule2(0.035, 0.42), c), 0.27, 0.6, 0.2, 0, 0.2, 0)),
    P('props', at(paint(box(0.004, 0.18, 0.004), 0x3a78d8), 0.2, 0.76, 0.0)),
  ];
}
function capsule0(r: number, l: number): THREE.BufferGeometry { return new THREE.CapsuleGeometry(r, l, 3, 10); }
function capsule2(r: number, l: number): THREE.BufferGeometry { return new THREE.CapsuleGeometry(r, l, 3, 8); }

/** 물병 */
export function bottle(): Part[] {
  return [
    P('props', at(paint(cyl(0.035, 0.035, 0.2, 10), 0x7fc4d8, 0x5aa0b8), 0, 0.1, 0)),
    P('props', at(paint(cyl(0.022, 0.03, 0.03, 10), 0x2a2e35), 0, 0.215, 0)),
  ];
}

/** 책상 고리에 건 가방 */
export function bag(color: number): Part[] {
  return [
    P('props', at(paint(rbox(0.12, 0.32, 0.28, 0.04), color, new THREE.Color(color).multiplyScalar(0.7).getHex()), 0, 0, 0)),
    P('props', at(paint(rbox(0.04, 0.12, 0.2, 0.02), new THREE.Color(color).multiplyScalar(0.85).getHex()), -0.07, -0.05, 0)),
  ];
}

/** 실내화 한 짝 (앞이 -x): 둥근 밑창 + 발등 덮개 + 뒤꿈치. 학교 실내화(흰색, 발등 고무 띠) */
export function slipper(): Part[] {
  const sole = rbox(0.25, 0.022, 0.095, 0.01, 2);
  const toe = sphere(0.055, 10, 6); toe.scale(1.25, 0.62, 0.95);
  return [
    P('props', at(paint(sole, 0xd9d6cc, 0xb8b4aa), 0, 0.011, 0)),
    P('props', at(paint(toe, 0xf4f3ee, 0xe2e0da), -0.055, 0.03, 0)),
    P('props', at(paint(rbox(0.05, 0.03, 0.098, 0.012), 0x3a78d8), -0.005, 0.042, 0)),     // 발등 파란 고무 띠
    P('props', at(paint(rbox(0.04, 0.045, 0.09, 0.015), 0xf0efe8), 0.1, 0.038, 0)),
  ];
}

/** 대걸레 + 물통 (청소 당번 흔적). 걸레 자루는 벽에 기대 둔다 */
export function mopBucket(): Part[] {
  const bucket = cyl(0.15, 0.12, 0.26, 14);
  const handle = cyl(0.012, 0.012, 1.35, 6); handle.rotateZ(0.16);
  const head = rbox(0.12, 0.06, 0.32, 0.03, 2);
  return [
    P('props', at(paint(bucket, 0x4a7fb8, 0x355f8c), 0, 0.13, 0)),
    P('props', at(paint(new THREE.TorusGeometry(0.15, 0.008, 4, 16).rotateX(Math.PI / 2), 0x3a6a9c), 0, 0.26, 0)),
    P('props', at(paint(new THREE.TorusGeometry(0.11, 0.004, 4, 12, Math.PI), 0x8a9098), 0, 0.26, 0, 0, 0)),
    P('metal', at(handle, 0.28, 0.72, 0.2)),
    // 걸레 머리는 자루 아래 끝(x 0.39)에 붙는다: 이음쇠 + 바닥에 눌린 회백 천 뭉치(r2: 자루와 떨어진 흰 상자로 보였다)
    P('props', at(paint(cyl(0.02, 0.025, 0.06, 8), 0x5a6068), 0.385, 0.075, 0.2)),
    P('props', at(paint(head, 0xb9b3a4, 0x8a8478), 0.39, 0.035, 0.2, 0, 0, 0)),
  ];
}

/** 의자 등받이에 걸친 무릎 담요 (STORY B0: 엎드려 자던 흔적). 체크무늬는 버텍스 색 두 겹 */
export function blanket(color = 0xc9a0a0): Part[] {
  const dark = new THREE.Color(color).multiplyScalar(0.7).getHex();
  // r2: 평판 두 장이 각진 덩어리로 보였다 → 등받이 위 둥근 접힘 + 앞뒤로 흘러내린 주름(굵기가 다른 캡슐 여러 개가 겹친 천)
  const p: Part[] = [P('props', at(paint(capsule0(0.045, 0.46), color), 0.2, 0.86, 0, 0, Math.PI / 2, 0))];
  const folds = [[-0.17, 0.05, 0.36], [-0.06, 0.06, 0.42], [0.05, 0.055, 0.38], [0.16, 0.05, 0.33]] as const;
  for (const [z, r, len] of folds) {
    p.push(P('props', at(paint(capsule0(r, len), color, dark), 0.245, 0.86 - len / 2 - 0.02, z, 0, 0, -0.07)));      // 등 쪽
    p.push(P('props', at(paint(capsule0(r * 0.9, len * 0.6), color, dark), 0.16, 0.86 - len * 0.3 - 0.02, z * 0.95, 0, 0, 0.12)));   // 앞쪽(짧게)
  }
  p.push(P('props', at(paint(capsule0(0.018, 0.46), 0xf0e6d8), 0.27, 0.48, 0, 0, Math.PI / 2, 0)));   // 끝단 술 띠
  return p;
}
