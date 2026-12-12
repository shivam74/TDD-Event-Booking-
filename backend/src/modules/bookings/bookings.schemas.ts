import { z } from 'zod';

export const bookingIdParamSchema = z.object({
  id: z.string().uuid('Booking id must be a valid UUID'),
});

export function createBookTicketsSchema(maxTicketsPerBooking: number) {
  return z
    .object({
      quantity: z
        .number()
        .int('Ticket quantity must be an integer')
        .min(1, 'Must book at least 1 ticket')
        .max(
          maxTicketsPerBooking,
          `Cannot book more than ${maxTicketsPerBooking} tickets in a single request`,
        ),
    })
    .strict();
}

export const listMyBookingsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export type BookTicketsInput = { quantity: number };
export type ListMyBookingsQuery = z.infer<typeof listMyBookingsQuerySchema>;
