import { describe, expect, it } from 'vitest';
import { normalizeValue } from '../src/server/db/normalize';

describe('date normalisation of broker results', () => {
  it('turns ISO midnight DATE values into YYYY-MM-DD', () => {
    expect(normalizeValue('birth_date', '1990-05-17T00:00:00.000000Z')).toBe('1990-05-17');
    expect(normalizeValue('end_date', null)).toBeNull();
    expect(normalizeValue('d', '2026-11-01T00:00:00.000Z')).toBe('2026-11-01');
  });
  it('turns ISO DATETIME values into YYYY-MM-DD HH:MM:SS', () => {
    expect(normalizeValue('created_at', '2026-11-27T13:18:10.000000Z')).toBe('2026-11-27 13:18:10');
  });
  it('leaves other strings untouched', () => {
    expect(normalizeValue('full_name', 'Dewi')).toBe('Dewi');
    expect(normalizeValue('created_at', '2026-11-27 13:18:10')).toBe('2026-11-27 13:18:10');
  });
});
