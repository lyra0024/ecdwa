import { Request, Response, NextFunction } from 'express';

const SYNC_HEADER = 'x-aerolink-sync-key';

/** Protects /internal/* routes used by sync Lambdas and local workers. */
export function internalSyncMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const expected = process.env.INTERNAL_SYNC_KEY || process.env.JWT_SECRET || 'dev-secret';
  const provided = req.headers[SYNC_HEADER] || req.headers[SYNC_HEADER.toUpperCase()];
  if (provided !== expected) {
    res.status(401).json({ error: 'Invalid or missing sync key' });
    return;
  }
  next();
}

export function syncHeaders(): Record<string, string> {
  const key = process.env.INTERNAL_SYNC_KEY || process.env.JWT_SECRET || 'dev-secret';
  return {
    'Content-Type': 'application/json',
    [SYNC_HEADER]: key,
  };
}
