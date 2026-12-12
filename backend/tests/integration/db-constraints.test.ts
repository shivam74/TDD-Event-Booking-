import { randomUUID } from 'node:crypto';
import { BookingStatus, EventCategory, EventStatus, Prisma, UserRole } from '@prisma/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getEnv } from '../../src/config/env.js';
import { createPrismaClient } from '../../src/db/prisma.js';
import { truncateAllTables } from '../helpers/db.js';

describe('PostgreSQL schema constraints and relational integrity', () => {
  const env = getEnv();
  const prisma = createPrismaClient(env.DATABASE_URL);

  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    await truncateAllTables(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('enforces unique email addresses and lowercase email constraint', async () => {
    await prisma.user.create({
      data: {
        email: 'alice@example.com',
        name: 'Alice',
        passwordHash: 'hashed-password',
        role: UserRole.USER,
      },
    });

    await expect(
      prisma.user.create({
        data: {
          email: 'alice@example.com',
          name: 'Alice Duplicate',
          passwordHash: 'hashed-password',
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });

    await expect(
      prisma.$executeRaw`
        INSERT INTO "users" ("id", "email", "name", "password_hash", "updated_at")
        VALUES (${randomUUID()}::uuid, 'UPPER@EXAMPLE.COM', 'Upper', 'hash', NOW())
      `,
    ).rejects.toThrow();
  });

  it('enforces unique uppercase event codes and category/status enums', async () => {
    const event = await prisma.event.create({
      data: {
        code: 'CONF-2027',
        title: 'Tech Conf 2027',
        description: 'Annual developer conference',
        venue: 'Main Hall',
        category: EventCategory.CONFERENCE,
        startsAt: new Date('2027-06-01T10:00:00.000Z'),
        totalSeats: 100,
        availableSeats: 100,
        priceCents: 2500,
        status: EventStatus.PUBLISHED,
      },
    });

    expect(event.createdAt).toBeInstanceOf(Date);
    expect(event.updatedAt).toBeInstanceOf(Date);

    await expect(
      prisma.event.create({
        data: {
          code: 'CONF-2027',
          title: 'Duplicate Code',
          description: 'Should fail',
          venue: 'Other Hall',
          category: EventCategory.WORKSHOP,
          startsAt: new Date('2027-06-02T10:00:00.000Z'),
          totalSeats: 50,
          availableSeats: 50,
          priceCents: 1000,
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });

    await expect(
      prisma.$executeRaw`
        INSERT INTO "events" (
          "id", "code", "title", "description", "venue",
          "starts_at", "total_seats", "available_seats", "price_cents", "updated_at"
        )
        VALUES (
          ${randomUUID()}::uuid, 'lowercase', 'Bad Code', 'Desc', 'Venue',
          NOW() + interval '1 day', 10, 10, 0, NOW()
        )
      `,
    ).rejects.toThrow();
  });

  it('prevents negative or overflowing available_seats at the database level', async () => {
    const event = await prisma.event.create({
      data: {
        code: 'SEAT-CHECK',
        title: 'Seat Constraint Event',
        description: 'Testing DB CHECK constraints',
        venue: 'Room 1',
        category: EventCategory.OTHER,
        startsAt: new Date('2027-07-01T10:00:00.000Z'),
        totalSeats: 10,
        availableSeats: 10,
        priceCents: 1000,
      },
    });

    await expect(
      prisma.event.update({
        where: { id: event.id },
        data: { availableSeats: -1 },
      }),
    ).rejects.toThrow();

    await expect(
      prisma.event.update({
        where: { id: event.id },
        data: { availableSeats: 11 },
      }),
    ).rejects.toThrow();
  });

  it('requires existing user & event, positive ticket quantity, and preserves historical price', async () => {
    const user = await prisma.user.create({
      data: {
        email: 'buyer@example.com',
        name: 'Buyer',
        passwordHash: 'hash',
      },
    });

    const event = await prisma.event.create({
      data: {
        code: 'PRICE-2027',
        title: 'Price Snapshot Concert',
        description: 'Live music',
        venue: 'Arena',
        category: EventCategory.CONCERT,
        startsAt: new Date('2027-08-01T18:00:00.000Z'),
        totalSeats: 50,
        availableSeats: 48,
        priceCents: 5000,
      },
    });

    // Foreign key checks
    await expect(
      prisma.booking.create({
        data: {
          userId: randomUUID(),
          eventId: event.id,
          quantity: 1,
          unitPriceCents: 5000,
          totalPriceCents: 5000,
        },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });

    await expect(
      prisma.booking.create({
        data: {
          userId: user.id,
          eventId: randomUUID(),
          quantity: 1,
          unitPriceCents: 5000,
          totalPriceCents: 5000,
        },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });

    // Non-positive quantity rejected by CHECK constraint
    await expect(
      prisma.booking.create({
        data: {
          userId: user.id,
          eventId: event.id,
          quantity: 0,
          unitPriceCents: 5000,
          totalPriceCents: 0,
        },
      }),
    ).rejects.toThrow();

    // Mismatched total_price_cents rejected by CHECK constraint
    await expect(
      prisma.booking.create({
        data: {
          userId: user.id,
          eventId: event.id,
          quantity: 2,
          unitPriceCents: 5000,
          totalPriceCents: 9999,
        },
      }),
    ).rejects.toThrow();

    // Valid booking captures unitPriceCents = 5000
    const booking = await prisma.booking.create({
      data: {
        userId: user.id,
        eventId: event.id,
        quantity: 2,
        unitPriceCents: event.priceCents,
        totalPriceCents: event.priceCents * 2,
        status: BookingStatus.CONFIRMED,
      },
    });

    // Event price increases later; booking preserves historical price
    await prisma.event.update({
      where: { id: event.id },
      data: { priceCents: 7500 },
    });

    const persistedBooking = await prisma.booking.findUniqueOrThrow({
      where: { id: booking.id },
    });

    expect(persistedBooking.unitPriceCents).toBe(5000);
    expect(persistedBooking.totalPriceCents).toBe(10000);

    // Deleting event with existing bookings is restricted (PostgreSQL 23001)
    await expect(prisma.event.delete({ where: { id: event.id } })).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof Prisma.PrismaClientUnknownRequestError &&
        err.message.includes('23001') &&
        err.message.includes('bookings_event_id_fkey'),
    );
  });
});
