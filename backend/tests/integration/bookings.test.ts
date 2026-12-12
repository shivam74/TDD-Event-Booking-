import { randomUUID } from 'node:crypto';
import { BookingStatus, EventCategory, EventStatus, UserRole } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { getEnv } from '../../src/config/env.js';
import { createPrismaClient } from '../../src/db/prisma.js';
import { signAccessToken } from '../../src/modules/auth/jwt.js';
import { hashPassword } from '../../src/modules/auth/password.js';
import { BookingsService } from '../../src/modules/bookings/bookings.service.js';
import { truncateAllTables } from '../helpers/db.js';

describe('Ticket Booking & Cancellation API (real PostgreSQL)', () => {
  const env = getEnv();
  const prisma = createPrismaClient(env.DATABASE_URL);
  const app = createApp({
    corsOrigin: env.CORS_ORIGIN,
    prisma,
    jwtSecret: env.JWT_SECRET,
    jwtExpiresIn: env.JWT_EXPIRES_IN,
    bcryptSaltRounds: env.BCRYPT_SALT_ROUNDS,
    maxTicketsPerBooking: env.MAX_TICKETS_PER_BOOKING,
  });

  let userAToken = '';
  let userAId = '';
  let userBToken = '';
  let adminToken = '';

  const daysFromNow = (days: number): Date => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    await truncateAllTables(prisma);

    const passwordHash = await hashPassword('Password123', env.BCRYPT_SALT_ROUNDS);

    const userA = await prisma.user.create({
      data: {
        name: 'User A',
        email: 'usera@example.com',
        passwordHash,
        role: UserRole.USER,
      },
    });
    const userB = await prisma.user.create({
      data: {
        name: 'User B',
        email: 'userb@example.com',
        passwordHash,
        role: UserRole.USER,
      },
    });
    const admin = await prisma.user.create({
      data: {
        name: 'Admin',
        email: 'admin@example.com',
        passwordHash,
        role: UserRole.ADMIN,
      },
    });

    userAId = userA.id;
    userAToken = signAccessToken({ userId: userA.id, role: userA.role }, env.JWT_SECRET, '1h');
    userBToken = signAccessToken({ userId: userB.id, role: userB.role }, env.JWT_SECRET, '1h');
    adminToken = signAccessToken({ userId: admin.id, role: admin.role }, env.JWT_SECRET, '1h');
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  async function seedEvent(
    overrides: Partial<{
      code: string;
      totalSeats: number;
      availableSeats: number;
      priceCents: number;
      startsAt: Date;
      status: EventStatus;
    }> = {},
  ) {
    const totalSeats = overrides.totalSeats ?? 50;
    return prisma.event.create({
      data: {
        code: overrides.code ?? `EVT-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        title: 'Concurrency Concert',
        description: 'Live booking test event',
        venue: 'Main Stadium',
        category: EventCategory.CONCERT,
        startsAt: overrides.startsAt ?? daysFromNow(7),
        totalSeats,
        availableSeats: overrides.availableSeats ?? totalSeats,
        priceCents: overrides.priceCents ?? 2500,
        status: overrides.status ?? EventStatus.PUBLISHED,
      },
    });
  }

  describe('POST /api/events/:id/book', () => {
    it('books a single ticket, multiple tickets, and exactly the remaining seats', async () => {
      const event = await seedEvent({ totalSeats: 5, availableSeats: 5, priceCents: 3000 });

      const single = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ quantity: 1 });

      expect(single.status).toBe(201);
      expect(single.body.booking).toMatchObject({
        userId: userAId,
        eventId: event.id,
        quantity: 1,
        unitPriceCents: 3000,
        totalPriceCents: 3000,
        status: BookingStatus.CONFIRMED,
      });

      const multiple = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ quantity: 2 });

      expect(multiple.status).toBe(201);
      expect(multiple.body.booking.totalPriceCents).toBe(6000);

      const exactRemaining = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userBToken}`)
        .send({ quantity: 2 });

      expect(exactRemaining.status).toBe(201);

      const refreshed = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
      expect(refreshed.availableSeats).toBe(0);
    });

    it('rejects unauthenticated requests, invalid UUIDs, nonexistent events, and invalid quantities', async () => {
      const event = await seedEvent({ totalSeats: 10, availableSeats: 10 });

      expect(
        (await request(app).post(`/api/events/${event.id}/book`).send({ quantity: 1 })).status,
      ).toBe(401);

      const invalidId = await request(app)
        .post('/api/events/not-a-uuid/book')
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ quantity: 1 });
      expect(invalidId.status).toBe(400);

      const nonexistent = await request(app)
        .post(`/api/events/${randomUUID()}/book`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ quantity: 1 });
      expect(nonexistent.status).toBe(404);
      expect(nonexistent.body.error.code).toBe('EVENT_NOT_FOUND');

      for (const badQty of [0, -1, 1.5]) {
        const res = await request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${userAToken}`)
          .send({ quantity: badQty });
        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
      }
    });

    it('rejects booking more than available, sold-out events, and past events', async () => {
      const limited = await seedEvent({ totalSeats: 5, availableSeats: 2 });
      const soldOut = await seedEvent({ totalSeats: 5, availableSeats: 0 });
      const past = await seedEvent({ startsAt: daysFromNow(-1) });

      const tooMany = await request(app)
        .post(`/api/events/${limited.id}/book`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ quantity: 3 });
      expect(tooMany.status).toBe(409);
      expect(tooMany.body.error.code).toBe('INSUFFICIENT_SEATS');

      const soldOutRes = await request(app)
        .post(`/api/events/${soldOut.id}/book`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ quantity: 1 });
      expect(soldOutRes.status).toBe(409);
      expect(soldOutRes.body.error.code).toBe('INSUFFICIENT_SEATS');

      const pastRes = await request(app)
        .post(`/api/events/${past.id}/book`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ quantity: 1 });
      expect(pastRes.status).toBe(409);
      expect(pastRes.body.error.code).toBe('EVENT_ALREADY_STARTED');
    });

    it('prevents overselling under simultaneous concurrent booking requests for the last seat', async () => {
      const event = await seedEvent({ totalSeats: 10, availableSeats: 1 });

      const [resA, resB] = await Promise.all([
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${userAToken}`)
          .send({ quantity: 1 }),
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${userBToken}`)
          .send({ quantity: 1 }),
      ]);

      const statuses = [resA.status, resB.status].sort((a, b) => a - b);
      expect(statuses).toEqual([201, 409]);

      const failedRes = resA.status === 409 ? resA : resB;
      expect(failedRes.body.error.code).toBe('INSUFFICIENT_SEATS');

      const refreshed = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
      expect(refreshed.availableSeats).toBe(0);

      const bookingCount = await prisma.booking.count({ where: { eventId: event.id } });
      expect(bookingCount).toBe(1);
    });

    it('serializes concurrent add-seats and bookings with zero lost seat updates', async () => {
      const event = await seedEvent({ totalSeats: 10, availableSeats: 5 });

      const [addRes, bookResA, bookResB] = await Promise.all([
        request(app)
          .post(`/api/events/${event.id}/add-seats`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ seatsToAdd: 20 }),
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${userAToken}`)
          .send({ quantity: 3 }),
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${userBToken}`)
          .send({ quantity: 2 }),
      ]);

      expect(addRes.status).toBe(200);
      expect(bookResA.status).toBe(201);
      expect(bookResB.status).toBe(201);

      const refreshed = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
      expect(refreshed.totalSeats).toBe(30);
      expect(refreshed.availableSeats).toBe(20);
    });

    it('rejects booking tickets for a cancelled event with 409 EVENT_CANCELLED', async () => {
      const event = await seedEvent({ status: EventStatus.CANCELLED });

      const res = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ quantity: 1 });

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('EVENT_CANCELLED');
    });

    it('preserves historical booking price snapshot when event ticket price is later updated', async () => {
      const event = await seedEvent({ totalSeats: 20, availableSeats: 20, priceCents: 4000 });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ quantity: 2 });
      expect(bookRes.status).toBe(201);

      const priceUpdate = await request(app)
        .put(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ priceCents: 8500 });
      expect(priceUpdate.status).toBe(200);

      const myBookings = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${userAToken}`);

      expect(myBookings.status).toBe(200);
      expect(myBookings.body.bookings).toHaveLength(1);
      expect(myBookings.body.bookings[0]).toMatchObject({
        quantity: 2,
        unitPriceCents: 4000,
        totalPriceCents: 8000,
      });
    });

    it('rolls back seat decrement if booking record insertion fails inside the transaction', async () => {
      const event = await seedEvent({ totalSeats: 10, availableSeats: 10 });
      const bookingsService = new BookingsService(prisma);

      // Non-existent userId triggers PostgreSQL FK failure after available_seats decrement
      await expect(bookingsService.createBooking(randomUUID(), event.id, 3)).rejects.toThrow();

      const refreshed = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
      expect(refreshed.availableSeats).toBe(10);
    });
  });

  describe('POST /api/bookings/:id/cancel & GET /api/bookings/me', () => {
    it('cancels own booking, restores available seats, and lists bookings in GET /api/bookings/me', async () => {
      const event = await seedEvent({ totalSeats: 10, availableSeats: 10, priceCents: 1500 });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ quantity: 4 });
      const bookingId: string = bookRes.body.booking.id;

      const afterBook = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
      expect(afterBook.availableSeats).toBe(6);

      const cancelRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${userAToken}`);

      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.booking.status).toBe(BookingStatus.CANCELLED);
      expect(cancelRes.body.booking.cancelledAt).toEqual(expect.any(String));

      const afterCancel = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
      expect(afterCancel.availableSeats).toBe(10);

      const myRes = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${userAToken}`);
      expect(myRes.status).toBe(200);
      expect(myRes.body.bookings[0].status).toBe(BookingStatus.CANCELLED);
    });

    it('forbids cancelling another user booking (even by admin) and prevents cancelling twice', async () => {
      const event = await seedEvent({ totalSeats: 10, availableSeats: 10 });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ quantity: 2 });
      const bookingId: string = bookRes.body.booking.id;

      const otherUserCancel = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${userBToken}`);
      expect(otherUserCancel.status).toBe(403);
      expect(otherUserCancel.body.error.code).toBe('FORBIDDEN');

      const adminCancel = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminCancel.status).toBe(403);

      const firstCancel = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${userAToken}`);
      expect(firstCancel.status).toBe(200);

      const secondCancel = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${userAToken}`);
      expect(secondCancel.status).toBe(409);
      expect(secondCancel.body.error.code).toBe('BOOKING_ALREADY_CANCELLED');

      const refreshed = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
      expect(refreshed.availableSeats).toBe(10);
    });

    it('rejects cancelling a booking after the event has started', async () => {
      const pastEvent = await seedEvent({
        totalSeats: 10,
        availableSeats: 8,
        startsAt: daysFromNow(-1),
      });

      const booking = await prisma.booking.create({
        data: {
          userId: userAId,
          eventId: pastEvent.id,
          quantity: 2,
          unitPriceCents: 2500,
          totalPriceCents: 5000,
          status: BookingStatus.CONFIRMED,
        },
      });

      const res = await request(app)
        .post(`/api/bookings/${booking.id}/cancel`)
        .set('Authorization', `Bearer ${userAToken}`);

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('EVENT_ALREADY_STARTED');
    });

    it('prevents double seat restoration under concurrent cancellation attempts', async () => {
      const event = await seedEvent({ totalSeats: 10, availableSeats: 10 });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userAToken}`)
        .send({ quantity: 3 });
      const bookingId: string = bookRes.body.booking.id;

      const [res1, res2] = await Promise.all([
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${userAToken}`),
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${userAToken}`),
      ]);

      const statuses = [res1.status, res2.status].sort((a, b) => a - b);
      expect(statuses).toEqual([200, 409]);

      const refreshed = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
      expect(refreshed.availableSeats).toBe(10);
    });

    it('rolls back booking cancellation status if restoring seats violates DB constraints', async () => {
      const event = await seedEvent({ totalSeats: 10, availableSeats: 10 });
      const booking = await prisma.booking.create({
        data: {
          userId: userAId,
          eventId: event.id,
          quantity: 2,
          unitPriceCents: 2500,
          totalPriceCents: 5000,
          status: BookingStatus.CONFIRMED,
        },
      });

      // Because availableSeats is already 10 == totalSeats, incrementing by +2 fails events_available_seats_range_chk
      const res = await request(app)
        .post(`/api/bookings/${booking.id}/cancel`)
        .set('Authorization', `Bearer ${userAToken}`);

      expect(res.status).toBeGreaterThanOrEqual(400);

      const persisted = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
      expect(persisted.status).toBe(BookingStatus.CONFIRMED);
      expect(persisted.cancelledAt).toBeNull();
    });
  });
});
