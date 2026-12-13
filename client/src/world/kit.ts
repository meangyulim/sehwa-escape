// 방 꾸밈 공통 부품(T3-46): 여러 방이 나눠 쓰는 작은 가구·가전·표지. 모두 art 의 박스·원기둥 조합(새 화풍 없음).
// 좌표 약속은 art/props.ts 와 같다: 원점 = 바닥 가운데, 앞 = -x. 벽에 거는 것(wall*)은 원점 = 벽 면 위 가운데(벽이 +x 쪽)이고 y 는 절대 높이.
// 글자·로고·얼굴은 넣지 않는다(색면·선만). 불빛은 기존 발광 재질 키(exitGlow 초록 · moonGlow 차가운 흰 · ledRed 붉은 점)만 쓴다.
import * as THREE from 'three';
import { box, rbox, cyl, paint, at } from '../art/geo';
import type * as P from '../art/props';

const part = (key: string, g: THREE.BufferGeometry): P.Part => ({ key, g });
const pp = (g: THREE.BufferGeometry, c: number, bottom?: number): P.Part => part('props', paint(g, c, bottom));
/** 로컬 위치만 옮겨 칠한 상자 한 개 */
const bx = (w: number, h: number, d: number, c: number, x: number, y: number, z: number, bottom?: number): P.Part => pp(at(box(w, h, d), x, y, z), c, bottom);
const lit = (key: 'exitGlow' | 'moonGlow' | 'ledRed', s: number, x: number, y: number, z: number): P.Part => part(key, at(box(0.012, s, s), x, y, z));
export const darker = (c: number, k = 0.72): number => new THREE.Color(c).multiplyScalar(k).getHex();

/** 벽걸이 TV(검은 판 + 대기 붉은 점). 원점 = 벽 면, 높이 1.5 가운데. w = 화면 폭 */
export function wallTV(w = 1.3): P.Part[] {
  const h = w * 0.56, y = 1.5;
  return [
    pp(at(rbox(0.04, h + 0.05, w + 0.05, 0.01), -0.02, y, 0), 0x16181c),
    part('screen', at(box(0.008, h, w), -0.046, y, 0)),
    lit('ledRed', 0.014, -0.05, y - h / 2 - 0.015, w / 2 - 0.06),
  ];
}

/** 서 있는 정수기: 흰 몸 + 파란·붉은 꼭지 + 물받이 + 파란 LED(원점 = 바닥 가운데) */
export function waterPurifier(): P.Part[] {
  return [
    pp(at(rbox(0.34, 1.0, 0.3, 0.02), 0, 0.5, 0), 0xe8eaec, 0xcfd3d6),
    bx(0.02, 0.16, 0.2, 0x2f4f7a, -0.171, 0.92, 0),                    // 상단 조작판(짙은 청색)
    bx(0.05, 0.035, 0.04, 0x3a7ad0, -0.19, 0.78, -0.06),               // 냉수 꼭지
    bx(0.05, 0.035, 0.04, 0xd04a3a, -0.19, 0.78, 0.06),                // 온수 꼭지
    bx(0.12, 0.02, 0.22, 0x5a6068, -0.17, 0.7, 0),                     // 물받이
    bx(0.01, 0.4, 0.24, 0xd7dadd, -0.171, 0.3, 0),                     // 아랫 문
    lit('moonGlow', 0.022, -0.176, 0.95, 0.09),                        // 파란 LED(차가운 점)
  ];
}

/** 작은 냉장고(원점 = 바닥 가운데). 문틈에 흰 줄 */
export function miniFridge(): P.Part[] {
  return [
    pp(at(rbox(0.5, 0.88, 0.5, 0.02), 0, 0.44, 0), 0xdfe2e4, 0xc4c8cc),
    bx(0.006, 0.006, 0.46, 0x9aa0a6, -0.252, 0.66, 0),                 // 냉동 칸 줄눈
    bx(0.02, 0.16, 0.02, 0x8a9096, -0.262, 0.76, 0.2),                 // 손잡이 위
    bx(0.02, 0.28, 0.02, 0x8a9096, -0.262, 0.4, 0.2),                  // 손잡이 아래
    part('moonGlow', at(box(0.006, 0.5, 0.008), -0.254, 0.36, -0.24)), // 문틈으로 새는 차가운 흰 줄
  ];
}

