import { describe, expect, it } from 'vitest';
import {
  AppError,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../../src/errors/app-error.js';

describe('AppError hierarchy', () => {
  it('creates typed HTTP errors with consistent status, code, and message', () => {
    const badRequest = new BadRequestError('Invalid payload', 'VALIDATION_ERROR', [
      { field: 'email', message: 'Invalid email' },
    ]);
    const unauthorized = new UnauthorizedError();
    const forbidden = new ForbiddenError();
    const notFound = new NotFoundError('Event not found', 'EVENT_NOT_FOUND');
    const conflict = new ConflictError('Insufficient seats', 'INSUFFICIENT_SEATS');

    expect(badRequest).toBeInstanceOf(AppError);
    expect(badRequest.statusCode).toBe(400);
    expect(badRequest.code).toBe('VALIDATION_ERROR');
    expect(badRequest.details).toEqual([{ field: 'email', message: 'Invalid email' }]);

    expect(unauthorized.statusCode).toBe(401);
    expect(unauthorized.code).toBe('UNAUTHORIZED');

    expect(forbidden.statusCode).toBe(403);
    expect(forbidden.code).toBe('FORBIDDEN');

    expect(notFound.statusCode).toBe(404);
    expect(notFound.code).toBe('EVENT_NOT_FOUND');

    expect(conflict.statusCode).toBe(409);
    expect(conflict.code).toBe('INSUFFICIENT_SEATS');
  });
});
