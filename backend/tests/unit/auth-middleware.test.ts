import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createAuthenticateMiddleware } from '../../src/middleware/authenticate.js';
import { errorHandler } from '../../src/middleware/error-handler.js';
import { requireRole } from '../../src/middleware/require-role.js';
import { signAccessToken } from '../../src/modules/auth/jwt.js';

describe('Authentication and RBAC middleware', () => {
  const secret = 'test-jwt-secret-must-be-at-least-32-characters-long';

  function buildApp(
    users: Array<{ id: string; email: string; name: string; role: 'USER' | 'ADMIN' }>,
  ) {
    const app = express();
    const authenticate = createAuthenticateMiddleware({
      jwtSecret: secret,
      findUserById: async (id) => users.find((u) => u.id === id) ?? null,
    });

    app.get('/protected', authenticate, (req, res) => {
      res.status(200).json({ user: req.user });
    });

    app.get('/admin-only', authenticate, requireRole('ADMIN'), (_req, res) => {
      res.status(200).json({ ok: true });
    });

    app.use(errorHandler);
    return app;
  }

  const standardUser = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'user@example.com',
    name: 'Standard User',
    role: 'USER' as const,
  };

  const adminUser = {
    id: '22222222-2222-4222-8222-222222222222',
    email: 'admin@example.com',
    name: 'Admin User',
    role: 'ADMIN' as const,
  };

  it('rejects missing or non-Bearer authorization headers with 401', async () => {
    const app = buildApp([standardUser]);

    const missing = await request(app).get('/protected');
    expect(missing.status).toBe(401);
    expect(missing.body.error.code).toBe('UNAUTHORIZED');

    const badScheme = await request(app).get('/protected').set('Authorization', 'Basic abc123');
    expect(badScheme.status).toBe(401);
    expect(badScheme.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects invalid and expired JWTs with distinct 401 codes', async () => {
    const app = buildApp([standardUser]);

    const invalid = await request(app)
      .get('/protected')
      .set('Authorization', 'Bearer invalid.token.here');
    expect(invalid.status).toBe(401);
    expect(invalid.body.error.code).toBe('INVALID_TOKEN');

    const expiredToken = jwt.sign({ sub: standardUser.id, role: 'USER' }, secret, {
      expiresIn: -5,
    });
    const expired = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(expired.status).toBe(401);
    expect(expired.body.error.code).toBe('TOKEN_EXPIRED');
  });

  it('attaches authenticated user and enforces requireRole', async () => {
    const app = buildApp([standardUser, adminUser]);
    const userToken = signAccessToken({ userId: standardUser.id, role: 'USER' }, secret, '1h');
    const adminToken = signAccessToken({ userId: adminUser.id, role: 'ADMIN' }, secret, '1h');

    const meRes = await request(app).get('/protected').set('Authorization', `Bearer ${userToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user).toEqual(standardUser);

    const forbiddenRes = await request(app)
      .get('/admin-only')
      .set('Authorization', `Bearer ${userToken}`);
    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.body.error.code).toBe('FORBIDDEN');

    const adminRes = await request(app)
      .get('/admin-only')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body).toEqual({ ok: true });
  });
});
