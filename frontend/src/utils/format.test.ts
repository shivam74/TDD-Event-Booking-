import { describe, expect, it } from 'vitest';
import {
  formatPriceCents,
  localDateToEndIso,
  localDateToStartIso,
} from './format';

describe('format utilities', () => {
  it('formats priceCents cleanly including free events', () => {
    expect(formatPriceCents(0)).toBe('Free');
    expect(formatPriceCents(4999)).toBe('$49.99');
  });

  it('converts YYYY-MM-DD to local-timezone start and end of day ISO strings', () => {
    const startIso = localDateToStartIso('2027-03-15');
    const endIso = localDateToEndIso('2027-03-15');

    const start = new Date(startIso);
    const end = new Date(endIso);

    expect(start.getFullYear()).toBe(2027);
    expect(start.getMonth()).toBe(2);
    expect(start.getDate()).toBe(15);
    expect(start.getHours()).toBe(0);
    expect(start.getMinutes()).toBe(0);

    expect(end.getFullYear()).toBe(2027);
    expect(end.getMonth()).toBe(2);
    expect(end.getDate()).toBe(15);
    expect(end.getHours()).toBe(23);
    expect(end.getMinutes()).toBe(59);
    expect(end.getTime() - start.getTime()).toBe(86_399_999);
  });
});
