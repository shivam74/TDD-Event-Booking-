import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { getEnv } from '../../src/config/env.js';
import { createPrismaClient } from '../../src/db/prisma.js';
import { truncateAllTables } from '../helpers/db.js';

describe('Authentication API (real PostgreSQL)', () => {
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

  beforeEach(async () => {
    await truncateAllTables(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('POST /api/auth/register', () => {
    it('registers a new USER, hashes password in DB, and returns JWT without passwordHash', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Ada Lovelace',
        email: 'Ada@Example.com',
        password: 'Password123',
      });

      expect(res.status).toBe(201);
      expect(res.body.token).toEqual(expect.any(String));
      expect(res.body.user).toMatchObject({
        name: 'Ada Lovelace',
        email: 'ada@example.com',
        role: 'USER',
      });
      expect(res.body.user.passwordHash).toBeUndefined();

      const saved = await prisma.user.findUniqueOrThrow({
        where: { email: 'ada@example.com' },
      });
      expect(saved.passwordHash).not.toBe('Password123');
      expect(saved.role).toBe('USER');
    });

    it('prevents duplicate email registration regardless of email casing', async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Ada',
        email: 'ada@example.com',
        password: 'Password123',
      });

      const dup = await request(app).post('/api/auth/register').send({
        name: 'Ada Two',
        email: 'ADA@example.com',
        password: 'Password123',
      });

      expect(dup.status).toBe(409);
      expect(dup.body.error.code).toBe('EMAIL_ALREADY_EXISTS');
    });

    it('rejects invalid email and weak password with 400 VALIDATION_ERROR', async () => {
      const invalidEmail = await request(app).post('/api/auth/register').send({
        name: 'Ada',
        email: 'invalid-email',
        password: 'Password123',
      });
      expect(invalidEmail.status).toBe(400);
      expect(invalidEmail.body.error.code).toBe('VALIDATION_ERROR');

      const weakPassword = await request(app).post('/api/auth/register').send({
        name: 'Ada',
        email: 'ada@example.com',
        password: 'short',
      });
      expect(weakPassword.status).toBe(400);
      expect(weakPassword.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('prevents users from assigning themselves the ADMIN role during registration', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Privilege Escalator',
        email: 'escalator@example.com',
        password: 'Password123',
        role: 'ADMIN',
      });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');

      const created = await prisma.user.findUnique({
        where: { email: 'escalator@example.com' },
      });
      expect(created).toBeNull();
    });
  });

  describe('POST /api/auth/login', () => {
    it('logs in an existing user and returns a valid JWT', async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Grace Hopper',
        email: 'grace@example.com',
        password: 'Password123',
      });

      const res = await request(app).post('/api/auth/login').send({
        email: 'GRACE@example.com',
        password: 'Password123',
      });

      expect(res.status).toBe(200);
      expect(res.body.token).toEqual(expect.any(String));
      expect(res.body.user).toMatchObject({
        name: 'Grace Hopper',
        email: 'grace@example.com',
        role: 'USER',
      });
      expect(res.body.user.passwordHash).toBeUndefined();
    });

    it('rejects incorrect password and nonexistent account with 401 INVALID_CREDENTIALS', async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Grace Hopper',
        email: 'grace@example.com',
        password: 'Password123',
      });

      const wrongPass = await request(app).post('/api/auth/login').send({
        email: 'grace@example.com',
        password: 'WrongPassword1',
      });
      expect(wrongPass.status).toBe(401);
      expect(wrongPass.body.error.code).toBe('INVALID_CREDENTIALS');

      const missingUser = await request(app).post('/api/auth/login').send({
        email: 'nobody@example.com',
        password: 'Password123',
      });
      expect(missingUser.status).toBe(401);
      expect(missingUser.body.error.code).toBe('INVALID_CREDENTIALS');
    });
  });

  describe('GET /api/auth/me (JWT verification middleware)', () => {
    it('returns current user for valid JWT and rejects invalid or expired JWTs', async () => {
      const registerRes = await request(app).post('/api/auth/register').send({
        name: 'Alan Turing',
        email: 'alan@example.com',
        password: 'Password123',
      });

      const validToken: string = registerRes.body.token;
      const userId: string = registerRes.body.user.id;

      const meRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${validToken}`);
      expect(meRes.status).toBe(200);
      expect(meRes.body.user).toMatchObject({
        id: userId,
        email: 'alan@example.com',
        role: 'USER',
      });

      const invalidRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer malformed.jwt.token');
      expect(invalidRes.status).toBe(401);
      expect(invalidRes.body.error.code).toBe('INVALID_TOKEN');

      const expiredToken = jwt.sign({ sub: userId, role: 'USER' }, env.JWT_SECRET, {
        expiresIn: -10,
      });
      const expiredRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${expiredToken}`);
      expect(expiredRes.status).toBe(401);
      expect(expiredRes.body.error.code).toBe('TOKEN_EXPIRED');
    });
  });
});
