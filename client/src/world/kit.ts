// 방 꾸밈 공통 부품(T3-46): 여러 방이 나눠 쓰는 작은 가구·가전·표지. 모두 art 의 박스·원기둥 조합(새 화풍 없음).
// 좌표 약속은 art/props.ts 와 같다: 원점 = 바닥 가운데, 앞 = -x. 벽에 거는 것(wall*)은 원점 = 벽 면 위 가운데(벽이 +x 쪽)이고 y 는 절대 높이.
// 글자·로고·얼굴은 넣지 않는다(색면·선만). 불빛은 기존 발광 재질 키(exitGlow 초록 · moonGlow 차가운 흰 · ledRed 붉은 점)만 쓴다.
import * as THREE from 'three';
import { box, rbox, cyl, sphere, paint, at } from '../art/geo';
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

// ───────────── 1층 방별 꾸밈(T3-46b)에서 새로 만든 부품 ─────────────
/** 대형 복합기(원점 = 바닥 가운데, 폭 z = w, 앞 = -x): 흰 몸 + 스캐너 뚜껑 + 조작판(초록 대기등) + 용지함 줄 + 나온 용지. 쌍으로 두면 인쇄실이 된다 */
export function copier(w = 0.9, stripe = 0): P.Part[] {
  const p: P.Part[] = [
    pp(at(rbox(0.7, 0.86, w, 0.02), 0, 0.43, 0), 0xe4e5e6, 0xc9ccd0),
    pp(at(rbox(0.72, 0.09, w + 0.02, 0.02), 0, 0.905, 0), 0xcdd0d4),                         // 스캐너 뚜껑
    bx(0.5, 0.012, w - 0.2, 0xf0f1f2, 0.04, 0.955, 0),
    bx(0.16, 0.035, 0.4, 0x2a2e35, -0.29, 0.985, w * 0.2),                                   // 조작판
    lit('exitGlow', 0.022, -0.372, 0.99, w * 0.2 + 0.12),                                    // 초록 대기등(앞에서 보인다)
    bx(0.012, 0.012, w - 0.12, 0x9a9ea4, -0.352, 0.62, 0), bx(0.012, 0.012, w - 0.12, 0x9a9ea4, -0.352, 0.4, 0), bx(0.012, 0.012, w - 0.12, 0x9a9ea4, -0.352, 0.2, 0),
    bx(0.012, 0.24, 0.02, 0x8a9096, -0.352, 0.72, -w * 0.4),                                 // 용지함 손잡이
    bx(0.2, 0.025, w * 0.55, 0xf4f4f0, -0.45, 0.76, -w * 0.12),                              // 나와 있는 인쇄물
  ];
  if (stripe) p.push(bx(0.012, 0.1, w - 0.1, stripe, -0.352, 0.8, 0));
  return p;
}

/** A4 상자 탑(원점 = 바닥 가운데): 흰 상자에 파란 띠, n 층 */
export function a4Tower(n: number): P.Part[] {
  const p: P.Part[] = [];
  for (let k = 0; k < n; k++) {
    const dz = ((k * 37) % 5 - 2) * 0.015, dx = (k % 2 - 0.5) * 0.02;
    p.push(bx(0.42, 0.25, 0.3, k % 3 === 1 ? 0xe9e6dc : 0xf3f2ee, dx, 0.125 + k * 0.255, dz, 0xd8d6cc));
    p.push(bx(0.424, 0.05, 0.304, 0x3a6ab8, dx, 0.125 + k * 0.255 + 0.04, dz));
    p.push(bx(0.1, 0.004, 0.31, 0xd9c8a0, dx, 0.25 + k * 0.255, dz));
  }
  return p;
}