/** 전자레인지(원점 = 올려 둘 면의 가운데) */
export function microwave(): P.Part[] {
  return [
    pp(at(rbox(0.36, 0.26, 0.5, 0.012), 0, 0.13, 0), 0xdadcde, 0xc2c5c8),
    bx(0.01, 0.2, 0.32, 0x24282e, -0.182, 0.13, -0.05),                // 어두운 유리 문
    bx(0.01, 0.2, 0.1, 0xb6bac0, -0.182, 0.13, 0.19),                  // 조작판
    bx(0.01, 0.025, 0.05, 0x2a2e35, -0.188, 0.19, 0.19),
  ];
}

/** 커피포트 + 머그 쟁반(원점 = 올려 둘 면의 가운데) */
export function mugTray(): P.Part[] {
  const p: P.Part[] = [
    pp(at(rbox(0.3, 0.02, 0.4, 0.008), 0, 0.01, 0), 0x3f444c),
    pp(at(cyl(0.065, 0.075, 0.2, 10), 0.02, 0.12, -0.12), 0xe8e6e0, 0xcfccc4),   // 전기포트
    bx(0.02, 0.1, 0.02, 0x2a2e35, 0.08, 0.14, -0.12),
  ];
  [0xd9776c, 0x7f9fd0, 0xf1e6d2].forEach((c, k) => p.push(pp(at(cyl(0.032, 0.028, 0.08, 8), -0.04 + (k % 2) * 0.1, 0.06, 0.04 + k * 0.1), c)));
  return p;
}

/** 서버 랙(작은 것, 높이 1.5): 검은 틀 + 어두운 장비 줄 + 초록·파란 LED 점. 앞 = -x */
export function serverRack(): P.Part[] {
  const H = 1.5, W = 0.62, D = 0.8;
  const p: P.Part[] = [
    pp(at(box(0.03, H, W), D / 2 - 0.015, H / 2 + 0.04, 0), 0x181a1e),                       // 뒤판
    pp(at(box(D, H, 0.03), 0, H / 2 + 0.04, -W / 2 + 0.015), 0x1b1d21),                      // 옆판
    pp(at(box(D, H, 0.03), 0, H / 2 + 0.04, W / 2 - 0.015), 0x1b1d21),
    pp(at(box(D, 0.03, W), 0, H + 0.055, 0), 0x202328),                                     // 윗판
    pp(at(box(D, 0.06, W), 0, 0.03, 0), 0x131518),                                          // 바닥 받침
  ];
  const nU = 11;
  for (let k = 0; k < nU; k++) {
    const y = 0.16 + k * 0.125;
    const kind = k % 4;
    p.push(bx(0.05, 0.1, W - 0.1, kind === 2 ? 0x34383f : 0x262a30, -D / 2 + 0.05, y, 0));  // 장비(1U 느낌)
    p.push(bx(0.006, 0.012, W - 0.2, 0x0e1012, -D / 2 + 0.077, y + 0.03, 0));               // 환기 줄
    // LED 점: 초록은 늘, 파란은 가끔 — 줄마다 위치를 달리해 '살아 있는' 무늬
    const nl = 2 + (k % 3);
    for (let j = 0; j < nl; j++) {
      const z = -W / 2 + 0.11 + j * 0.05 + (k % 2) * 0.02;
      p.push(lit(j === 1 && k % 3 !== 2 ? 'moonGlow' : 'exitGlow', 0.018, -D / 2 + 0.082, y - 0.02, z));
    }
  }
  p.push(part('glass', at(box(0.012, H - 0.04, W - 0.06), -D / 2 + 0.01, H / 2 + 0.04, 0)));  // 앞 유리문
  return p;
}

/** 태블릿·노트북 충전 카트(원점 = 바닥 가운데, 폭 z 0.8). 앞 윗면에 초록 충전 줄 */
export function chargeCart(col = 0x8c98a4, laptops = false): P.Part[] {
  const p: P.Part[] = [
    pp(at(rbox(0.5, 0.82, 0.8, 0.015), 0, 0.5, 0), col, darker(col, 0.8)),
    pp(at(rbox(0.54, 0.04, 0.84, 0.012), 0, 0.93, 0), darker(col, 1.15)),                  // 윗판
    bx(0.012, 0.06, 0.74, 0x24282e, -0.256, 0.86, 0),                                      // 앞 슬롯 띠
    part('exitGlow', at(box(0.008, 0.016, 0.7), -0.262, 0.835, 0)),                        // 초록 충전 줄
    bx(0.012, 0.012, 0.7, darker(col, 0.65), -0.256, 0.58, 0),                             // 문 줄눈
    bx(0.02, 0.1, 0.02, 0x2a2e35, -0.262, 0.7, 0.34),                                      // 손잡이
  ];
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) p.push(pp(at(cyl(0.035, 0.035, 0.07, 8), sx * 0.19, 0.035, sz * 0.34), 0x2a2e35));   // 바퀴
  if (laptops) for (let k = 0; k < 3; k++) p.push(bx(0.34, 0.025, 0.28, 0x2a2e35, 0.0, 0.965 + k * 0.03, -0.2 + k * 0.2));
  return p;
}

