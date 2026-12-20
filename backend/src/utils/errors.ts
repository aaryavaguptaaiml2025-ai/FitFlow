export class AppError extends Error {
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(message: string, statusCode = 400, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export function mapPostgresError(error: { code?: string; message?: string } | null): AppError {
  if (!error) {
    return new AppError('Unknown database error', 500);
  }
  if (error.code === '23505') {
    if (error.message?.toLowerCase().includes('utr')) {
      return new AppError(
        'This UTR / reference number has already been submitted or approved for this gym.',
        409
      );
    }
    return new AppError('A record with this unique value already exists.', 409);
  }
  if (error.code === '23503') {
    return new AppError('Referenced record does not exist or cannot be removed.', 400);
  }
  if (error.code === 'P0002') {
    return new AppError(error.message || 'Record not found.', 404);
  }
  if (error.code === '22023') {
    return new AppError(error.message || 'Invalid operation.', 400);
  }
  return new AppError(error.message || 'Database request failed.', 500);
}
