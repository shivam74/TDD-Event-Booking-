import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Route, Routes } from 'react-router-dom';
import { authApi } from '../api/auth';
import { ApiError, setStoredToken } from '../api/client';
import { eventsApi } from '../api/events';
import { Navbar } from '../components/Navbar';
import { ProtectedRoute } from '../components/ProtectedRoute';
import type { EventItem } from '../types/api';
import { AdminDashboardPage } from './AdminDashboardPage';
import { renderWithProviders } from '../test/renderWithProviders';

const futureIso = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

const adminEvent: EventItem = {
  id: 'evt-admin-1',
  code: 'ADM-01',
  title: 'Admin Managed Summit',
  description: 'Desc',
  venue: 'Main Hall',
  category: 'CONFERENCE',
  startsAt: futureIso,
  totalSeats: 100,
  availableSeats: 40,
  priceCents: 5000,
  status: 'PUBLISHED',
  createdAt: futureIso,
  updatedAt: futureIso,
};

describe('Admin access control and AdminDashboardPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('hides admin navigation and redirects non-admin USER away from /admin', async () => {
    setStoredToken('user-token');
    vi.spyOn(authApi, 'me').mockResolvedValue({
      user: { id: 'u1', name: 'Normal User', email: 'user@example.com', role: 'USER' },
    });

    renderWithProviders(
      <>
        <Navbar />
        <Routes>
          <Route path="/" element={<div>Public Home</div>} />
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />
        </Routes>
      </>,
      { initialEntries: ['/admin'] },
    );

    expect(await screen.findByText('Public Home')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^admin$/i })).not.toBeInTheDocument();
  });

  it('allows ADMIN to add seats and surfaces delete conflict error', async () => {
    const user = userEvent.setup();
    setStoredToken('admin-token');
    vi.spyOn(authApi, 'me').mockResolvedValue({
      user: { id: 'a1', name: 'Admin', email: 'admin@example.com', role: 'ADMIN' },
    });
    vi.spyOn(eventsApi, 'listOrSearch').mockResolvedValue({
      events: [adminEvent],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
    const addSeatsSpy = vi.spyOn(eventsApi, 'addSeats').mockResolvedValue({
      event: { ...adminEvent, totalSeats: 120, availableSeats: 60 },
    });
    vi.spyOn(eventsApi, 'remove').mockRejectedValue(
      new ApiError(409, 'EVENT_HAS_CONFIRMED_BOOKINGS', 'Cannot delete an event with confirmed bookings'),
    );

    renderWithProviders(<AdminDashboardPage />);

    expect(await screen.findByText('Admin Managed Summit')).toBeInTheDocument();

    const seatsInput = screen.getByLabelText(/add seats for adm-01/i);
    await user.clear(seatsInput);
    await user.type(seatsInput, '20');
    await user.click(screen.getByRole('button', { name: /add seats/i }));

    await waitFor(() => {
      expect(addSeatsSpy).toHaveBeenCalledWith('evt-admin-1', 20);
    });

    await user.click(screen.getByRole('button', { name: /delete/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cannot delete an event with confirmed bookings',
    );
  });

  it('allows ADMIN to soft-cancel a published event', async () => {
    const user = userEvent.setup();
    setStoredToken('admin-token');
    vi.spyOn(authApi, 'me').mockResolvedValue({
      user: { id: 'a1', name: 'Admin', email: 'admin@example.com', role: 'ADMIN' },
    });
    vi.spyOn(eventsApi, 'listOrSearch').mockResolvedValue({
      events: [adminEvent],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
    const cancelSpy = vi.spyOn(eventsApi, 'cancel').mockResolvedValue({
      event: { ...adminEvent, status: 'CANCELLED' },
    });

    renderWithProviders(<AdminDashboardPage />);
    expect(await screen.findByText('Admin Managed Summit')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /cancel event/i }));

    await waitFor(() => {
      expect(cancelSpy).toHaveBeenCalledWith('evt-admin-1');
    });
  });
});
