import type { PrismaClient } from '@prisma/client';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { createAuthenticateMiddleware } from './middleware/authenticate.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { validate } from './middleware/validate.js';
import { AuthController } from './modules/auth/auth.controller.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { AuthService } from './modules/auth/auth.service.js';
import { BookingsController } from './modules/bookings/bookings.controller.js';
import { createBookingsRouter } from './modules/bookings/bookings.routes.js';
import { createBookTicketsSchema } from './modules/bookings/bookings.schemas.js';
import { BookingsService } from './modules/bookings/bookings.service.js';
import { EventsController } from './modules/events/events.controller.js';
import { createEventsRouter } from './modules/events/events.routes.js';
import { eventIdParamSchema } from './modules/events/events.schemas.js';
import { EventsService } from './modules/events/events.service.js';
import { createHealthRouter } from './modules/health/health.routes.js';

export interface AppDependencies {
  corsOrigin: string;
  prisma: PrismaClient;
  jwtSecret: string;
  jwtExpiresIn: string;
  bcryptSaltRounds: number;
  maxTicketsPerBooking?: number;
}

export function parseCorsOrigins(corsOrigin: string): string[] {
  return corsOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

/**
 * Builds the Express application without binding to a network port so tests can mount it directly.
 */
export function createApp({
  corsOrigin,
  prisma,
  jwtSecret,
  jwtExpiresIn,
  bcryptSaltRounds,
  maxTicketsPerBooking = 10,
}: AppDependencies): Express {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: parseCorsOrigins(corsOrigin) }));
  app.use(express.json({ limit: '1mb' }));

  const authenticate = createAuthenticateMiddleware({
    jwtSecret,
    findUserById: (id) =>
      prisma.user.findUnique({
        where: { id },
        select: { id: true, email: true, name: true, role: true },
      }),
  });

  const authService = new AuthService({
    prisma,
    jwtSecret,
    jwtExpiresIn,
    bcryptSaltRounds,
  });
  const authController = new AuthController(authService);

  const eventsService = new EventsService(prisma);
  const eventsController = new EventsController(eventsService);

  const bookingsService = new BookingsService(prisma);
  const bookingsController = new BookingsController(bookingsService);

  app.use('/api/health', createHealthRouter(prisma));
  app.use('/api/auth', createAuthRouter(authController, authenticate));
  app.post(
    '/api/events/:id/book',
    authenticate,
    validate({
      params: eventIdParamSchema,
      body: createBookTicketsSchema(maxTicketsPerBooking),
    }),
    bookingsController.book,
  );
  app.use('/api/events', createEventsRouter(eventsController, authenticate));
  app.use('/api/bookings', createBookingsRouter(bookingsController, authenticate));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