/** 재단기(원점 = 바닥 가운데, 앞 = -x): 낮은 몸통 + 넓은 판 + 비스듬한 칼날 팔 */
export function paperCutter(): P.Part[] {
  return [
    pp(at(rbox(0.6, 0.86, 0.95, 0.015), 0, 0.43, 0), 0x70767e, 0x565b62),
    pp(at(rbox(0.64, 0.035, 1.0, 0.01), 0, 0.88, 0), 0xcfd3d8),
    bx(0.34, 0.006, 0.8, 0xe8eaec, -0.06, 0.9, 0),
    pp(at(box(0.05, 0.04, 0.96), 0.27, 1.0, 0, 0, 0.18, 0), 0x3a3f47),                          // 칼날 팔
    bx(0.05, 0.1, 0.05, 0xc4452f, 0.3, 1.1, 0.5),                                              // 손잡이
    bx(0.04, 0.012, 0.96, 0xb6bac0, -0.16, 0.9, 0),                                           // 자 눈금 띠
  ];
}

/** 열린 철제 바인더 캐비닛(앞 = -x, 폭 z = w, 높이 1.9): 회색 틀 + 4단에 해마다 색이 다른 바인더 줄(등 색 띠) */
export function binderCabinet(w = 1.5, seed = 0): P.Part[] {
  const H = 1.9, G = 0x9aa0a6, GD = 0x7c8288, cols = [0x3a5a8a, 0x8a3a3a, 0x3a7a5a, 0xc9a24a, 0x5a4a7a, 0xd8d4c8];
  const p: P.Part[] = [
    bx(0.02, H, w, GD, 0.19, H / 2, 0),
    bx(0.4, H, 0.03, G, 0, H / 2, -w / 2 + 0.015, GD), bx(0.4, H, 0.03, G, 0, H / 2, w / 2 - 0.015, GD),
    bx(0.4, 0.03, w, G, 0, H - 0.015, 0),
  ];
  for (let r = 0; r < 4; r++) {
    const y0 = 0.04 + r * 0.45;
    p.push(bx(0.38, 0.025, w - 0.06, G, 0, y0, 0));
    const n = 5, sw = (w - 0.14) / n;
    for (let c = 0; c < n; c++) {
      const col = cols[(seed + r * 2 + c * 3 + (r % 2)) % cols.length]!;
      p.push(bx(0.3, 0.34, sw - 0.012, col, -0.02, y0 + 0.19, -w / 2 + 0.07 + sw * (c + 0.5)));
      p.push(bx(0.006, 0.12, sw * 0.5, 0xf3f1ea, -0.173, y0 + 0.2, -w / 2 + 0.07 + sw * (c + 0.5)));      // 등 라벨(빈 흰 띠)
    }
  }
  return p;
}

/** 유리문 시약장(앞 = -x, 폭 z = w, 높이 1.9): 아래 닫힌 문 + 위 유리 3단에 갈색 시약병 줄 */
export function reagentCabinet(w = 1.3): P.Part[] {
  const H = 1.9, C = 0xdcdedb, CD = 0xb9bcb8;
  const p: P.Part[] = [
    bx(0.02, H, w, CD, 0.19, H / 2, 0),
    bx(0.4, H, 0.03, C, 0, H / 2, -w / 2 + 0.015, CD), bx(0.4, H, 0.03, C, 0, H / 2, w / 2 - 0.015, CD),
    bx(0.4, 0.04, w, C, 0, H - 0.02, 0), bx(0.4, 0.04, w, C, 0, 0.02, 0),
    bx(0.01, 0.62, w - 0.06, C, -0.2, 0.34, 0, CD),                                          // 아래 문
    bx(0.012, 0.04, 0.012, 0x6b7078, -0.21, 0.5, w * 0.42), bx(0.012, 0.04, 0.012, 0x6b7078, -0.21, 0.5, -w * 0.42),
    part('glass', at(box(0.012, 1.18, w - 0.08), -0.2, 1.3, 0)),                             // 위 유리문
    bx(0.38, 0.018, w - 0.06, C, 0, 0.7, 0),
  ];
  for (let t = 0; t < 3; t++) {
    const y = 0.95 + t * 0.34;
    p.push(bx(0.34, 0.018, w - 0.08, C, 0, y, 0));
    const n = Math.floor((w - 0.2) / 0.16);
    for (let k = 0; k < n; k++) {
      const z = -((n - 1) * 0.16) / 2 + k * 0.16, h = 0.17 + ((k + t) % 3) * 0.03;
      p.push(pp(at(cyl(0.05, 0.05, h, 8), -0.04, y + 0.009 + h / 2, z), (k + t) % 4 === 3 ? 0x8a5a2a : 0x5a3418, 0x3a2210));   // 갈색 병
      p.push(bx(0.002, h * 0.35, 0.07, 0xf1ede0, -0.092, y + 0.009 + h * 0.45, z));                                                     // 흰 라벨(글자 없음)
      p.push(pp(at(cyl(0.025, 0.025, 0.03, 6), -0.04, y + 0.009 + h + 0.015, z), 0x1c1e22));
    }
  }
  return p;
}

