// The start classroom's blackboard writing (STORY 4-1·5절, GDD 7절 '첫 5분').
// Day cut: "야자 22:00 종료" in the middle, '오늘 주번 ○번, ○번' in the corner (the clue the server sent with `intro`).
// Night: the middle becomes the student council's key notice, the corner stays as it was.
// Morning (T4-3 art check): the board was wiped by the day's duty students - only eraser smudges, no words (the night is gone).
// An opaque board-green plane covers the world's random doodle (world/rooms.ts puts one at room.rect.x0 + T/2 + 0.025),
// and a chalk-text plane sits just in front of it.
import * as THREE from 'three';
import type { RoomLayout } from '@sehwa/shared/types';
import { LAYOUT } from '@sehwa/shared/constants';
import lines from '../../../data/lines.json';
import { PAL } from '../art/palette';

export type BoardMode = 'day' | 'night' | 'morning';
const W = 1024, H = 288;                 // texture size for a 3.9m x 1.1m face
const BOARD_W = 3.9, BOARD_H = 1.1, BOARD_Y = 1.5;
const BACK_DX = 0.09 + 0.032, TEXT_DX = BACK_DX + 0.004;   // wall half thickness + board plate, in front of the doodle plane
const CHALK = '#f4f1e6';
const MARGIN_X = 72;                     // inner margin for left-aligned lines (centered lines keep 48 px each side via W - 96)

/** '칠판 구석: '오늘 주번 12번, 15번'' -> '오늘 주번 12번, 15번' (the part the board shows). */
export function cornerText(clue: string | undefined): string {
  if (!clue) return '';
  return /'([^']+)'/.exec(clue)?.[1] ?? clue;
}

const fontStack = () => `${document.documentElement.dataset.hand === 'pen' ? "'Sehwa Pen'" : "'Gaegu'"}, 'Sehwa Sans', 'Malgun Gothic', cursive`;

export function createChalkBoard(scene: THREE.Scene, room: RoomLayout, floorY: number, team: () => number, clue: string | undefined) {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d')!;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const bz = (room.rect.z0 + room.rect.z1) / 2 + LAYOUT.BOARD_DZ;   // the board is not at the wall's middle (T5-73: the writing hung 25 cm outside the frame)
  // Lit like the world's chalk (a faint self-glow so it still reads in the dark), not a flat white.
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(BOARD_W, BOARD_H),
    new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 1, depthWrite: false, emissive: 0xc8d0dc, emissiveMap: map, emissiveIntensity: 0.34 }));
  const back = new THREE.Mesh(new THREE.PlaneGeometry(4.04, 1.2), new THREE.MeshStandardMaterial({ color: PAL.board, roughness: 0.95 }));
  for (const m of [back, mesh]) { m.rotation.y = Math.PI / 2; m.position.set(room.rect.x0 + (m === back ? BACK_DX : TEXT_DX), floorY + BOARD_Y, bz); }   // face +x (into the room)
  mesh.renderOrder = 2;
  scene.add(back, mesh);

  let mode: BoardMode = 'day';
  let corner = cornerText(clue);

  // Chalk is a little uneven: each line is drawn twice, a faint wide stroke and a crisp one.
  function write(text: string, x: number, y: number, size: number, align: CanvasTextAlign = 'center') {
    g.font = `700 ${size}px ${fontStack()}`;
    const room = align === 'left' ? W - MARGIN_X - 48 : W - 96, w = g.measureText(text).width;       // long route lines shrink to fit the board
    if (w > room) g.font = `700 ${Math.floor(size * room / w)}px ${fontStack()}`;
    g.textAlign = align; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(244,241,230,.28)'; g.fillText(text, x + 1.5, y + 1.5);
    g.fillStyle = CHALK; g.fillText(text, x, y);
  }
  /** T5-63 (H-47): a small chalk padlock right after the corner numbers - they belong to the locker. Drawn here, not in the world: this plate covers the world's board. */
  function padlock(x: number, y: number) {
    g.strokeStyle = CHALK; g.fillStyle = CHALK; g.lineWidth = 4; g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeRect(x, y - 6, 40, 30);
    g.beginPath(); g.moveTo(x + 9, y - 6); g.lineTo(x + 9, y - 14); g.arc(x + 20, y - 14, 11, Math.PI, 0); g.lineTo(x + 31, y - 6); g.stroke();
    g.beginPath(); g.arc(x + 20, y + 6, 3.5, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(x + 20, y + 8); g.lineTo(x + 20, y + 15); g.stroke();
  }
  /** [first line, second line] when the route is wider than the board at full size, else null */
  function routeBreak(route: string): [string, string] | null {
    g.font = `700 68px ${fontStack()}`;
    if (g.measureText(route).width <= W - 96) return null;
    const at = route.lastIndexOf(' → ');
    return at < 0 ? null : [route.slice(0, at), route.slice(at + 1)];
  }
  function draw() {
    g.clearRect(0, 0, W, H);
    if (mode === 'morning') {
      // wide, faint eraser sweeps (the board glows a little, so keep them very thin), denser in the middle where the writing was
      const sweeps = [[132, 0.014, -10], [172, 0.012, 8], [100, 0.008, 4], [210, 0.009, -6]] as const;
      g.lineCap = 'round'; g.lineWidth = 58;
      for (const [y, a, tilt] of sweeps) {
        g.strokeStyle = `rgba(244,241,230,${a})`;
        g.beginPath(); g.moveTo(120, y + tilt);
        g.bezierCurveTo(W * 0.35, y - 12, W * 0.62, y + 10, W - 130, y - tilt);
        g.stroke();
      }
      map.needsUpdate = true;
      return;
    }
    if (mode === 'day') {
      write(lines.board.dayHead, W / 2, 104, 112);
    } else {
      const route = lines.startBoard.routes[(Math.max(1, team()) - 1) % lines.startBoard.routes.length] ?? '';
      const two = routeBreak(route);
      // T5-24: the chalk tray now hangs below the whole board (world/props.ts blackboard), so the safe area is the full plate (about y 14..274 of 288) and the writing is larger again
      write(lines.startBoard.head, W / 2, two ? 32 : 46, two ? 54 : 64);
      // Q-18 ①: a route that does not fit goes on two lines, broken before the last arrow
      if (two) { write(two[0], W / 2, 90, 58); write(two[1], W / 2, 142, 58); } else write(route, W / 2, 124, 68);
      write(lines.startBoard.spare, W / 2, two ? 196 : 190, two ? 40 : 44);
    }
    // Bottom left corner as the students see it (looking west, texture right = -z = the viewer's right).
    if (corner) { write(corner, MARGIN_X, 250, 54, 'left'); padlock(MARGIN_X + g.measureText(corner).width + 22, 248); }
    map.needsUpdate = true;
  }
  draw();
  // Fonts load lazily (font-display: swap): draw again once the hand font is really there.
  void document.fonts?.load(`700 64px ${fontStack()}`, '야자주번현관').then(draw, () => {});

  return {
    mesh, back,
    setClue(next: string | undefined) { corner = cornerText(next); draw(); },
    setMode(next: BoardMode) { if (next !== mode) { mode = next; draw(); } },
    dispose() { scene.remove(back, mesh); for (const m of [back, mesh]) { m.geometry.dispose(); m.material.dispose(); } map.dispose(); },
  };
}
