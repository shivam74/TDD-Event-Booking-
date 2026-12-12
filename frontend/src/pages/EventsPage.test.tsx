import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { eventsApi } from '../api/events';
import type { EventItem } from '../types/api';
import { EventsPage } from './EventsPage';
import { renderWithProviders } from '../test/renderWithProviders';

const futureIso = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

const sampleEvents: EventItem[] = [
  {
    id: 'evt-1',
    code: 'TS-2027',
    title: 'TypeScript Architecture Summit',
    description: 'Deep dives on type systems.',
    venue: 'Grand Hall',
    category: 'CONFERENCE',
    startsAt: futureIso,
    totalSeats: 100,
    availableSeats: 42,
    priceCents: 4900,
    status: 'PUBLISHED',
    createdAt: futureIso,
    updatedAt: futureIso,
  },
  {
    id: 'evt-2',
    code: 'JAZZ-01',
    title: 'Midnight Jazz Collective',
    description: 'Live acoustic session.',
    venue: 'Blue Note Club',
    category: 'CONCERT',
    startsAt: futureIso,
    totalSeats: 50,
    availableSeats: 0,
    priceCents: 3500,
    status: 'PUBLISHED',
    createdAt: futureIso,
    updatedAt: futureIso,
  },
];

describe('EventsPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders upcoming events with price and seat availability', async () => {
    vi.spyOn(eventsApi, 'listOrSearch').mockResolvedValue({
      events: sampleEvents,
      meta: { page: 1, limit: 9, total: 2, totalPages: 1 },
    });

    renderWithProviders(<EventsPage />);

    expect(await screen.findByText('TypeScript Architecture Summit')).toBeInTheDocument();
    expect(screen.getByText('Midnight Jazz Collective')).toBeInTheDocument();
    expect(screen.getByText('$49.00')).toBeInTheDocument();
    expect(screen.getByText('42 seats left')).toBeInTheDocument();
    expect(screen.getByText('Sold out')).toBeInTheDocument();
  });

  it('applies search, category, and price filters and supports empty-state reset', async () => {
    const user = userEvent.setup();
    const listSpy = vi
      .spyOn(eventsApi, 'listOrSearch')
      .mockResolvedValueOnce({
        events: sampleEvents,
        meta: { page: 1, limit: 9, total: 2, totalPages: 1 },
      })
      .mockResolvedValueOnce({
        events: [],
        meta: { page: 1, limit: 9, total: 0, totalPages: 0 },
      })
      .mockResolvedValueOnce({
        events: sampleEvents,
        meta: { page: 1, limit: 9, total: 2, totalPages: 1 },
      });

    renderWithProviders(<EventsPage />);
    await screen.findByText('TypeScript Architecture Summit');

    await user.type(screen.getByLabelText(/search event/i), 'Nonexistent');
    await user.selectOptions(screen.getByLabelText(/category/i), 'CONFERENCE');
    await user.type(screen.getByLabelText(/min price/i), '20');
    await user.type(screen.getByLabelText(/max price/i), '100');
    await user.click(screen.getByRole('button', { name: /apply filters/i }));

    await waitFor(() => {
      expect(listSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          name: 'Nonexistent',
          category: 'CONFERENCE',
          minPriceCents: 2000,
          maxPriceCents: 10000,
          page: 1,
        }),
      );
    });

    expect(await screen.findByText(/no upcoming events match/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /reset filters/i }));

    expect(await screen.findByText('Midnight Jazz Collective')).toBeInTheDocument();
  });

  it('requests next page when pagination Next is clicked', async () => {
    const user = userEvent.setup();
    const listSpy = vi
      .spyOn(eventsApi, 'listOrSearch')
      .mockResolvedValueOnce({
        events: [sampleEvents[0]!],
        meta: { page: 1, limit: 9, total: 12, totalPages: 2 },
      })
      .mockResolvedValueOnce({
        events: [sampleEvents[1]!],
        meta: { page: 2, limit: 9, total: 12, totalPages: 2 },
      });

    renderWithProviders(<EventsPage />);
    await screen.findByText('TypeScript Architecture Summit');

    await user.click(screen.getByRole('button', { name: /next/i }));

    await waitFor(() => {
      expect(listSpy).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
    });
    expect(await screen.findByText('Midnight Jazz Collective')).toBeInTheDocument();
  });
});