/** 감정 카드 포스터(3×3 색 칸, 글자 없음). 원점 = 벽 면, 가운데 높이 1.4 */
export function emotionPoster(): P.Part[] {
  const p: P.Part[] = [bx(0.012, 0.78, 0.62, 0xf6f3ea, -0.006, 1.4, 0)];
  const cols = [0xf2d24a, 0xe88a4a, 0xe0634f, 0x7fb0d8, 0x9a8ac8, 0x6a8fc8, 0x8ac08a, 0xc9d86a, 0xe8a0b8];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    p.push(bx(0.006, 0.2, 0.17, cols[r * 3 + c]!, -0.014, 1.4 + (1 - r) * 0.24, (c - 1) * 0.19));
    p.push(bx(0.004, 0.03, 0.08, 0x2a2e35, -0.019, 1.4 + (1 - r) * 0.24 - 0.02, (c - 1) * 0.19));   // 눈·입 띠 하나
  }
  return p;
}

/** 작은 금고(원점 = 바닥 가운데, 앞 = -x): 짙은 철 몸 + 문판 + 다이얼 + 손잡이 */
export function safeBox(): P.Part[] {
  return [
    pp(at(rbox(0.55, 0.78, 0.62, 0.02), 0, 0.39, 0), 0x3a4048, 0x2a2e35),
    bx(0.012, 0.62, 0.5, 0x4a5058, -0.282, 0.4, 0),
    pp(at(cyl(0.075, 0.075, 0.02, 16), -0.298, 0.5, 0, 0, 0, Math.PI / 2), 0xb6bac0),
    bx(0.01, 0.012, 0.1, 0x24282e, -0.31, 0.5, 0),
    bx(0.03, 0.04, 0.2, 0xb6bac0, -0.3, 0.3, 0.1),
  ];
}

/** 벽 열쇠 보관함(원점 = 벽 면, 가운데 높이 1.3): 회색 상자 + 열쇠 고리 격자(색 꼬리표) */
export function keyHooks(): P.Part[] {
  const p: P.Part[] = [pp(at(rbox(0.08, 0.62, 0.56, 0.01), -0.04, 1.3, 0), 0x7c8288, 0x6a7078), bx(0.01, 0.54, 0.48, 0x4a5058, -0.083, 1.3, 0)];
  const cols = [0xe0463c, 0x3a78d8, 0xf2d24a, 0x4ac26a, 0xe8e6e0];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) p.push(bx(0.008, 0.07, 0.034, cols[(r + c * 2) % cols.length]!, -0.092, 1.3 + 0.2 - r * 0.13, -0.2 + c * 0.08));
  return p;
}

