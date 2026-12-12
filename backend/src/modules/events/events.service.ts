import { BookingStatus, EventStatus, Prisma, type Event, type PrismaClient } from '@prisma/client';
import { BadRequestError, ConflictError, NotFoundError } from '../../errors/app-error.js';
import {
  MAX_EVENT_SEATS,
  type CreateEventInput,
  type ListEventsQuery,
  type SearchEventsQuery,
  type UpdateEventInput,
} from './events.schemas.js';

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedEvents {
  events: Event[];
  meta: PaginationMeta;
}

interface LockedEventSeatRow {
  id: string;
  total_seats: number;
  available_seats: number;
  status: EventStatus;
  starts_at: Date;
  db_now: Date;
}

/**
 * Handles event creation, querying/search, updates, seat capacity additions, and safe deletion.
 */
export class EventsService {
  constructor(private readonly prisma: PrismaClient) {}

  async createEvent(input: CreateEventInput): Promise<Event> {
    try {
      return await this.prisma.event.create({
        data: {
          code: input.code,
          title: input.title,
          description: input.description,
          venue: input.venue,
          category: input.category,
          startsAt: input.startsAt,
          totalSeats: input.totalSeats,
          availableSeats: input.totalSeats,
          priceCents: input.priceCents,
          status: EventStatus.PUBLISHED,
        },
      });
    } catch (err) {
      this.rethrowIfDuplicateCode(err);
    }
  }

  async listEvents(query: ListEventsQuery): Promise<PaginatedEvents> {
    const dbNow = query.upcomingOnly ? await this.getDbNow() : undefined;
    const where: Prisma.EventWhereInput = {
      status: EventStatus.PUBLISHED,
      ...(dbNow ? { startsAt: { gt: dbNow } } : {}),
    };

    return this.queryPaginatedEvents(where, query);
  }

