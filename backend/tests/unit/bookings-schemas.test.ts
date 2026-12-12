import { describe, expect, it } from 'vitest';
import {
  bookingIdParamSchema,
  createBookTicketsSchema,
  listMyBookingsQuerySchema,
} from '../../src/modules/bookings/bookings.schemas.js';

describe('Bookings Zod schemas', () => {
  const bookTicketsSchema = createBookTicketsSchema(10);

  describe('bookTicketsSchema', () => {
    it('accepts positive integer ticket quantities within max limit', () => {
      expect(bookTicketsSchema.parse({ quantity: 1 })).toEqual({ quantity: 1 });
      expect(bookTicketsSchema.parse({ quantity: 10 })).toEqual({ quantity: 10 });
    });

    it('rejects zero, negative, decimal, over-limit, and unknown fields', () => {
      expect(bookTicketsSchema.safeParse({ quantity: 0 }).success).toBe(false);
      expect(bookTicketsSchema.safeParse({ quantity: -2 }).success).toBe(false);
      expect(bookTicketsSchema.safeParse({ quantity: 1.5 }).success).toBe(false);
      expect(bookTicketsSchema.safeParse({ quantity: 11 }).success).toBe(false);
      expect(bookTicketsSchema.safeParse({ quantity: 1, unitPriceCents: 0 }).success).toBe(false);
    });
  });

  describe('bookingIdParamSchema & listMyBookingsQuerySchema', () => {
    it('validates booking UUID params and pagination query defaults', () => {
      expect(
        bookingIdParamSchema.safeParse({ id: '11111111-1111-4111-8111-111111111111' }).success,
      ).toBe(true);
      expect(bookingIdParamSchema.safeParse({ id: 'not-a-uuid' }).success).toBe(false);

      expect(listMyBookingsQuerySchema.parse({})).toEqual({
        page: 1,
        limit: 10,
      });
    });
  });
});
