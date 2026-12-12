import { describe, expect, it } from 'vitest';
import { parseCorsOrigins } from '../../src/app.js';

describe('parseCorsOrigins', () => {
  it('supports a single origin string', () => {
    expect(parseCorsOrigins('http://localhost:5173')).toEqual(['http://localhost:5173']);
  });

  it('splits and trims comma-separated origins for production + local dev', () => {
    expect(
      parseCorsOrigins(' https://tdd-event-booking.vercel.app , http://localhost:5173 '),
    ).toEqual(['https://tdd-event-booking.vercel.app', 'http://localhost:5173']);
  });
});
