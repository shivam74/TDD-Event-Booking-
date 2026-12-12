import { Router, type RequestHandler } from 'express';
import { validate } from '../../middleware/validate.js';
import type { BookingsController } from './bookings.controller.js';
import { bookingIdParamSchema, listMyBookingsQuerySchema } from './bookings.schemas.js';

/**
 * Mounts authenticated booking history and cancellation endpoints under `/api/bookings`.
 */
export function createBookingsRouter(
  controller: BookingsController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.get(
    '/me',
    authenticate,
    validate({ query: listMyBookingsQuerySchema }),
    controller.listMine,
  );

  router.post(
    '/:id/cancel',
    authenticate,
    validate({ params: bookingIdParamSchema }),
    controller.cancel,
  );

  return router;
}
