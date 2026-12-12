import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { EventItem } from '../types/api';
import { EventForm } from './EventForm';

const futureIso = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();

const existingEvent: EventItem = {
  id: 'evt-edit-1',
  code: 'CONF-2027',
  title: 'Original Summit',
  description: 'Original description',
  venue: 'Hall A',
  category: 'CONFERENCE',
  startsAt: futureIso,
  totalSeats: 150,
  availableSeats: 90,
  priceCents: 4999,
  status: 'PUBLISHED',
  createdAt: futureIso,
  updatedAt: futureIso,
};

describe('EventForm', () => {
  it('normalizes code and converts USD price to cents on create submit', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(
      <EventForm
        mode="create"
        onSubmit={onSubmit}
        isSubmitting={false}
        submitLabel="Publish event"
      />,
    );

    await user.type(screen.getByLabelText(/event code/i), 'rock-2027');
    await user.type(screen.getByLabelText(/event title/i), 'Indie Rock Festival');
    await user.type(screen.getByLabelText(/venue/i), 'Open Grounds');
    await user.type(screen.getByLabelText(/description/i), 'Live concert series.');
    await user.clear(screen.getByLabelText(/ticket price/i));
    await user.type(screen.getByLabelText(/ticket price/i), '59.5');
    await user.clear(screen.getByLabelText(/total seats/i));
    await user.type(screen.getByLabelText(/total seats/i), '250');

    await user.click(screen.getByRole('button', { name: /publish event/i }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          code: 'ROCK-2027',
          title: 'Indie Rock Festival',
          venue: 'Open Grounds',
          totalSeats: 250,
          priceCents: 5950,
        }),
      );
    });
  });

  it('disables totalSeats in edit mode and allows updating title even if initial startsAt is unchanged', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const pastIso = new Date(Date.now() - 60 * 60 * 1000).toISOString();

    render(
      <EventForm
        mode="edit"
        initialEvent={{ ...existingEvent, startsAt: pastIso }}
        onSubmit={onSubmit}
        isSubmitting={false}
        submitLabel="Save changes"
      />,
    );

    expect(screen.getByLabelText(/event code/i)).toHaveValue('CONF-2027');
    expect(screen.getByLabelText(/event title/i)).toHaveValue('Original Summit');
    expect(screen.getByLabelText(/total seats/i)).toBeDisabled();

    const titleInput = screen.getByLabelText(/event title/i);
    await user.clear(titleInput);
    await user.type(titleInput, 'Renamed Summit');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Renamed Summit',
          startsAtChanged: false,
        }),
      );
    });
  });

  it('sets aria-invalid on invalid fields during form submission', async () => {
    const user = userEvent.setup();
    render(
      <EventForm
        mode="create"
        onSubmit={vi.fn()}
        isSubmitting={false}
        submitLabel="Publish event"
      />,
    );

    await user.click(screen.getByRole('button', { name: /publish event/i }));

    await waitFor(() => {
      expect(screen.getByLabelText(/event code/i)).toHaveAttribute('aria-invalid', 'true');
      expect(screen.getByLabelText(/event title/i)).toHaveAttribute('aria-invalid', 'true');
    });
  });
});
