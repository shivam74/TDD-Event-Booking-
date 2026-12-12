import { describe, expect, it } from 'vitest';
import { parseEnv } from '../../src/config/env.js';

describe('Environment validation (parseEnv)', () => {
  const validBase = {
    NODE_ENV: 'test',
    PORT: '4001',
    DATABASE_URL: 'postgresql://postgres:secret@localhost:5432/event_booking_test?schema=public',
    JWT_SECRET: 'a-very-secure-jwt-secret-with-at-least-32-chars',
    JWT_EXPIRES_IN: '1h',
    BCRYPT_SALT_ROUNDS: '4',
    CORS_ORIGIN: 'http://localhost:5173',
    MAX_TICKETS_PER_BOOKING: '10',
  };

  it('parses valid environment variables and coerces numeric fields', () => {
    const env = parseEnv(validBase);

    expect(env.NODE_ENV).toBe('test');
    expect(env.PORT).toBe(4001);
    expect(env.BCRYPT_SALT_ROUNDS).toBe(4);
    expect(env.MAX_TICKETS_PER_BOOKING).toBe(10);
    expect(env.JWT_EXPIRES_IN).toBe('1h');
  });

  it('applies sensible defaults for optional configuration values', () => {
    const env = parseEnv({
      DATABASE_URL: validBase.DATABASE_URL,
      JWT_SECRET: validBase.JWT_SECRET,
    });

    expect(env.NODE_ENV).toBe('development');
    expect(env.PORT).toBe(4000);
    expect(env.JWT_EXPIRES_IN).toBe('1h');
    expect(env.BCRYPT_SALT_ROUNDS).toBe(12);
    expect(env.CORS_ORIGIN).toBe('http://localhost:5173');
    expect(env.MAX_TICKETS_PER_BOOKING).toBe(10);
  });

  it('throws when DATABASE_URL is missing or not a postgresql connection string', () => {
    expect(() => parseEnv({ ...validBase, DATABASE_URL: '' })).toThrow();
    expect(() => parseEnv({ ...validBase, DATABASE_URL: 'mysql://localhost:3306/db' })).toThrow();
  });

  it('throws when JWT_SECRET is missing or shorter than 32 characters', () => {
    expect(() => parseEnv({ ...validBase, JWT_SECRET: 'too-short' })).toThrow();
  });

  it('throws when PORT, BCRYPT_SALT_ROUNDS, or JWT_EXPIRES_IN are invalid', () => {
    expect(() => parseEnv({ ...validBase, PORT: '0' })).toThrow();
    expect(() => parseEnv({ ...validBase, BCRYPT_SALT_ROUNDS: '3' })).toThrow();
    expect(() => parseEnv({ ...validBase, JWT_EXPIRES_IN: 'invalid-duration' })).toThrow();
  });
});
