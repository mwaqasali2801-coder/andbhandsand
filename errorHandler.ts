import type { Request, Response, NextFunction } from 'express';

export function errorHandler(err: any, _req: Request, res: Response, _next: NextFunction): void {
  const status = err?.status || err?.statusCode || 500;
  const message =
    status < 500
      ? err?.message || 'Request error'
      : err?.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file exceeds the 5MB limit.'
        : err?.message || 'An unexpected server error occurred.';

  if (status >= 500) {
    console.error('[Server Error]', err);
  }

  res.status(status === 500 && err?.code === 'LIMIT_FILE_SIZE' ? 400 : status).json({
    error: message,
  });
}
