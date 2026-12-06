import { describe, expect, it } from 'vitest';
import { serviceTotals } from './service';
import { receiveSubTotal, receiveTotals } from './receive';

describe('serviceTotals (FR-SRV-04, BR-16, BR-17)', () => {
  const jasa = [{ biaya: 25000 }, { biaya: 150000 }];
  const parts = [
    { jumlah: 1, harga: 85000 },
    { jumlah: 3, harga: 33333 },
  ];

  it('PPN dihitung dari A+B − diskon (D6), bukan A+B', () => {
    const t = serviceTotals(jasa, parts, 20000, true, 11);
    expect(t).toEqual({
      totalPekerjaan: 175000,
      totalParts: 184999,
      totalAB: 359999,
      diskon: 20000,
      dasarPpn: 339999,
      ppnPersen: 11,
      ppnRupiah: 37400, // 37.399,89 -> round half up
      totalNet: 377399,
    });
  });

  it('PPN tidak aktif -> 0 berapa pun pengaturan', () => {
    expect(serviceTotals(jasa, [], 0, false, 11)).toMatchObject({
      ppnPersen: 0,
      ppnRupiah: 0,
      totalNet: 175000,
    });
  });

  it('mengubah diskon ikut mengubah PPN (perbaikan B11)', () => {
    const a = serviceTotals(jasa, parts, 0, true, 11).ppnRupiah;
    const b = serviceTotals(jasa, parts, 100000, true, 11).ppnRupiah;
    expect(a - b).toBe(11000);
  });

  it('sub total part dibulatkan per baris sebelum dijumlah (BR-17)', () => {
    expect(serviceTotals([], [{ jumlah: 3, harga: 0.5 }], 0, false, 0).totalParts).toBe(2);
  });
});

describe('receiveTotals (FR-RCV-03/04)', () => {
  it('total net = Σ(qty × harga − diskon) + biaya lain + PPN', () => {
    expect(receiveSubTotal(5, 72000, 10000)).toBe(350000);
    expect(
      receiveTotals(
        [
          { terima: 5, hargaSatuan: 72000, diskon: 10000 },
          { terima: 2, hargaSatuan: 33333, diskon: 0 },
        ],
        15000,
        40000,
      ),
    ).toEqual({ total: 416666, biayaLain: 15000, ppn: 40000, totalNet: 471666 });
  });
});
