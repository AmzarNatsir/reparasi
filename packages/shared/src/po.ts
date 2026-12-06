import { z } from 'zod';
import { roundRupiah } from './money';
import { zQty, zRefId, zRupiah, zText } from './common';

// ============================================================================================
// Pemesanan / Purchase Order (FR-PO-*)
// ============================================================================================

/** Status PO di kolom `tb_purchase_order.status` (teks sama dengan aplikasi lama). */
export const PO_STATUS = { open: 'Purchase Order', received: 'Receive' } as const;
export type PoStatus = (typeof PO_STATUS)[keyof typeof PO_STATUS];

const isoDate = (label: string) =>
  z
    .string({ error: `${label} wajib diisi` })
    .trim()
    .min(1, `${label} wajib diisi`)
    .regex(/^\d{4}-\d{2}-\d{2}$/, `${label} tidak valid`)
    .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), `${label} tidak valid`);

/** Header PO (FR-PO-01): semua field wajib, seperti aplikasi lama. */
export const poHeaderInputSchema = z
  .object({
    poDate: isoDate('Tanggal PO'),
    poDeliveryDate: isoDate('Tanggal kirim'),
    supplierId: zRefId('Supplier'),
    poRemark: zText('Keterangan', 200),
  })
  .refine((v) => v.poDeliveryDate >= v.poDate, {
    path: ['poDeliveryDate'],
    message: 'Tanggal kirim tidak boleh sebelum tanggal PO',
  });
export type PoHeaderInput = z.infer<typeof poHeaderInputSchema>;

/** Item PO (FR-PO-03). Sub total TIDAK dikirim klien; dihitung server = qty × harga (BR-17). */
export const poItemInputSchema = z.object({
  partId: zRefId('Part'),
  qty: zQty('Qty').pipe(z.number().min(1, 'Qty minimal 1')),
  hargaSatuan: zRupiah('Harga satuan'),
});
export type PoItemInput = z.infer<typeof poItemInputSchema>;

export function poSubTotal(qty: number, hargaSatuan: number): number {
  return roundRupiah(qty * hargaSatuan);
}

/** Filter daftar PO (PRD §7.1). */
export const poListQuerySchema = z.object({
  status: z.enum([PO_STATUS.open, PO_STATUS.received]).optional().catch(undefined),
  tglAwal: z.iso.date().optional().catch(undefined),
  tglAkhir: z.iso.date().optional().catch(undefined),
});
export type PoListQuery = z.infer<typeof poListQuerySchema>;

export interface PoListItem {
  id: number;
  /** ID terenkripsi (kompatibel link lama /pemesanan/tambahItem/{ref}). */
  ref: string;
  poNumber: string;
  poDate: string;
  poDeliveryDate: string | null;
  supplierId: number;
  supplierName: string | null;
  poRemark: string | null;
  poTotal: number;
  status: string;
  itemCount: number;
}

export interface PoItem {
  id: number;
  partId: number;
  oidPart: string | null;
  partName: string | null;
  satuan: string | null;
  qty: number;
  hargaSatuan: number;
  subTotal: number;
}

export interface PoSupplier {
  id: number;
  oidSupplier: string | null;
  name: string | null;
  address: string | null;
  email: string | null;
  phone: string | null;
}

export interface PoDetail extends Omit<PoListItem, 'supplierName'> {
  supplier: PoSupplier;
  items: PoItem[];
  /** true bila status masih `Purchase Order` (header & item boleh diubah/dihapus). */
  editable: boolean;
  /** Nomor penerimaan (RV-xxx) bila PO sudah diterima. */
  receive: { id: number; nomor: string; tanggal: string } | null;
  createdAt: string | null;
  updatedAt: string | null;
  createdBy: string | null;
}
