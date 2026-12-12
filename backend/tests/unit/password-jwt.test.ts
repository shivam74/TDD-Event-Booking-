import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { UnauthorizedError } from '../../src/errors/app-error.js';
import { signAccessToken, verifyAccessToken } from '../../src/modules/auth/jwt.js';
import { hashPassword, verifyPassword } from '../../src/modules/auth/password.js';

describe('Password hashing & JWT utilities', () => {
  const secret = 'test-jwt-secret-must-be-at-least-32-characters-long';

  it('hashes passwords with bcrypt and verifies matching/non-matching inputs', async () => {
    const hash = await hashPassword('Password123', 4);

    expect(hash).not.toBe('Password123');
    expect(hash.startsWith('$2')).toBe(true);
    await expect(verifyPassword('Password123', hash)).resolves.toBe(true);
    await expect(verifyPassword('WrongPassword1', hash)).resolves.toBe(false);
  });

  it('signs and verifies a valid access token', () => {
    const token = signAccessToken({ userId: 'user-123', role: 'USER' }, secret, '1h');

    const claims = verifyAccessToken(token, secret);
    expect(claims.sub).toBe('user-123');
    expect(claims.role).toBe('USER');
  });

  it('throws UnauthorizedError with INVALID_TOKEN for malformed or wrong-secret JWT', () => {
    const token = signAccessToken({ userId: 'user-123', role: 'USER' }, secret, '1h');

    expect(() => verifyAccessToken('not.a.jwt', secret)).toThrowError(UnauthorizedError);
    try {
      verifyAccessToken(token, 'different-secret-at-least-32-characters-long');
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(UnauthorizedError);
      expect((err as UnauthorizedError).code).toBe('INVALID_TOKEN');
    }
  });

  it('throws UnauthorizedError with TOKEN_EXPIRED for an expired JWT', () => {
    const expiredToken = jwt.sign({ sub: 'user-123', role: 'USER' }, secret, { expiresIn: -10 });

    try {
      verifyAccessToken(expiredToken, secret);
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(UnauthorizedError);
      expect((err as UnauthorizedError).code).toBe('TOKEN_EXPIRED');
    }
  });
});
