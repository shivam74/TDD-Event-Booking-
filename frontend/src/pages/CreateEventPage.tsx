import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../api/client';
import { eventsApi } from '../api/events';
import { EventForm, type EventFormSubmitData } from '../components/EventForm';
import { useToast } from '../context/ToastContext';

export function CreateEventPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [serverError, setServerError] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: (payload: EventFormSubmitData) => eventsApi.create(payload),
    onSuccess: (res) => {
      setServerError(null);
      showToast(`Created event ${res.event.code}`);
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      void queryClient.invalidateQueries({ queryKey: ['adminEvents'] });
      navigate('/admin');
    },
    onError: (err) => {
      setServerError(getErrorMessage(err, 'Unable to create event'));
    },
  });

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link to="/admin" className="text-sm font-medium text-stone-600 hover:text-stone-950">
          ← Back to Admin dashboard
        </Link>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-stone-950">Create event</h1>
        <p className="mt-1 text-sm text-stone-600">
          Publish a new upcoming event with initial ticket pricing and seat capacity.
        </p>
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8">
        <EventForm
          mode="create"
          onSubmit={async (values) => {
            await createMutation.mutateAsync(values);
          }}
          isSubmitting={createMutation.isPending}
          serverError={serverError}
          submitLabel="Publish event"
        />
      </div>
    </div>
  );
}
