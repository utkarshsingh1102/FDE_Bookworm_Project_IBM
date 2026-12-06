export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'NOT_FOUND'
  | 'EMAIL_TAKEN'
  | 'CART_EMPTY'
  | 'OUT_OF_STOCK'
  | 'INVALID_COUPON'
  | 'INSUFFICIENT_POINTS'
  | 'CANCEL_WINDOW_EXPIRED'
  | 'INVALID_STATE'
  | 'PAYMENT_DECLINED'
  | 'INTERNAL_ERROR';

export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const validationError = (details: unknown, message = 'Invalid request') =>
  new AppError(400, 'VALIDATION_ERROR', message, details);
export const unauthorized = (message = 'Authentication required') => new AppError(401, 'UNAUTHORIZED', message);
export const notFound = (message = 'Resource not found') => new AppError(404, 'NOT_FOUND', message);
export const conflict = (code: ErrorCode, message: string, details?: unknown) =>
  new AppError(409, code, message, details);
