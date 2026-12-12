import {
  BookingStatus,
  EventStatus,
  type Booking,
  type EventCategory,
  type PrismaClient,
} from '@prisma/client';
import { ConflictError, ForbiddenError, NotFoundError } from '../../errors/app-error.js';
import type { PaginationMeta } from '../events/events.service.js';
import type { ListMyBookingsQuery } from './bookings.schemas.js';

export interface BookingEventSummary {
  id: string;
  code: string;
  title: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  status: EventStatus;
}

export interface BookingWithEvent extends Booking {
  event: BookingEventSummary;
}

export interface PaginatedBookings {
  bookings: BookingWithEvent[];
  meta: PaginationMeta;
}

interface LockedEventForBooking {
  id: string;
  price_cents: number;
  available_seats: number;
  status: EventStatus;
  starts_at: Date;
  db_now: Date;
}

interface LockedBookingForCancel {
  id: string;
  user_id: string;
  event_id: string;
  quantity: number;
  status: BookingStatus;
}

interface LockedEventForCancel {
  id: string;
  starts_at: Date;
  db_now: Date;
}

const eventSummarySelect = {
  id: true,
  code: true,
  title: true,
  venue: true,
  category: true,
  startsAt: true,
  status: true,
} as const;

/**
 * Handles concurrency-safe ticket reservations, booking history queries, and cancellations.
 */
export class BookingsService {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Reserves `quantity` tickets inside a PostgreSQL transaction using row-level locking
   * (`SELECT ... FOR UPDATE`) combined with an atomic conditional seat decrement.
   */
  async createBooking(
    userId: string,
    eventId: string,
    quantity: number,
  ): Promise<BookingWithEvent> {
    return this.prisma.$transaction(async (tx) => {
      const lockedEvents = await tx.$queryRaw<LockedEventForBooking[]>`
        SELECT id, price_cents, available_seats, status, starts_at, NOW() AS db_now
        FROM "events"
        WHERE id = ${eventId}::uuid
        FOR UPDATE
      `;

      const event = lockedEvents[0];
      if (!event) {
        throw new NotFoundError('Event not found', 'EVENT_NOT_FOUND');
      }

      if (event.status !== EventStatus.PUBLISHED) {
        throw new ConflictError('Cannot book tickets for a cancelled event', 'EVENT_CANCELLED');
      }

      if (event.starts_at.getTime() <= event.db_now.getTime()) {
        throw new ConflictError(
          'Cannot book tickets for an event that has already started',
          'EVENT_ALREADY_STARTED',
        );
      }

      if (event.available_seats < quantity) {
        const message =
          event.available_seats === 0
            ? 'This event is sold out'
            : `Only ${event.available_seats} seat(s) available for this event`;
        throw new ConflictError(message, 'INSUFFICIENT_SEATS');
      }

      const updatedRows = await tx.$queryRaw<Array<{ available_seats: number }>>`
        UPDATE "events"
        SET "available_seats" = "available_seats" - ${quantity}, "updated_at" = NOW()
        WHERE "id" = ${eventId}::uuid
          AND "status" = 'PUBLISHED'
          AND "starts_at" > NOW()
          AND "available_seats" >= ${quantity}
        RETURNING "available_seats"
      `;

      if (updatedRows.length === 0) {
        throw new ConflictError(
          'Insufficient seats available for this event',
          'INSUFFICIENT_SEATS',
        );
      }

      const unitPriceCents = event.price_cents;
      const totalPriceCents = unitPriceCents * quantity;

      return tx.booking.create({
        data: {
          userId,
          eventId,
          quantity,
          unitPriceCents,
          totalPriceCents,
          status: BookingStatus.CONFIRMED,
        },
        include: {
          event: {
            select: eventSummarySelect,
          },
        },
      });
    });
  }

  /**
   * Lists the authenticated user's bookings ordered newest-first.
   */
  async listMyBookings(userId: string, query: ListMyBookingsQuery): Promise<PaginatedBookings> {
    const skip = (query.page - 1) * query.limit;
    const where = { userId };

    const [bookings, total] = await Promise.all([
      this.prisma.booking.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          event: {
            select: eventSummarySelect,
          },
        },
      }),
      this.prisma.booking.count({ where }),
    ]);

    return {
      bookings,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  /**
   * Cancels a booking owned by `userId` before event start and restores seats atomically.
   * Locks `bookings` before `events` to guarantee a deadlock-free lock hierarchy.
   */
  async cancelBooking(userId: string, bookingId: string): Promise<BookingWithEvent> {
    return this.prisma.$transaction(async (tx) => {
      const bookingRows = await tx.$queryRaw<LockedBookingForCancel[]>`
        SELECT id, user_id, event_id, quantity, status
        FROM "bookings"
        WHERE id = ${bookingId}::uuid
        FOR UPDATE
      `;

      const booking = bookingRows[0];
      if (!booking) {
        throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');
      }

      if (booking.user_id !== userId) {
        throw new ForbiddenError('You can only cancel your own bookings', 'FORBIDDEN');
      }

      if (booking.status === BookingStatus.CANCELLED) {
        throw new ConflictError('Booking is already cancelled', 'BOOKING_ALREADY_CANCELLED');
      }

      const eventRows = await tx.$queryRaw<LockedEventForCancel[]>`
        SELECT id, starts_at, NOW() AS db_now
        FROM "events"
        WHERE id = ${booking.event_id}::uuid
        FOR UPDATE
      `;

      const event = eventRows[0];
      if (!event) {
        throw new NotFoundError('Event not found', 'EVENT_NOT_FOUND');
      }

      if (event.starts_at.getTime() <= event.db_now.getTime()) {
        throw new ConflictError(
          'Cannot cancel a booking after the event has started',
          'EVENT_ALREADY_STARTED',
        );
      }

      const updatedBooking = await tx.booking.update({
        where: { id: bookingId },
        data: {
          status: BookingStatus.CANCELLED,
          cancelledAt: event.db_now,
        },
        include: {
          event: {
            select: eventSummarySelect,
          },
        },
      });

      await tx.event.update({
        where: { id: booking.event_id },
        data: {
          availableSeats: { increment: booking.quantity },
        },
      });

      return updatedBooking;
    });
  }
}
