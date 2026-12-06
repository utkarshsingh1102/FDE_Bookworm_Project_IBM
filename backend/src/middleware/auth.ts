import { NextFunction, Request, RequestHandler, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { getPool } from '../db/pool';
import { unauthorized } from '../errors';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      userId?: number;
    }
  }
}

export function signToken(userId: number): string {
  return jwt.sign({ sub: String(userId) }, config.jwtSecret, { expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'] });
}

function readUserId(req: Request): number | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  try {
    const payload = jwt.verify(header.slice(7).trim(), config.jwtSecret) as jwt.JwtPayload;
    const id = Number(payload.sub);
    return Number.isInteger(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}

export const requireAuth: RequestHandler = async (req: Request, _res: Response, next: NextFunction) => {
  const id = readUserId(req);
  if (id === null) return next(unauthorized());
  try {
    // A validly signed token for a user that no longer exists (e.g. after a DB reset) must be a 401, not a 500 later on.
    const { rowCount } = await getPool().query('SELECT 1 FROM users WHERE id = $1', [id]);
    if (!rowCount) return next(unauthorized('Account no longer exists'));
  } catch (e) {
    return next(e);
  }
  req.userId = id;
  next();
};

/** Sets req.userId when a valid token is present; never rejects. */
export const optionalAuth: RequestHandler = (req: Request, _res: Response, next: NextFunction) => {
  const id = readUserId(req);
  if (id !== null) req.userId = id;
  next();
};
