import { describe, expect, it } from 'vitest';
import { InputState } from './input';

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
