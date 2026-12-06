/**
 * Util uang bersama untuk web dan api.
 * Semua nilai rupiah disimpan sebagai angka rupiah penuh (PRD BR-17).
 */

/** Bulatkan ke rupiah penuh, round half up (menjauhi nol untuk nilai negatif). */
export function roundRupiah(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.sign(value) * Math.round(Math.abs(value));
}

/**
 * Ubah input berformat "1,500,000" (pemisah ribuan koma, seperti aplikasi lama) menjadi angka.
 * Padanan `Converts::convert_money_to_double` (PRD BR-02). Input kosong atau tidak valid menjadi 0.
 */
export function parseMoney(input: string | number | null | undefined): number {
  if (typeof input === 'number') return Number.isFinite(input) ? input : 0;
  if (input == null) return 0;
  const cleaned = String(input).replace(/,/g, '').trim();
  if (cleaned === '') return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

const idNumber = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });

/** Format tampilan: 1500000 -> "Rp 1.500.000". */
export function formatRupiah(value: number): string {
  return `Rp ${idNumber.format(roundRupiah(value))}`;
}