  async searchEvents(query: SearchEventsQuery): Promise<PaginatedEvents> {
    const startsAtFilter: Prisma.DateTimeFilter = {};

    if (query.upcomingOnly) {
      startsAtFilter.gt = await this.getDbNow();
    }
    if (query.startDate) {
      startsAtFilter.gte = query.startDate;
    }
    if (query.endDate) {
      startsAtFilter.lte = query.endDate;
    }

    const priceFilter: Prisma.IntFilter = {};
    if (query.minPriceCents !== undefined) {
      priceFilter.gte = query.minPriceCents;
    }
    if (query.maxPriceCents !== undefined) {
      priceFilter.lte = query.maxPriceCents;
    }

    const where: Prisma.EventWhereInput = {
      status: EventStatus.PUBLISHED,
      ...(query.name ? { title: { contains: query.name, mode: 'insensitive' } } : {}),
      ...(query.venue ? { venue: { contains: query.venue, mode: 'insensitive' } } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(Object.keys(startsAtFilter).length > 0 ? { startsAt: startsAtFilter } : {}),
      ...(Object.keys(priceFilter).length > 0 ? { priceCents: priceFilter } : {}),
    };

    return this.queryPaginatedEvents(where, query);
  }

  async getEventById(id: string): Promise<Event> {
    const event = await this.prisma.event.findUnique({ where: { id } });
    if (!event) {
      throw new NotFoundError('Event not found', 'EVENT_NOT_FOUND');
    }
    return event;
  }

  async updateEvent(id: string, input: UpdateEventInput): Promise<Event> {
    const data: Prisma.EventUpdateInput = {
      ...(input.code !== undefined ? { code: input.code } : {}),
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.venue !== undefined ? { venue: input.venue } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.startsAt !== undefined ? { startsAt: input.startsAt } : {}),
      ...(input.priceCents !== undefined ? { priceCents: input.priceCents } : {}),
    };

    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.lockActiveUpcomingEvent(tx, id, 'update');
        return tx.event.update({
          where: { id },
          data,
        });
      });
    } catch (err) {
      this.rethrowIfDuplicateCode(err);
    }
  }

  /**
   * Soft-cancels a published upcoming event (`status = CANCELLED`) while preserving
   * historical booking and pricing records.
   */
  async cancelEvent(id: string): Promise<Event> {
    return this.prisma.$transaction(async (tx) => {
      await this.lockActiveUpcomingEvent(tx, id, 'cancel');
      return tx.event.update({
        where: { id },
        data: { status: EventStatus.CANCELLED },
      });
    });
  }

  /**
   * Atomically increments total and available seats under a PostgreSQL row lock (`FOR UPDATE`)
   * so concurrent ticket bookings never suffer lost updates.
   */
  async addSeats(id: string, seatsToAdd: number): Promise<Event> {
    return this.prisma.$transaction(async (tx) => {
      const locked = await this.lockActiveUpcomingEvent(tx, id, 'add seats to');

      if (locked.total_seats + seatsToAdd > MAX_EVENT_SEATS) {
        throw new BadRequestError(
          `Total seats cannot exceed ${MAX_EVENT_SEATS}`,
          'VALIDATION_ERROR',
          [{ field: 'seatsToAdd', message: `Exceeds maximum capacity of ${MAX_EVENT_SEATS}` }],
        );
      }

      return tx.event.update({
        where: { id },
        data: {
          totalSeats: { increment: seatsToAdd },
          availableSeats: { increment: seatsToAdd },
        },
      });
    });
  }

  /**
   * Deletes an event only when no bookings exist, preventing deletion when confirmed
   * bookings or historical pricing records are attached.
   */
  async deleteEvent(id: string): Promise<{ deleted: true; id: string }> {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "events" WHERE id = ${id}::uuid FOR UPDATE
      `;

      if (!rows[0]) {
        throw new NotFoundError('Event not found', 'EVENT_NOT_FOUND');
      }

      const confirmedCount = await tx.booking.count({
        where: { eventId: id, status: BookingStatus.CONFIRMED },
      });

      if (confirmedCount > 0) {
        throw new ConflictError(
          'Cannot delete an event with confirmed bookings',
          'EVENT_HAS_CONFIRMED_BOOKINGS',
        );
      }

      const totalBookingCount = await tx.booking.count({
        where: { eventId: id },
      });

      if (totalBookingCount > 0) {
        throw new ConflictError(
          'Cannot delete an event with historical booking records',
          'EVENT_HAS_BOOKING_HISTORY',
        );
      }

      await tx.event.delete({ where: { id } });
      return { deleted: true, id };
    });
  }

  private async queryPaginatedEvents(
    where: Prisma.EventWhereInput,
    query: ListEventsQuery,
  ): Promise<PaginatedEvents> {
    const skip = (query.page - 1) * query.limit;
    const orderBy: Prisma.EventOrderByWithRelationInput = {
      [query.sortBy]: query.sortOrder,
    };

    const [events, total] = await Promise.all([
      this.prisma.event.findMany({
        where,
        orderBy,
        skip,
        take: query.limit,
      }),
      this.prisma.event.count({ where }),
    ]);

    return {
      events,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  private async lockActiveUpcomingEvent(
    tx: Prisma.TransactionClient,
    id: string,
    actionLabel: string,
  ): Promise<LockedEventSeatRow> {
    const rows = await tx.$queryRaw<LockedEventSeatRow[]>`
      SELECT id, total_seats, available_seats, status, starts_at, NOW() AS db_now
      FROM "events"
      WHERE id = ${id}::uuid
      FOR UPDATE
    `;

    const locked = rows[0];
    if (!locked) {
      throw new NotFoundError('Event not found', 'EVENT_NOT_FOUND');
    }

    if (locked.status !== EventStatus.PUBLISHED) {
      throw new ConflictError(`Cannot ${actionLabel} a cancelled event`, 'EVENT_CANCELLED');
    }

    if (locked.starts_at.getTime() <= locked.db_now.getTime()) {
      throw new ConflictError(
        `Cannot ${actionLabel} an event that has already started`,
        'EVENT_ALREADY_STARTED',
      );
    }

    return locked;
  }

  private async getDbNow(): Promise<Date> {
    const rows = await this.prisma.$queryRaw<Array<{ db_now: Date }>>`SELECT NOW() AS db_now`;
    return rows[0]?.db_now ?? new Date();
  }

  private rethrowIfDuplicateCode(err: unknown): never {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new ConflictError(
        'An event with this code already exists',
        'EVENT_CODE_ALREADY_EXISTS',
      );
    }
    throw err;
  }
}
