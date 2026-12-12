import { Prisma } from '@prisma/client';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError, NotFoundError, type ErrorDetail } from '../errors/app-error.js';

interface ErrorResponseBody {
  error: {
    code: string;
    message: string;
    details?: ErrorDetail[];
  };
}

interface JsonSyntaxError extends SyntaxError {
  status?: number;
  body?: unknown;
}

function isMalformedJsonError(err: unknown): err is JsonSyntaxError {
  return (
    err instanceof SyntaxError &&
    typeof (err as JsonSyntaxError).status === 'number' &&
    (err as JsonSyntaxError).status === 400 &&
    'body' in err
  );
}

function sendError(
  res: Parameters<ErrorRequestHandler>[2],
  statusCode: number,
  code: string,
  message: string,
  details?: ErrorDetail[],
): void {
  const payload: ErrorResponseBody = {
    error: details && details.length > 0 ? { code, message, details } : { code, message },
  };
  res.status(statusCode).json(payload);
}

function resolveUniqueViolation(target: unknown): { code: string; message: string } {
  const targets = Array.isArray(target) ? target.map(String) : [String(target ?? '')];

  if (targets.some((item) => item.includes('email'))) {
    return {
      code: 'EMAIL_ALREADY_EXISTS',
      message: 'An account with this email already exists',
    };
  }

  if (targets.some((item) => item.includes('code'))) {
    return {
      code: 'EVENT_CODE_ALREADY_EXISTS',
      message: 'An event with this code already exists',
    };
  }

  return {
    code: 'CONFLICT',
    message: 'A unique constraint was violated',
  };
}

/**
 * Catch-all middleware for unmatched routes.
 */
export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found`));
};

/**
 * Centralized Express error handler translating domain, JSON, and Prisma/PostgreSQL errors
 * into a uniform JSON error envelope.
 */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    sendError(res, err.statusCode, err.code, err.message, err.details);
    return;
  }

  if (isMalformedJsonError(err)) {
    sendError(res, 400, 'INVALID_JSON', 'Malformed JSON request body');
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const { code, message } = resolveUniqueViolation(err.meta?.target);
      sendError(res, 409, code, message);
      return;
    }

    if (err.code === 'P2025') {
      sendError(res, 404, 'NOT_FOUND', 'Requested record was not found');
      return;
    }

    if (err.code === 'P2003') {
      sendError(
        res,
        409,
        'FOREIGN_KEY_CONSTRAINT',
        'Referenced resource does not exist or is in use',
      );
      return;
    }

    if (err.code === 'P2004' || (err.code === 'P2010' && err.meta?.code === '23514')) {
      sendError(
        res,
        409,
        'CONSTRAINT_VIOLATION',
        'Operation violates a database integrity constraint',
      );
      return;
    }
  }

  if (err instanceof Prisma.PrismaClientUnknownRequestError) {
    if (err.message.includes('code: "23001"') || err.message.includes('code: "23503"')) {
      sendError(
        res,
        409,
        'FOREIGN_KEY_CONSTRAINT',
        'Referenced resource does not exist or is in use',
      );
      return;
    }

    if (err.message.includes('code: "23514"')) {
      sendError(
        res,
        409,
        'CONSTRAINT_VIOLATION',
        'Operation violates a database integrity constraint',
      );
      return;
    }
  }

  if (process.env.NODE_ENV !== 'test') {
    console.error('Unhandled application error:', err);
  }

  sendError(res, 500, 'INTERNAL_SERVER_ERROR', 'An unexpected error occurred');
};
