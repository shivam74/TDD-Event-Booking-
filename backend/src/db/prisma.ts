import { PrismaClient } from '@prisma/client';

/**
 * Instantiates a PrismaClient bound to the provided PostgreSQL connection string.
 */
export function createPrismaClient(databaseUrl: string): PrismaClient {
  return new PrismaClient({
    datasources: {
      db: {
        url: databaseUrl,
      },
    },
  });
}
