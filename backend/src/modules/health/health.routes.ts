import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { ServiceUnavailableError } from '../../errors/app-error.js';

/**
 * Creates the health-check router verifying real PostgreSQL connectivity.
 */
export function createHealthRouter(prisma: PrismaClient): Router {
  const router = Router();

  router.get('/', async (_req, res, next) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.status(200).json({
        status: 'ok',
        database: 'up',
      });
    } catch {
      next(new ServiceUnavailableError('Database connection check failed', 'DATABASE_UNAVAILABLE'));
    }
  });

  return router;
}
