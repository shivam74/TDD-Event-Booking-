import { EventCategory } from '@prisma/client';
import { z } from 'zod';

const MAX_SEATS = 100_000;
const MAX_PRICE_CENTS = 100_000_000;

const eventCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(
    /^[A-Z0-9][A-Z0-9-]{1,30}[A-Z0-9]$/,
    'Event code must be 3-32 alphanumeric or hyphen characters',
  );

const isoDateSchema = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Date must be a valid ISO-8601 date string')
  .transform((val) => new Date(val));

const futureDateSchema = isoDateSchema.refine(
  (date) => date.getTime() > Date.now(),
  'Event start date must be in the future',
);

const booleanQuerySchema = z
  .union([z.boolean(), z.enum(['true', 'false'])])
  .transform((val) => val === true || val === 'true');

function emptyStringToUndefined(val: unknown): unknown {
  if (typeof val === 'string' && val.trim() === '') {
    return undefined;
  }
  return val;
}

function optionalQuery<T extends z.ZodTypeAny>(schema: T) {
  return z.preprocess(emptyStringToUndefined, schema.optional());
}

export const eventIdParamSchema = z.object({
  id: z.string().uuid('Event id must be a valid UUID'),
});

export const createEventSchema = z
  .object({
    code: eventCodeSchema,
    title: z.string().trim().min(3, 'Title must be at least 3 characters').max(150),
    description: z.string().trim().min(1, 'Description is required').max(2000),
    venue: z.string().trim().min(2, 'Venue must be at least 2 characters').max(200),
    category: z.nativeEnum(EventCategory).default(EventCategory.OTHER),
    startsAt: futureDateSchema,
    totalSeats: z.number().int().min(1, 'Total seats must be at least 1').max(MAX_SEATS),
    priceCents: z.number().int().min(0, 'Price cannot be negative').max(MAX_PRICE_CENTS),
  })
  .strict();

export const updateEventSchema = z
  .object({
    code: eventCodeSchema.optional(),
    title: z.string().trim().min(3).max(150).optional(),
    description: z.string().trim().min(1).max(2000).optional(),
    venue: z.string().trim().min(2).max(200).optional(),
    category: z.nativeEnum(EventCategory).optional(),
    startsAt: futureDateSchema.optional(),
    priceCents: z.number().int().min(0).max(MAX_PRICE_CENTS).optional(),
  })
  .strict()
  .refine(
    (data) => Object.values(data).some((val) => val !== undefined),
    'At least one field must be provided to update an event',
  );

export const addSeatsSchema = z
  .object({
    seatsToAdd: z
      .number()
      .int('Seats to add must be an integer')
      .min(1, 'Must add at least 1 seat')
      .max(MAX_SEATS),
  })
  .strict();

const baseListQueryShape = {
  page: z.preprocess(emptyStringToUndefined, z.coerce.number().int().min(1).default(1)),
  limit: z.preprocess(emptyStringToUndefined, z.coerce.number().int().min(1).max(50).default(10)),
  sortBy: z.preprocess(
    emptyStringToUndefined,
    z.enum(['startsAt', 'priceCents', 'title', 'availableSeats', 'createdAt']).default('startsAt'),
  ),
  sortOrder: z.preprocess(emptyStringToUndefined, z.enum(['asc', 'desc']).default('asc')),
  upcomingOnly: z.preprocess(emptyStringToUndefined, booleanQuerySchema.default(true)),
};

export const listEventsQuerySchema = z.object(baseListQueryShape);

export const searchEventsQuerySchema = z
  .object({
    ...baseListQueryShape,
    name: optionalQuery(z.string().trim().min(1).max(150)),
    venue: optionalQuery(z.string().trim().min(1).max(200)),
    category: optionalQuery(z.nativeEnum(EventCategory)),
    startDate: optionalQuery(isoDateSchema),
    endDate: optionalQuery(isoDateSchema),
    minPriceCents: optionalQuery(z.coerce.number().int().min(0)),
    maxPriceCents: optionalQuery(z.coerce.number().int().min(0)),
  })
  .refine(
    (data) =>
      data.minPriceCents === undefined ||
      data.maxPriceCents === undefined ||
      data.minPriceCents <= data.maxPriceCents,
    {
      message: 'minPriceCents cannot be greater than maxPriceCents',
      path: ['minPriceCents'],
    },
  )
  .refine(
    (data) =>
      data.startDate === undefined ||
      data.endDate === undefined ||
      data.startDate.getTime() <= data.endDate.getTime(),
    {
      message: 'startDate cannot be later than endDate',
      path: ['startDate'],
    },
  );

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type AddSeatsInput = z.infer<typeof addSeatsSchema>;
export type ListEventsQuery = z.infer<typeof listEventsQuerySchema>;
export type SearchEventsQuery = z.infer<typeof searchEventsQuerySchema>;
export const MAX_EVENT_SEATS = MAX_SEATS;
