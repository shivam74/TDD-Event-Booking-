import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { getErrorMessage } from '../api/client';
import { eventsApi, type EventSearchParams } from '../api/events';
import { EventCard } from '../components/EventCard';
import { EmptyState, ErrorBanner, LoadingGrid, Pagination } from '../components/ui/Feedback';
import type { EventCategory } from '../types/api';
import {
  EVENT_CATEGORIES,
  localDateToEndIso,
  localDateToStartIso,
} from '../utils/format';

interface FilterDraft {
  name: string;
  venue: string;
  category: EventCategory | '';
  startDate: string;
  endDate: string;
  minPrice: string;
  maxPrice: string;
  sortBy: NonNullable<EventSearchParams['sortBy']>;
  sortOrder: NonNullable<EventSearchParams['sortOrder']>;
}

const INITIAL_DRAFT: FilterDraft = {
  name: '',
  venue: '',
  category: '',
  startDate: '',
  endDate: '',
  minPrice: '',
  maxPrice: '',
  sortBy: 'startsAt',
  sortOrder: 'asc',
};

function draftToParams(draft: FilterDraft, page: number): EventSearchParams {
  return {
    page,
    limit: 9,
    sortBy: draft.sortBy,
    sortOrder: draft.sortOrder,
    upcomingOnly: true,
    ...(draft.name.trim() ? { name: draft.name.trim() } : {}),
    ...(draft.venue.trim() ? { venue: draft.venue.trim() } : {}),
    ...(draft.category ? { category: draft.category } : {}),
    ...(draft.startDate ? { startDate: localDateToStartIso(draft.startDate) } : {}),
    ...(draft.endDate ? { endDate: localDateToEndIso(draft.endDate) } : {}),
    ...(draft.minPrice !== '' ? { minPriceCents: Math.round(Number(draft.minPrice) * 100) } : {}),
    ...(draft.maxPrice !== '' ? { maxPriceCents: Math.round(Number(draft.maxPrice) * 100) } : {}),
  };
}

