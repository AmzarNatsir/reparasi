import { roundRupiah } from './money';

/**
 * Perhitungan harga. Ditulis SEKALI dan dipakai web (tampilan) maupun api (hitung ulang server), PRD BR-15.
 */

export interface HargaJualBreakdown {
  /** Harga beli satuan. */
  harga: number;
  /** harga × ppn% */
  ppnRp: number;
  /** harga + ppnRp */
  hargaPlusPpn: number;
  /** (harga + ppn) × margin% */
  marginRp: number;
  /** Harga jual akhir, dibulatkan ke rupiah penuh (BR-17). */
  hargaJual: number;
}

/**
 * Harga jual saat penerimaan barang (BR-03, dengan perbaikan B4):
 *   nilai_ppn  = harga + harga × ppn / 100
 *   harga_jual = nilai_ppn + nilai_ppn × margin / 100
 *
 * Aplikasi lama memakai `nilai_ppn * ((margin/100) * 100)` = dikali angka margin apa adanya (B4).
 * Pembulatan hanya di hasil akhir (round half up) supaya tidak menumpuk selisih.
 */
export function hargaJualPenerimaan(
  harga: number,
  ppnPersen: number,
  marginPersen: number,
): HargaJualBreakdown {
  const ppnRp = (harga * ppnPersen) / 100;
  const hargaPlusPpn = harga + ppnRp;
  const marginRp = (hargaPlusPpn * marginPersen) / 100;
  return {
    harga,
    ppnRp,
    hargaPlusPpn,
    marginRp,
    hargaJual: roundRupiah(hargaPlusPpn + marginRp),
  };
}
