import type { PrismaClient } from '@prisma/client';

/**
 * Truncates all domain tables in dependency order and resets test state between integration tests.
 */
export async function truncateAllTables(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "bookings", "events", "users" RESTART IDENTITY CASCADE;',
  );
}
