import { z } from 'zod';
import { roundRupiah } from './money';
import { zQty, zRefId, zRupiah, zText } from './common';
import { hargaJualPenerimaan } from './pricing';

// ============================================================================================
// Penerimaan Barang (FR-RCV-*)
// ============================================================================================

export const CARA_BAYAR = ['Cash', 'Credit'] as const;
export type CaraBayar = (typeof CARA_BAYAR)[number];

const isoDate = (label: string) =>
  z
    .string({ error: `${label} wajib diisi` })
    .trim()
    .min(1, `${label} wajib diisi`)
    .regex(/^\d{4}-\d{2}-\d{2}$/, `${label} tidak valid`)
    .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), `${label} tidak valid`);

/** Nilai rupiah opsional: kosong = 0. */
const rupiahOrZero = (label: string) => z.preprocess((v) => (v === '' || v == null ? 0 : v), zRupiah(label));

/**
 * Satu baris penerimaan = satu baris detail PO. Qty dipesan diambil dari PO di server, bukan dari klien.
 * `terima` 0 = barang tidak datang (baris tidak disimpan, stok tidak berubah).
 * `hargaJual` kosong = dihitung otomatis dari harga satuan + PPN% + margin% pengaturan (BR-03).
 */
export const receiveItemInputSchema = z.object({
  poDetailId: zRefId('Item PO'),
  terima: zQty('Qty diterima'),
  hargaSatuan: zRupiah('Harga beli'),
  diskon: rupiahOrZero('Diskon'),
  hargaJual: z.preprocess((v) => (v === '' || v == null ? null : v), zRupiah('Harga jual').nullable()),
});
export type ReceiveItemInput = z.infer<typeof receiveItemInputSchema>;

export const receiveInputSchema = z
  .object({
    tanggalReceive: isoDate('Tanggal penerimaan'),
    ketReceive: zText('Keterangan', 200),
    poId: zRefId('Purchase order'),
    caraBayar: z.enum(CARA_BAYAR, { error: 'Pilih cara bayar' }),
    biayaLain: rupiahOrZero('Biaya lain-lain'),
    ppn: rupiahOrZero('PPN'),
    uangMuka: rupiahOrZero('Uang muka'),
    items: z.array(receiveItemInputSchema).min(1, 'Belum ada item'),
  })
  .superRefine((v, ctx) => {
    if (v.caraBayar === 'Cash' && v.uangMuka > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['uangMuka'],
        message: 'Uang muka hanya untuk pembayaran Credit',
      });
    }
    if (!v.items.some((i) => i.terima > 0)) {
      ctx.addIssue({
        code: 'custom',
        path: ['items'],
        message: 'Minimal satu item harus diterima (qty > 0)',
      });
    }
    v.items.forEach((i, idx) => {
      if (i.diskon > i.terima * i.hargaSatuan) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', idx, 'diskon'],
          message: 'Diskon melebihi qty × harga',
        });
      }
    });
  });
export type ReceiveInput = z.infer<typeof receiveInputSchema>;

/** Sub total baris = qty diterima × harga − diskon (FR-RCV-03, BR-17). */
export function receiveSubTotal(terima: number, hargaSatuan: number, diskon: number): number {
  return roundRupiah(terima * hargaSatuan) - roundRupiah(diskon);
}

/** Harga jual efektif: manual bila diisi, selain itu otomatis (BR-03 + perbaikan B4). */
export function receiveHargaJual(
  hargaSatuan: number,
  hargaJualManual: number | null,
  setting: { ppn: number; margin: number },
): number {
  return hargaJualManual ?? hargaJualPenerimaan(hargaSatuan, setting.ppn, setting.margin).hargaJual;
}

export interface ReceiveTotals {
  total: number;
  biayaLain: number;
  ppn: number;
  totalNet: number;
}

/** Ringkasan: total = Σ sub total; total net = total + biaya lain + PPN (FR-RCV-04). Dipakai web dan api. */
export function receiveTotals(
  items: Array<{ terima: number; hargaSatuan: number; diskon: number }>,
  biayaLain: number,
  ppn: number,
): ReceiveTotals {
  const total = items.reduce((s, i) => s + receiveSubTotal(i.terima, i.hargaSatuan, i.diskon), 0);
  return { total, biayaLain, ppn, totalNet: total + biayaLain + ppn };
}

/** PO yang siap diterima (FR-RCV-02): item + pengaturan PPN/margin saat ini. */
export interface ReceivablePo {
  id: number;
  poNumber: string;
  poDate: string;
  poRemark: string | null;
  supplierName: string | null;
  poTotal: number;
  items: Array<{
    poDetailId: number;
    partId: number;
    oidPart: string | null;
    partName: string | null;
    satuan: string | null;
    order: number;
    hargaSatuan: number;
    /** Harga beli & jual part saat ini (pembanding). */
    hargaBeliSaatIni: number;
    hargaJualSaatIni: number;
    stokAkhir: number;
  }>;
  setting: { ppn: number; margin: number; configured: boolean };
}

export const receiveListQuerySchema = z.object({
  caraBayar: z.enum(CARA_BAYAR).optional().catch(undefined),
  tglAwal: z.iso.date().optional().catch(undefined),
  tglAkhir: z.iso.date().optional().catch(undefined),
});
export type ReceiveListQuery = z.infer<typeof receiveListQuerySchema>;

export interface ReceiveListItem {
  id: number;
  nomorReceive: string;
  tanggalReceive: string;
  poId: number;
  poNumber: string | null;
  supplierName: string | null;
  ketReceive: string | null;
  caraBayar: string;
  totalNet: number;
  uangMuka: number;
  itemCount: number;
}

export interface ReceiveItem {
  id: number;
  partId: number;
  oidPart: string | null;
  partName: string | null;
  satuan: string | null;
  terima: number;
  order: number;
  hargaSatuan: number;
  diskon: number;
  subTotal: number;
}

export interface ReceiveDetail extends ReceiveListItem {
  poDate: string | null;
  poRemark: string | null;
  total: number;
  biayaLain: number;
  ppn: number;
  items: ReceiveItem[];
  createdAt: string | null;
  createdBy: string | null;
}
