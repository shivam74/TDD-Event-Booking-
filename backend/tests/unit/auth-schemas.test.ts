import { describe, expect, it } from 'vitest';
import { loginSchema, registerSchema } from '../../src/modules/auth/auth.schemas.js';

describe('Auth Zod schemas', () => {
  describe('registerSchema', () => {
    it('accepts valid registration input and normalizes email and name', () => {
      const parsed = registerSchema.parse({
        name: '  Ada Lovelace  ',
        email: '  Ada.Lovelace@Example.COM  ',
        password: 'Password123',
      });

      expect(parsed).toEqual({
        name: 'Ada Lovelace',
        email: 'ada.lovelace@example.com',
        password: 'Password123',
      });
    });

    it('rejects invalid email formats', () => {
      const result = registerSchema.safeParse({
        name: 'Ada',
        email: 'not-an-email',
        password: 'Password123',
      });

      expect(result.success).toBe(false);
    });

    it('rejects weak passwords (too short, missing digit, missing letter, or > 72 chars)', () => {
      const weakPasswords = ['Pass1', 'onlyletters', '12345678', 'A'.repeat(72) + '1'];

      for (const password of weakPasswords) {
        const result = registerSchema.safeParse({
          name: 'Ada',
          email: 'ada@example.com',
          password,
        });
        expect(result.success).toBe(false);
      }
    });

    it('rejects attempts to supply a role field during registration', () => {
      const result = registerSchema.safeParse({
        name: 'Attacker',
        email: 'attacker@example.com',
        password: 'Password123',
        role: 'ADMIN',
      });

      expect(result.success).toBe(false);
    });
  });

  describe('loginSchema', () => {
    it('normalizes email and requires non-empty password', () => {
      const parsed = loginSchema.parse({
        email: '  USER@EXAMPLE.COM ',
        password: 'Password123',
      });

      expect(parsed).toEqual({
        email: 'user@example.com',
        password: 'Password123',
      });

      expect(loginSchema.safeParse({ email: 'bad', password: 'x' }).success).toBe(false);
      expect(loginSchema.safeParse({ email: 'a@b.com', password: '' }).success).toBe(false);
    });
  });
});
