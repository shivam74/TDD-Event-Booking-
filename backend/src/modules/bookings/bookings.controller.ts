import type { Request, RequestHandler } from 'express';
import { UnauthorizedError } from '../../errors/app-error.js';
import type { AuthenticatedUser } from '../../types/express.js';
import type { BookTicketsInput, ListMyBookingsQuery } from './bookings.schemas.js';
import type { BookingsService } from './bookings.service.js';

function getAuthenticatedUser(req: Request): AuthenticatedUser {
  if (!req.user) {
    throw new UnauthorizedError('Authentication required', 'UNAUTHORIZED');
  }
  return req.user;
}

/**
 * Thin HTTP controllers delegating booking and cancellation workflows to BookingsService.
 */
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  book: RequestHandler = async (req, res, next) => {
    try {
      const user = getAuthenticatedUser(req);
      const { quantity } = req.body as BookTicketsInput;
      const booking = await this.bookingsService.createBooking(
        user.id,
        req.params.id as string,
        quantity,
      );
      res.status(201).json({ booking });
    } catch (err) {
      next(err);
    }
  };

  listMine: RequestHandler = async (req, res, next) => {
    try {
      const user = getAuthenticatedUser(req);
      const result = await this.bookingsService.listMyBookings(
        user.id,
        req.validatedQuery as ListMyBookingsQuery,
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  cancel: RequestHandler = async (req, res, next) => {
    try {
      const user = getAuthenticatedUser(req);
      const booking = await this.bookingsService.cancelBooking(user.id, req.params.id as string);
      res.status(200).json({ booking });
    } catch (err) {
      next(err);
    }
  };
}