/** 둥근 낮은 탁자(원점 = 바닥 가운데) 위에 휴지 상자 + 머그 둘 */
export function roundTableSet(): P.Part[] {
  const p: P.Part[] = [
    pp(at(cyl(0.62, 0.62, 0.05, 20), 0, 0.46, 0), 0xc9a27a, 0xa88255),
    pp(at(cyl(0.1, 0.16, 0.42, 10), 0, 0.22, 0), 0x8c6c4a),
    pp(at(rbox(0.26, 0.1, 0.14, 0.012), 0.1, 0.535, 0.04), 0xdde6ea),                              // 휴지 상자
    bx(0.12, 0.07, 0.05, 0xfafafa, 0.1, 0.605, 0.04),                                              // 뽑혀 나온 휴지
  ];
  for (const [x, z, c] of [[-0.18, -0.2, 0xd9776c], [-0.05, -0.3, 0x7f9fd0]] as const) {
    p.push(pp(at(cyl(0.04, 0.035, 0.09, 10), x, 0.535, z), c));
    p.push(bx(0.03, 0.03, 0.008, darker(c, 0.7), x, 0.54, z + 0.045));                              // 손잡이
  }
  return p;
}

/** 석고 흉상 + 받침(원점 = 바닥 가운데): 흰 받침 기둥 위에 어깨·목·머리 */
export function plasterBust(): P.Part[] {
  const W = 0xf1eee6, WD = 0xd4d0c4;
  return [
    pp(at(rbox(0.42, 0.9, 0.42, 0.02), 0, 0.45, 0), 0xe6e2d8, 0xc4c0b4),
    pp(at(rbox(0.46, 0.04, 0.46, 0.012), 0, 0.92, 0), 0xf4f1ea),
    pp(at(rbox(0.3, 0.2, 0.18, 0.05), 0, 1.04, 0), W, WD),                                          // 어깨
    pp(at(cyl(0.06, 0.07, 0.1, 10), 0, 1.18, 0), W, WD),                                            // 목
    pp(at(sphere(0.12, 12, 9).scale(0.9, 1.15, 0.95), 0, 1.34, 0), W, WD),                          // 머리
    bx(0.04, 0.05, 0.04, WD, -0.1, 1.33, 0),                                                         // 코
  ];
}

/** 인체 모형(원점 = 바닥 가운데, 앞 = -x): 받침 + 막대 + 가슴통(열린 부분에 장기 색 판) + 머리. 밝은 살색이라 달빛에 윤곽이 읽힌다 */
export function anatomyModel(): P.Part[] {
  const S = 0xe8d6c0, SD = 0xc8b49a;
  return [
    pp(at(cyl(0.26, 0.3, 0.05, 12), 0, 0.025, 0), 0x3a3f47),
    pp(at(cyl(0.02, 0.02, 0.9, 6), 0.02, 0.5, 0), 0x6b7078),
    pp(at(rbox(0.22, 0.62, 0.42, 0.06), 0, 1.15, 0), S, SD),                                         // 몸통
    pp(at(sphere(0.12, 12, 9).scale(0.95, 1.1, 0.95), 0, 1.62, 0), S, SD),                           // 머리
    pp(at(cyl(0.045, 0.05, 0.1, 8), 0, 1.5, 0), S, SD),                                              // 목
    pp(at(cyl(0.04, 0.035, 0.6, 8), 0, 1.28, -0.28, 0, 0.12, 0), S, SD), pp(at(cyl(0.04, 0.035, 0.6, 8), 0, 1.28, 0.28, 0, -0.12, 0), S, SD),   // 팔
    bx(0.01, 0.26, 0.28, 0x6a3a3a, -0.115, 1.2, 0),                                                  // 열린 가슴(장기 색)
    bx(0.014, 0.1, 0.08, 0xc4605a, -0.12, 1.28, -0.06), bx(0.014, 0.1, 0.08, 0xc4605a, -0.12, 1.28, 0.06),   // 허파
    bx(0.014, 0.08, 0.07, 0x8a2a2a, -0.122, 1.2, 0.0),                                                // 간·심장
    bx(0.014, 0.12, 0.12, 0xd8a0a0, -0.12, 1.06, 0),                                                 // 장
    pp(at(cyl(0.05, 0.04, 0.5, 8), 0, 0.62, -0.1, 0, 0, 0.0), S, SD), pp(at(cyl(0.05, 0.04, 0.5, 8), 0, 0.62, 0.1), S, SD),   // 다리
  ];
}
