import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { createLogger } from '../services/logger';

const log = createLogger('http');

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

/** Wrap async route handlers so rejected promises reach the error handler. */
export function asyncHandler<T extends Request>(fn: (req: T, res: Response, next: NextFunction) => Promise<unknown>) {
  return (req: T, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, details: err.details });
  if (err instanceof ZodError)
    return res.status(400).json({ error: 'Invalid input.', details: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`) });
  if (err && typeof err === 'object' && 'type' in err && (err as { type: string }).type === 'entity.parse.failed')
    return res.status(400).json({ error: 'Malformed JSON.' });
  log.error('Unhandled error', { error: err instanceof Error ? err.stack : String(err) });
  res.status(500).json({ error: 'Internal server error.' });
}
