export class HttpError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    message: string,
    public details?: any,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export const errors = {
  unauthorized: (message = 'Unauthorized') =>
    new HttpError(401, 'UNAUTHORIZED', message),
  forbidden: (message = 'Forbidden') => new HttpError(403, 'FORBIDDEN', message),
  notFound: (message = 'Resource not found') =>
    new HttpError(404, 'NOT_FOUND', message),
  conflict: (message = 'Resource conflict') =>
    new HttpError(409, 'CONFLICT', message),
  validation: (message = 'Validation error', details?: any) =>
    new HttpError(400, 'VALIDATION_ERROR', message, details),
  internal: (message = 'Internal server error') =>
    new HttpError(500, 'INTERNAL_ERROR', message),
};
