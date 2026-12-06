import { z } from 'zod';
import { roundRupiah } from './money';
import { zQty, zRefId, zRupiah } from './common';
import { CARA_BAYAR } from './receive';

// ============================================================================================
// Service / Penjualan (FR-SRV-*)
// ============================================================================================

const isoDate = (label: string) =>
  z
    .string({ error: `${label} wajib diisi` })
    .trim()
    .min(1, `${label} wajib diisi`)
    .regex(/^\d{4}-\d{2}-\d{2}$/, `${label} tidak valid`)
    .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), `${label} tidak valid`);

const rupiahOrZero = (label: string) => z.preprocess((v) => (v === '' || v == null ? 0 : v), zRupiah(label));

export const serviceJasaInputSchema = z.object({
  pekerjaanId: zRefId('Pekerjaan'),
  /** Biaya default dari master pekerjaan, boleh diubah (FR-SRV-02). */
  biaya: zRupiah('Biaya'),
});

export const servicePartInputSchema = z.object({
  partId: zRefId('Part'),
  jumlah: zQty('Qty').pipe(z.number().min(1, 'Qty minimal 1')),
  /** Harga jual default dari part, boleh diubah. */
  harga: zRupiah('Harga'),
});

/**
 * Simpan service (FR-SRV-05). Semua total TIDAK dikirim klien; dihitung ulang server (BR-12).
 * PPN: klien hanya mengirim aktif/tidak; persen diambil dari pengaturan saat simpan.
 */
export const serviceInputSchema = z
  .object({
    tglService: isoDate('Tanggal service'),
    unitId: zRefId('Unit'),
    deskripsi: z
      .string({ error: 'Deskripsi service wajib diisi' })
      .trim()
      .min(1, 'Deskripsi service wajib diisi')
      .max(2000, 'Deskripsi maksimal 2000 karakter'),
    caraBayar: z.enum(CARA_BAYAR, { error: 'Pilih cara bayar' }),
    jasa: z.array(serviceJasaInputSchema).max(100),
    parts: z.array(servicePartInputSchema).max(100),
    diskon: rupiahOrZero('Diskon'),
    pakaiPpn: z.boolean().default(false),
  })
  .superRefine((v, ctx) => {
    if (v.jasa.length === 0 && v.parts.length === 0) {
      ctx.addIssue({ code: 'custom', path: ['jasa'], message: 'Tambahkan minimal satu jasa atau part' });
    }
    const ab = serviceTotals(v.jasa, v.parts, 0, false, 0).totalAB;
    if (v.diskon > ab) {
      ctx.addIssue({
        code: 'custom',
        path: ['diskon'],
        message: 'Diskon tidak boleh melebihi total jasa + parts',
      });
    }
  });
export type ServiceInput = z.infer<typeof serviceInputSchema>;

export interface ServiceTotals {
  totalPekerjaan: number;
  totalParts: number;
  /** A + B */
  totalAB: number;
  diskon: number;
  /** Dasar PPN = A + B − diskon (BR-16, D6). */
  dasarPpn: number;
  ppnPersen: number;
  ppnRupiah: number;
  /** (A + B − diskon) + PPN */
  totalNet: number;
}

export function servicePartSubTotal(jumlah: number, harga: number): number {
  return roundRupiah(jumlah * harga);
}

/**
 * Ringkasan service (FR-SRV-04, BR-16, BR-17). Dipakai web (tampilan langsung) dan api (hitung ulang).
 * Semua angka dihitung ulang dari item setiap kali dipanggil, termasuk PPN (perbaikan B11).
 */
export function serviceTotals(
  jasa: Array<{ biaya: number }>,
  parts: Array<{ jumlah: number; harga: number }>,
  diskon: number,
  pakaiPpn: boolean,
  ppnPersen: number,
): ServiceTotals {
  const totalPekerjaan = jasa.reduce((s, j) => s + roundRupiah(j.biaya), 0);
  const totalParts = parts.reduce((s, p) => s + servicePartSubTotal(p.jumlah, p.harga), 0);
  const totalAB = totalPekerjaan + totalParts;
  const d = roundRupiah(diskon);
  const dasarPpn = Math.max(0, totalAB - d);
  const persen = pakaiPpn ? ppnPersen : 0;
  const ppnRupiah = roundRupiah((dasarPpn * persen) / 100);
  return {
    totalPekerjaan,
    totalParts,
    totalAB,
    diskon: d,
    dasarPpn,
    ppnPersen: persen,
    ppnRupiah,
    totalNet: dasarPpn + ppnRupiah,
  };
}

// --- Pilihan di form ---------------------------------------------------------------------------

export interface ServiceUnitOption {
  id: number;
  oidVehicle: string;
  platNumber: string;
  unitName: string | null;
  customerName: string | null;
}
export interface ServiceJasaOption {
  id: number;
  namaPekerjaan: string;
  kategori: string | null;
  biaya: number;
}
export interface ServicePartOption {
  id: number;
  oidPart: string;
  partName: string;
  satuan: string | null;
  stokAkhir: number;
  hargaJual: number;
}

// --- Daftar & detail ---------------------------------------------------------------------------

export const serviceListQuerySchema = z.object({
  caraBayar: z.enum(CARA_BAYAR).optional().catch(undefined),
  tglAwal: z.iso.date().optional().catch(undefined),
  tglAkhir: z.iso.date().optional().catch(undefined),
});
export type ServiceListQuery = z.infer<typeof serviceListQuerySchema>;

export interface ServiceListItem {
  id: number;
  noService: string;
  tglService: string;
  unitId: number;
  platNumber: string | null;
  unitName: string | null;
  customerName: string | null;
  caraBayar: string;
  totalPekerjaan: number;
  totalParts: number;
  diskon: number;
  ppnRupiah: number;
  totalNet: number;
}

export interface ServiceSummary {
  /** Periode ringkasan: rentang filter, atau bulan berjalan bila tanpa filter. */
  tglAwal: string;
  tglAkhir: string;
  jumlah: number;
  totalPekerjaan: number;
  totalParts: number;
  totalNet: number;
}

export interface ServiceDetail extends ServiceListItem {
  deskripsi: string;
  totalAB: number;
  ppnPersen: number;
  customer: { name: string | null; address: string | null; email: string | null; phone: string | null };
  jasa: Array<{
    id: number;
    pekerjaanId: number;
    namaPekerjaan: string | null;
    kategori: string | null;
    biaya: number;
  }>;
  parts: Array<{
    id: number;
    partId: number;
    oidPart: string | null;
    partName: string | null;
    satuan: string | null;
    jumlah: number;
    harga: number;
    subTotal: number;
  }>;
  createdAt: string | null;
  createdBy: string | null;
}
