import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getErrorMessage } from '../api/client';
import { eventsApi } from '../api/events';
import { EventForm, type EventFormSubmitData } from '../components/EventForm';
import { ErrorBanner } from '../components/ui/Feedback';
import { useToast } from '../context/ToastContext';

export function EditEventPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [serverError, setServerError] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['event', id],
    queryFn: () => eventsApi.getById(id),
    enabled: Boolean(id),
  });

  const updateMutation = useMutation({
    mutationFn: (values: EventFormSubmitData) =>
      eventsApi.update(id, {
        code: values.code,
        title: values.title,
        description: values.description,
        venue: values.venue,
        category: values.category,
        ...(values.startsAtChanged ? { startsAt: values.startsAt } : {}),
        priceCents: values.priceCents,
      }),
    onSuccess: (res) => {
      setServerError(null);
      showToast(`Updated event ${res.event.code}`);
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      void queryClient.invalidateQueries({ queryKey: ['adminEvents'] });
      void queryClient.invalidateQueries({ queryKey: ['event', id] });
      navigate('/admin');
    },
    onError: (err) => {
      setServerError(getErrorMessage(err, 'Unable to update event'));
    },
  });

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link to="/admin" className="text-sm font-medium text-stone-600 hover:text-stone-950">
          ← Back to Admin dashboard
        </Link>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-stone-950">Edit event</h1>
        <p className="mt-1 text-sm text-stone-600">
          Price updates apply to new bookings only; historical bookings preserve purchase prices.
        </p>
      </div>

      {isLoading && <div className="h-72 animate-pulse rounded-2xl bg-stone-200" />}

      {isError && (
        <ErrorBanner
          message={getErrorMessage(error, 'Unable to load event')}
          onRetry={() => void refetch()}
        />
      )}

      {!isLoading && !isError && data && (
        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8">
          <EventForm
            mode="edit"
            initialEvent={data.event}
            onSubmit={async (values) => {
              await updateMutation.mutateAsync(values);
            }}
            isSubmitting={updateMutation.isPending}
            serverError={serverError}
            submitLabel="Save changes"
          />
        </div>
      )}
    </div>
  );
}
