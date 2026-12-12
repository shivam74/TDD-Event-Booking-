import { UserRole } from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import { requireRole } from '../../middleware/require-role.js';
import { validate } from '../../middleware/validate.js';
import type { EventsController } from './events.controller.js';
import {
  addSeatsSchema,
  createEventSchema,
  eventIdParamSchema,
  listEventsQuerySchema,
  searchEventsQuerySchema,
  updateEventSchema,
} from './events.schemas.js';

/**
 * Mounts public event discovery endpoints and admin-only event management endpoints.
 * `/search` is intentionally registered before `/:id` to prevent route shadowing.
 */
export function createEventsRouter(
  controller: EventsController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  const adminOnly = [authenticate, requireRole(UserRole.ADMIN)];

  router.get('/', validate({ query: listEventsQuerySchema }), controller.list);
  router.get('/search', validate({ query: searchEventsQuerySchema }), controller.search);
  router.get('/:id', validate({ params: eventIdParamSchema }), controller.getById);

  router.post('/', ...adminOnly, validate({ body: createEventSchema }), controller.create);
  router.put(
    '/:id',
    ...adminOnly,
    validate({ params: eventIdParamSchema, body: updateEventSchema }),
    controller.update,
  );
  router.post(
    '/:id/add-seats',
    ...adminOnly,
    validate({ params: eventIdParamSchema, body: addSeatsSchema }),
    controller.addSeats,
  );
  router.post(
    '/:id/cancel',
    ...adminOnly,
    validate({ params: eventIdParamSchema }),
    controller.cancel,
  );
  router.delete('/:id', ...adminOnly, validate({ params: eventIdParamSchema }), controller.remove);

  return router;
}
