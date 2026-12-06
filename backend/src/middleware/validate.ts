import { z, ZodTypeAny } from 'zod';
import { validationError } from '../errors';

export function parse<S extends ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const details = result.error.issues.map((i) => ({
      field: i.path.join('.') || '(body)',
      message: i.message,
    }));
    throw validationError(details);
  }
  return result.data;
}

/** Positive integer path param. */
export function idParam(value: unknown, name = 'id'): number {
  const s = String(value);
  if (!/^[0-9]+$/.test(s) || Number(s) < 1 || Number(s) > 2147483647) {
    throw validationError([{ field: name, message: 'Must be a positive integer' }]);
  }
  return Number(s);
}
