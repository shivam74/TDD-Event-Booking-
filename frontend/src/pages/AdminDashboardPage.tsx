import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getErrorMessage } from '../api/client';
import { eventsApi } from '../api/events';
import { EmptyState, ErrorBanner, Pagination, StatusBadge } from '../components/ui/Feedback';
import { useToast } from '../context/ToastContext';
import { formatEventDate, formatPriceCents, isEventStarted } from '../utils/format';

export function AdminDashboardPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [seatInputs, setSeatInputs] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['adminEvents', page],
    queryFn: () =>
      eventsApi.listOrSearch({
        page,
        limit: 20,
        upcomingOnly: false,
        sortBy: 'startsAt',
        sortOrder: 'desc',
      }),
  });

  const addSeatsMutation = useMutation({
    mutationFn: ({ id, seatsToAdd }: { id: string; seatsToAdd: number }) =>
      eventsApi.addSeats(id, seatsToAdd),
    onSuccess: (res) => {
      setActionError(null);
      showToast(`Updated capacity for ${res.event.code}`);
      void queryClient.invalidateQueries({ queryKey: ['adminEvents'] });
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      void queryClient.invalidateQueries({ queryKey: ['event', res.event.id] });
    },
    onError: (err) => {
      setActionError(getErrorMessage(err, 'Unable to add seats'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => eventsApi.remove(id),
    onSuccess: () => {
      setActionError(null);
      showToast('Event deleted');
      void queryClient.invalidateQueries({ queryKey: ['adminEvents'] });
      void queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onError: (err) => {
      setActionError(getErrorMessage(err, 'Unable to delete event'));
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => eventsApi.cancel(id),
    onSuccess: (res) => {
      setActionError(null);
      showToast(`Cancelled event ${res.event.code}`);
      void queryClient.invalidateQueries({ queryKey: ['adminEvents'] });
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      void queryClient.invalidateQueries({ queryKey: ['event', res.event.id] });
    },
    onError: (err) => {
      setActionError(getErrorMessage(err, 'Unable to cancel event'));
    },
  });

  const handleAddSeats = (eventId: string) => {
    setActionError(null);
    const raw = seatInputs[eventId] ?? '10';
    const parsed = Number(raw);
    if (!Number.isInteger(parsed) || parsed < 1) {
      setActionError('Seats to add must be a positive whole number.');
      return;
    }
    addSeatsMutation.mutate({ id: eventId, seatsToAdd: parsed });
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-stone-500">
            Organizer Console
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-stone-950">
            Admin Event Management
          </h1>
        </div>

        <Link
          to="/admin/events/new"
          className="rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-stone-800"
        >
          Create event
        </Link>
      </div>

      {actionError && <ErrorBanner message={actionError} />}

      {isLoading && (
        <div className="space-y-3">
          <div className="h-20 animate-pulse rounded-2xl bg-stone-200" />
          <div className="h-20 animate-pulse rounded-2xl bg-stone-200" />
        </div>
      )}

      {isError && (
        <ErrorBanner
          message={getErrorMessage(error, 'Failed to load events')}
          onRetry={() => void refetch()}
        />
      )}

      {!isLoading && !isError && data && data.events.length === 0 && (
        <EmptyState
          title="No events created yet"
          description="Create your first event to start accepting ticket bookings."
          action={
            <Link
              to="/admin/events/new"
              className="rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white"
            >
              Create event
            </Link>
          }
        />
      )}

      {!isLoading && !isError && data && data.events.length > 0 && (
        <>
          <div className="space-y-4">
            {data.events.map((event) => {
              const started = isEventStarted(event.startsAt);
              const seatsVal = seatInputs[event.id] ?? '10';

              return (
                <div
                  key={event.id}
                  className="flex flex-col justify-between gap-5 rounded-2xl border border-stone-200 bg-white p-5 lg:flex-row lg:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-xs font-semibold text-stone-600">
                        {event.code}
                      </span>
                      <StatusBadge
                        tone={
                          event.status === 'CANCELLED'
                            ? 'danger'
                            : started
                              ? 'neutral'
                              : 'success'
                        }
                      >
                        {event.status === 'CANCELLED'
                          ? 'CANCELLED'
                          : started
                            ? 'Past / Started'
                            : event.status}
                      </StatusBadge>
                    </div>
                    <h2 className="text-lg font-semibold text-stone-950">{event.title}</h2>
                    <p className="text-sm text-stone-600">
                      {formatEventDate(event.startsAt)} · {event.venue}
                    </p>
                    <p className="text-sm font-medium text-stone-800 tabular-nums">
                      {formatPriceCents(event.priceCents)} · {event.availableSeats} /{' '}
                      {event.totalSeats} seats available
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2">
                      <label htmlFor={`seats-${event.id}`} className="sr-only">
                        Add seats for {event.code}
                      </label>
                      <input
                        id={`seats-${event.id}`}
                        aria-label={`Add seats for ${event.code}`}
                        type="number"
                        min="1"
                        value={seatsVal}
                        onChange={(e) =>
                          setSeatInputs((prev) => ({ ...prev, [event.id]: e.target.value }))
                        }
                        className="w-20 rounded-xl border border-stone-300 px-2.5 py-2 text-sm tabular-nums"
                      />
                      <button
                        type="button"
                        disabled={addSeatsMutation.isPending}
                        onClick={() => handleAddSeats(event.id)}
                        className="rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-800 transition hover:bg-stone-100 disabled:opacity-50"
                      >
                        Add seats
                      </button>
                    </div>

                    <Link
                      to={`/admin/events/${event.id}/edit`}
                      className="rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-800 transition hover:bg-stone-100"
                    >
                      Edit
                    </Link>

                    {event.status === 'PUBLISHED' && !started && (
                      <button
                        type="button"
                        disabled={cancelMutation.isPending}
                        onClick={() => cancelMutation.mutate(event.id)}
                        className="rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-sm font-medium text-amber-800 transition hover:bg-amber-50 disabled:opacity-50"
                      >
                        Cancel event
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={deleteMutation.isPending}
                      onClick={() => deleteMutation.mutate(event.id)}
                      className="rounded-xl border border-rose-300 bg-white px-3.5 py-2 text-sm font-medium text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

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
