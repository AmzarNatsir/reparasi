import { describe, expect, it } from 'vitest';
import { hargaJualPenerimaan } from './pricing';
import { ppnMarginInputSchema } from './settings';

describe('hargaJualPenerimaan (BR-03 + perbaikan B4)', () => {
  it.each([
    // harga, ppn%, margin%, harga jual
    [100000, 11, 20, 133200], // contoh data lama PR-004: dulu diisi margin 0.2 -> sekarang 20
    [100000, 0, 0, 100000],
    [70000, 11, 0, 77700],
    [150000, 11, 10, 183150],
    [12345, 11, 15, 15758], // 12345 × 1,11 × 1,15 = 15758,3925 -> 15758
    [1000, 12.5, 7.5, 1209], // 1209.375 -> 1209
  ])('%d, ppn %d%%, margin %d%% -> %d', (harga, ppn, margin, expected) => {
    expect(hargaJualPenerimaan(harga, ppn, margin).hargaJual).toBe(expected);
  });

  it('rincian', () => {
    expect(hargaJualPenerimaan(100000, 11, 20)).toEqual({
      harga: 100000,
      ppnRp: 11000,
      hargaPlusPpn: 111000,
      marginRp: 22200,
      hargaJual: 133200,
    });
  });

  it('bukan rumus lama (B4): margin 20 tidak berarti dikali 20', () => {
    expect(hargaJualPenerimaan(100000, 11, 20).hargaJual).not.toBe(111000 * 21);
  });
});

describe('ppnMarginInputSchema', () => {
  it('menerima angka & string angka, maksimal 2 desimal, koma desimal', () => {
    expect(ppnMarginInputSchema.parse({ ppn: '11', margin: 20.25 })).toEqual({ ppn: 11, margin: 20.25 });
    expect(ppnMarginInputSchema.parse({ ppn: '11,5', margin: '0' })).toEqual({ ppn: 11.5, margin: 0 });
    expect(ppnMarginInputSchema.parse({ ppn: 0.07, margin: 33.33 })).toEqual({ ppn: 0.07, margin: 33.33 });
  });

  it.each([
    [{ ppn: -1, margin: 0 }, 'ppn', 'tidak boleh negatif'],
    [{ ppn: 101, margin: 0 }, 'ppn', 'maksimal 100%'],
    [{ ppn: 11, margin: 1001 }, 'margin', 'maksimal 1000%'],
    [{ ppn: 11.123, margin: 0 }, 'ppn', '2 angka di belakang koma'],
    [{ ppn: 'abc', margin: 0 }, 'ppn', 'harus berupa angka'],
    [{ ppn: '', margin: 0 }, 'ppn', 'wajib diisi'],
    [{ ppn: 11 }, 'margin', 'wajib diisi'],
  ])('%j ditolak', (input, field, message) => {
    const res = ppnMarginInputSchema.safeParse(input);
    expect(res.success).toBe(false);
    const issue = res.error?.issues.find((i) => i.path[0] === field);
    expect(issue?.message).toContain(message);
  });
});
