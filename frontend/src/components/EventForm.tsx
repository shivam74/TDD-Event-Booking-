import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import type { EventCategory, EventItem } from '../types/api';
import { EVENT_CATEGORIES, toDatetimeLocalValue } from '../utils/format';
import { ErrorBanner } from './ui/Feedback';

function createEventFormSchema(mode: 'create' | 'edit', initialStartsAtLocal?: string) {
  return z.object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9][A-Z0-9-]{1,30}[A-Z0-9]$/, 'Code must be 3-32 letters, numbers, or hyphens'),
    title: z.string().trim().min(3, 'Title must be at least 3 characters').max(150),
    description: z.string().trim().min(1, 'Description is required').max(2000),
    venue: z.string().trim().min(2, 'Venue must be at least 2 characters').max(200),
    category: z.enum(['CONFERENCE', 'CONCERT', 'WORKSHOP', 'SPORTS', 'THEATER', 'OTHER']),
    startsAtLocal: z
      .string()
      .min(1, 'Start date and time is required')
      .refine((val) => !Number.isNaN(Date.parse(val)), 'Enter a valid date and time')
      .refine(
        (val) =>
          (mode === 'edit' && val === initialStartsAtLocal) || new Date(val).getTime() > Date.now(),
        'Event date must be in the future',
      ),
    totalSeats: z
      .number({ error: 'Seats must be a whole number' })
      .int('Seats must be a whole number')
      .min(1, 'At least 1 seat is required')
      .max(100000, 'Cannot exceed 100,000 seats'),
    priceDollars: z
      .number({ error: 'Price must be a valid number' })
      .min(0, 'Price cannot be negative')
      .max(1000000, 'Price is too high'),
  });
}

type EventFormValues = z.infer<ReturnType<typeof createEventFormSchema>>;

export interface EventFormSubmitData {
  code: string;
  title: string;
  description: string;
  venue: string;
  category: EventCategory;
  startsAt: string;
  startsAtChanged: boolean;
  totalSeats: number;
  priceCents: number;
}

