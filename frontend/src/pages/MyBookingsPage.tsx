import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { bookingsApi } from '../api/bookings';
import { getErrorMessage } from '../api/client';
import { EmptyState, ErrorBanner, Pagination, StatusBadge } from '../components/ui/Feedback';
import { useToast } from '../context/ToastContext';
import type { BookingItem } from '../types/api';
import { formatEventDate, formatPriceCents, isEventStarted } from '../utils/format';

export function MyBookingsPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['myBookings', page],
    queryFn: () => bookingsApi.listMine(page, 20),
  });

  const cancelMutation = useMutation({
    mutationFn: (bookingId: string) => bookingsApi.cancel(bookingId),
    onSuccess: () => {
      setActionError(null);
      showToast('Booking cancelled and seats restored.');
      void queryClient.invalidateQueries({ queryKey: ['myBookings'] });
      void queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onError: (err) => {
      setActionError(getErrorMessage(err, 'Unable to cancel booking'));
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-48 animate-pulse rounded bg-stone-200" />
        <div className="h-32 animate-pulse rounded-2xl bg-stone-200" />
        <div className="h-32 animate-pulse rounded-2xl bg-stone-200" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <ErrorBanner
        message={getErrorMessage(error, 'Failed to load your bookings')}
        onRetry={() => void refetch()}
      />
    );
  }

  const activeBookings = data.bookings.filter((b) => b.status === 'CONFIRMED');
  const cancelledBookings = data.bookings.filter((b) => b.status === 'CANCELLED');

  const renderBookingCard = (booking: BookingItem, allowCancel: boolean) => {
    const started = isEventStarted(booking.event.startsAt);

    return (
      <article
        key={booking.id}
        className="flex flex-col justify-between gap-4 rounded-2xl border border-stone-200 bg-white p-5 sm:flex-row sm:items-center"
      >
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <StatusBadge tone={booking.status === 'CONFIRMED' ? 'success' : 'neutral'}>
              {booking.status}
            </StatusBadge>
            <span className="font-mono text-xs text-stone-500">{booking.event.code}</span>
          </div>

          <h3 className="text-lg font-semibold text-stone-950">
            <Link to={`/events/${booking.event.id}`} className="hover:underline">
              {booking.event.title}
            </Link>
          </h3>

          <p className="text-sm text-stone-600">
            {formatEventDate(booking.event.startsAt)} · {booking.event.venue}
          </p>

          <p className="text-sm text-stone-700 tabular-nums">
            <span className="font-medium">{booking.quantity}</span>{' '}
            {booking.quantity === 1 ? 'ticket' : 'tickets'} ×{' '}
            {formatPriceCents(booking.unitPriceCents)} ={' '}
            <span className="font-semibold text-stone-950">
              {formatPriceCents(booking.totalPriceCents)}
            </span>
          </p>

          {booking.cancelledAt && (
            <p className="text-xs text-stone-500">
              Cancelled on {formatEventDate(booking.cancelledAt)}
            </p>
          )}
        </div>

        {allowCancel && (
          <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
            <button
              type="button"
              disabled={started || cancelMutation.isPending}
              onClick={() => cancelMutation.mutate(booking.id)}
              className="rounded-xl border border-rose-300 bg-white px-4 py-2 text-sm font-medium text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:border-stone-200 disabled:text-stone-400"
            >
              {started ? 'Event started' : 'Cancel booking'}
            </button>
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="space-y-10">
      <div className="border-b border-stone-200 pb-6">
        <h1 className="text-3xl font-semibold tracking-tight text-stone-950">My Bookings</h1>
        <p className="mt-1.5 text-sm text-stone-600">
          Review your confirmed passes, purchase totals, and past cancellations.
        </p>
      </div>

      {actionError && <ErrorBanner message={actionError} />}

      {data.bookings.length === 0 ? (
        <EmptyState
          title="You have no bookings yet"
          description="Explore upcoming events and reserve your seats in seconds."
          action={
            <Link
              to="/"
              className="rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-stone-800"
            >
              Browse events
            </Link>
          }
        />
      ) : (
        <>
          <section aria-label="Active bookings" className="space-y-4">
            <h2 className="text-lg font-semibold text-stone-900">
              Active Bookings ({activeBookings.length})
            </h2>
            {activeBookings.length === 0 ? (
              <p className="rounded-xl border border-stone-200 bg-white p-5 text-sm text-stone-600">
                No active bookings right now.
              </p>
            ) : (
              <div className="space-y-4">
                {activeBookings.map((booking) => renderBookingCard(booking, true))}
              </div>
            )}
          </section>

          <section aria-label="Cancelled bookings" className="space-y-4">
            <h2 className="text-lg font-semibold text-stone-900">
              Cancelled Bookings ({cancelledBookings.length})
            </h2>
            {cancelledBookings.length === 0 ? (
              <p className="rounded-xl border border-stone-200 bg-white p-5 text-sm text-stone-600">
                No cancelled bookings.
              </p>
            ) : (
              <div className="space-y-4 opacity-85">
                {cancelledBookings.map((booking) => renderBookingCard(booking, false))}
              </div>
            )}
          </section>

          <Pagination
            page={data.meta.page}
            totalPages={data.meta.totalPages}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}
