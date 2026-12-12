import { EventCategory, UserRole } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { getEnv } from '../../src/config/env.js';
import { createPrismaClient } from '../../src/db/prisma.js';
import { hashPassword } from '../../src/modules/auth/password.js';
import { truncateAllTables } from '../helpers/db.js';

describe('End-to-End Event Ticket Booking Lifecycle (real PostgreSQL)', () => {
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

  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    await truncateAllTables(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('executes full user & admin lifecycle while preserving pricing and seat invariants', async () => {
    // 1. Provision admin and register public user
    const adminPasswordHash = await hashPassword('AdminPass123', env.BCRYPT_SALT_ROUNDS);
    await prisma.user.create({
      data: {
        name: 'System Admin',
        email: 'admin@e2e.test',
        passwordHash: adminPasswordHash,
        role: UserRole.ADMIN,
      },
    });

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@e2e.test',
      password: 'AdminPass123',
    });
    expect(adminLogin.status).toBe(200);
    const adminToken: string = adminLogin.body.token;

    const userRegister = await request(app).post('/api/auth/register').send({
      name: 'E2E Attendee',
      email: 'attendee@e2e.test',
      password: 'UserPass123',
    });
    expect(userRegister.status).toBe(201);
    const userToken: string = userRegister.body.token;

    // 2. Admin creates upcoming event
    const startsAt = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();
    const createEvent = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'E2E-SUMMIT',
        title: 'End-to-End Architecture Summit',
        description: 'Full lifecycle test event.',
        venue: 'Grand Theater',
        category: EventCategory.CONFERENCE,
        startsAt,
        totalSeats: 10,
        priceCents: 3000,
      });
    expect(createEvent.status).toBe(201);
    const eventId: string = createEvent.body.event.id;

    // 3. Public searches event with blank optional filters
    const searchRes = await request(app).get(
      '/api/events/search?name=Architecture&venue=&minPriceCents=&maxPriceCents=',
    );
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.events).toHaveLength(1);

    // 4. User books 3 seats at $30.00 each ($90.00 total)
    const bookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ quantity: 3 });
    expect(bookRes.status).toBe(201);
    const bookingId: string = bookRes.body.booking.id;

    // 5. Admin updates price to $50.00 and adds 10 seats
    const priceUpdate = await request(app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ priceCents: 5000 });
    expect(priceUpdate.status).toBe(200);

    const seatsUpdate = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seatsToAdd: 10 });
    expect(seatsUpdate.status).toBe(200);
    expect(seatsUpdate.body.event.totalSeats).toBe(20);
    expect(seatsUpdate.body.event.availableSeats).toBe(17);

    // 6. User verifies historical price snapshot in My Bookings
    const myBookings = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${userToken}`);
    expect(myBookings.status).toBe(200);
    expect(myBookings.body.bookings[0]).toMatchObject({
      id: bookingId,
      unitPriceCents: 3000,
      totalPriceCents: 9000,
      status: 'CONFIRMED',
    });

    // 7. User cancels booking -> seats restored to 20
    const cancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(cancelRes.status).toBe(200);

    const detailAfterCancel = await request(app).get(`/api/events/${eventId}`);
    expect(detailAfterCancel.body.event.availableSeats).toBe(20);

    // 8. Admin soft-cancels event -> subsequent booking rejected
    const cancelEvent = await request(app)
      .post(`/api/events/${eventId}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(cancelEvent.status).toBe(200);

    const postCancelBook = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ quantity: 1 });
    expect(postCancelBook.status).toBe(409);
    expect(postCancelBook.body.error.code).toBe('EVENT_CANCELLED');
  });
});