export function EventForm({
  mode,
  initialEvent,
  onSubmit,
  isSubmitting,
  serverError,
  submitLabel,
}: {
  mode: 'create' | 'edit';
  initialEvent?: EventItem;
  onSubmit: (data: EventFormSubmitData) => Promise<void> | void;
  isSubmitting: boolean;
  serverError?: string | null;
  submitLabel: string;
}) {
  const initialStartsAtLocal = initialEvent
    ? toDatetimeLocalValue(initialEvent.startsAt)
    : undefined;

  const defaultFutureLocal = toDatetimeLocalValue(
    new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  );

  const schema = useMemo(
    () => createEventFormSchema(mode, initialStartsAtLocal),
    [mode, initialStartsAtLocal],
  );

  const {
    register,
    handleSubmit,
    formState: { errors, dirtyFields },
  } = useForm<EventFormValues>({
    resolver: zodResolver(schema),
    defaultValues: initialEvent
      ? {
          code: initialEvent.code,
          title: initialEvent.title,
          description: initialEvent.description,
          venue: initialEvent.venue,
          category: initialEvent.category,
          startsAtLocal: initialStartsAtLocal ?? defaultFutureLocal,
          totalSeats: initialEvent.totalSeats,
          priceDollars: Number((initialEvent.priceCents / 100).toFixed(2)),
        }
      : {
          code: '',
          title: '',
          description: '',
          venue: '',
          category: 'CONFERENCE',
          startsAtLocal: defaultFutureLocal,
          totalSeats: 100,
          priceDollars: 25,
        },
  });

  const handleFormSubmit = async (values: EventFormValues) => {
    await onSubmit({
      code: values.code,
      title: values.title,
      description: values.description,
      venue: values.venue,
      category: values.category,
      startsAt: new Date(values.startsAtLocal).toISOString(),
      startsAtChanged: mode === 'create' || Boolean(dirtyFields.startsAtLocal),
      totalSeats: values.totalSeats,
      priceCents: Math.round(values.priceDollars * 100),
    });
  };

  const inputClass =
    'mt-1.5 block w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none';

  return (
    <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-6" noValidate>
      {serverError && <ErrorBanner message={serverError} />}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="event-code" className="block text-sm font-medium text-stone-800">
            Event Code
          </label>
          <input
            id="event-code"
            type="text"
            placeholder="CONF-2027"
            aria-invalid={Boolean(errors.code)}
            className={`${inputClass} uppercase`}
            {...register('code')}
          />
          {errors.code && <p className="mt-1 text-xs text-rose-600">{errors.code.message}</p>}
        </div>

        <div>
          <label htmlFor="event-category" className="block text-sm font-medium text-stone-800">
            Category
          </label>
          <select
            id="event-category"
            aria-invalid={Boolean(errors.category)}
            className={inputClass}
            {...register('category')}
          >
            {EVENT_CATEGORIES.map((cat) => (
              <option key={cat.value} value={cat.value}>
                {cat.label}
              </option>
            ))}
          </select>
          {errors.category && (
            <p className="mt-1 text-xs text-rose-600">{errors.category.message}</p>
          )}
        </div>
      </div>

      <div>
        <label htmlFor="event-title" className="block text-sm font-medium text-stone-800">
          Event Title
        </label>
        <input
          id="event-title"
          type="text"
          placeholder="TypeScript Architecture Summit"
          aria-invalid={Boolean(errors.title)}
          className={inputClass}
          {...register('title')}
        />
        {errors.title && <p className="mt-1 text-xs text-rose-600">{errors.title.message}</p>}
      </div>

      <div>
        <label htmlFor="event-venue" className="block text-sm font-medium text-stone-800">
          Venue
        </label>
        <input
          id="event-venue"
          type="text"
          placeholder="Grand Convention Hall, Bengaluru"
          aria-invalid={Boolean(errors.venue)}
          className={inputClass}
          {...register('venue')}
        />
        {errors.venue && <p className="mt-1 text-xs text-rose-600">{errors.venue.message}</p>}
      </div>

      <div>
        <label htmlFor="event-description" className="block text-sm font-medium text-stone-800">
          Description
        </label>
        <textarea
          id="event-description"
          rows={4}
          placeholder="Describe what attendees can expect..."
          aria-invalid={Boolean(errors.description)}
          className={inputClass}
          {...register('description')}
        />
        {errors.description && (
          <p className="mt-1 text-xs text-rose-600">{errors.description.message}</p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <div>
          <label htmlFor="event-starts-at" className="block text-sm font-medium text-stone-800">
            Starts At
          </label>
          <input
            id="event-starts-at"
            type="datetime-local"
            aria-invalid={Boolean(errors.startsAtLocal)}
            className={inputClass}
            {...register('startsAtLocal')}
          />
          {errors.startsAtLocal && (
            <p className="mt-1 text-xs text-rose-600">{errors.startsAtLocal.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="event-price" className="block text-sm font-medium text-stone-800">
            Ticket Price (USD)
          </label>
          <input
            id="event-price"
            type="number"
            step="0.01"
            min="0"
            aria-invalid={Boolean(errors.priceDollars)}
            className={inputClass}
            {...register('priceDollars', { valueAsNumber: true })}
          />
          {errors.priceDollars && (
            <p className="mt-1 text-xs text-rose-600">{errors.priceDollars.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="event-seats" className="block text-sm font-medium text-stone-800">
            Total Seats
          </label>
          <input
            id="event-seats"
            type="number"
            min="1"
            disabled={mode === 'edit'}
            aria-invalid={Boolean(errors.totalSeats)}
            className={`${inputClass} disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-500`}
            {...register('totalSeats', { valueAsNumber: true })}
          />
          {mode === 'edit' ? (
            <p className="mt-1 text-xs text-stone-500">
              Use &ldquo;Add Seats&rdquo; on the Admin dashboard to increase capacity safely.
            </p>
          ) : (
            errors.totalSeats && (
              <p className="mt-1 text-xs text-rose-600">{errors.totalSeats.message}</p>
            )
          )}
        </div>
      </div>

      <div className="flex justify-end pt-2">
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-xl bg-stone-900 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSubmitting ? 'Saving...' : submitLabel}
        </button>
      </div>
    </form>
  );
}
