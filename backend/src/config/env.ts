import dotenv from 'dotenv';
import path from 'node:path';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z
    .string()
    .trim()
    .min(1, 'DATABASE_URL is required')
    .refine(
      (url) => url.startsWith('postgresql://') || url.startsWith('postgres://'),
      'DATABASE_URL must be a PostgreSQL connection string',
    ),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters long'),
  JWT_EXPIRES_IN: z
    .string()
    .trim()
    .regex(
      /^\d+(ms|s|m|h|d|w|y)?$/,
      'JWT_EXPIRES_IN must be a valid duration such as 15m, 1h, 7d, or seconds',
    )
    .default('1h'),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
  CORS_ORIGIN: z.string().trim().min(1).default('http://localhost:5173'),
  MAX_TICKETS_PER_BOOKING: z.coerce.number().int().min(1).max(100).default(10),
});

export type AppEnv = z.infer<typeof envSchema>;

/**
 * Validates and normalizes an environment variable dictionary against the application schema.
 */
export function parseEnv(rawEnv: Record<string, string | undefined>): AppEnv {
  const result = envSchema.safeParse(rawEnv);

  if (!result.success) {
    const formatted = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  return result.data;
}

let cachedEnv: AppEnv | null = null;

/**
 * Loads the appropriate .env file once and returns the validated application configuration.
 */
export function getEnv(): AppEnv {
  if (cachedEnv) {
    return cachedEnv;
  }

  const envFile = process.env.NODE_ENV === 'test' ? '.env.test' : '.env';
  dotenv.config({ path: path.resolve(process.cwd(), envFile) });

  cachedEnv = parseEnv(process.env);
  return cachedEnv;
}

/**
 * Clears the cached environment object (intended for isolated tests).
 */
export function resetEnvCache(): void {
  cachedEnv = null;
}
