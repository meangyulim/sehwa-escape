import { afterEach, describe, expect, it, vi } from 'vitest';
import { InputState, bindKeyboardMouse } from './input';

describe('입력 상태 (T5-111)', () => {
  it('켜고 끄는 단추를 한 프레임에 두 번 누르면 없던 일이다', () => {
    const i = new InputState(); i.pressCrouch(); i.pressCrouch(); i.pressFlash(); i.pressFlash(); expect(i.takeEdges().crouch).toBe(false); expect(i.takeFlash()).toBe(false);
    i.pressCrouch(); expect(i.takeEdges().crouch).toBe(true); expect(i.takeEdges().crouch).toBe(false);
  });
  it('drop: 장면이 흐르거나 멈춰 둔 동안 쌓인 것을 버린다', () => {
    const i = new InputState(); i.addLook(2, 1); i.pressInteract(); i.pressCrouch(); i.pressThrow(); i.pressFlash(); i.drop();
    expect(i.consumeLook()).toEqual({ yaw: 0, pitch: 0 }); expect(i.takeEdges()).toEqual({ interact: false, crouch: false }); expect(i.takeThrow() || i.takeFlash()).toBe(false);
  });
});

describe('컴퓨터의 마우스 (T5-113)', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it('3D 화면을 클릭해도 마우스를 가두지 않는다. 누른 채 끄는 동안만 시점이 돈다', () => {
    const win = new EventTarget(), requestPointerLock = vi.fn(), canvas = Object.assign(new EventTarget(), { requestPointerLock });
    vi.stubGlobal('addEventListener', win.addEventListener.bind(win)); vi.stubGlobal('removeEventListener', win.removeEventListener.bind(win));
    const i = new InputState(), off = bindKeyboardMouse(i, canvas as unknown as HTMLElement);
    const mouse = (to: EventTarget, type: string, buttons: number) => to.dispatchEvent(Object.assign(new Event(type), { button: 0, buttons, movementX: 10, movementY: 0 }));
    const turned = () => i.consumeLook().yaw !== 0;
    mouse(win, 'mousemove', 0); expect(turned()).toBe(false);
    mouse(canvas, 'mousedown', 1); mouse(win, 'mousemove', 1); expect(turned()).toBe(true);
    mouse(win, 'mouseup', 0); mouse(win, 'mousemove', 0); expect(turned()).toBe(false);
    mouse(canvas, 'mousedown', 1); mouse(win, 'mousemove', 0); mouse(win, 'mousemove', 1); expect(turned()).toBe(false);      // 창 밖에서 떼고 돌아왔다
    expect(requestPointerLock).not.toHaveBeenCalled(); off();
  });
});
