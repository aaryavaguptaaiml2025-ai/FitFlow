import type { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors.js';
import { captureBackendException } from '../utils/logger.js';

interface HttpSyntaxError extends SyntaxError {
  status?: number;
  body?: unknown;
}

function isJsonSyntaxError(err: unknown): err is HttpSyntaxError {
  return (
    err instanceof SyntaxError &&
    typeof (err as HttpSyntaxError).status === 'number' &&
    (err as HttpSyntaxError).status === 400 &&
    'body' in err
  );
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({ error: 'API endpoint not found.' });
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    const first = err.errors[0];
    res.status(400).json({
      error: first?.message || 'Validation failed.',
      details: err.flatten().fieldErrors,
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    const msg =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file is too large. Maximum allowed size is 5 MB.'
        : err.message;
    res.status(400).json({ error: msg });
    return;
  }

  if (isJsonSyntaxError(err)) {
    res.status(400).json({ error: 'Invalid JSON request body.' });
    return;
  }

  if (err instanceof Error && (err as { type?: string }).type === 'entity.too.large') {
    res.status(413).json({ error: 'Request payload is too large.' });
    return;
  }

  if (err instanceof Error && err.message === 'Origin not allowed by CORS') {
    res.status(403).json({ error: err.message });
    return;
  }

  captureBackendException(err, {
    method: req.method,
    path: req.originalUrl.split('?')[0] || req.path,
    status: 500,
  });
  res.status(500).json({ error: 'Internal server error. Please try again.' });
}
