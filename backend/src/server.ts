import { createApp } from './app.js';
import { getEnv } from './config/env.js';
import { createPrismaClient } from './db/prisma.js';

async function startServer(): Promise<void> {
  const env = getEnv();
  const prisma = createPrismaClient(env.DATABASE_URL);
  await prisma.$connect();

  const app = createApp({
    corsOrigin: env.CORS_ORIGIN,
    prisma,
    jwtSecret: env.JWT_SECRET,
    jwtExpiresIn: env.JWT_EXPIRES_IN,
    bcryptSaltRounds: env.BCRYPT_SALT_ROUNDS,
    maxTicketsPerBooking: env.MAX_TICKETS_PER_BOOKING,
  });

  const server = app.listen(env.PORT, () => {
    console.log(`API server listening on port ${env.PORT} (${env.NODE_ENV})`);
  });

  const shutdown = async (signal: string): Promise<void> => {
    console.log(`Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
