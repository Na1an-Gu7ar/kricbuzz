import { AppError } from '../utils/AppError.js';

export function validateBody(schema) {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      const err = new AppError(
        details[0]?.message || 'Validation failed',
        400,
        'VALIDATION_ERROR'
      );
      err.details = details;
      return next(err);
    }
    req.body = parsed.data;
    next();
  };
}

export function validateQuery(schema) {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      const err = new AppError(
        details[0]?.message || 'Invalid query parameters',
        400,
        'VALIDATION_ERROR'
      );
      err.details = details;
      return next(err);
    }
    req.validatedQuery = parsed.data;
    next();
  };
}
