import { UserRole } from '@prisma/client';
import dotenv from 'dotenv';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { createPrismaClient } from '../src/db/prisma.js';
import { hashPassword } from '../src/modules/auth/password.js';

const seedEnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
  SEED_ADMIN_NAME: z.string().trim().min(2).default('System Admin'),
  SEED_ADMIN_EMAIL: z.string().trim().toLowerCase().email(),
  SEED_ADMIN_PASSWORD: z.string().min(8).max(72),
});

/**
 * Provisions or verifies the initial ADMIN account outside public registration.
 */
export async function seedAdmin(): Promise<void> {
  dotenv.config({ path: path.resolve(process.cwd(), '.env') });
  const env = seedEnvSchema.parse(process.env);
  const prisma = createPrismaClient(env.DATABASE_URL);

  try {
    await prisma.$connect();
    const passwordHash = await hashPassword(env.SEED_ADMIN_PASSWORD, env.BCRYPT_SALT_ROUNDS);

    await prisma.user.upsert({
      where: { email: env.SEED_ADMIN_EMAIL },
      update: {},
      create: {
        name: env.SEED_ADMIN_NAME,
        email: env.SEED_ADMIN_EMAIL,
        passwordHash,
        role: UserRole.ADMIN,
      },
    });

    console.log(`Seeded admin account: ${env.SEED_ADMIN_EMAIL}`);
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  seedAdmin().catch((err) => {
    console.error('Failed to seed admin account:', err);
    process.exit(1);
  });
}
