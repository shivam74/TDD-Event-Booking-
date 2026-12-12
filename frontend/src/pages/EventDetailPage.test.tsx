import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Route, Routes } from 'react-router-dom';
import { authApi } from '../api/auth';
import { bookingsApi } from '../api/bookings';
import { ApiError, setStoredToken } from '../api/client';
import { eventsApi } from '../api/events';
import type { EventItem } from '../types/api';
import { EventDetailPage } from './EventDetailPage';
import { renderWithProviders } from '../test/renderWithProviders';

const futureIso = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
const pastIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

const baseEvent: EventItem = {
  id: 'evt-1',
  code: 'TS-2027',
  title: 'TypeScript Summit',
  description: 'Full-day architecture conference.',
  venue: 'Convention Hall',
  category: 'CONFERENCE',
  startsAt: futureIso,
  totalSeats: 100,
  availableSeats: 5,
  priceCents: 4900,
  status: 'PUBLISHED',
  createdAt: futureIso,
  updatedAt: futureIso,
};

describe('EventDetailPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  function renderDetail(eventId = 'evt-1') {
    return renderWithProviders(
      <Routes>
        <Route path="/events/:id" element={<EventDetailPage />} />
      </Routes>,
      { initialEntries: [`/events/${eventId}`] },
    );
  }

  it('calculates total, books tickets, and shows booking confirmation with quantity and total', async () => {
    const user = userEvent.setup();
    setStoredToken('valid-token');
    vi.spyOn(authApi, 'me').mockResolvedValue({
      user: { id: 'u1', name: 'Ada', email: 'ada@example.com', role: 'USER' },
    });
    vi.spyOn(eventsApi, 'getById').mockResolvedValue({ event: baseEvent });
    const bookSpy = vi.spyOn(bookingsApi, 'bookTickets').mockResolvedValue({
      booking: {
        id: 'bk-123',
        userId: 'u1',
        eventId: 'evt-1',
        quantity: 2,
        unitPriceCents: 4900,
        totalPriceCents: 9800,
        status: 'CONFIRMED',
        cancelledAt: null,
        createdAt: futureIso,
        updatedAt: futureIso,
        event: {
          id: 'evt-1',
          code: 'TS-2027',
          title: 'TypeScript Summit',
          venue: 'Convention Hall',
          category: 'CONFERENCE',
          startsAt: futureIso,
          status: 'PUBLISHED',
        },
      },
    });

    renderDetail();

    expect(await screen.findByText('TypeScript Summit')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(/ticket quantity/i), '2');
    expect(screen.getByTestId('booking-total')).toHaveTextContent('$98.00');

    await user.click(screen.getByRole('button', { name: /confirm booking/i }));

    await waitFor(() => {
      expect(bookSpy).toHaveBeenCalledWith('evt-1', 2);
    });

    expect(await screen.findByText(/booking confirmed/i)).toBeInTheDocument();
    expect(screen.getByText(/reserved 2 tickets/i)).toBeInTheDocument();
    expect(screen.getByTestId('confirmation-total')).toHaveTextContent('$98.00');
  });

  it('disables booking when sold out or already started', async () => {
    setStoredToken('valid-token');
    vi.spyOn(authApi, 'me').mockResolvedValue({
      user: { id: 'u1', name: 'Ada', email: 'ada@example.com', role: 'USER' },
    });

    vi.spyOn(eventsApi, 'getById').mockResolvedValueOnce({
      event: { ...baseEvent, availableSeats: 0 },
    });

    renderDetail();
    const soldOutBtn = await screen.findByRole('button', { name: /sold out/i });
    expect(soldOutBtn).toBeDisabled();

    vi.spyOn(eventsApi, 'getById').mockResolvedValueOnce({
      event: { ...baseEvent, startsAt: pastIso },
    });

    renderDetail('evt-past');
    const startedBtn = await screen.findByRole('button', { name: /event started/i });
    expect(startedBtn).toBeDisabled();
  });

  it('surfaces backend insufficient-seats error even when frontend thought seats were available', async () => {
    const user = userEvent.setup();
    setStoredToken('valid-token');
    vi.spyOn(authApi, 'me').mockResolvedValue({
      user: { id: 'u1', name: 'Ada', email: 'ada@example.com', role: 'USER' },
    });
    vi.spyOn(eventsApi, 'getById').mockResolvedValue({ event: baseEvent });
    vi.spyOn(bookingsApi, 'bookTickets').mockRejectedValue(
      new ApiError(409, 'INSUFFICIENT_SEATS', 'This event is sold out'),
    );

    renderDetail();
    await screen.findByText('TypeScript Summit');

    await user.click(screen.getByRole('button', { name: /confirm booking/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('This event is sold out');
  });
});
