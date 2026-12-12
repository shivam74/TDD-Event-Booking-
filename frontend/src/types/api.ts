export type UserRole = 'USER' | 'ADMIN';

export type EventCategory =
  | 'CONFERENCE'
  | 'CONCERT'
  | 'WORKSHOP'
  | 'SPORTS'
  | 'THEATER'
  | 'OTHER';

export type EventStatus = 'PUBLISHED' | 'CANCELLED';

export type BookingStatus = 'CONFIRMED' | 'CANCELLED';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt?: string;
}

export interface AuthResponse {
  user: User;
  token: string;
}

export interface EventItem {
  id: string;
  code: string;
  title: string;
  description: string;
  venue: string;
  category: EventCategory;
  startsAt: string;
  totalSeats: number;
  availableSeats: number;
  priceCents: number;
  status: EventStatus;
  createdAt: string;
  updatedAt: string;
}

export interface BookingEventSummary {
  id: string;
  code: string;
  title: string;
  venue: string;
  category: EventCategory;
  startsAt: string;
  status: EventStatus;
}

export interface BookingItem {
  id: string;
  userId: string;
  eventId: string;
  quantity: number;
  unitPriceCents: number;
  totalPriceCents: number;
  status: BookingStatus;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  event: BookingEventSummary;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedEventsResponse {
  events: EventItem[];
  meta: PaginationMeta;
}

export interface PaginatedBookingsResponse {
  bookings: BookingItem[];
  meta: PaginationMeta;
}

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
}