/** 벽걸이 화이트보드. mode 'erased' = 지우다 만 판서(선·칸·희미한 번짐, 글자 없음), 'plan' = 학년 일정 칸(accent 색 머리띠). 원점 = 벽 면, 가운데 높이 1.55 */
export function whiteboard(w: number, h: number, mode: 'erased' | 'plan', accent = 0x4a78b8): P.Part[] {
  const y = 1.55;
  const p: P.Part[] = [
    pp(at(rbox(0.04, h + 0.06, w + 0.06, 0.008), -0.02, y, 0), 0xc4c8cc, 0xa8acb0),
    pp(at(box(0.012, h, w), -0.042, y, 0), 0xf3f4f0),
    pp(at(rbox(0.05, 0.03, w * 0.7, 0.008), -0.045, y - h / 2 - 0.01, 0), 0x9aa0a6),         // 펜 받침
    bx(0.008, 0.026, 0.05, 0x2a2e35, -0.058, y - h / 2 + 0.02, -w * 0.12),                   // 마커
    bx(0.008, 0.026, 0.05, 0xc4452f, -0.058, y - h / 2 + 0.02, -w * 0.05),
  ];
  const ink = (iw: number, ih: number, z: number, yy: number, c: number) => p.push(bx(0.004, ih, iw, c, -0.049, yy, z));
  if (mode === 'erased') {
    // 지운 자국(희미한 회색 번짐) 위에 남은 선·칸
    ink(w * 0.5, h * 0.4, -w * 0.12, y + h * 0.05, 0xe4e6e2);
    ink(w * 0.3, h * 0.26, w * 0.2, y - h * 0.12, 0xeaece8);
    for (let k = 0; k < 4; k++) ink(w * (0.62 - k * 0.1), 0.012, -w * 0.12 + (k % 2) * 0.03, y + h * (0.3 - k * 0.14), k === 1 ? 0x2f4f9a : 0x2a2e35);
    ink(0.012, h * 0.34, w * 0.2, y + h * 0.05, 0x2a2e35); ink(w * 0.22, 0.012, w * 0.3, y + h * 0.22, 0x2a2e35);   // 표 한 귀퉁이
    ink(w * 0.22, 0.012, w * 0.3, y - h * 0.06, 0x2a2e35); ink(0.012, h * 0.28, w * 0.41, y + h * 0.08, 0x2a2e35);
    p.push(bx(0.006, 0.08, 0.08, 0xe9d36a, -0.05, y - h * 0.3, -w * 0.4));                    // 붙인 메모 하나
  } else {
    ink(w - 0.1, 0.07, 0, y + h / 2 - 0.07, accent);                                          // 학년 색 머리띠
    for (let k = 1; k < 5; k++) ink(w - 0.1, 0.006, 0, y + h / 2 - 0.14 - k * ((h - 0.2) / 5), 0x8a8e94);    // 가로 줄(주)
    for (let k = 0; k <= 7; k++) ink(0.006, h - 0.2, -(w - 0.1) / 2 + k * ((w - 0.1) / 7), y - 0.06, 0x8a8e94);   // 세로 줄(요일)
    for (const [r, c, col] of [[1, 2, 0xe9d36a], [2, 5, 0xf0a0a8], [3, 1, 0x9ad0a4], [3, 6, accent], [4, 3, 0xe9d36a]] as const) {   // 행사 색 칸
      ink((w - 0.1) / 7 - 0.03, 0.08, -(w - 0.1) / 2 + (c + 0.5) * ((w - 0.1) / 7), y + h / 2 - 0.14 - (r + 0.45) * ((h - 0.2) / 5), col);
    }
  }
  return p;
}

