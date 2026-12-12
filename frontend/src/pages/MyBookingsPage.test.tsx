import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authApi } from '../api/auth';
import { bookingsApi } from '../api/bookings';
import { ApiError, setStoredToken } from '../api/client';
import type { BookingItem } from '../types/api';
import { MyBookingsPage } from './MyBookingsPage';
import { renderWithProviders } from '../test/renderWithProviders';

const futureIso = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

const confirmedBooking: BookingItem = {
  id: 'bk-1',
  userId: 'u1',
  eventId: 'evt-1',
  quantity: 2,
  unitPriceCents: 4000,
  totalPriceCents: 8000,
  status: 'CONFIRMED',
  cancelledAt: null,
  createdAt: futureIso,
  updatedAt: futureIso,
  event: {
    id: 'evt-1',
    code: 'CONF-1',
    title: 'Active Conference Pass',
    venue: 'Hall A',
    category: 'CONFERENCE',
    startsAt: futureIso,
    status: 'PUBLISHED',
  },
};

const cancelledBooking: BookingItem = {
  id: 'bk-2',
  userId: 'u1',
  eventId: 'evt-2',
  quantity: 1,
  unitPriceCents: 2500,
  totalPriceCents: 2500,
  status: 'CANCELLED',
  cancelledAt: futureIso,
  createdAt: futureIso,
  updatedAt: futureIso,
  event: {
    id: 'evt-2',
    code: 'JAZZ-2',
    title: 'Cancelled Jazz Night',
    venue: 'Club B',
    category: 'CONCERT',
    startsAt: futureIso,
    status: 'PUBLISHED',
  },
};

describe('MyBookingsPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
    setStoredToken('valid-token');
    vi.spyOn(authApi, 'me').mockResolvedValue({
      user: { id: 'u1', name: 'Ada', email: 'ada@example.com', role: 'USER' },
    });
  });

  it('displays confirmed and cancelled bookings in separate sections and cancels a booking', async () => {
    const user = userEvent.setup();
    vi.spyOn(bookingsApi, 'listMine')
      .mockResolvedValueOnce({
        bookings: [confirmedBooking, cancelledBooking],
        meta: { page: 1, limit: 50, total: 2, totalPages: 1 },
      })
      .mockResolvedValueOnce({
        bookings: [
          { ...confirmedBooking, status: 'CANCELLED', cancelledAt: futureIso },
          cancelledBooking,
        ],
        meta: { page: 1, limit: 50, total: 2, totalPages: 1 },
      });

    const cancelSpy = vi.spyOn(bookingsApi, 'cancel').mockResolvedValue({
      booking: { ...confirmedBooking, status: 'CANCELLED', cancelledAt: futureIso },
    });

    renderWithProviders(<MyBookingsPage />);

    const activeSection = await screen.findByRole('region', { name: /active bookings/i });
    const cancelledSection = screen.getByRole('region', { name: /cancelled bookings/i });

    expect(within(activeSection).getByText('Active Conference Pass')).toBeInTheDocument();
    expect(within(cancelledSection).getByText('Cancelled Jazz Night')).toBeInTheDocument();

    await user.click(within(activeSection).getByRole('button', { name: /cancel booking/i }));

    await waitFor(() => {
      expect(cancelSpy).toHaveBeenCalledWith('bk-1');
    });

    await waitFor(() => {
      expect(within(cancelledSection).getByText('Active Conference Pass')).toBeInTheDocument();
    });
  });

  it('renders backend cancellation error if cancellation is rejected', async () => {
    const user = userEvent.setup();
    vi.spyOn(bookingsApi, 'listMine').mockResolvedValue({
      bookings: [confirmedBooking],
      meta: { page: 1, limit: 50, total: 1, totalPages: 1 },
    });
    vi.spyOn(bookingsApi, 'cancel').mockRejectedValue(
      new ApiError(409, 'EVENT_ALREADY_STARTED', 'Cannot cancel a booking after the event has started'),
    );

    renderWithProviders(<MyBookingsPage />);
    const activeSection = await screen.findByRole('region', { name: /active bookings/i });

    await user.click(within(activeSection).getByRole('button', { name: /cancel booking/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cannot cancel a booking after the event has started',
    );
  });
});
