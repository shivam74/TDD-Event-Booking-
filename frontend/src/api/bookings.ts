import type { BookingItem, PaginatedBookingsResponse } from '../types/api';
import { apiRequest } from './client';

export const bookingsApi = {
  bookTickets(eventId: string, quantity: number): Promise<{ booking: BookingItem }> {
    return apiRequest<{ booking: BookingItem }>(`/api/events/${eventId}/book`, {
      method: 'POST',
      body: { quantity },
    });
  },

  listMine(page = 1, limit = 50): Promise<PaginatedBookingsResponse> {
    return apiRequest<PaginatedBookingsResponse>(`/api/bookings/me?page=${page}&limit=${limit}`);
  },

  cancel(bookingId: string): Promise<{ booking: BookingItem }> {
    return apiRequest<{ booking: BookingItem }>(`/api/bookings/${bookingId}/cancel`, {
      method: 'POST',
    });
  },
};
