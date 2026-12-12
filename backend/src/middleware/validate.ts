import type { RequestHandler } from 'express';
import { type ZodIssue, type ZodTypeAny } from 'zod';
import { BadRequestError, type ErrorDetail } from '../errors/app-error.js';

interface ValidationSchemas {
  body?: ZodTypeAny;
  params?: ZodTypeAny;
  query?: ZodTypeAny;
}

function formatZodIssues(issues: ZodIssue[]): ErrorDetail[] {
  return issues.map((issue) => ({
    ...(issue.path.length > 0 ? { field: issue.path.join('.') } : {}),
    message: issue.message,
  }));
}

/**
 * Validates incoming request body, route params, and query parameters using Zod schemas.
 */
export function validate(schemas: ValidationSchemas): RequestHandler {
  return (req, _res, next) => {
    const details: ErrorDetail[] = [];

    if (schemas.body) {
      const parsed = schemas.body.safeParse(req.body);
      if (!parsed.success) {
        details.push(...formatZodIssues(parsed.error.issues));
      } else {
        req.body = parsed.data;
      }
    }

    if (schemas.params) {
      const parsed = schemas.params.safeParse(req.params);
      if (!parsed.success) {
        details.push(...formatZodIssues(parsed.error.issues));
      } else {
        req.params = parsed.data as Record<string, string>;
      }
    }

    if (schemas.query) {
      const parsed = schemas.query.safeParse(req.query);
      if (!parsed.success) {
        details.push(...formatZodIssues(parsed.error.issues));
      } else {
        req.validatedQuery = parsed.data;
      }
    }

    if (details.length > 0) {
      next(new BadRequestError('Request validation failed', 'VALIDATION_ERROR', details));
      return;
    }

    next();
  };
}
