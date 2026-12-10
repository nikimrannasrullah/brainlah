// Stateless signed admin session tokens (HMAC-SHA256), stored in an HttpOnly cookie.
import crypto from 'node:crypto';
import { config } from '../config';

export const ADMIN_COOKIE = 'brainlah_admin';

interface SessionPayload {
  sub: number; // admin id
  usr: string;
  exp: number; // epoch seconds
  /** Password-hash fingerprint: changing the password invalidates old sessions. */
  pwf: string;
}

function sign(data: string): string {
  return crypto.createHmac('sha256', config.adminSessionSecret).update(data).digest('base64url');
}

export function passwordFingerprint(passwordHash: string): string {
  return crypto.createHash('sha256').update(passwordHash).digest('base64url').slice(0, 16);
}

export function createSessionToken(adminId: number, username: string, passwordHash: string): string {
  const payload: SessionPayload = {
    sub: adminId,
    usr: username,
    exp: Math.floor(Date.now() / 1000) + config.adminSessionHours * 3600,
    pwf: passwordFingerprint(passwordHash),
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${sign(body)}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = sign(body);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (typeof payload.exp !== 'number' || payload.exp < Date.now() / 1000) return null;
    return payload;
  } catch {
    return null;
  }
}
