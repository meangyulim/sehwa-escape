// 입력 상태 하나에 키보드·마우스와 터치 UI가 같이 쓴다. 컨트롤러는 이것만 읽는다.
import { FEEL } from './tuning';

export class InputState {
  kbX = 0; kbY = 0;            // 키보드 이동 (-1..1, Y+ = 앞)
  joyX = 0; joyY = 0;          // 조이스틱 이동
  runHeld = false;             // Shift 누르는 동안
  runLatched = false;          // 터치 '달리기' 토글
  private lookX = 0; private lookY = 0;
  private edgeInteract = false; private edgeCrouch = false; private edgeThrow = false; private edgeFlash = false;

  get moveX(): number { return clamp1(this.kbX + this.joyX); }
  get moveY(): number { return clamp1(this.kbY + this.joyY); }
  get wantsRun(): boolean { return this.runHeld || this.runLatched; }

  addLook(dx: number, dy: number): void { this.lookX += dx; this.lookY += dy; }
  consumeLook(): { yaw: number; pitch: number } { const r = { yaw: this.lookX, pitch: this.lookY }; this.lookX = 0; this.lookY = 0; return r; }
  pressInteract(): void { this.edgeInteract = true; }
  /** 켜고 끄는 것: 한 프레임에 두 번이면 없던 일이다 */
  pressCrouch(): void { this.edgeCrouch = !this.edgeCrouch; }
  pressThrow(): void { this.edgeThrow = true; }
  pressFlash(): void { this.edgeFlash = !this.edgeFlash; }
  /** 손전등 켜고 끄기 한 번 눌림(T5-89). 읽으면 지워진다 */
  takeFlash(): boolean { const t = this.edgeFlash; this.edgeFlash = false; return t; }
  /** 던지기 한 번 눌림(분필을 든 때만 night.ts 가 쓴다). 읽으면 지워진다 */
  takeThrow(): boolean { const t = this.edgeThrow; this.edgeThrow = false; return t; }
  /** 지금까지 쌓인 것을 버린다: 장면이 흐르거나 멈춰 둔 동안 화면을 만진 것은 그 학생의 움직임이 아니다 */
  drop(): void { this.consumeLook(); this.takeEdges(); this.takeThrow(); this.takeFlash(); }
  takeEdges(): { interact: boolean; crouch: boolean } {
    const e = { interact: this.edgeInteract, crouch: this.edgeCrouch };
    this.edgeInteract = this.edgeCrouch = false;
    return e;
  }
}

const clamp1 = (v: number): number => Math.max(-1, Math.min(1, v));

/** WASD/방향키 이동, Shift 달리기, C 웅크리기(토글), E·F 조사(점프는 T5-54에서 뺐다 — Space 는 화면 스크롤만 막는다), G 던지기(분필을 들었을 때), Q 손전등 켜고 끄기(T5-89), 마우스를 누른 채 끌면 시점. 해제 함수를 돌려준다.
 *  화면을 클릭하면 마우스를 가두던 것(pointer lock)은 뺐다(T5-113): 낮 장면이나 결말처럼 조작 자리가 숨은 동안 3D 화면을 클릭하면, 갇힌 채로 밤이 되어 단추도 문제도 누를 수 없었다 */
export function bindKeyboardMouse(input: InputState, canvas: HTMLElement): () => void {
  const down = new Set<string>();
  const refresh = (): void => {
    input.kbX = (down.has('KeyD') || down.has('ArrowRight') ? 1 : 0) - (down.has('KeyA') || down.has('ArrowLeft') ? 1 : 0);
    input.kbY = (down.has('KeyW') || down.has('ArrowUp') ? 1 : 0) - (down.has('KeyS') || down.has('ArrowDown') ? 1 : 0);
    input.runHeld = down.has('ShiftLeft') || down.has('ShiftRight');
  };
  const typing = (e: Event): boolean => { const t = e.target as HTMLElement | null; return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable); };
  const onKeyDown = (e: KeyboardEvent): void => {
    if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (!e.repeat) {
      if (e.code === 'KeyE' || e.code === 'KeyF') input.pressInteract();
      else if (e.code === 'KeyC') input.pressCrouch();
      else if (e.code === 'KeyG') input.pressThrow();
      else if (e.code === 'KeyQ') input.pressFlash();
    }
    down.add(e.code); refresh();
  };
  const onKeyUp = (e: KeyboardEvent): void => { down.delete(e.code); refresh(); };
  const onBlur = (): void => { down.clear(); refresh(); };

  let dragging = false;
  const onMouseDown = (e: MouseEvent): void => { if (e.button === 0) dragging = true; };
  const onMouseUp = (): void => { dragging = false; };
  const onMouseMove = (e: MouseEvent): void => {
    if (!(e.buttons & 1)) dragging = false;      // 창 밖에서 뗐다
    if (dragging) input.addLook(-e.movementX * FEEL.LOOK_MOUSE, -e.movementY * FEEL.LOOK_MOUSE);
  };

  addEventListener('keydown', onKeyDown); addEventListener('keyup', onKeyUp); addEventListener('blur', onBlur);
  canvas.addEventListener('mousedown', onMouseDown); addEventListener('mouseup', onMouseUp); addEventListener('mousemove', onMouseMove);
  return () => {
    removeEventListener('keydown', onKeyDown); removeEventListener('keyup', onKeyUp); removeEventListener('blur', onBlur);
    canvas.removeEventListener('mousedown', onMouseDown); removeEventListener('mouseup', onMouseUp); removeEventListener('mousemove', onMouseMove);
  };
}
