import { z } from 'zod';

/**
 * Persen dengan maksimal 2 angka di belakang koma (mis. 11, 11.5, "11,5").
 * Input kosong = wajib diisi (BUKAN 0: z.coerce mengubah "" menjadi 0 secara diam-diam).
 */
const percent = (label: string, max: number) =>
  z.preprocess(
    (v) => {
      if (v === '' || v === null || v === undefined) return undefined;
      if (typeof v === 'string') return Number(v.trim().replace(',', '.'));
      return v;
    },
    z
      .number({
        error: (iss) => (iss.input === undefined ? `${label} wajib diisi` : `${label} harus berupa angka`),
      })
      .min(0, `${label} tidak boleh negatif`)
      .max(max, `${label} maksimal ${max}%`)
      .refine(
        (v) => Math.abs(Math.round(v * 100) - v * 100) < 1e-6,
        `${label} maksimal 2 angka di belakang koma`,
      ),
  );

/**
 * Pengaturan PPN & margin harga jual (FR-SET-01, tabel set_ppn_margin_harga_jual, satu baris).
 * Keduanya dalam PERSEN PENUH: 11 = 11%, 20 = 20% (PRD B4: aplikasi lama mengalikan dengan angka margin,
 * sehingga pengguna dulu mengisi 0.2 untuk 20%).
 */
export const ppnMarginInputSchema = z.object({
  ppn: percent('PPN', 100),
  margin: percent('Margin harga jual', 1000),
});
export type PpnMarginInput = z.infer<typeof ppnMarginInputSchema>;

export interface PpnMargin {
  ppn: number;
  margin: number;
  /** false jika tabel masih kosong (nilai 0 dipakai, BR-10). */
  configured: boolean;
  updatedAt: string | null;
}
