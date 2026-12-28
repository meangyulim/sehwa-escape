import { describe, expect, it } from 'vitest';
import { qrMatrix, qrSvg, typedUrl } from './qr';

describe('qr', () => {
  it('sizes by version and keeps finder patterns', () => {
    const m = qrMatrix('https://a.b/x?mode=lobby');
    expect(m?.length).toBe(25);
    expect(m?.[0]?.slice(0, 7).every(Boolean)).toBe(true);
    expect(m?.[3]?.[3]).toBe(true);
  });
  it('rejects too-long text and emits svg otherwise', () => {
    expect(qrMatrix('x'.repeat(300))).toBeNull();
    expect(qrSvg('x'.repeat(300))).toBe('');
    expect(qrSvg('hi')).toContain('<svg');
  });
  it('shortens the address to what has to be typed', () => {
    expect(typedUrl('https://a.github.io/school-game/')).toBe('a.github.io/school-game');
    expect(typedUrl('http://192.168.0.10:5173/')).toBe('http://192.168.0.10:5173');
    expect(typedUrl('https://a.b/x/?server=1')).toBe('a.b/x/?server=1');
  });
});
