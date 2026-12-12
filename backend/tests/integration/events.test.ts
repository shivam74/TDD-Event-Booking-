import { BookingStatus, EventCategory, UserRole } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { getEnv } from '../../src/config/env.js';
import { createPrismaClient } from '../../src/db/prisma.js';
import { signAccessToken } from '../../src/modules/auth/jwt.js';
import { hashPassword } from '../../src/modules/auth/password.js';
import { truncateAllTables } from '../helpers/db.js';

describe('Event Management API (real PostgreSQL)', () => {
  const env = getEnv();
  const prisma = createPrismaClient(env.DATABASE_URL);
  const app = createApp({
    corsOrigin: env.CORS_ORIGIN,
    prisma,
    jwtSecret: env.JWT_SECRET,
    jwtExpiresIn: env.JWT_EXPIRES_IN,
    bcryptSaltRounds: env.BCRYPT_SALT_ROUNDS,
  });

  let adminToken = '';
  let userToken = '';
  let userId = '';

  const daysFromNow = (days: number): string =>
    new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    await truncateAllTables(prisma);

    const passwordHash = await hashPassword('Password123', env.BCRYPT_SALT_ROUNDS);

    const admin = await prisma.user.create({
      data: {
        name: 'Admin User',
        email: 'admin@example.com',
        passwordHash,
        role: UserRole.ADMIN,
      },
    });

    const regularUser = await prisma.user.create({
      data: {
        name: 'Regular User',
        email: 'user@example.com',
        passwordHash,
        role: UserRole.USER,
      },
    });

    userId = regularUser.id;
    adminToken = signAccessToken({ userId: admin.id, role: admin.role }, env.JWT_SECRET, '1h');
    userToken = signAccessToken(
      { userId: regularUser.id, role: regularUser.role },
      env.JWT_SECRET,
      '1h',
    );
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  async function seedEvent(
    overrides: Partial<{
      code: string;
      title: string;
      description: string;
      venue: string;
      category: EventCategory;
      startsAt: Date;
      totalSeats: number;
      availableSeats: number;
      priceCents: number;
    }> = {},
  ) {
    const totalSeats = overrides.totalSeats ?? 100;
    return prisma.event.create({
      data: {
        code: overrides.code ?? `EVT-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        title: overrides.title ?? 'Sample Event',
        description: overrides.description ?? 'Event description',
        venue: overrides.venue ?? 'Main Hall',
        category: overrides.category ?? EventCategory.CONFERENCE,
        startsAt: overrides.startsAt ?? new Date(daysFromNow(10)),
        totalSeats,
        availableSeats: overrides.availableSeats ?? totalSeats,
        priceCents: overrides.priceCents ?? 2500,
      },
    });
  }

  describe('Authorization on admin event routes', () => {
    it('allows ADMIN to create, update, add seats, and delete events', async () => {
      const createRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'conf-2027',
          title: 'Node Summit 2027',
          description: 'Backend architecture summit',
          venue: 'Bengaluru Expo',
          category: EventCategory.CONFERENCE,
          startsAt: daysFromNow(14),
          totalSeats: 100,
          priceCents: 5000,
        });

      expect(createRes.status).toBe(201);
      expect(createRes.body.event).toMatchObject({
        code: 'CONF-2027',
        title: 'Node Summit 2027',
        totalSeats: 100,
        availableSeats: 100,
        priceCents: 5000,
        status: 'PUBLISHED',
      });

      const eventId: string = createRes.body.event.id;

      const updateRes = await request(app)
        .put(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Node Summit 2027 Updated',
          priceCents: 6000,
        });

      expect(updateRes.status).toBe(200);
      expect(updateRes.body.event.title).toBe('Node Summit 2027 Updated');
      expect(updateRes.body.event.priceCents).toBe(6000);

      const addSeatsRes = await request(app)
        .post(`/api/events/${eventId}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seatsToAdd: 50 });

      expect(addSeatsRes.status).toBe(200);
      expect(addSeatsRes.body.event.totalSeats).toBe(150);
      expect(addSeatsRes.body.event.availableSeats).toBe(150);

      const deleteRes = await request(app)
        .delete(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(deleteRes.status).toBe(200);
      expect(deleteRes.body).toEqual({ deleted: true, id: eventId });
    });

    it('rejects unauthenticated (401) and non-admin USER (403) on create, update, delete, and add-seats', async () => {
      const event = await seedEvent({ code: 'RBAC-01' });

      expect((await request(app).post('/api/events').send({})).status).toBe(401);

      const userCreate = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          code: 'USER-TRY',
          title: 'Unauthorized Event',
          description: 'Should fail',
          venue: 'Venue',
          category: EventCategory.OTHER,
          startsAt: daysFromNow(5),
          totalSeats: 10,
          priceCents: 1000,
        });
      expect(userCreate.status).toBe(403);
      expect(userCreate.body.error.code).toBe('FORBIDDEN');

      const userUpdate = await request(app)
        .put(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ title: 'Hacked' });
      expect(userUpdate.status).toBe(403);

      const userAddSeats = await request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ seatsToAdd: 10 });
      expect(userAddSeats.status).toBe(403);

      const userDelete = await request(app)
        .delete(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${userToken}`);
      expect(userDelete.status).toBe(403);
    });
  });

  describe('Uniqueness, dates, prices, and seat validation', () => {
    it('rejects duplicate event codes on creation and when updating to another event code', async () => {
      await seedEvent({ code: 'UNIQUE-01' });
      const second = await seedEvent({ code: 'UNIQUE-02' });

      const dupCreate = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'unique-01',
          title: 'Duplicate',
          description: 'Desc',
          venue: 'Venue',
          category: EventCategory.CONCERT,
          startsAt: daysFromNow(5),
          totalSeats: 20,
          priceCents: 1000,
        });

      expect(dupCreate.status).toBe(409);
      expect(dupCreate.body.error.code).toBe('EVENT_CODE_ALREADY_EXISTS');

      const dupUpdate = await request(app)
        .put(`/api/events/${second.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ code: 'unique-01' });

      expect(dupUpdate.status).toBe(409);
      expect(dupUpdate.body.error.code).toBe('EVENT_CODE_ALREADY_EXISTS');

      // Updating an event while keeping its own code succeeds
      const selfUpdate = await request(app)
        .put(`/api/events/${second.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ code: 'UNIQUE-02', title: 'Updated Same Code' });
      expect(selfUpdate.status).toBe(200);
    });

    it('rejects invalid dates, past event creation/update, negative prices, and invalid seat additions', async () => {
      const invalidDate = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'BAD-DATE',
          title: 'Bad Date Event',
          description: 'Desc',
          venue: 'Venue',
          category: EventCategory.WORKSHOP,
          startsAt: 'not-a-valid-date',
          totalSeats: 10,
          priceCents: 1000,
        });
      expect(invalidDate.status).toBe(400);

      const pastCreate = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'PAST-01',
          title: 'Past Event',
          description: 'Desc',
          venue: 'Venue',
          category: EventCategory.WORKSHOP,
          startsAt: daysFromNow(-2),
          totalSeats: 10,
          priceCents: 1000,
        });
      expect(pastCreate.status).toBe(400);

      const event = await seedEvent({
        code: 'SEAT-EVT',
        totalSeats: 50,
        availableSeats: 30,
      });

      const pastUpdate = await request(app)
        .put(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ startsAt: daysFromNow(-1) });
      expect(pastUpdate.status).toBe(400);

      const zeroSeats = await request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seatsToAdd: 0 });
      expect(zeroSeats.status).toBe(400);

      const negativeSeats = await request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seatsToAdd: -5 });
      expect(negativeSeats.status).toBe(400);

      // Valid seat addition preserves the 20 already-booked seats (50->65 total, 30->45 available)
      const validAdd = await request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seatsToAdd: 15 });
      expect(validAdd.status).toBe(200);
      expect(validAdd.body.event.totalSeats).toBe(65);
      expect(validAdd.body.event.availableSeats).toBe(45);
    });

    it('rejects adding seats to a past event', async () => {
      const pastEvent = await seedEvent({
        code: 'OLD-EVENT',
        startsAt: new Date(daysFromNow(-3)),
      });

      const res = await request(app)
        .post(`/api/events/${pastEvent.id}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seatsToAdd: 10 });

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('EVENT_ALREADY_STARTED');
    });
  });

  describe('Listing, search, sorting, and pagination', () => {
    it('lists upcoming events only with pagination and sorting', async () => {
      await seedEvent({
        code: 'PAST-HIDDEN',
        title: 'Past Event',
        startsAt: new Date(daysFromNow(-5)),
      });
      await seedEvent({
        code: 'UP-02',
        title: 'Beta Concert',
        priceCents: 3000,
        startsAt: new Date(daysFromNow(20)),
      });
      await seedEvent({
        code: 'UP-01',
        title: 'Alpha Workshop',
        priceCents: 1000,
        startsAt: new Date(daysFromNow(10)),
      });
      await seedEvent({
        code: 'UP-03',
        title: 'Gamma Theater',
        priceCents: 5000,
        startsAt: new Date(daysFromNow(30)),
      });

      const page1 = await request(app).get(
        '/api/events?page=1&limit=2&sortBy=priceCents&sortOrder=asc',
      );
      expect(page1.status).toBe(200);
      expect(page1.body.events.map((e: { code: string }) => e.code)).toEqual(['UP-01', 'UP-02']);
      expect(page1.body.meta).toEqual({
        page: 1,
        limit: 2,
        total: 3,
        totalPages: 2,
      });

      const page2 = await request(app).get(
        '/api/events?page=2&limit=2&sortBy=priceCents&sortOrder=asc',
      );
      expect(page2.status).toBe(200);
      expect(page2.body.events.map((e: { code: string }) => e.code)).toEqual(['UP-03']);
    });

    it('supports combined search filters by name, venue, category, date range, and price range', async () => {
      await seedEvent({
        code: 'CONF-BLR',
        title: 'TypeScript Conf Bengaluru',
        venue: 'Palace Grounds',
        category: EventCategory.CONFERENCE,
        startsAt: new Date(daysFromNow(10)),
        priceCents: 4000,
      });
      await seedEvent({
        code: 'CONF-MUM',
        title: 'TypeScript Conf Mumbai',
        venue: 'Jio Center',
        category: EventCategory.CONFERENCE,
        startsAt: new Date(daysFromNow(25)),
        priceCents: 9000,
      });
      await seedEvent({
        code: 'ROCK-BLR',
        title: 'Indie Rock Night',
        venue: 'Palace Grounds',
        category: EventCategory.CONCERT,
        startsAt: new Date(daysFromNow(12)),
        priceCents: 3500,
      });

      const combined = await request(app).get(
        `/api/events/search?name=TypeScript&venue=Palace&category=CONFERENCE&minPriceCents=3000&maxPriceCents=5000&startDate=${encodeURIComponent(daysFromNow(5))}&endDate=${encodeURIComponent(daysFromNow(15))}`,
      );

      expect(combined.status).toBe(200);
      expect(combined.body.events).toHaveLength(1);
      expect(combined.body.events[0].code).toBe('CONF-BLR');

      const empty = await request(app).get('/api/events/search?name=NoSuchEventNameXYZ');
      expect(empty.status).toBe(200);
      expect(empty.body.events).toEqual([]);
      expect(empty.body.meta.total).toBe(0);
    });
  });

  describe('Event deletion protection', () => {
    it('prevents deleting an event that has confirmed bookings', async () => {
      const event = await seedEvent({
        code: 'BOOKED-EVT',
        totalSeats: 20,
        availableSeats: 18,
        priceCents: 2000,
      });

      await prisma.booking.create({
        data: {
          userId,
          eventId: event.id,
          quantity: 2,
          unitPriceCents: 2000,
          totalPriceCents: 4000,
          status: BookingStatus.CONFIRMED,
        },
      });

      const res = await request(app)
        .delete(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('EVENT_HAS_CONFIRMED_BOOKINGS');

      const stillExists = await prisma.event.findUnique({ where: { id: event.id } });
      expect(stillExists).not.toBeNull();
    });

    it('allows ADMIN to soft-cancel an event and blocks edits or double-cancellations', async () => {
      const event = await seedEvent({ code: 'CANCEL-ME' });

      const userCancel = await request(app)
        .post(`/api/events/${event.id}/cancel`)
        .set('Authorization', `Bearer ${userToken}`);
      expect(userCancel.status).toBe(403);

      const adminCancel = await request(app)
        .post(`/api/events/${event.id}/cancel`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminCancel.status).toBe(200);
      expect(adminCancel.body.event.status).toBe('CANCELLED');

      const doubleCancel = await request(app)
        .post(`/api/events/${event.id}/cancel`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(doubleCancel.status).toBe(409);
      expect(doubleCancel.body.error.code).toBe('EVENT_CANCELLED');

      const editCancelled = await request(app)
        .put(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ title: 'Should Fail' });
      expect(editCancelled.status).toBe(409);
      expect(editCancelled.body.error.code).toBe('EVENT_CANCELLED');
    });

    it('blocks updating an event that has already started', async () => {
      const pastEvent = await seedEvent({
        code: 'STARTED-EDIT',
        startsAt: new Date(daysFromNow(-2)),
      });

      const res = await request(app)
        .put(`/api/events/${pastEvent.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ title: 'Too Late Edit' });

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('EVENT_ALREADY_STARTED');
    });
  });
});
