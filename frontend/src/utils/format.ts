import type { EventCategory } from '../types/api';

export const EVENT_CATEGORIES: ReadonlyArray<{ value: EventCategory; label: string }> = [
  { value: 'CONFERENCE', label: 'Conference' },
  { value: 'CONCERT', label: 'Concert' },
  { value: 'WORKSHOP', label: 'Workshop' },
  { value: 'SPORTS', label: 'Sports' },
  { value: 'THEATER', label: 'Theater' },
  { value: 'OTHER', label: 'Other' },
];

const CATEGORY_LABELS: Record<EventCategory, string> = {
  CONFERENCE: 'Conference',
  CONCERT: 'Concert',
  WORKSHOP: 'Workshop',
  SPORTS: 'Sports',
  THEATER: 'Theater',
  OTHER: 'Experience',
};

const CATEGORY_IMAGES: Record<EventCategory, string[]> = {
  CONFERENCE: [
    'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=1200&q=80',
  ],
  CONCERT: [
    'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=1200&q=80',
  ],
  WORKSHOP: [
    'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=1200&q=80',
  ],
  SPORTS: [
    'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=1200&q=80',
  ],
  THEATER: [
    'https://images.unsplash.com/photo-1507676184212-d03ab07a01bf?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1503095396549-807759245b35?auto=format&fit=crop&w=1200&q=80',
  ],
  OTHER: [
    'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=1200&q=80',
  ],
};

export function formatPriceCents(cents: number): string {
  if (cents === 0) {
    return 'Free';
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(cents / 100);
}

export function formatEventDate(isoDate: string): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(isoDate));
}

export function getCategoryLabel(category: EventCategory): string {
  return CATEGORY_LABELS[category];
}

export function getEventPhotoUrl(category: EventCategory, seed: string): string {
  const pool = CATEGORY_IMAGES[category];
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return pool[hash % pool.length] ?? pool[0]!;
}

export function isEventStarted(startsAtIso: string, nowMs = Date.now()): boolean {
  return new Date(startsAtIso).getTime() <= nowMs;
}

export function toDatetimeLocalValue(isoDate: string): string {
  const date = new Date(isoDate);
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

function parseYyyyMmDd(yyyyMmDd: string): [number, number, number] {
  const [y, m, d] = yyyyMmDd.split('-').map(Number);
  return [y ?? 1970, m ?? 1, d ?? 1];
}

export function localDateToStartIso(yyyyMmDd: string): string {
  const [y, m, d] = parseYyyyMmDd(yyyyMmDd);
  return new Date(y, m - 1, d, 0, 0, 0, 0).toISOString();
}

export function localDateToEndIso(yyyyMmDd: string): string {
  const [y, m, d] = parseYyyyMmDd(yyyyMmDd);
  return new Date(y, m - 1, d, 23, 59, 59, 999).toISOString();
}
