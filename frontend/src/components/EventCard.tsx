import { Link } from 'react-router-dom';
import type { EventItem } from '../types/api';
import {
  formatEventDate,
  formatPriceCents,
  getCategoryLabel,
  isEventStarted,
} from '../utils/format';
import { EventImage } from './EventImage';
import { StatusBadge } from './ui/Feedback';

export function EventCard({ event }: { event: EventItem }) {
  const started = isEventStarted(event.startsAt);
  const soldOut = event.availableSeats === 0;
  const cancelled = event.status === 'CANCELLED';

  return (
    <Link
      to={`/events/${event.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white transition duration-200 hover:-translate-y-0.5 hover:border-stone-300 hover:shadow-md"
    >
      <div className="relative h-48 w-full overflow-hidden bg-stone-200">
        <EventImage
          category={event.category}
          code={event.code}
          title={event.title}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
        />
        <div className="absolute top-3 left-3">
          <span className="rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-stone-900 shadow-xs">
            {getCategoryLabel(event.category)}
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-stone-500">
            {formatEventDate(event.startsAt)}
          </p>
          <h3 className="mt-1.5 line-clamp-2 text-lg font-semibold leading-snug text-stone-950 group-hover:text-stone-700">
            {event.title}
          </h3>
          <p className="mt-1.5 text-sm text-stone-600">{event.venue}</p>
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-stone-100 pt-4">
          <span className="text-base font-semibold text-stone-950 tabular-nums">
            {formatPriceCents(event.priceCents)}
          </span>

          {cancelled ? (
            <StatusBadge tone="danger">Cancelled</StatusBadge>
          ) : started ? (
            <StatusBadge tone="neutral">Started</StatusBadge>
          ) : soldOut ? (
            <StatusBadge tone="danger">Sold out</StatusBadge>
          ) : event.availableSeats <= 10 ? (
            <StatusBadge tone="warning">{event.availableSeats} left</StatusBadge>
          ) : (
            <StatusBadge tone="success">{event.availableSeats} seats left</StatusBadge>
          )}
        </div>
      </div>
    </Link>
  );
}