/** 출석부 꽂이(벽걸이 5×2칸, 폭 1.05): 원목 칸 + 칸마다 출석부 등(색 줄). 원점 = 벽 면, 가운데 높이 1.35. accent = 학년 색 */
export function attendanceRack(accent = 0x4a78b8): P.Part[] {
  const w = 1.05, h = 0.52, y = 1.35, WOOD = 0xb08a60;
  const p: P.Part[] = [
    pp(at(box(0.02, h, w), -0.01, y, 0), darker(WOOD, 0.8)),
    pp(at(box(0.12, 0.02, w + 0.04), -0.07, y + h / 2, 0), WOOD),
    pp(at(box(0.12, 0.02, w + 0.04), -0.07, y - h / 2, 0), WOOD),
    pp(at(box(0.12, 0.02, w + 0.04), -0.07, y, 0), WOOD),
  ];
  for (let c = 0; c <= 5; c++) p.push(bx(0.12, h, 0.02, WOOD, -0.07, y, -w / 2 + c * (w / 5)));
  const cols = [accent, 0x4a8a5a, 0xc87a3a, accent, 0x4a8a5a, 0x7a6a9a];
  for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) {
    const z0 = -w / 2 + c * (w / 5) + 0.035;
    for (let k = 0; k < 3; k++) p.push(bx(0.09, 0.2, 0.026, cols[(r * 5 + c + k) % cols.length]!, -0.07, y + (r ? -0.135 : 0.125), z0 + k * 0.045));
  }
  return p;
}

/** 쌓아 둔 제출물 상자(원점 = 바닥 가운데). 골판지 + 학년 색 띠 */
export function boxStack(n: number, band: number): P.Part[] {
  const p: P.Part[] = [];
  for (let k = 0; k < n; k++) {
    const w = 0.52 - (k % 2) * 0.04, d = 0.4, dz = ((k * 37) % 5 - 2) * 0.012;
    p.push(bx(w, 0.26, d, k % 2 ? 0xc9a27a : 0xb08a60, (k % 3 - 1) * 0.015, 0.13 + k * 0.265, dz, 0x9a7a52));
    p.push(bx(w + 0.004, 0.05, d + 0.004, band, (k % 3 - 1) * 0.015, 0.13 + k * 0.265 + 0.03, dz));
    p.push(bx(0.2, 0.004, d + 0.006, 0xd9c8a0, (k % 3 - 1) * 0.015, 0.26 + k * 0.265, dz));            // 테이프
  }
  return p;
}

/** 번호키 도어락 + 출입 금지 판(원점 = 벽 면, 도어락 높이 1.1). 판은 도어락 위 */
export function doorLockSign(): P.Part[] {
  const p: P.Part[] = [
    pp(at(rbox(0.035, 0.22, 0.11, 0.008), -0.0175, 1.1, 0), 0x24282e),
    part('ledRed', at(box(0.012, 0.016, 0.016), -0.038, 1.19, 0)),                         // 빨간 점
  ];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) p.push(bx(0.008, 0.026, 0.026, 0xb6bac0, -0.038, 1.15 - r * 0.036, (c - 1) * 0.032));   // 숫자 키 12개
  // 출입 금지: 흰 판 + 붉은 원 + 가로 막대(글자 없음)
  p.push(pp(at(rbox(0.012, 0.3, 0.22, 0.006), -0.006, 1.6, 0), 0xf2f0ea));
  p.push(pp(at(cyl(0.085, 0.085, 0.006, 20), -0.015, 1.6, 0, 0, 0, Math.PI / 2), 0xc4302b));
  p.push(pp(at(cyl(0.062, 0.062, 0.006, 20), -0.0185, 1.6, 0, 0, 0, Math.PI / 2), 0xf2f0ea));
  p.push(bx(0.006, 0.026, 0.11, 0xc4302b, -0.022, 1.6, 0));
  p.push(bx(0.006, 0.014, 0.18, 0xc4302b, -0.015, 1.47, 0));
  return p;
}

