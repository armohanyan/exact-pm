import type { FastifyReply, FastifyRequest } from 'fastify';
import { z, ZodError, type ZodType } from 'zod';

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message?: string,
    public details?: unknown,
  ) {
    super(message ?? code);
  }
}

export const badRequest = (code: string, message?: string, details?: unknown) => new HttpError(400, code, message, details);
export const forbidden = (code = 'forbidden', message?: string) => new HttpError(403, code, message);
export const notFound = (code = 'not_found', message?: string) => new HttpError(404, code, message);
export const conflict = (code: string, message?: string, details?: unknown) => new HttpError(409, code, message, details);

/** Validate input with zod. Throws a 400 with field errors on failure. */
export function parse<T extends ZodType>(schema: T, data: unknown): z.infer<T> {
  return schema.parse(data);
}

export function errorHandler(err: unknown, req: FastifyRequest, reply: FastifyReply) {
  if (err instanceof ZodError) {
    return reply.status(400).send({ error: 'validation', message: 'Invalid input', details: err.issues });
  }
  if (err instanceof HttpError) {
    return reply.status(err.status).send({ error: err.code, message: err.message, details: err.details });
  }
  const e = err as { statusCode?: number; message?: string; code?: string };
  if (e.statusCode && e.statusCode < 500) {
    return reply.status(e.statusCode).send({ error: e.code ?? 'error', message: e.message });
  }
  req.log.error(err);
  return reply.status(500).send({ error: 'internal', message: 'Internal server error' });
}

/** Common zod helpers. */
export const zId = z.string().uuid();
export const zDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const zMonth = z.string().regex(/^\d{4}-\d{2}$/);
export const zNum = z.coerce.number();
export const zOptText = z.string().trim().max(5000).nullish();
