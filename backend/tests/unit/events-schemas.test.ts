import { EventCategory } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import {
  addSeatsSchema,
  createEventSchema,
  searchEventsQuerySchema,
  updateEventSchema,
} from '../../src/modules/events/events.schemas.js';

describe('Events Zod schemas', () => {
  const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  describe('createEventSchema', () => {
    it('normalizes event code to trimmed uppercase and validates future date, price, and seats', () => {
      const parsed = createEventSchema.parse({
        code: '  ts-conf-2027 ',
        title: 'TypeScript Summit',
        description: 'Annual conference on TypeScript.',
        venue: 'Main Auditorium',
        category: EventCategory.CONFERENCE,
        startsAt: futureDate,
        totalSeats: 150,
        priceCents: 4500,
      });

      expect(parsed.code).toBe('TS-CONF-2027');
      expect(parsed.startsAt).toBeInstanceOf(Date);
      expect(parsed.totalSeats).toBe(150);
      expect(parsed.priceCents).toBe(4500);
    });

    it('rejects past dates, invalid dates, negative prices, and non-positive seat counts', () => {
      const base = {
        code: 'VALID-01',
        title: 'Valid Title',
        description: 'Valid Description',
        venue: 'Valid Venue',
        category: EventCategory.OTHER,
        startsAt: futureDate,
        totalSeats: 10,
        priceCents: 1000,
      };

      expect(createEventSchema.safeParse({ ...base, startsAt: pastDate }).success).toBe(false);
      expect(createEventSchema.safeParse({ ...base, startsAt: 'not-a-date' }).success).toBe(false);
      expect(createEventSchema.safeParse({ ...base, priceCents: -1 }).success).toBe(false);
      expect(createEventSchema.safeParse({ ...base, totalSeats: 0 }).success).toBe(false);
      expect(createEventSchema.safeParse({ ...base, totalSeats: -5 }).success).toBe(false);
      expect(createEventSchema.safeParse({ ...base, totalSeats: 10.5 }).success).toBe(false);
      expect(createEventSchema.safeParse({ ...base, code: 'ab' }).success).toBe(false);
    });
  });

  describe('updateEventSchema', () => {
    it('requires at least one mutable field and rejects availableSeats tampering', () => {
      expect(updateEventSchema.safeParse({}).success).toBe(false);
      expect(
        updateEventSchema.safeParse({
          title: 'Updated Title',
          availableSeats: 999,
        }).success,
      ).toBe(false);

      const valid = updateEventSchema.parse({
        code: 'new-code-1',
        priceCents: 0,
      });
      expect(valid.code).toBe('NEW-CODE-1');
      expect(valid.priceCents).toBe(0);
    });
  });

  describe('addSeatsSchema', () => {
    it('accepts positive integer seat additions and rejects zero, negative, or fractional values', () => {
      expect(addSeatsSchema.parse({ seatsToAdd: 25 })).toEqual({ seatsToAdd: 25 });
      expect(addSeatsSchema.safeParse({ seatsToAdd: 0 }).success).toBe(false);
      expect(addSeatsSchema.safeParse({ seatsToAdd: -10 }).success).toBe(false);
      expect(addSeatsSchema.safeParse({ seatsToAdd: 2.5 }).success).toBe(false);
    });
  });

  describe('searchEventsQuerySchema', () => {
    it('coerces pagination, price bounds, and rejects inverted price or date ranges', () => {
      const valid = searchEventsQuerySchema.parse({
        name: 'Summit',
        venue: 'Hall',
        category: 'CONFERENCE',
        minPriceCents: '1000',
        maxPriceCents: '5000',
        page: '2',
        limit: '5',
        sortBy: 'priceCents',
        sortOrder: 'desc',
      });

      expect(valid.minPriceCents).toBe(1000);
      expect(valid.maxPriceCents).toBe(5000);
      expect(valid.page).toBe(2);
      expect(valid.limit).toBe(5);

      expect(
        searchEventsQuerySchema.safeParse({
          minPriceCents: '5000',
          maxPriceCents: '1000',
        }).success,
      ).toBe(false);

      expect(
        searchEventsQuerySchema.safeParse({
          startDate: '2027-08-10T00:00:00.000Z',
          endDate: '2027-08-01T00:00:00.000Z',
        }).success,
      ).toBe(false);
    });

    it('treats blank string query params as omitted instead of 0 or min-length errors', () => {
      const parsed = searchEventsQuerySchema.parse({
        name: '   ',
        venue: '',
        category: '',
        startDate: '',
        endDate: '',
        minPriceCents: '',
        maxPriceCents: '',
        page: '',
        limit: '',
      });

      expect(parsed).toEqual({
        page: 1,
        limit: 10,
        sortBy: 'startsAt',
        sortOrder: 'asc',
        upcomingOnly: true,
      });
    });
  });
});
