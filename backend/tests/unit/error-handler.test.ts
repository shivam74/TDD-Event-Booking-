import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { Prisma } from '@prisma/client';
import { ConflictError } from '../../src/errors/app-error.js';
import { errorHandler, notFoundHandler } from '../../src/middleware/error-handler.js';

function buildTestApp() {
  const app = express();
  app.use(express.json());

  app.get('/conflict', () => {
    throw new ConflictError('Only 1 seat remains', 'INSUFFICIENT_SEATS', [
      { field: 'quantity', message: 'Requested 2, available 1' },
    ]);
  });

  app.get('/prisma-unique-email', () => {
    throw new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
      code: 'P2002',
      clientVersion: '6.19.3',
      meta: { target: ['email'] },
    });
  });

  app.get('/prisma-unique-code', () => {
    throw new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
      code: 'P2002',
      clientVersion: '6.19.3',
      meta: { target: ['code'] },
    });
  });

  app.get('/prisma-not-found', () => {
    throw new Prisma.PrismaClientKnownRequestError('Record not found', {
      code: 'P2025',
      clientVersion: '6.19.3',
    });
  });

  app.get('/prisma-unknown-restrict', () => {
    throw new Prisma.PrismaClientUnknownRequestError(
      'PostgresError { code: "23001", message: "violates RESTRICT setting of foreign key constraint" }',
      { clientVersion: '6.19.3' },
    );
  });

  app.get('/prisma-unknown-check', () => {
    throw new Prisma.PrismaClientUnknownRequestError(
      'PostgresError { code: "23514", message: "violates check constraint" }',
      { clientVersion: '6.19.3' },
    );
  });

  app.post('/json', (req, res) => {
    res.status(200).json(req.body);
  });

  app.get('/unexpected', () => {
    throw new Error('Sensitive DB connection string leak');
  });

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

describe('Centralized errorHandler & notFoundHandler', () => {
  const app = buildTestApp();

  it('formats AppError subclasses consistently', async () => {
    const res = await request(app).get('/conflict');

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: {
        code: 'INSUFFICIENT_SEATS',
        message: 'Only 1 seat remains',
        details: [{ field: 'quantity', message: 'Requested 2, available 1' }],
      },
    });
  });

  it('maps Prisma P2002 email and event code unique violations to 409', async () => {
    const emailRes = await request(app).get('/prisma-unique-email');
    expect(emailRes.status).toBe(409);
    expect(emailRes.body.error.code).toBe('EMAIL_ALREADY_EXISTS');

    const codeRes = await request(app).get('/prisma-unique-code');
    expect(codeRes.status).toBe(409);
    expect(codeRes.body.error.code).toBe('EVENT_CODE_ALREADY_EXISTS');
  });

  it('maps Prisma P2025 record not found to 404', async () => {
    const res = await request(app).get('/prisma-not-found');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('maps PrismaClientUnknownRequestError 23001 and 23514 to 409 without leaking SQL details', async () => {
    const restrictRes = await request(app).get('/prisma-unknown-restrict');
    expect(restrictRes.status).toBe(409);
    expect(restrictRes.body.error.code).toBe('FOREIGN_KEY_CONSTRAINT');

    const checkRes = await request(app).get('/prisma-unknown-check');
    expect(checkRes.status).toBe(409);
    expect(checkRes.body.error.code).toBe('CONSTRAINT_VIOLATION');
  });

  it('returns 400 INVALID_JSON on malformed JSON payloads', async () => {
    const res = await request(app)
      .post('/json')
      .set('Content-Type', 'application/json')
      .send('{"broken":');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body',
      },
    });
  });

  it('masks unexpected errors as 500 INTERNAL_SERVER_ERROR', async () => {
    const res = await request(app).get('/unexpected');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  });

  it('returns 404 NOT_FOUND for unknown routes', async () => {
    const res = await request(app).get('/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
