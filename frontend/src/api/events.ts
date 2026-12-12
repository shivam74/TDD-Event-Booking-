import type { EventCategory, EventItem, PaginatedEventsResponse } from '../types/api';
import { apiRequest } from './client';

export interface EventSearchParams {
  page?: number;
  limit?: number;
  sortBy?: 'startsAt' | 'priceCents' | 'title' | 'availableSeats' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
  upcomingOnly?: boolean;
  name?: string;
  venue?: string;
  category?: EventCategory;
  startDate?: string;
  endDate?: string;
  minPriceCents?: number;
  maxPriceCents?: number;
}

export interface CreateEventPayload {
  code: string;
  title: string;
  description: string;
  venue: string;
  category: EventCategory;
  startsAt: string;
  totalSeats: number;
  priceCents: number;
}

export interface UpdateEventPayload {
  code?: string;
  title?: string;
  description?: string;
  venue?: string;
  category?: EventCategory;
  startsAt?: string;
  priceCents?: number;
}

function buildQueryString(params: EventSearchParams): string {
  const qs = new URLSearchParams();

  if (params.page !== undefined) qs.set('page', String(params.page));
  if (params.limit !== undefined) qs.set('limit', String(params.limit));
  if (params.sortBy) qs.set('sortBy', params.sortBy);
  if (params.sortOrder) qs.set('sortOrder', params.sortOrder);
  if (params.upcomingOnly !== undefined) qs.set('upcomingOnly', String(params.upcomingOnly));
  if (params.name) qs.set('name', params.name);
  if (params.venue) qs.set('venue', params.venue);
  if (params.category) qs.set('category', params.category);
  if (params.startDate) qs.set('startDate', params.startDate);
  if (params.endDate) qs.set('endDate', params.endDate);
  if (params.minPriceCents !== undefined) qs.set('minPriceCents', String(params.minPriceCents));
  if (params.maxPriceCents !== undefined) qs.set('maxPriceCents', String(params.maxPriceCents));

  const str = qs.toString();
  return str ? `?${str}` : '';
}

function hasSearchFilters(params: EventSearchParams): boolean {
  return Boolean(
    params.name ||
      params.venue ||
      params.category ||
      params.startDate ||
      params.endDate ||
      params.minPriceCents !== undefined ||
      params.maxPriceCents !== undefined,
  );
}

export const eventsApi = {
  listOrSearch(params: EventSearchParams = {}): Promise<PaginatedEventsResponse> {
    const endpoint = hasSearchFilters(params) ? '/api/events/search' : '/api/events';
    return apiRequest<PaginatedEventsResponse>(`${endpoint}${buildQueryString(params)}`);
  },

  getById(id: string): Promise<{ event: EventItem }> {
    return apiRequest<{ event: EventItem }>(`/api/events/${id}`);
  },

  create(payload: CreateEventPayload): Promise<{ event: EventItem }> {
    return apiRequest<{ event: EventItem }>('/api/events', {
      method: 'POST',
      body: payload,
    });
  },

  update(id: string, payload: UpdateEventPayload): Promise<{ event: EventItem }> {
    return apiRequest<{ event: EventItem }>(`/api/events/${id}`, {
      method: 'PUT',
      body: payload,
    });
  },

  addSeats(id: string, seatsToAdd: number): Promise<{ event: EventItem }> {
    return apiRequest<{ event: EventItem }>(`/api/events/${id}/add-seats`, {
      method: 'POST',
      body: { seatsToAdd },
    });
  },

  cancel(id: string): Promise<{ event: EventItem }> {
    return apiRequest<{ event: EventItem }>(`/api/events/${id}/cancel`, {
      method: 'POST',
    });
  },

  remove(id: string): Promise<{ deleted: true; id: string }> {
    return apiRequest<{ deleted: true; id: string }>(`/api/events/${id}`, {
      method: 'DELETE',
    });
  },
};
