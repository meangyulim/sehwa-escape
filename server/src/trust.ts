// 선생님 기기 기억하기(T5-105): '이 기기에서는 다음부터 PIN 없이'를 고른 기기에 주는 표. 서버는 표를 저장하지 않고 서명만 확인한다.
// 열쇠 = 이 PC 의 파일에 있는 무작위 32바이트 + 지금 PIN → PIN 을 바꾸거나 파일을 지우면 나눠 준 표가 모두 무효가 된다. 표에서 PIN 을 알아낼 수 없다.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const DAYS = 60, DAY_MS = 86_400_000;
export interface Trust { issue(now: number, device: string): string; ok(pass: string, now: number, device: string): boolean }

/** 파일이 없으면 만든다. 읽거나 쓸 수 없으면 null(기억하기 없이 PIN 만) */
export function loadSecret(file: string): Buffer | null {
  try {
    if (existsSync(file)) { const b = Buffer.from(readFileSync(file, 'utf8').trim(), 'hex'); if (b.length === 32) return b; }
    const b = randomBytes(32);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, b.toString('hex'), { mode: 0o600 });
    return b;
  } catch { return null; }
}

export function createTrust(secret: Buffer, pin: string): Trust {
  const sign = (body: string, device: string) => createHmac('sha256', secret).update(`${pin}\n${device}\n${body}`).digest('base64url');      // 표는 받은 기기에서만 통한다
  return {
    issue(now, device) { const body = `${(now + DAYS * DAY_MS).toString(36)}.${randomBytes(6).toString('hex')}`; return `${body}.${sign(body, device)}`; },
    ok(pass, now, device) {
      const i = pass.lastIndexOf('.'), body = pass.slice(0, i), until = parseInt(body.split('.')[0] ?? '', 36);
      if (i < 0 || !(until > now)) return false;
      const a = Buffer.from(pass.slice(i + 1)), b = Buffer.from(sign(body, device));
      return a.length === b.length && timingSafeEqual(a, b);
    },
  };
}
