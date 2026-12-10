import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../database/prisma';
import { ADMIN_COOKIE, passwordFingerprint, verifySessionToken } from '../auth/session';

export interface AdminRequest extends Request {
  admin?: { id: number; username: string };
}

/** Server-side authorization for every admin API route. */
export async function requireAdmin(req: AdminRequest, res: Response, next: NextFunction) {
  const payload = verifySessionToken(req.cookies?.[ADMIN_COOKIE]);
  if (!payload) return res.status(401).json({ error: 'Please log in.' });
  const admin = await prisma.admin.findUnique({ where: { id: payload.sub } });
  if (!admin || passwordFingerprint(admin.passwordHash) !== payload.pwf)
    return res.status(401).json({ error: 'Session expired. Please log in again.' });
  req.admin = { id: admin.id, username: admin.username };
  next();
}

/** Admin endpoints only accept JSON bodies, which (with SameSite=Strict cookies) blocks cross-site form posts. */
export function requireJson(req: Request, res: Response, next: NextFunction) {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && req.headers['content-length'] !== '0') {
    if (!req.is('application/json') && req.body && Object.keys(req.body).length) {
      return res.status(415).json({ error: 'Content-Type must be application/json.' });
    }
  }
  next();
}
