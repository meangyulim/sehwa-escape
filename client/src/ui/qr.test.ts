import { describe, expect, it } from 'vitest';
import { qrMatrix, qrSvg } from './qr';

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
});
