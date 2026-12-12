import { describe, expect, it } from 'vitest';
import { buildApiUrl } from './client';

describe('buildApiUrl', () => {
  it('keeps relative paths when baseUrl is empty or undefined', () => {
    expect(buildApiUrl('/api/events', undefined)).toBe('/api/events');
    expect(buildApiUrl('/api/events', '')).toBe('/api/events');
    expect(buildApiUrl('/api/events', '   ')).toBe('/api/events');
  });

  it('prefixes configured baseUrl and strips trailing slashes', () => {
    expect(buildApiUrl('/api/events', 'https://api.stagepass.dev')).toBe(
      'https://api.stagepass.dev/api/events',
    );
    expect(buildApiUrl('/api/events', 'https://api.stagepass.dev/')).toBe(
      'https://api.stagepass.dev/api/events',
    );
    expect(buildApiUrl('api/health', 'http://localhost:4000///')).toBe(
      'http://localhost:4000/api/health',
    );
  });
});
