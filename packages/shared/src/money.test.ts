import { describe, expect, it } from 'vitest';
import { formatRupiah, parseMoney, roundRupiah } from './money';

describe('parseMoney', () => {
  it.each([
    ['1,500,000', 1500000],
    [' 70,000 ', 70000],
    ['12.5', 12.5],
    ['', 0],
    [null, 0],
    [undefined, 0],
    ['abc', 0],
    [250000, 250000],
  ])('%s -> %s', (input, expected) => {
    expect(parseMoney(input)).toBe(expected);
  });
});

describe('roundRupiah', () => {
  it.each([
    [133200.4, 133200],
    [133200.5, 133201],
    [-10.5, -11],
    [Number.NaN, 0],
  ])('%s -> %s', (input, expected) => {
    expect(roundRupiah(input)).toBe(expected);
  });
});

describe('formatRupiah', () => {
  it('memakai pemisah ribuan titik', () => {
    expect(formatRupiah(1500000)).toBe('Rp 1.500.000');
    expect(formatRupiah(0)).toBe('Rp 0');
  });
});
