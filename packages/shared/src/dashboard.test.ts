import { describe, expect, it } from 'vitest';
import { formatDateId, formatDateTimeId, formatPeriodId } from './dashboard';

describe('formatDateTimeId', () => {
  it('tanggal + jam', () => {
    expect(formatDateTimeId('2026-11-24 09:30:05')).toBe('24 November 2026, 09.30');
    expect(formatDateTimeId('2026-01-05')).toBe('5 Januari 2026');
    expect(formatDateTimeId(null)).toBe('-');
  });
});

describe('format tanggal Indonesia', () => {
  it('formatPeriodId', () => {
    expect(formatPeriodId(2026, 11)).toBe('November 2026');
    expect(formatPeriodId(2027, 1)).toBe('Januari 2027');
  });

  it('formatDateId', () => {
    expect(formatDateId('2026-11-24 09:30:00')).toBe('24 November 2026');
    expect(formatDateId('2026-01-05')).toBe('5 Januari 2026');
    expect(formatDateId(null)).toBe('-');
    expect(formatDateId('bukan tanggal')).toBe('bukan tanggal');
  });
});
