import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createTrust, loadSecret } from './trust';

describe('remembered teacher device (T5-105)', () => {
  it('a pass is good for 60 days, only with the same secret and PIN, and never carries the PIN', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'sehwa-')), 'data', 'teacher-key'), s = loadSecret(file)!, now = 1_800_000_000_000, day = 86_400_000;
    expect(existsSync(file)).toBe(true); expect(loadSecret(file)!.equals(s)).toBe(true); expect(readFileSync(file, 'utf8')).toMatch(/^[0-9a-f]{64}$/);
    const t = createTrust(s, '432199'), pass = t.issue(now, 'd1');
    expect(pass.length).toBeLessThanOrEqual(128); expect(pass).not.toContain('432199'); expect(t.issue(now, 'd1')).not.toBe(pass);
    expect(t.ok(pass, now + 59 * day, 'd1')).toBe(true); expect(t.ok(pass, now + 61 * day, 'd1')).toBe(false);
    expect(createTrust(s, '111111').ok(pass, now, 'd1')).toBe(false); expect(createTrust(Buffer.alloc(32), '432199').ok(pass, now, 'd1')).toBe(false);
    expect(t.ok(pass, now, 'd2')).toBe(false);      // copied to another device
    const [until, nonce, sig] = pass.split('.');
    expect(t.ok(`${(now + 9000 * day).toString(36)}.${nonce}.${sig}`, now, 'd1')).toBe(false); expect(t.ok(`${until}.${nonce}.`, now, 'd1')).toBe(false); expect(t.ok('', now, 'd1')).toBe(false); expect(t.ok('x', now, 'd1')).toBe(false);
  });
});
