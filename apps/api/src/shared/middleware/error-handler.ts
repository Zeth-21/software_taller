import type { ErrorHandler } from 'hono';
import { ZodError } from 'zod';
import { AppError } from '../errors/problem-details.js';
import { logJson } from '../logging/logger.js';

export const problemDetailsErrorHandler: ErrorHandler = (err, c) => {
  const requestId = (c.get('requestId') as string | undefined) ?? undefined;
  const instance = c.req.path;

  if (err instanceof AppError) {
    return c.json(err.toProblemDetails(instance, requestId), err.status as 400, {
      'Content-Type': 'application/problem+json',
    });
  }

  if (err instanceof ZodError) {
    const validationErr = new AppError({
      type: '/errors/validation-error',
      title: 'Validation Error',
      status: 400,
      detail: 'Los datos enviados no cumplen con el contrato esperado',
      errors: err.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
    return c.json(validationErr.toProblemDetails(instance, requestId), 400, {
      'Content-Type': 'application/problem+json',
    });
  }

  logJson('error', 'unhandled_exception', {
    requestId,
    path: instance,
    error: err instanceof Error ? err.message : String(err),
  });

  const internal = new AppError({
    type: '/errors/internal-server-error',
    title: 'Internal Server Error',
    status: 500,
    detail: 'Ocurrió un error interno inesperado',
  });
  return c.json(internal.toProblemDetails(instance, requestId), 500, {
    'Content-Type': 'application/problem+json',
  });
};
