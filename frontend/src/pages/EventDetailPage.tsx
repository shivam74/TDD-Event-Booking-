import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { bookingsApi } from '../api/bookings';
import { getErrorMessage } from '../api/client';
import { eventsApi } from '../api/events';
import { EventImage } from '../components/EventImage';
import { ErrorBanner, StatusBadge } from '../components/ui/Feedback';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { BookingItem } from '../types/api';
import {
  formatEventDate,
  formatPriceCents,
  getCategoryLabel,
  isEventStarted,
} from '../utils/format';

export function EventDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { isAuthenticated } = useAuth();
  const { showToast } = useToast();
  const location = useLocation();
  const queryClient = useQueryClient();

  const [quantity, setQuantity] = useState(1);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingItem | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['event', id],
    queryFn: () => eventsApi.getById(id),
    enabled: Boolean(id),
  });

  const bookMutation = useMutation({
    mutationFn: (qty: number) => bookingsApi.bookTickets(id, qty),
    onSuccess: (res) => {
      setBookingError(null);
      setConfirmedBooking(res.booking);
      showToast('Your tickets have been reserved.');
      void queryClient.invalidateQueries({ queryKey: ['event', id] });
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      void queryClient.invalidateQueries({ queryKey: ['myBookings'] });
    },
    onError: (err) => {
      setConfirmedBooking(null);
      setBookingError(getErrorMessage(err, 'Unable to complete booking'));
      void queryClient.invalidateQueries({ queryKey: ['event', id] });
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="h-72 animate-pulse rounded-2xl bg-stone-200" />
        <div className="h-40 animate-pulse rounded-2xl bg-stone-200" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="space-y-4">
        <Link to="/" className="text-sm font-medium text-stone-600 hover:text-stone-950">
          ← Back to events
        </Link>
        <ErrorBanner
          message={getErrorMessage(error, 'Event not found')}
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  const event = data.event;
  const started = isEventStarted(event.startsAt);
  const soldOut = event.availableSeats === 0;
  const cancelled = event.status === 'CANCELLED';
  const cannotBook = started || soldOut || cancelled;

  const maxSelectable = Math.max(1, Math.min(10, event.availableSeats));
  const safeQuantity = Math.min(quantity, maxSelectable);
  const totalPriceCents = event.priceCents * safeQuantity;

  const buttonLabel = cancelled
    ? 'Event cancelled'
    : started
      ? 'Event started'
      : soldOut
        ? 'Sold out'
        : bookMutation.isPending
          ? 'Reserving...'
          : 'Confirm booking';

  return (
    <div className="space-y-8">
      <div>
        <Link to="/" className="text-sm font-medium text-stone-600 hover:text-stone-950">
          ← Back to all events
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="overflow-hidden rounded-2xl border border-stone-200 bg-stone-200">
            <EventImage
              category={event.category}
              code={event.code}
              title={event.title}
              className="h-72 w-full object-cover sm:h-96"
            />
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge tone="neutral">{getCategoryLabel(event.category)}</StatusBadge>
              <span className="font-mono text-xs font-medium text-stone-500">{event.code}</span>
              {cancelled ? (
                <StatusBadge tone="danger">Cancelled</StatusBadge>
              ) : started ? (
                <StatusBadge tone="neutral">Started</StatusBadge>
              ) : soldOut ? (
                <StatusBadge tone="danger">Sold out</StatusBadge>
              ) : (
                <StatusBadge tone="success">{event.availableSeats} seats available</StatusBadge>
              )}
            </div>

            <h1 className="mt-4 text-3xl font-semibold tracking-tight text-stone-950">
              {event.title}
            </h1>

            <dl className="mt-6 grid grid-cols-1 gap-4 border-y border-stone-100 py-5 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                  Date &amp; Time
                </dt>
                <dd className="mt-1 text-sm font-medium text-stone-900">
                  {formatEventDate(event.startsAt)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                  Venue
                </dt>
                <dd className="mt-1 text-sm font-medium text-stone-900">{event.venue}</dd>
              </div>
            </dl>

            <div className="mt-6">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-stone-500">
                About this event
              </h2>
              <p className="mt-3 whitespace-pre-line text-base leading-relaxed text-stone-700">
                {event.description}
              </p>
            </div>
          </div>
        </div>

        <aside className="lg:col-span-1">
          <div className="sticky top-24 space-y-5 rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
            <div className="flex items-baseline justify-between border-b border-stone-100 pb-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-stone-500">
                  Ticket price
                </p>
                <p className="mt-1 text-2xl font-semibold text-stone-950 tabular-nums">
                  {formatPriceCents(event.priceCents)}
                </p>
              </div>
              <p className="text-xs text-stone-500 tabular-nums">
                {event.availableSeats} / {event.totalSeats} left
              </p>
            </div>

            {bookingError && <ErrorBanner message={bookingError} />}

            {confirmedBooking && (
              <div
                role="status"
                className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950"
              >
                <p className="font-semibold">Booking confirmed!</p>
                <p className="mt-1 text-emerald-900">
                  Reserved {confirmedBooking.quantity}{' '}
                  {confirmedBooking.quantity === 1 ? 'ticket' : 'tickets'} for{' '}
                  <span data-testid="confirmation-total" className="font-semibold tabular-nums">
                    {formatPriceCents(confirmedBooking.totalPriceCents)}
                  </span>
                  .
                </p>
                <p className="mt-1 font-mono text-xs text-emerald-800">
                  Ref: {confirmedBooking.id}
                </p>
                <Link
                  to="/bookings"
                  className="mt-3 inline-block text-xs font-semibold underline underline-offset-4"
                >
                  View in My Bookings →
                </Link>
              </div>
            )}

            <div>
              <label
                htmlFor="booking-quantity"
                className="block text-sm font-medium text-stone-800"
              >
                Ticket quantity
              </label>
              <select
                id="booking-quantity"
                value={safeQuantity}
                disabled={cannotBook}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="mt-1.5 block w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 disabled:cursor-not-allowed disabled:bg-stone-100"
              >
                {Array.from({ length: maxSelectable }, (_, idx) => idx + 1).map((num) => (
                  <option key={num} value={num}>
                    {num} {num === 1 ? 'ticket' : 'tickets'}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between border-t border-stone-100 pt-4 text-sm">
              <span className="text-stone-600">Total amount</span>
              <span
                data-testid="booking-total"
                className="text-lg font-semibold text-stone-950 tabular-nums"
              >
                {formatPriceCents(totalPriceCents)}
              </span>
            </div>

            {isAuthenticated ? (
              <button
                type="button"
                disabled={cannotBook || bookMutation.isPending}
                onClick={() => bookMutation.mutate(safeQuantity)}
                className="w-full rounded-xl bg-stone-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
              >
                {buttonLabel}
              </button>
            ) : (
              <Link
                to="/login"
                state={{ from: location.pathname }}
                className="block w-full rounded-xl bg-stone-900 px-4 py-3 text-center text-sm font-semibold text-white transition hover:bg-stone-800"
              >
                Sign in to book tickets
              </Link>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