export function EventsPage() {
  const [draft, setDraft] = useState<FilterDraft>(INITIAL_DRAFT);
  const [appliedParams, setAppliedParams] = useState<EventSearchParams>(() =>
    draftToParams(INITIAL_DRAFT, 1),
  );
  const [filterError, setFilterError] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['events', appliedParams],
    queryFn: () => eventsApi.listOrSearch(appliedParams),
  });

  const handleApplyFilters = (e: FormEvent) => {
    e.preventDefault();
    setFilterError(null);

    if (
      draft.minPrice !== '' &&
      draft.maxPrice !== '' &&
      Number(draft.minPrice) > Number(draft.maxPrice)
    ) {
      setFilterError('Minimum price cannot exceed maximum price.');
      return;
    }

    if (draft.startDate && draft.endDate && draft.startDate > draft.endDate) {
      setFilterError('Start date cannot be after end date.');
      return;
    }

    setAppliedParams(draftToParams(draft, 1));
  };

  const handleResetFilters = () => {
    setFilterError(null);
    setDraft(INITIAL_DRAFT);
    setAppliedParams(draftToParams(INITIAL_DRAFT, 1));
  };

  const handlePageChange = (nextPage: number) => {
    setAppliedParams((prev) => ({ ...prev, page: nextPage }));
  };

  const inputClass =
    'mt-1 block w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-900 focus:outline-none';

  return (
    <div className="space-y-8">
      <section className="border-b border-stone-200 pb-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-stone-500">
          Curated Live Experiences
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-stone-950 sm:text-4xl">
          Discover upcoming events
        </h1>
        <p className="mt-2 max-w-2xl text-base text-stone-600">
          Conferences, live concerts, intimate workshops, and theater — reserve verified seats
          instantly.
        </p>
      </section>

      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
        <form onSubmit={handleApplyFilters} className="space-y-4">
          {filterError && <ErrorBanner message={filterError} />}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="filter-name" className="block text-xs font-medium text-stone-700">
                Search event
              </label>
              <input
                id="filter-name"
                type="text"
                placeholder="Summit, Jazz, Workshop..."
                value={draft.name}
                onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="filter-venue" className="block text-xs font-medium text-stone-700">
                Venue
              </label>
              <input
                id="filter-venue"
                type="text"
                placeholder="City or venue name"
                value={draft.venue}
                onChange={(e) => setDraft((prev) => ({ ...prev, venue: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="filter-category" className="block text-xs font-medium text-stone-700">
                Category
              </label>
              <select
                id="filter-category"
                value={draft.category}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    category: e.target.value as EventCategory | '',
                  }))
                }
                className={inputClass}
              >
                <option value="">All categories</option>
                {EVENT_CATEGORIES.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-sort" className="block text-xs font-medium text-stone-700">
                Sort by
              </label>
              <select
                id="filter-sort"
                value={`${draft.sortBy}:${draft.sortOrder}`}
                onChange={(e) => {
                  const [sortBy, sortOrder] = e.target.value.split(':') as [
                    FilterDraft['sortBy'],
                    FilterDraft['sortOrder'],
                  ];
                  setDraft((prev) => ({ ...prev, sortBy, sortOrder }));
                }}
                className={inputClass}
              >
                <option value="startsAt:asc">Soonest first</option>
                <option value="priceCents:asc">Price: Low to high</option>
                <option value="priceCents:desc">Price: High to low</option>
                <option value="availableSeats:desc">Most seats available</option>
                <option value="title:asc">Name: A to Z</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label htmlFor="filter-start-date" className="block text-xs font-medium text-stone-700">
                From date
              </label>
              <input
                id="filter-start-date"
                type="date"
                value={draft.startDate}
                onChange={(e) => setDraft((prev) => ({ ...prev, startDate: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="filter-end-date" className="block text-xs font-medium text-stone-700">
                To date
              </label>
              <input
                id="filter-end-date"
                type="date"
                value={draft.endDate}
                onChange={(e) => setDraft((prev) => ({ ...prev, endDate: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="filter-min-price" className="block text-xs font-medium text-stone-700">
                Min price (USD)
              </label>
              <input
                id="filter-min-price"
                type="number"
                min="0"
                step="1"
                placeholder="0"
                value={draft.minPrice}
                onChange={(e) => setDraft((prev) => ({ ...prev, minPrice: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="filter-max-price" className="block text-xs font-medium text-stone-700">
                Max price (USD)
              </label>
              <input
                id="filter-max-price"
                type="number"
                min="0"
                step="1"
                placeholder="500"
                value={draft.maxPrice}
                onChange={(e) => setDraft((prev) => ({ ...prev, maxPrice: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div className="flex items-end gap-2">
              <button
                type="submit"
                className="flex-1 rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-stone-800"
              >
                Apply filters
              </button>
              <button
                type="button"
                onClick={handleResetFilters}
                className="rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 transition hover:bg-stone-100"
              >
                Reset
              </button>
            </div>
          </div>
        </form>
      </section>

      <section aria-live="polite">
        {isLoading && <LoadingGrid />}

        {isError && (
          <ErrorBanner
            message={getErrorMessage(error, 'Failed to load events')}
            onRetry={() => void refetch()}
          />
        )}

        {!isLoading && !isError && data && data.events.length === 0 && (
          <EmptyState
            title="No upcoming events match your criteria"
            description="Try widening your date window, clearing price limits, or browsing all categories."
            action={
              <button
                type="button"
                onClick={handleResetFilters}
                className="rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-stone-800"
              >
                Reset filters
              </button>
            }
          />
        )}

        {!isLoading && !isError && data && data.events.length > 0 && (
          <>
            <div className="mb-4 flex items-center justify-between text-sm text-stone-600">
              <span className="tabular-nums">
                Showing <span className="font-semibold text-stone-900">{data.events.length}</span>{' '}
                of <span className="font-semibold text-stone-900">{data.meta.total}</span> events
              </span>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {data.events.map((event) => (
                <EventCard key={event.id} event={event} />
              ))}
            </div>

            <Pagination
              page={data.meta.page}
              totalPages={data.meta.totalPages}
              onPageChange={handlePageChange}
            />
          </>
        )}
      </section>
    </div>
  );
}