/** 병풍(원점 = 바닥 가운데, 앞 = -x, 지그재그로 선 4폭): 먹색 산수(산 띠 · 흐린 달) */
export function foldingScreen(w = 3.2, h = 1.7, n = 4): P.Part[] {
  const pw = w / n, p: P.Part[] = [];
  const mount = [[0x3a3c3a, 0.42], [0x55585a, 0.3], [0x6e7274, 0.22]] as const;
  for (let i = 0; i < n; i++) {
    const zc = -w / 2 + (i + 0.5) * pw * 0.95, xo = i % 2 ? 0.1 : -0.1, ry = i % 2 ? 0.5 : -0.5;
    const L = (x: number, y: number, z: number): [number, number, number] => [xo + x * Math.cos(ry) + z * Math.sin(ry), y, zc - x * Math.sin(ry) + z * Math.cos(ry)];
    const add = (g: THREE.BufferGeometry, c: number, x: number, y: number, z: number, bottom?: number): void => { const [X, Y, Z] = L(x, y, z); p.push(pp(at(g, X, Y, Z, ry), c, bottom)); };
    add(rbox(0.04, h, pw * 0.95, 0.008), 0x2a1a12, 0, h / 2 + 0.03, 0);                      // 틀
    add(box(0.012, h - 0.14, pw * 0.95 - 0.12), 0xd6c9a4, -0.016, h / 2 + 0.03, 0, 0xc4b790); // 비단
    mount.forEach(([c, hh], k) => add(box(0.008, hh * (0.7 + ((i + k) % 3) * 0.22), pw * 0.95 - 0.16 - k * 0.08), c, -0.024 - k * 0.002, 0.2 + hh * 0.5 * (0.7 + ((i + k) % 3) * 0.22), (k - 1) * 0.04));
    if (i === 1) add(cyl(0.11, 0.11, 0.006, 16).rotateZ(Math.PI / 2), 0xece8d4, -0.026, h - 0.4, 0.05);   // 흐린 달
  }
  return p;
}

/** 큰 산수화 액자(앞 = -x, 벽에 등, 가운데 기준). 크림 종이에 먹색 산 띠 + 붉은 낙관 */
export function inkPainting(w = 2.0, h = 0.95): P.Part[] {
  const p: P.Part[] = [
    pp(at(rbox(0.04, h, w, 0.008), 0, 0, 0), 0x2a1a12),
    bx(0.01, h - 0.12, w - 0.12, 0xd9ccaa, -0.022, 0, 0),
  ];
  const layers: [number, number, number, number][] = [[0x3c3e3c, 0.5, 0.45, -0.26], [0x55585a, 0.34, 0.5, 0.18], [0x7a7e7c, 0.22, 0.6, -0.02]];
  for (const [c, hh, ww, dz] of layers) p.push(bx(0.008, (h - 0.2) * hh, (w - 0.2) * ww, c, -0.03, -(h - 0.2) / 2 + (h - 0.2) * hh / 2, dz * (w - 0.2)));
  p.push(pp(at(cyl(0.07, 0.07, 0.006, 16), -0.028, h * 0.18, w * 0.2, 0, 0, Math.PI / 2), 0xece8d4));   // 흐린 달
  p.push(bx(0.006, 0.05, 0.05, 0xb8322c, -0.034, -h * 0.34, w * 0.4));                                  // 낙관
  return p;
}

/** 서 있는 옷걸이(원점 = 바닥): 기둥 + 가지 + 걸린 겉옷 한 벌 */
export function coatStand(coat = 0x4a5a6a): P.Part[] {
  return [
    pp(at(cyl(0.18, 0.2, 0.04, 10), 0, 0.02, 0), 0x3a3f47),
    pp(at(cyl(0.018, 0.018, 1.7, 6), 0, 0.87, 0), 0x6b7078),
    ...[0, 1.6, 3.2, 4.8].map((a) => pp(at(box(0.16, 0.02, 0.02), Math.cos(a) * 0.08, 1.68, Math.sin(a) * 0.08, -a), 0x6b7078)),
    pp(at(rbox(0.12, 0.62, 0.34, 0.04), 0.1, 1.28, 0), coat, darker(coat)),                  // 걸린 겉옷
    pp(at(rbox(0.1, 0.5, 0.1, 0.03), 0.1, 1.18, -0.2), darker(coat, 0.85)),
  ];
}

/** 회의 탁자(원점 = 바닥 가운데, 길이 = x 방향이 아니라 z 방향 len, 깊이 dep) — 짙은 나무 상판 + 다리판 */
export function confTable(len: number, dep: number, col = 0x5a4030): P.Part[] {
  return [
    pp(at(rbox(dep, 0.06, len, 0.015), 0, 0.745, 0), col, darker(col, 0.8)),
    pp(at(rbox(dep - 0.3, 0.68, len - 0.5, 0.012), 0, 0.37, 0), darker(col, 0.75)),
    bx(dep - 0.1, 0.012, len - 0.1, darker(col, 1.12), 0, 0.78, 0),                         // 윗면 결
  ];
}
