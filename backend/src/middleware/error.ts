import { ErrorRequestHandler, RequestHandler, Request, Response, NextFunction } from 'express';
import { AppError } from '../errors';

/** Wraps an async handler so rejections reach the error middleware. */
export const h =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };

export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(new AppError(404, 'NOT_FOUND', 'Route not found'));
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.status).json({
      error: { code: err.code, message: err.message, ...(err.details !== undefined ? { details: err.details } : {}) },
    });
    return;
  }
  // body-parser errors (malformed JSON, payload too large)
  if (err && typeof err === 'object' && 'type' in err && typeof (err as { type: unknown }).type === 'string') {
    const type = (err as { type: string }).type;
    if (type === 'entity.parse.failed') {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Malformed JSON body' } });
      return;
    }
    if (type === 'entity.too.large') {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Request body too large' } });
      return;
    }
  }
  if (process.env.NODE_ENV !== 'test') {
    console.error('Unhandled error:', err instanceof Error ? err.stack ?? err.message : err);
  }
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' } });
};
