import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { getEnv } from '../../src/config/env.js';
import { createPrismaClient } from '../../src/db/prisma.js';

describe('GET /api/health (real PostgreSQL)', () => {
  const env = getEnv();
  const prisma = createPrismaClient(env.DATABASE_URL);
  const app = createApp({
    corsOrigin: env.CORS_ORIGIN,
    prisma,
    jwtSecret: env.JWT_SECRET,
    jwtExpiresIn: env.JWT_EXPIRES_IN,
    bcryptSaltRounds: env.BCRYPT_SALT_ROUNDS,
  });

  beforeAll(async () => {
    await prisma.$connect();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('returns 200 ok with database up when PostgreSQL is reachable', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      status: 'ok',
      database: 'up',
    });
  });

  it('returns consistent 404 JSON error for unknown API routes', async () => {
    const res = await request(app).get('/api/non-existent');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Route GET /api/non-existent not found',
      },
    });
  });
});
