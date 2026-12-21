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
export function wallTV(w = 1.3, dot = true): P.Part[] {
  const h = w * 0.56, y = 1.5;
  return [
    pp(at(rbox(0.04, h + 0.05, w + 0.05, 0.01), -0.02, y, 0), 0x16181c),
    part('screen', at(box(0.008, h, w), -0.0375, y, 0)),   // 몸체 앞면 -0.04 에서 1.5mm 앞(T5-20)
    ...(dot ? [lit('ledRed', 0.014, -0.05, y - h / 2 - 0.015, w / 2 - 0.06)] : []),   // dot=false: 방에서 블룸 없는 작은 점을 따로 둔다(T3-65 넘김 ④)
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
export function attendanceRack(accent = 0x4a78b8, y = 1.35): P.Part[] {
  const w = 1.05, h = 0.52, WOOD = 0xb08a60;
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

// ───────────── 지하층 방별 꾸밈(T3-46c)에서 새로 만든 부품 ─────────────
// 가구는 원점 = 바닥 가운데, 앞 = -x. 벽에 거는 것은 위 약속(원점 = 벽 면, 벽이 +x 쪽). 글자·로고·얼굴 없음.

/** 철제 사물함 한 줄(줄 방향 = z, 앞 = -x). open = 문이 반쯤 열린 칸 번호(속은 어둡고 운동복이 보인다) */
export function lockerRow(n: number, open: number[] = [], seed = 0, w = 0.42): P.Part[] {
  const len = n * w, H = 1.86, dw = w - 0.03;
  const tone = [0x93a0ab, 0x8794a0, 0x9aa7b2];
  const p: P.Part[] = [
    bx(0.5, H - 0.1, len, 0x78828d, 0, 0.1 + (H - 0.1) / 2, 0),
    bx(0.52, 0.1, len, 0x3a4048, -0.01, 0.05, 0),   // 받침대: 앞 문짝 아래면(0.1)이 얹히게 앞으로 2cm 내민다(T3-65)
    bx(0.52, 0.03, len + 0.02, 0x6a737d, 0, H + 0.015, 0),
  ];
  for (let i = 0; i < n; i++) {
    const z = -len / 2 + w * (i + 0.5);
    if (open.includes(i)) {
      p.push(bx(0.02, 1.62, dw - 0.04, 0x15181c, -0.252, 0.97, z));                                       // 열린 칸의 어두운 속
      p.push(bx(0.14, 0.5, dw * 0.55, [0xc4452f, 0x3a78d8, 0xe9e6dc][(i + seed) % 3]!, -0.19, 1.3, z));   // 걸린 운동복
      const g = box(0.02, 1.7, dw); g.translate(0, 0, dw / 2);                                           // 경첩 쪽 끝이 원점
      p.push(pp(at(g, -0.26, 0.95, z - dw / 2, -1.15), tone[(i + seed) % 3]!));
      continue;
    }
    p.push(bx(0.02, 1.7, dw, tone[(i + seed) % 3]!, -0.26, 0.95, z));   // 문짝 아래면 = 받침대 윗면 0.1(T3-65: 0.14 뜸 해소)
    p.push(bx(0.004, 0.12, dw - 0.1, 0x2c3238, -0.272, 1.62, z));                                         // 환기 줄
    p.push(bx(0.024, 0.12, 0.02, 0xc9ced4, -0.28, 0.98, z + dw / 2 - 0.05));                              // 손잡이
  }
  return p;
}

/** 긴 벤치(길이 z 방향) */
export function longBench(len = 3.4): P.Part[] {
  return [
    bx(0.38, 0.05, len, 0xb08a60, 0, 0.44, 0, 0x8c6c4a),
    bx(0.3, 0.42, 0.05, 0x6b7078, 0, 0.21, -len / 2 + 0.25), bx(0.3, 0.42, 0.05, 0x6b7078, 0, 0.21, len / 2 - 0.25),
    bx(0.05, 0.05, len - 0.5, 0x6b7078, 0, 0.14, 0),
  ];
}

/** 운동 가방(길이 z 방향): 둥근 몸통 + 옆 주머니 + 손잡이 끈 + 흰 줄 */
export function gymBag(col: number): P.Part[] {
  const d = darker(col, 0.7);
  return [
    pp(at(rbox(0.3, 0.26, 0.62, 0.05), 0, 0.13, 0), col, d),
    bx(0.04, 0.16, 0.4, d, -0.16, 0.12, 0),
    bx(0.02, 0.02, 0.5, 0x22262c, 0, 0.27, 0),
    bx(0.01, 0.04, 0.5, 0xe8e6e0, -0.151, 0.2, 0),
  ];
}

/** 벤치에 걸쳐 둔 운동복(벤치 윗면 0.47 기준): 윗옷 + 앞으로 늘어진 자락 + 흰 줄 */
export function trackSuit(col: number): P.Part[] {
  return [
    bx(0.46, 0.05, 0.5, col, 0, 0.495, 0, darker(col, 0.8)),
    bx(0.04, 0.32, 0.46, col, -0.21, 0.33, 0, darker(col, 0.8)),
    bx(0.01, 0.3, 0.04, 0xf1efe9, -0.235, 0.33, 0.1),
    bx(0.16, 0.04, 0.12, darker(col, 0.85), 0.16, 0.52, 0.32),
  ];
}

/** 공 바구니(바퀴 없음): 철망 통 + 가장자리 고리 + 위로 솟은 공(주황 농구공·흰 배구공) */
export function ballBasket(): P.Part[] {
  const p: P.Part[] = [
    pp(at(cyl(0.34, 0.28, 0.6, 12), 0, 0.3, 0), 0x7c8792, 0x5a636c),
    pp(at(new THREE.TorusGeometry(0.345, 0.012, 4, 16).rotateX(Math.PI / 2), 0, 0.6, 0), 0x3a4048),
  ];
  const balls: [number, number, number, number][] = [[0, 0.7, 0, 0xd9742a], [0.2, 0.66, 0.14, 0xd9742a], [-0.2, 0.66, 0.1, 0xeeeeea], [0.04, 0.66, -0.2, 0xd9742a], [-0.16, 0.67, -0.17, 0xeeeeea], [0.22, 0.66, -0.12, 0xf0eee6]];
  for (const [x, y, z, c] of balls) p.push(pp(at(sphere(0.12, 8, 6), x, y, z), c, darker(c, 0.82)));
  return p;
}

/** 바퀴 달린 공 카트: 바구니 아래 낮은 틀 + 바퀴 4 */
export function ballCart(): P.Part[] {
  const p: P.Part[] = [
    bx(0.7, 0.04, 0.7, 0x5a636c, 0, 0.12, 0),
    ...ballBasket().map((q) => ({ key: q.key, g: q.g.clone().translate(0, 0.12, 0) })),
  ];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(bx(0.07, 0.1, 0.07, 0x22262c, sx * 0.3, 0.05, sz * 0.3));
  return p;
}

/** 매트 더미(길이 z 방향 w, 깊이 x d): 파란 매트가 n 장, 장마다 조금씩 어긋난다 */
export function matPile(n = 12, w = 1.9, d = 0.95): P.Part[] {
  const p: P.Part[] = [];
  const cols = [0x2c5fae, 0x2a56a0, 0x3a6fc0];
  for (let k = 0; k < n; k++) p.push(bx(d, 0.052, w, cols[k % 3]!, ((k * 37) % 5 - 2) * 0.012, 0.03 + k * 0.058, ((k * 53) % 5 - 2) * 0.014, darker(cols[k % 3]!, 0.8)));
  return p;
}

/** 주황 콘 탑(겹쳐 쌓은 콘 n 개) */
export function coneTower(n = 9): P.Part[] {
  const p: P.Part[] = [bx(0.32, 0.012, 0.32, 0xf2650c, 0, 0.006, 0)];
  for (let k = 0; k < n; k++) p.push(pp(at(cyl(0.04, 0.15, 0.3, 10), 0, 0.16 + k * 0.075, 0), k % 2 ? 0xf2650c : 0xff7a1a, 0xd9560a));
  return p;
}

/** 허들(폭 z 방향 0.9): 은색 기둥 + 발 + 붉은 윗막대 */
export function hurdle(): P.Part[] {
  const p: P.Part[] = [bx(0.04, 0.1, 0.9, 0xe0463c, 0, 0.76, 0), bx(0.04, 0.05, 0.9, 0xf4f2ea, 0, 0.68, 0)];
  for (const s of [-1, 1]) { p.push(bx(0.03, 0.76, 0.03, 0xc9ced4, 0, 0.38, s * 0.42)); p.push(bx(0.5, 0.03, 0.04, 0x2a2e35, 0, 0.015, s * 0.42)); }
  return p;
}

/** 접은 뜀틀: 나무 단 셋 + 가죽 윗면 */
export function vaultBox(): P.Part[] {
  return [
    bx(0.8, 0.2, 1.2, 0xc9a27a, 0, 0.1, 0, 0xa88255), bx(0.76, 0.2, 1.12, 0xb9926a, 0, 0.3, 0, 0x9a7650), bx(0.72, 0.2, 1.04, 0xc9a27a, 0, 0.5, 0, 0xa88255),
    pp(at(rbox(0.74, 0.14, 1.06, 0.05), 0, 0.67, 0), 0x7a3d22, 0x5e2d18),
  ];
}

/** 벽 줄넘기 걸이(원점 = 벽 면, 가운데 높이 1.4): 나무 판 + 고리 + 색 줄넘기 */
export function ropeBoard(): P.Part[] {
  const p: P.Part[] = [bx(0.04, 0.7, 1.3, 0x8c6c4a, -0.02, 1.4, 0, 0x6e5238)];
  const cols = [0xe0463c, 0x3a78d8, 0xf2d24a, 0x4ac26a, 0xf08a2c, 0xe8e6e0];
  cols.forEach((c, k) => {
    const z = -0.5 + k * 0.2;
    p.push(bx(0.04, 0.03, 0.03, 0x2a2e35, -0.06, 1.68, z));
    p.push(pp(at(new THREE.TorusGeometry(0.15, 0.012, 3, 10).rotateY(Math.PI / 2), -0.075, 1.5, z), c));
  });
  return p;
}

/** 분리수거 통(앞 = -x, 폭 z 0.8): 색 몸통 + 짙은 뚜껑 + 투입구 + 흰 표시 판(글자 없음) */
export function recycleBin(col: number): P.Part[] {
  return [
    pp(at(rbox(0.6, 0.86, 0.8, 0.02), 0, 0.46, 0), col, darker(col, 0.8)),
    bx(0.64, 0.05, 0.84, darker(col, 0.62), 0, 0.9, 0),
    bx(0.01, 0.04, 0.4, 0x15181c, -0.32, 0.9, 0),
    bx(0.01, 0.2, 0.5, 0xf2f0ea, -0.305, 0.56, 0),
    bx(0.012, 0.1, 0.1, darker(col, 0.8), -0.311, 0.56, 0),
  ];
}

/** 끈으로 묶은 종이 더미(원점 = 바닥 가운데). n 단 */
export function paperBundle(n = 3): P.Part[] {
  const p: P.Part[] = [];
  for (let k = 0; k < n; k++) {
    const dz = ((k * 37) % 5 - 2) * 0.015;
    p.push(bx(0.5, 0.22, 0.4, k % 2 ? 0xe8e2d0 : 0xf0ebdc, 0, 0.11 + k * 0.225, dz, 0xd4ceba));
    for (const s of [-0.12, 0.12]) p.push(bx(0.505, 0.224, 0.014, 0x8a6a3a, 0, 0.11 + k * 0.225, dz + s * 0.9));
  }
  return p;
}

/** 페트병 마대(투명한 푸른 비닐 자루) */
export function sack(col = 0xc4d8e4): P.Part[] {
  return [
    pp(at(sphere(0.3, 8, 6).scale(1, 1.25, 0.9), 0, 0.37, 0), col, darker(col, 0.75)),
    pp(at(cyl(0.05, 0.1, 0.12, 6), 0, 0.77, 0), darker(col, 0.8)),
  ];
}

/** 스티로폼 상자 더미(뚜껑 있는 흰 상자 n 개) */
export function styroStack(n = 3): P.Part[] {
  const p: P.Part[] = [];
  for (let k = 0; k < n; k++) {
    p.push(bx(0.55, 0.3, 0.42, 0xf4f3ee, ((k * 5) % 3 - 1) * 0.02, 0.15 + k * 0.32, 0, 0xdcdad2));
    p.push(bx(0.58, 0.03, 0.45, 0xe6e4dc, ((k * 5) % 3 - 1) * 0.02, 0.315 + k * 0.32, 0));
  }
  return p;
}

/** 이동식 서가 한 틀(길이 x 방향 len, 앞 = -x 끝 판): 앞 판에 손잡이 바퀴(바퀴살 셋 + 손잡이) */
export function mobileRack(len = 4.1, h = 2.05): P.Part[] {
  const p: P.Part[] = [
    bx(len - 0.06, h - 0.08, 0.93, 0x9aa3ab, 0.03, 0.04 + (h - 0.08) / 2, 0, 0x7c858d),
    bx(0.06, h, 0.95, 0x6f7f90, -len / 2, h / 2, 0, 0x586878),
    bx(len, 0.05, 0.95, 0x7c858d, 0, h + 0.025, 0),
    bx(len + 0.05, 0.035, 0.12, 0x2a2e35, 0, 0.018, 0),                                          // 바닥 레일
    bx(0.01, 0.1, 0.2, 0xf1efe6, -len / 2 - 0.035, 1.72, 0),                                      // 번호 판(빈 흰 띠)
    pp(at(cyl(0.2, 0.2, 0.03, 16).rotateZ(Math.PI / 2), -len / 2 - 0.045, 1.1, 0), 0x3a4048),    // 손잡이 바퀴 테
    pp(at(cyl(0.16, 0.16, 0.035, 16).rotateZ(Math.PI / 2), -len / 2 - 0.047, 1.1, 0), 0x8f99a3),
    pp(at(cyl(0.04, 0.04, 0.07, 8).rotateZ(Math.PI / 2), -len / 2 - 0.07, 1.1, 0), 0xe3b52a),   // 가운데 노란 손잡이
  ];
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI) / 3;
    p.push(pp(at(box(0.03, 0.34, 0.03).rotateX(a), -len / 2 - 0.06, 1.1, 0), 0x3a4048));
  }
  return p;
}

/** 철제 선반(폭 z 방향 w, 깊이 0.45): 기둥 4 + 판 tiers 단. 판 높이 = 0.2 + t*(H-0.3)/(tiers-1) */
export function steelShelf(w: number, H = 2.0, tiers = 4, col = 0x6b7078): P.Part[] {
  const p: P.Part[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(bx(0.04, H, 0.04, col, sx * 0.2, H / 2, sz * (w / 2 - 0.02)));
  for (let t = 0; t < tiers; t++) p.push(bx(0.44, 0.03, w, 0x9aa0a6, 0, 0.2 + t * ((H - 0.3) / (tiers - 1)), 0));
  return p;
}

/** 아주 큰 지구본(반지름 r, 원점 = 바닥 가운데): 받침 + 기둥 + 23.5° 기울어진 바다 구 + 대륙 조각(구면 조각) + 극관 + 금속 자오환 */
export function bigGlobe(r = 0.8): P.Part[] {
  const cy = r + 0.6, tilt = 0.41;
  const place = (g: THREE.BufferGeometry): THREE.BufferGeometry => { g.rotateZ(tilt); g.translate(0, cy, 0); return g; };
  const p: P.Part[] = [
    pp(at(cyl(r * 0.5, r * 0.6, 0.14, 18), 0, 0.07, 0), 0x2a2e35, 0x1c1f24),
    pp(at(cyl(r * 0.5 * 0.5, r * 0.6 * 0.5, 0.06, 18), 0, 0.17, 0), 0x3a3f47),
    pp(at(cyl(0.06, 0.09, 0.5, 10), 0, 0.42, 0), 0x3a3f47),
    pp(place(sphere(r, 28, 18)), 0x2f64a0, 0x1f4570),
  ];
  const land: [number, number, number, number, number][] = [   // phiStart, phiLen, thetaStart, thetaLen, 색
    [0.25, 1.1, 0.7, 0.9, 0x4f8a4a], [2.0, 1.3, 0.55, 0.8, 0x6a9a4a], [3.45, 1.0, 1.0, 1.15, 0xb5a064],
    [4.6, 1.4, 0.5, 0.75, 0x4f8a4a], [5.5, 0.7, 1.7, 0.8, 0x8aa05a], [1.2, 0.8, 1.95, 0.6, 0xb5a064],
  ];
  for (const [ps, pl, ts, tl, c] of land) p.push(pp(place(new THREE.SphereGeometry(r * 1.006, 8, 5, ps, pl, ts, tl)), c, darker(c, 0.8)));
  p.push(pp(place(new THREE.SphereGeometry(r * 1.008, 14, 3, 0, Math.PI * 2, 0, 0.28)), 0xeef2f4));
  p.push(pp(place(new THREE.SphereGeometry(r * 1.008, 14, 3, 0, Math.PI * 2, Math.PI - 0.28, 0.28)), 0xeef2f4));
  p.push(part('metal', place(new THREE.TorusGeometry(r * 1.07, 0.02, 5, 32).rotateY(Math.PI / 2))));
  return p;
}

/** 괘도(둘둘 만 지도) 세움 틀(원점 = 바닥 가운데): 낮은 받침 + 비스듬히 선 종이 통 일곱 */
export function rollMaps(): P.Part[] {
  const p: P.Part[] = [pp(at(rbox(0.55, 0.08, 0.55, 0.015), 0, 0.04, 0), 0x6b7078), bx(0.04, 0.5, 0.5, 0x6b7078, 0.25, 0.33, 0)];
  const cols = [0xe8dcc0, 0xd8c89a, 0xc7b88a, 0xa8c0d0, 0xe8dcc0, 0xd0b0a0, 0xc7b88a];
  cols.forEach((c, k) => {
    const a = (k / 7) * Math.PI * 2;
    p.push(pp(at(cyl(0.045, 0.045, 1.5 - (k % 3) * 0.12, 8), Math.cos(a) * 0.14 + 0.04, 0.82 - (k % 3) * 0.06, Math.sin(a) * 0.14, 0, Math.sin(a) * 0.05, -Math.cos(a) * 0.05), c));
    p.push(bx(0.03, 0.03, 0.03, 0x8a3a3a, Math.cos(a) * 0.14 + 0.04, 1.58 - (k % 3) * 0.12, Math.sin(a) * 0.14));   // 끈 매듭
  });
  return p;
}

/** 전면 거울 벽(원점 = 벽 면, 벽이 +x, 폭 z w, 아래 y0): 짙은 유리색 + 틀 + 이음선 + 위·아래 하이라이트 띠 + 문 쪽 유도등 초록 반사 띠 */
export function mirrorWall(w: number, h = 2.1, y0 = 0.28): P.Part[] {
  const cy = y0 + h / 2;
  const p: P.Part[] = [
    bx(0.04, h + 0.1, w + 0.1, 0x3a3f47, -0.02, cy, 0),
    pp(at(box(0.012, h, w), -0.046, cy, 0), 0x3d607a, 0x1f3a4e),
    pp(at(box(0.006, 0.02, w - 0.04), -0.054, y0 + 0.03, 0), 0x9ab8cc),
    pp(at(box(0.006, 0.02, w - 0.04), -0.054, y0 + h - 0.03, 0), 0x9ab8cc),
    pp(at(box(0.006, h * 0.8, 0.14), -0.053, cy, w * 0.17), 0x6f94b0),
    pp(at(box(0.006, h * 0.8, 0.05), -0.054, cy, w * 0.17 + 0.2), 0x86aac4),
    part('exitGlow', at(box(0.006, h * 0.45, 0.07), -0.054, cy + h * 0.12, -w * 0.3)),
  ];
  const n = Math.max(1, Math.round(w / 1.3));
  for (let k = 1; k < n; k++) p.push(bx(0.016, h, 0.016, 0x3a3f47, -0.05, cy, -w / 2 + (w * k) / n));
  return p;
}

/** 발레 바(길이 z 방향 len, 원점 = 바 아래 바닥 가운데, 벽이 +x): 나무 바 + 벽 고정대 */
export function barre(len: number): P.Part[] {
  const p: P.Part[] = [pp(at(cyl(0.03, 0.03, len, 8).rotateX(Math.PI / 2), 0, 1.0, 0), 0xc9a27a)];
  const n = Math.max(2, Math.round(len / 1.6) + 1);
  for (let k = 0; k < n; k++) {
    const z = -len / 2 + 0.1 + (k * (len - 0.2)) / (n - 1);
    p.push(bx(0.34, 0.035, 0.035, 0x3a3f47, 0.15, 1.0, z));
    p.push(bx(0.035, 0.06, 0.07, 0x3a3f47, 0.32, 1.0, z));
  }
  return p;
}

/** 신발 한 짝(앞 = -x). 밑창·발등·코 */
function shoe(col: number, z: number, x = 0): P.Part[] {
  return [bx(0.26, 0.03, 0.1, 0xe8e6e0, x, 0.015, z), bx(0.17, 0.07, 0.092, col, x + 0.03, 0.065, z), bx(0.1, 0.055, 0.092, darker(col, 0.85), x - 0.07, 0.057, z)];
}
/** 신발 줄(원점 = 줄 가운데, 줄 방향 z): n 켤레 */
export function shoePairs(n: number, seed = 0): P.Part[] {
  const cols = [0xd04a3a, 0x3a78d8, 0x2a2e35, 0xe9e6dc, 0x4ac26a, 0xf2d24a];
  const p: P.Part[] = [];
  for (let k = 0; k < n; k++) { const c = cols[(k + seed) % cols.length]!, z = (k - (n - 1) / 2) * 0.3; p.push(...shoe(c, z - 0.065), ...shoe(c, z + 0.065, ((k * 7) % 3 - 1) * 0.02)); }
  return p;
}
/** 신발장(원점 = 벽 면, 벽이 +x, 폭 z w): 낮은 3단 열린 칸에 신발 줄 */
export function shoeRack(w = 2.4): P.Part[] {
  const p: P.Part[] = [
    bx(0.3, 0.84, 0.03, 0x9c7a52, -0.15, 0.42, -w / 2 + 0.015), bx(0.3, 0.84, 0.03, 0x9c7a52, -0.15, 0.42, w / 2 - 0.015),
    bx(0.02, 0.84, w, 0x7a5c3a, -0.01, 0.42, 0),
  ];
  const pairs = Math.floor((w - 0.2) / 0.3), cols = [0xd04a3a, 0x3a78d8, 0x2a2e35, 0xe9e6dc, 0x4ac26a, 0xf2d24a, 0x8a58c8];
  for (let t = 0; t < 3; t++) {
    p.push(bx(0.3, 0.03, w, 0xb08a60, -0.15, 0.03 + t * 0.3, 0));
    for (let k = 0; k < pairs; k++) {
      if ((k + t * 3) % 4 === 3) continue;
      const z = -((pairs - 1) * 0.3) / 2 + k * 0.3, c = cols[(k * 2 + t) % cols.length]!;
      for (const q of [...shoe(c, -0.065), ...shoe(c, 0.065)]) p.push({ key: q.key, g: q.g.translate(-0.14, 0.045 + t * 0.3, z) });
    }
  }
  return p;
}

/** 노란 위험 표지(원점 = 벽 면, 벽이 +x, 높이 1.55): 노란 마름모 판 + 검은 테 + 느낌표 + 아래 검정·노랑 줄 띠 */
export function hazardSign(): P.Part[] {
  // T3-65(ROOM_BRIEFS 넘김 ②): 판 0.5→0.68, 노랑 #FFD23A(발광 없음), 아래 줄 띠 9칸 — 복도 먼 시점에서 손전등이 닿으면 가장 먼저 튀는 색
  const Y = 0xffd23a;
  const p: P.Part[] = [
    pp(at(box(0.012, 0.68, 0.68), -0.006, 1.6, 0, 0, Math.PI / 4), 0x15171a),
    pp(at(box(0.012, 0.6, 0.6), -0.013, 1.6, 0, 0, Math.PI / 4), Y),
    bx(0.006, 0.22, 0.055, 0x15171a, -0.021, 1.66, 0), bx(0.006, 0.055, 0.055, 0x15171a, -0.021, 1.48, 0),
  ];
  for (let k = 0; k < 9; k++) p.push(bx(0.012, 0.08, 0.08, k % 2 ? 0x15171a : Y, -0.006, 1.0, (k - 4) * 0.08));
  return p;
}

/** 학생 책상 가림판 한 칸(앞 = -x: 학생이 -x 쪽을 본다): 상판 + 양옆 다리판 + 앞 천 가림판 + 낮은 옆 가림판 */
export function studyCarrel(): P.Part[] {
  const FAB = 0x7d8a99;
  return [
    bx(0.55, 0.03, 0.95, 0xd9c9a8, 0, 0.72, 0, 0xb8a888),
    bx(0.5, 0.7, 0.03, 0x8c8f94, 0, 0.35, -0.46), bx(0.5, 0.7, 0.03, 0x8c8f94, 0, 0.35, 0.46),
    bx(0.03, 0.42, 0.95, FAB, -0.26, 0.93, 0, 0x5f6c7b),
    bx(0.5, 0.3, 0.025, FAB, 0, 0.88, -0.47), bx(0.5, 0.3, 0.025, FAB, 0, 0.88, 0.47),
  ];
}

/** 단순한 의자(앞 = -x): 좌판 + 등받이 + 다리 4. 색 지정 */
export function simpleChair(col = 0x2f5f8f): P.Part[] {
  const p: P.Part[] = [bx(0.4, 0.04, 0.4, col, 0, 0.44, 0, darker(col, 0.8)), bx(0.03, 0.32, 0.38, col, 0.19, 0.68, 0, darker(col, 0.8))];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(bx(0.03, 0.42, 0.03, 0x6b7078, sx * 0.17, 0.21, sz * 0.17));
  return p;
}

/** 6인용 모둠 책상(긴 쪽 x 방향 1.9 × z 1.1): 상판 + 다리판 + 모둠 색 표지 */
export function groupTable(accent: number): P.Part[] {
  return [
    bx(1.1, 0.04, 1.9, 0xd9cdb0, 0, 0.72, 0, 0xb8ac90),
    bx(1.0, 0.04, 1.8, darker(0xd9cdb0, 0.9), 0, 0.68, 0),
    bx(0.04, 0.68, 1.5, 0x8c8f94, 0, 0.34, 0),
    bx(0.14, 0.2, 0.04, accent, 0, 0.84, 0),                                    // 모둠 색 표지
  ];
}

/** 지난 시험 일정표(원점 = 벽 면, 벽이 +x, 가운데 높이 1.55): 흰 종이 + 머리띠 + 칸 선 + 색 칸(글자 없음) */
export function examSchedule(w: number, h: number): P.Part[] {
  const y = 1.55, cols = 6, rows = 5;
  const p: P.Part[] = [bx(0.01, h, w, 0xf1efe6, -0.005, y, 0), bx(0.006, 0.1, w - 0.08, 0x3a5a8a, -0.012, y + h / 2 - 0.08, 0)];
  const gw = w - 0.16, gh = h - 0.3, gx = -gw / 2, gy = y + h / 2 - 0.16;
  for (let k = 0; k <= rows; k++) p.push(bx(0.004, 0.008, gw, 0x8a8e94, -0.011, gy - (gh * k) / rows, 0));
  for (let k = 0; k <= cols; k++) p.push(bx(0.004, gh, 0.008, 0x8a8e94, -0.011, gy - gh / 2, gx + (gw * k) / cols));
  const cells: [number, number, number][] = [[0, 1, 0xe9d36a], [1, 3, 0xf0a0a8], [2, 0, 0x9ad0a4], [2, 4, 0x7fb0d8], [3, 2, 0xe9d36a], [4, 5, 0xf0a0a8], [1, 5, 0x9ad0a4], [3, 3, 0x7fb0d8]];
  for (const [r, c, col] of cells) p.push(bx(0.006, gh / rows - 0.02, gw / cols - 0.02, col, -0.013, gy - (gh * (r + 0.5)) / rows, gx + (gw * (c + 0.5)) / cols));
  return p;
}

/** 단순 책상(길이 z 방향 len, 앞 = -x): 상판 + 양옆 다리판 */
export function plainDesk(len = 1.2): P.Part[] {
  return [
    bx(0.6, 0.04, len, 0xc9a27a, 0, 0.74, 0, 0xa88255),
    bx(0.55, 0.72, 0.04, 0x8c6c4a, 0, 0.36, -len / 2 + 0.03), bx(0.55, 0.72, 0.04, 0x8c6c4a, 0, 0.36, len / 2 - 0.03),
    bx(0.02, 0.36, len - 0.1, 0x8c6c4a, 0.26, 0.5, 0),
  ];
}

/** 우승기(원점 = 벽 면, 벽이 +x, 가운데 높이 1.8): 색 깃발 + 윗막대 + 흰 줄 둘 */
export function banner(col: number): P.Part[] {
  return [
    bx(0.02, 0.03, 0.58, 0x3a3f47, -0.01, 2.27, 0),
    bx(0.01, 0.9, 0.5, col, -0.005, 1.8, 0, darker(col, 0.8)),
    bx(0.006, 0.05, 0.5, 0xf1efe9, -0.012, 1.95, 0), bx(0.006, 0.05, 0.5, 0xf1efe9, -0.012, 1.7, 0),
  ];
}

/** 트로피 진열장(앞 = -x, 폭 z w, 높이 1.8): 나무 틀 + 유리 + 3단에 금빛 컵 */
export function trophyShelf(w = 1.6): P.Part[] {
  const p: P.Part[] = [
    bx(0.4, 1.8, 0.04, 0x8a6a4a, 0, 0.9, -w / 2 + 0.02), bx(0.4, 1.8, 0.04, 0x8a6a4a, 0, 0.9, w / 2 - 0.02),
    bx(0.02, 1.8, w, 0x6e5238, 0.19, 0.9, 0), bx(0.4, 0.04, w, 0x8a6a4a, 0, 1.78, 0), bx(0.4, 0.5, w, 0x7a5c3a, 0, 0.25, 0),
    part('glass', at(box(0.01, 1.2, w - 0.08), -0.2, 1.15, 0)),
  ];
  for (let t = 0; t < 3; t++) {
    const y = 0.56 + t * 0.4;
    p.push(bx(0.36, 0.03, w - 0.08, 0xb08a60, 0, y, 0));
    for (let k = 0; k < 4; k++) {
      const z = -w / 2 + 0.2 + k * ((w - 0.4) / 3), h = 0.14 + ((k + t) % 3) * 0.04;
      p.push(bx(0.1, 0.04, 0.1, 0x3a3f47, -0.02, y + 0.035, z));
      p.push(pp(at(cyl(0.06, 0.035, h, 8), -0.02, y + 0.055 + h / 2, z), (k + t) % 2 ? 0xe3b94a : 0xc9ced4, 0xa88a30));
    }
  }
  return p;
}

/** 걸이대(원점 = 벽 면, 벽이 +x, 높이 1.7): 가로 봉 + 옷걸이에 걸린 옷 여럿 */
export function costumeRail(n = 4): P.Part[] {
  const p: P.Part[] = [bx(0.2, 0.03, 0.03, 0x3a3f47, -0.1, 1.72, -0.9), bx(0.2, 0.03, 0.03, 0x3a3f47, -0.1, 1.72, 0.9), pp(at(cyl(0.015, 0.015, 1.9, 6).rotateX(Math.PI / 2), -0.2, 1.72, 0), 0xc9ced4)];
  const cols = [0x2f6aa8, 0x8a3a5a, 0x2a2e35, 0xc9b07a, 0x4a8a6a];
  for (let k = 0; k < n; k++) {
    const z = -0.7 + k * (1.4 / Math.max(1, n - 1));
    p.push(bx(0.04, 0.03, 0.34, 0x6b7078, -0.2, 1.68, z));
    p.push(bx(0.06, 0.8 - (k % 2) * 0.2, 0.36, cols[k % cols.length]!, -0.2, 1.24 - (k % 2) * 0.1, z, darker(cols[k % cols.length]!, 0.8)));
  }
  return p;
}

/** 음향 카트(원점 = 바닥 가운데): 검은 몸통 + 스피커 원 둘 + 초록 켜짐 점 + 바퀴 */
export function speakerCart(): P.Part[] {
  const p: P.Part[] = [
    pp(at(rbox(0.5, 0.9, 0.7, 0.02), 0, 0.5, 0), 0x2a2e35, 0x1c1f24),
    pp(at(cyl(0.16, 0.16, 0.03, 14).rotateZ(Math.PI / 2), -0.26, 0.68, -0.17), 0x15171a), pp(at(cyl(0.16, 0.16, 0.03, 14).rotateZ(Math.PI / 2), -0.26, 0.68, 0.17), 0x15171a),
    bx(0.52, 0.04, 0.74, 0x3a3f47, 0, 0.97, 0),
    part('exitGlow', at(box(0.008, 0.016, 0.016), -0.262, 0.36, 0.25)),
  ];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(bx(0.07, 0.08, 0.07, 0x22262c, sx * 0.2, 0.04, sz * 0.3));
  return p;
}

/** 세워 둔 말린 요가·무용 매트(원점 = 바닥 가운데) */
export function rolledMats(): P.Part[] {
  return [0x6a4a9a, 0x2a8a8a, 0xc0508a].map((c, k) => pp(at(cyl(0.12, 0.12, 1.1, 12), (k % 2) * 0.1, 0.55, k * 0.27 - 0.27), c, darker(c, 0.8)));
}

/** 물리 시연 회로판(앞 = -x, 원점 = 바닥 가운데로 놓고 높이는 호출 쪽에서 h0 로): 세운 나무 판 + 초록 회로 + 전구 둘 + 건전지 + 색 도선 */
export function circuitDemo(): P.Part[] {
  const p: P.Part[] = [
    bx(0.03, 0.5, 0.78, 0xb08a60, 0, 0.3, 0, 0x8c6c4a),
    bx(0.012, 0.42, 0.7, 0x2a7a4a, -0.02, 0.3, 0, 0x1f5c38),
    bx(0.3, 0.03, 0.4, 0x6b7078, 0.14, 0.04, 0),                                                   // 뒤 받침
    bx(0.03, 0.34, 0.03, 0x6b7078, 0.08, 0.14, 0, 0),
    bx(0.04, 0.16, 0.1, 0x2a2e35, -0.04, 0.16, -0.27), bx(0.02, 0.03, 0.08, 0xe3b52a, -0.065, 0.2, -0.27),   // 건전지 상자
    bx(0.012, 0.012, 0.28, 0xe0463c, -0.032, 0.35, 0), bx(0.012, 0.012, 0.28, 0x15171a, -0.032, 0.25, 0),
    bx(0.012, 0.1, 0.012, 0xe0463c, -0.032, 0.3, -0.14), bx(0.012, 0.1, 0.012, 0x15171a, -0.032, 0.3, 0.14),
  ];
  for (const z of [-0.12, 0.2]) {
    p.push(pp(at(cyl(0.025, 0.025, 0.05, 8).rotateZ(Math.PI / 2), -0.052, 0.3, z), 0x8a9098));   // 소켓
    p.push(pp(at(sphere(0.058, 10, 8), -0.1, 0.3, z), 0xdfe6ea, 0xaebcc4));                          // 전구(꺼짐, 뽀얀 유리)
    p.push(bx(0.006, 0.03, 0.008, 0x2a2e35, -0.1, 0.3, z));                                        // 필라멘트
  }
  // T5-63 r2: 물리실 칠판과 같은 분필 전구 그림(흰 선: 원 + ∩ 필라멘트 + 받침)을 판 왼쪽 위에 — 칠판 단서가 이 판에 쓰인다는 표시
  const cy = 0.44, cz = -0.27, r = 0.042, W = 0xe8e6dc;
  for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; p.push(pp(at(box(0.003, 0.006, 0.024), -0.028, cy + r * Math.sin(a), cz + r * Math.cos(a), 0, Math.PI / 2 - a, 0), W)); }
  for (const dz of [-0.012, 0.012]) p.push(bx(0.003, 0.04, 0.005, W, -0.028, cy - 0.02, cz + dz));
  p.push(bx(0.003, 0.005, 0.029, W, -0.028, cy, cz));
  p.push(bx(0.003, 0.022, 0.028, W, -0.028, cy - r - 0.013, cz));
  return p;
}

/** 실물화상기 카트(원점 = 바닥 가운데): 낮은 상자 + 기둥 + 카메라 팔 */
export function docCameraCart(): P.Part[] {
  return [
    pp(at(rbox(0.5, 0.78, 0.66, 0.015), 0, 0.42, 0), 0x8c98a4, 0x6a7580),
    bx(0.6, 0.03, 0.76, 0xd7dadd, 0, 0.84, 0),
    bx(0.3, 0.02, 0.4, 0x2a2e35, -0.05, 0.87, 0),
    bx(0.03, 0.55, 0.03, 0x3a3f47, 0.2, 1.13, 0),
    bx(0.3, 0.04, 0.08, 0x3a3f47, 0.04, 1.4, 0),
    bx(0.08, 0.06, 0.1, 0x15171a, -0.12, 1.38, 0),
    ...[-1, 1].flatMap((sz) => [-1, 1].map((sx) => bx(0.07, 0.08, 0.07, 0x22262c, sx * 0.2, 0.04, sz * 0.28))),
  ];
}

// ── 매점 부품 ──
/** 아이스크림 냉동고(원점 = 바닥 가운데, 앞 = -x, 폭 z 1.5): 흰 몸 + 위 유리 + 안의 차가운 빛 + 아이스크림 색 줄 */
export function chestFreezer(): P.Part[] {
  const p: P.Part[] = [
    pp(at(rbox(0.72, 0.8, 1.5, 0.02), 0, 0.4, 0), 0xe4e6e8, 0xc4c8cc),
    bx(0.74, 0.04, 1.52, 0x9aa0a6, 0, 0.82, 0),
    part('wcGlow', at(box(0.6, 0.012, 1.34), 0, 0.82, 0)),
    part('glass', at(box(0.64, 0.012, 1.38), 0, 0.875, 0)),
    bx(0.012, 0.06, 1.3, 0x3a78d8, -0.366, 0.56, 0),
  ];
  const cols = [0xe0463c, 0xf2d24a, 0x7fb0d8, 0xe8a0b8, 0x8ac08a, 0xf4f1e8];
  for (let k = 0; k < 9; k++) p.push(bx(0.5, 0.03, 0.08, cols[k % 6]!, 0, 0.84, -0.6 + k * 0.15));
  return p;
}

/** 계산대(원점 = 바닥 가운데, 앞 = -x 쪽이 손님, 길이 z): 나무 몸통 + 흰 상판 + 포스기 + 동전 쟁반 + 사탕 통 + 엎어 둔 팻말 */
export function checkoutCounter(len = 2.4): P.Part[] {
  return [
    pp(at(rbox(0.7, 1.0, len, 0.012), 0, 0.5, 0), 0xc9a27a, 0xa88255),
    bx(0.78, 0.05, len + 0.06, 0xe9e7e0, 0, 1.025, 0),
    bx(0.3, 0.05, 0.36, 0x2a2e35, 0.1, 1.075, -0.6),
    pp(at(rbox(0.03, 0.2, 0.3, 0.008), 0.0, 1.2, -0.6, 0, 0, 0.35), 0x15171a),
    part('screen', at(box(0.006, 0.16, 0.26), -0.0135 * Math.cos(0.35), 1.2 - 0.0135 * Math.sin(0.35), -0.6, 0, 0, 0.35)),   // 몸체와 같이 기운다(T5-20)
    pp(at(cyl(0.12, 0.12, 0.02, 12), -0.1, 1.062, 0.2), 0x7a8088),
    ...[0xe0463c, 0xf2d24a, 0x4ac26a].map((c, k) => pp(at(cyl(0.05, 0.05, 0.16, 8), 0.2, 1.13, 0.55 + k * 0.14), c)),
    pp(at(rbox(0.03, 0.24, 0.42, 0.006), -0.02, 1.2, 0.9, 0, 0, -0.3), 0xf2eee2),                 // 엎어 둔 '준비 중' 팻말(뒷면, 글자 없음)
    bx(0.01, 0.03, 0.42, 0xc4302b, 0.0, 1.13, 0.9),
  ];
}

// ───────────── 3~6층 방별 꾸밈(T3-46d)에서 새로 만든 부품 ─────────────
/** 에스프레소 머신(원점 = 놓는 면 가운데, 앞 = -x): 짙은 몸 + 그룹헤드 둘 + 받침 격자 + 위 컵 데우는 판 + 대기 LED(초록·붉은 점) + 작은 화면 */
export function coffeeMachine(): P.Part[] {
  const p: P.Part[] = [
    pp(at(rbox(0.46, 0.4, 0.66, 0.02), 0, 0.2, 0), 0x2a2e35, 0x1c1f24),
    bx(0.48, 0.04, 0.68, 0xb6bac0, 0, 0.41, 0),                                              // 윗판(컵 데움)
    bx(0.5, 0.025, 0.6, 0x8a9098, -0.02, 0.018, 0),                                          // 받침 격자
    bx(0.012, 0.12, 0.52, 0x15181c, -0.236, 0.28, 0),                                        // 앞 패널
  ];
  for (const z of [-0.17, 0.17]) {
    p.push(pp(at(cyl(0.045, 0.045, 0.05, 10), -0.18, 0.22, z), 0xb6bac0));                    // 그룹헤드
    p.push(bx(0.18, 0.025, 0.04, 0x15181c, -0.28, 0.215, z));                                // 포타필터 손잡이
    p.push(pp(at(cyl(0.035, 0.03, 0.07, 8), -0.2, 0.09, z), 0xf1ede2));                       // 받친 컵
  }
  p.push(lit('exitGlow', 0.018, -0.243, 0.34, -0.2), lit('ledRed', 0.018, -0.243, 0.34, -0.15), lit('moonGlow', 0.05, -0.243, 0.34, 0.16));   // 대기 LED + 작은 화면
  return p;
}

/** 종이컵 탑 셋(원점 = 놓는 면 가운데): 흰 컵 쌓음 둘 + 갈색 컵 하나 + 뚜껑 통 */
export function cupTower(): P.Part[] {
  const p: P.Part[] = [];
  for (const [z, h, c] of [[-0.12, 0.3, 0xf4f1e8], [0.04, 0.22, 0xf4f1e8], [0.2, 0.26, 0xcfa070]] as const) {
    p.push(pp(at(cyl(0.05, 0.036, h, 10), 0, h / 2, z), c, darker(c, 0.85)));
    p.push(pp(at(cyl(0.054, 0.054, 0.012, 10), 0, h - 0.004, z), darker(c, 0.9)));
  }
  p.push(pp(at(cyl(0.06, 0.06, 0.1, 10), 0.14, 0.05, -0.2), 0x6b7078));
  return p;
}

/** 원형 카페 탁자(원점 = 바닥 가운데): 지름 0.9 상판 + 기둥 + 둥근 받침 + 머그 하나 */
export function cafeTable(top = 0xc9a27a): P.Part[] {
  return [
    pp(at(cyl(0.45, 0.45, 0.04, 18), 0, 0.74, 0), top, darker(top, 0.8)),
    pp(at(cyl(0.04, 0.05, 0.7, 8), 0, 0.37, 0), 0x3a3f47),
    pp(at(cyl(0.26, 0.28, 0.03, 12), 0, 0.015, 0), 0x3a3f47),
    pp(at(cyl(0.04, 0.035, 0.09, 8), 0.12, 0.805, 0.08), 0xe8e4d8),
  ];
}

/** 휴지 상자 + 머그 둘(원점 = 놓는 면 가운데): 상담 탁자 한가운데 놓이는 '한 가지' */
export function tissueAndCups(): P.Part[] {
  const p: P.Part[] = [
    pp(at(rbox(0.12, 0.09, 0.26, 0.012), 0, 0.045, 0), 0xdde6ea),
    bx(0.07, 0.045, 0.1, 0xfafafa, 0, 0.1, 0.02),                                            // 뽑혀 나온 휴지
    bx(0.125, 0.004, 0.2, 0x8aa8c0, 0, 0.092, 0),                                            // 윗면 띠
  ];
  for (const [x, z, c] of [[-0.3, -0.2, 0xe8e4d8], [-0.22, 0.28, 0x7f9fd0]] as const) {
    p.push(pp(at(cyl(0.04, 0.035, 0.09, 10), x, 0.045, z), c));
    p.push(bx(0.03, 0.03, 0.008, darker(c, 0.7), x, 0.05, z + 0.045));
  }
  return p;
}

/** 말아 둔 현수막(원점 = 바닥 가운데): 비스듬히 세운 두루마리 둘, 끝에 붉은 띠 */
export function rolledBanners(): P.Part[] {
  const p: P.Part[] = [];
  [[0, 0, 0xf1eee4, 0xc4302b], [0.2, 0.08, 0xe8e4d8, 0x3a78d8]].forEach(([x, z, c, s], k) => {
    const lean = 0.06 + k * 0.03;
    p.push(pp(at(cyl(0.085, 0.085, 1.6, 10), x as number, 0.8, z as number, 0, 0, lean), c as number, darker(c as number, 0.85)));
    p.push(pp(at(cyl(0.088, 0.088, 0.08, 10), (x as number) + 0.05, 1.5, z as number, 0, 0, lean), s as number));
  });
  return p;
}

/** 풍선 자루 + 상자(원점 = 바닥 가운데): 그물 자루에 든 색 풍선 한 무더기 */
export function balloonBag(): P.Part[] {
  const p: P.Part[] = [pp(at(rbox(0.5, 0.26, 0.4, 0.02), 0, 0.13, 0), 0xc9a27a, 0x9a7a52)];
  [[-0.12, -0.08, 0xe0463c], [0.1, -0.1, 0x3a78d8], [0.0, 0.08, 0xf2d24a], [-0.14, 0.1, 0x4ac26a], [0.14, 0.08, 0xe86a9a], [0.0, -0.02, 0xf08a2c]].forEach(([x, z, c], k) => {
    p.push(pp(at(sphere(0.13, 8, 6), x as number, 0.36 + (k % 2) * 0.08, z as number), c as number));
  });
  return p;
}

/** 학생회 메모(피아노 단서, T5-63 · H-47 ①): 연한 노랑 종이에 빈 오선 다섯 줄 + 음표 하나(높이 = 답 아님, 가운데 줄 고정)
 *  + 아래 작은 건반 띠(흰 건반·검은 건반) + 붉은 핀. 같은 건반 띠를 피아노 앞판에도 붙여(pianoKeyTag) 둘을 그림으로 잇는다 */
export function musicNote(w = 0.42, h = 0.32): P.Part[] {
  const p: P.Part[] = [bx(0.006, h, w, 0xf2dc8a, -0.003, 0, 0)];
  for (let k = 0; k < 5; k++) p.push(bx(0.004, 0.006, w * 0.84, 0x3a3a44, -0.007, h * 0.3 - k * 0.028, 0));
  p.push(pp(at(sphere(0.02, 8, 6).scale(0.5, 0.75, 1.1), -0.009, h * 0.3 - 2 * 0.028, -w * 0.1), 0x2a2a32));   // 음표 머리(가운데 줄)
  p.push(bx(0.004, 0.1, 0.006, 0x2a2a32, -0.009, h * 0.3 - 2 * 0.028 + 0.05, -w * 0.1 + 0.02));                  // 기둥
  p.push(bx(0.003, 0.012, w * 0.12, 0x2a2a32, -0.009, h * 0.3 - 2 * 0.028 + 0.095, -w * 0.1 + 0.07));             // 꼬리(깃발)
  p.push(...keyStrip(w * 0.62, 0.06, -0.008, -h * 0.3));
  p.push(pp(at(sphere(0.016, 6, 4), -0.012, h / 2 - 0.02, 0), 0xc4302b));
  return p;
}
/** 작은 건반 띠(원점 기준 x = 앞으로 뜬 거리, 가운데 y·z): 흰 건반 7 + 검은 건반 5. 학생회 메모와 피아노 앞판에 같이 쓴다 */
export function keyStrip(w: number, h: number, x: number, y: number, z = 0): P.Part[] {
  const p: P.Part[] = [bx(0.003, h, w, 0xf6f4ee, x, y, z)];
  for (let k = 1; k < 7; k++) p.push(bx(0.003, h, 0.003, 0x8a8a90, x - 0.0015, y, z - w / 2 + (k * w) / 7));
  [1, 2, 4, 5, 6].forEach((k) => p.push(bx(0.003, h * 0.6, w / 12, 0x1c1c22, x - 0.003, y + h * 0.2, z - w / 2 + (k * w) / 7)));
  return p;
}
/** 피아노 앞판 건반 띠 꼬리표(학생회 메모와 같은 그림) — 원점 = 붙일 면 가운데, 앞 = -x */
export function pianoKeyTag(): P.Part[] {
  return [bx(0.004, 0.11, 0.3, 0xf2dc8a, -0.002, 0, 0), ...keyStrip(0.24, 0.06, -0.005, 0)];
}

/** 스포이트 표지(화학실 단서 짝, T5-63 r2): 크림 바탕 + 붉은 테두리 + 붉은 고무 머리·회색 목·유리관·끝 + 파란 방울.
 *  벽에 붙임(원점 = 면 가운데, 앞 = -x, y 상대), s = 배율. 시약장 유리문과 실험 노트 쪽에 같은 그림을 쓴다 */
export function dropperSign(s = 1): P.Part[] {
  const W = 0.2 * s, H = 0.3 * s, b = 0.012 * s;
  const p: P.Part[] = [bx(0.004, H, W, 0xf6f0d8, -0.002, 0, 0)];
  for (const [h, w, y, z] of [[b, W, H / 2 - b / 2, 0], [b, W, -H / 2 + b / 2, 0], [H, b, 0, W / 2 - b / 2], [H, b, 0, -W / 2 + b / 2]] as const) p.push(bx(0.005, h, w, 0xc4302b, -0.003, y, z));
  p.push(pp(at(sphere(0.034 * s, 10, 8).scale(0.35, 1.25, 1), -0.006, 0.08 * s, 0), 0xd8443c));   // 고무 머리
  p.push(bx(0.006, 0.014 * s, 0.05 * s, 0x5a5e64, -0.006, 0.035 * s, 0));                         // 목
  p.push(bx(0.006, 0.11 * s, 0.024 * s, 0xa9d4ec, -0.006, -0.027 * s, 0));                        // 유리관
  p.push(bx(0.006, 0.028 * s, 0.01 * s, 0xa9d4ec, -0.006, -0.096 * s, 0));                        // 끝
  p.push(pp(at(sphere(0.012 * s, 8, 6).scale(0.4, 1.25, 1), -0.006, -0.118 * s, 0.035 * s), 0x3a78d8));   // 떨어지는 방울
  return p;
}

/** 금고 옆 낙서(카페 금고 단서, T5-63 · H-47 ⑨): 종이에 둥근 다이얼 그림 + 짧은 손잡이 + 갈겨 쓴 선 둘 + 붉은 핀(앞 = -x) */
export function dialNote(w = 0.3, h = 0.22): P.Part[] {
  const p: P.Part[] = [bx(0.006, h, w, 0xf2dc8a, -0.003, 0, 0)];
  p.push(pp(at(new THREE.TorusGeometry(0.045, 0.006, 5, 16).rotateY(Math.PI / 2), -0.008, 0.01, -w * 0.2), 0x2a2a32));
  p.push(bx(0.004, 0.006, 0.045, 0x2a2a32, -0.009, 0.01, -w * 0.2 + 0.07));
  p.push(bx(0.004, 0.022, 0.006, 0x2a2a32, -0.009, 0.045, -w * 0.2));
  for (let k = 0; k < 2; k++) p.push(bx(0.004, 0.01, w * 0.32, 0x4a3a28, -0.007, 0.04 - k * 0.05, w * 0.2));
  p.push(pp(at(sphere(0.014, 6, 4), -0.012, h / 2 - 0.02, 0), 0xc4302b));
  return p;
}

/** 단서 메모 한 장(벽에 붙임, 원점 = 벽 면 가운데, y 절대): 연한 노랑 종이 + 갈겨 쓴 선(글자 아님) + 붉은 핀 */
export function clueNote(w = 0.34, h = 0.26): P.Part[] {
  const p: P.Part[] = [bx(0.006, h, w, 0xf2dc8a, -0.003, 0, 0)];
  for (let k = 0; k < 4; k++) p.push(bx(0.004, 0.012, w * (0.78 - (k % 3) * 0.14), 0x4a3a28, -0.007, h * 0.3 - k * h * 0.2, -(w * 0.06) * (k % 2)));
  p.push(pp(at(sphere(0.016, 6, 4), -0.012, h / 2 - 0.02, 0), 0xc4302b));
  return p;
}
