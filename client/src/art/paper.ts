// 게시판 인쇄물 아틀라스 (글자·괘선만 캔버스로. 그림이 필요하면 ASSETS.md → Codex).
// 4칸 × 2줄. 칸 번호 0~7: 시간표, 가정통신문, 급식 안내, 학급 규칙, 동아리 모집, 수행평가 일정, 독서 안내, 빈 메모지
import * as THREE from 'three';

export const PAPER_COLS = 4, PAPER_ROWS = 2, PAPER_CELLS = PAPER_COLS * PAPER_ROWS;
const CW = 256, CH = 340;
const SANS = "'Pretendard', 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif";

let tex: THREE.CanvasTexture | null = null;

export function paperAtlas(): THREE.CanvasTexture {
  if (tex) return tex;
  const cv = document.createElement('canvas'); cv.width = CW * PAPER_COLS; cv.height = CH * PAPER_ROWS;
  const c = cv.getContext('2d') as CanvasRenderingContext2D;
  c.fillStyle = '#ffffff'; c.fillRect(0, 0, cv.width, cv.height);
  const ink = '#2b2f38', grey = '#9aa0aa', soft = '#c9ccd2';
  const cell = (i: number, draw: (x: number, y: number) => void) => {
    const x = (i % PAPER_COLS) * CW, y = Math.floor(i / PAPER_COLS) * CH;
    c.save(); c.beginPath(); c.rect(x, y, CW, CH); c.clip(); draw(x, y); c.restore();
  };
  const text = (s: string, x: number, y: number, size: number, color = ink, weight = 700) => {
    c.fillStyle = color; c.font = `${weight} ${size}px ${SANS}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, x, y);
  };
  const lines = (x: number, y: number, w: number, n: number, gap: number) => {
    c.fillStyle = soft;
    for (let k = 0; k < n; k++) c.fillRect(x, y + k * gap, w * (k % 4 === 3 ? 0.6 : 0.95), 5);
  };
  // 0 시간표
  cell(0, (x, y) => {
    text('2학년 시간표', x + CW / 2, y + 30, 24);
    const days = ['월', '화', '수', '목', '금'];
    const gx = x + 34, gy = y + 58, cw = 42, rh = 36;
    c.strokeStyle = grey; c.lineWidth = 2;
    for (let i = 0; i <= 5; i++) { c.beginPath(); c.moveTo(gx + i * cw, gy); c.lineTo(gx + i * cw, gy + rh * 7.5); c.stroke(); }
    for (let j = 0; j <= 7; j++) { c.beginPath(); c.moveTo(gx, gy + j * rh + (j ? rh * 0.5 : 0)); c.lineTo(gx + cw * 5, gy + j * rh + (j ? rh * 0.5 : 0)); c.stroke(); }
    days.forEach((d, i) => text(d, gx + i * cw + cw / 2, gy + rh * 0.27, 17));
    const sub = ['국어', '수학', '영어', '과학', '사회', '체육', '음악', '미술', '한국사'];
    for (let j = 0; j < 7; j++) for (let i = 0; i < 5; i++) text(sub[(i * 3 + j * 2) % sub.length]!, gx + i * cw + cw / 2, gy + rh * 0.5 + j * rh + rh / 2 + 2, 13, '#3a3f4a', 500);
  });
  // 1 가정통신문
  cell(1, (x, y) => {
    text('가정통신문', x + CW / 2, y + 40, 30);
    c.fillStyle = grey; c.fillRect(x + 30, y + 64, CW - 60, 3);
    text('기말고사 안내', x + CW / 2, y + 92, 18, '#4a505c', 600);
    lines(x + 28, y + 120, CW - 56, 11, 18);
    text('학교장', x + CW / 2 + 30, y + CH - 30, 14, '#4a505c', 600);
  });
  // 2 급식 안내
  cell(2, (x, y) => {
    text('12월 급식 안내', x + CW / 2, y + 34, 24);
    c.strokeStyle = grey; c.lineWidth = 2;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) c.strokeRect(x + 18 + i * 44, y + 66 + j * 62, 44, 62);
    c.fillStyle = soft;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) c.fillRect(x + 24 + i * 44, y + 84 + j * 62 + k * 12, 30 - k * 5, 4);
  });
  // 3 학급 규칙 (손으로 쓴 듯한 큰 글씨)
  cell(3, (x, y) => {
    c.fillStyle = '#fff6d8'; c.fillRect(x, y, CW, CH);
    text('우리 반 약속', x + CW / 2, y + 44, 28, '#c0392b');
    ['1. 지각하지 않기', '2. 자리 정리하기', '3. 서로 배려하기', '4. 야자 시간 조용히'].forEach((s, i) => {
      c.fillStyle = ink; c.font = `600 20px ${SANS}`; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(s, x + 26, y + 104 + i * 50);
    });
  });
  // 4 동아리 모집 (색 띠 포스터)
  cell(4, (x, y) => {
    c.fillStyle = '#2f6fbf'; c.fillRect(x, y, CW, 120);
    text('동아리 축제', x + CW / 2, y + 48, 32, '#ffffff', 800);
    text('D-7', x + CW / 2, y + 92, 26, '#ffe07a', 800);
    lines(x + 30, y + 150, CW - 60, 8, 20);
  });
  // 5 수행평가 일정
  cell(5, (x, y) => {
    text('수행평가 일정', x + CW / 2, y + 36, 24);
    for (let k = 0; k < 6; k++) {
      c.fillStyle = k === 1 ? '#e0463c' : '#3a3f4a'; c.font = `600 16px ${SANS}`; c.textAlign = 'left'; c.fillText(`12/${10 + k * 2}`, x + 24, y + 86 + k * 40);
      c.fillStyle = soft; c.fillRect(x + 84, y + 82 + k * 40, 130 - (k % 3) * 20, 5);
    }
  });
  // 6 독서 안내
  cell(6, (x, y) => {
    c.fillStyle = '#e8f1e0'; c.fillRect(x, y, CW, CH);
    text('이달의 책', x + CW / 2, y + 40, 26, '#2e6b3a');
    c.fillStyle = '#b9cfae'; c.fillRect(x + 70, y + 76, 116, 150);
    lines(x + 30, y + 250, CW - 60, 4, 18);
  });
  // 7 메모지
  cell(7, (x, y) => {
    c.fillStyle = '#fbf3c8'; c.fillRect(x, y, CW, CH);
    c.strokeStyle = '#e2d79a'; c.lineWidth = 2;
    for (let k = 0; k < 9; k++) { c.beginPath(); c.moveTo(x + 18, y + 60 + k * 30); c.lineTo(x + CW - 18, y + 60 + k * 30); c.stroke(); }
  });
  tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

/** 아틀라스 칸 i를 쓰는 종이 평면(법선 +x, 너비 w(z), 높이 h(y)) */
export function paperQuad(i: number, w: number, h: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  g.rotateY(Math.PI / 2);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const cx = i % PAPER_COLS, cy = Math.floor(i / PAPER_COLS);
  for (let k = 0; k < uv.count; k++) {
    uv.setXY(k, (cx + uv.getX(k)) / PAPER_COLS, 1 - (cy + 1 - uv.getY(k)) / PAPER_ROWS);
  }
  return g;
}
