import { describe, expect, it } from 'vitest';
import { buildApiUrl, resolveApiBaseUrl } from './client';

describe('buildApiUrl & resolveApiBaseUrl', () => {
  it('keeps relative paths when baseUrl is empty or undefined', () => {
    expect(buildApiUrl('/api/events', undefined)).toBe('/api/events');
    expect(buildApiUrl('/api/events', '')).toBe('/api/events');
    expect(buildApiUrl('/api/events', '   ')).toBe('/api/events');
  });

  it('prefixes configured baseUrl, strips trailing slashes, and avoids duplicated /api prefix', () => {
    expect(buildApiUrl('/api/events', 'https://api.stagepass.dev')).toBe(
      'https://api.stagepass.dev/api/events',
    );
    expect(buildApiUrl('/api/events', 'https://api.stagepass.dev/')).toBe(
      'https://api.stagepass.dev/api/events',
    );
    expect(buildApiUrl('/api/events', 'https://api.stagepass.dev/api')).toBe(
      'https://api.stagepass.dev/api/events',
    );
    expect(buildApiUrl('/api/auth/register', 'https://api.stagepass.dev/api/')).toBe(
      'https://api.stagepass.dev/api/auth/register',
    );
    expect(buildApiUrl('api/health', 'http://localhost:4000///')).toBe(
      'http://localhost:4000/api/health',
    );
  });

  it('prefers VITE_API_URL and falls back to VITE_API_BASE_URL when needed', () => {
    expect(
      resolveApiBaseUrl({
        VITE_API_URL: 'https://tdd-event-booking.onrender.com',
        VITE_API_BASE_URL: 'https://legacy.example.com',
      }),
    ).toBe('https://tdd-event-booking.onrender.com');

    expect(
      resolveApiBaseUrl({
        VITE_API_URL: '',
        VITE_API_BASE_URL: 'https://legacy.example.com',
      }),
    ).toBe('https://legacy.example.com');

    expect(resolveApiBaseUrl({})).toBeUndefined();
  });
});
