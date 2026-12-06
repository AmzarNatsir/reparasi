import { z } from 'zod';

// Schema input & tipe data master (FR-COM-*). Batas panjang = panjang kolom varchar di database;
// aplikasi lama hanya memeriksa "required" sehingga input panjang gagal di MySQL strict mode.

const text = (label: string, max: number) =>
  z
    .string({ error: `${label} wajib diisi` })
    .trim()
    .min(1, `${label} wajib diisi`)
    .max(max, `${label} maksimal ${max} karakter`);

const refId = (label: string) =>
  z.coerce
    .number({ error: `${label} wajib dipilih` })
    .int()
    .positive(`${label} wajib dipilih`);

/** Kolom bersama semua master yang punya audit. */
/** Pemakaian satu data master oleh data lain. Data yang dipakai (total > 0) tidak bisa dihapus. */
export interface MasterUsage {
  total: number;
  /** Hanya pemakai dengan jumlah > 0, mis. [{ label: 'model', count: 3 }]. */
  items: { label: string; count: number }[];
}

export interface MasterAudit {
  id: number;
  createdAt: string | null;
  updatedAt: string | null;
  usage: MasterUsage;
}

/** "3 model, 2 part" */
export function describeUsage(usage: MasterUsage): string {
  return usage.items.map((x) => `${x.count} ${x.label}`).join(', ');
}

/** Opsi dropdown. */
export interface MasterOption {
  id: number;
  code: string | null;
  label: string;
}

// --- Brand (tb_com_brand) ---------------------------------------------------------------
export const brandInputSchema = z.object({ brandName: text('Nama brand', 20) });
export type BrandInput = z.infer<typeof brandInputSchema>;
export interface Brand extends MasterAudit {
  oidBrand: string;
  brandName: string;
}

// --- Model (tb_com_model) -> Brand lewat oid_brand -------------------------------------
export const modelInputSchema = z.object({
  brandId: refId('Brand'),
  modelName: text('Nama model', 30),
});
export type ModelInput = z.infer<typeof modelInputSchema>;
export interface Model extends MasterAudit {
  oidModel: string;
  modelName: string;
  oidBrand: string;
  brandId: number | null;
  brandName: string | null;
}

// --- Type (tb_com_type) -> Brand (oid_brand) + Model (oid_model) -----------------------
export const typeInputSchema = z.object({
  brandId: refId('Brand'),
  modelId: refId('Model'),
  typeName: text('Nama type', 50),
});
export type TypeInput = z.infer<typeof typeInputSchema>;
export interface Type extends MasterAudit {
  oidType: string;
  typeName: string;
  oidBrand: string;
  oidModel: string;
  brandId: number | null;
  brandName: string | null;
  modelId: number | null;
  modelName: string | null;
}

// --- CC Unit (tb_com_ccunit) ------------------------------------------------------------
export const ccUnitInputSchema = z.object({ ccUnit: text('CC unit', 20) });
export type CcUnitInput = z.infer<typeof ccUnitInputSchema>;
export interface CcUnit extends MasterAudit {
  oidCcunit: string;
  ccUnit: string;
}

// --- Color (tb_com_color): nama Indonesia + Inggris (FR-COM-06) -------------------------
export const colorInputSchema = z.object({
  colorIdn: text('Warna (Indonesia)', 30),
  colorEng: text('Warna (Inggris)', 30),
});
export type ColorInput = z.infer<typeof colorInputSchema>;
export interface Color extends MasterAudit {
  oidColor: string;
  colorIdn: string;
  colorEng: string;
}

// --- Jenis (tb_com_jenis) ---------------------------------------------------------------
export const jenisInputSchema = z.object({ jenis: text('Jenis', 30) });
export type JenisInput = z.infer<typeof jenisInputSchema>;
export interface Jenis extends MasterAudit {
  oidJenis: string;
  jenis: string;
}

// --- Satuan (tb_com_satuan) -------------------------------------------------------------
export const satuanInputSchema = z.object({ satuan: text('Satuan', 30) });
export type SatuanInput = z.infer<typeof satuanInputSchema>;
export interface Satuan extends MasterAudit {
  oidSatuan: string;
  satuan: string;
}

// --- Rak (tb_ms_rak): tanpa kode & tanpa kolom audit -----------------------------------
export const rakInputSchema = z.object({ namaRak: text('Nama rak', 50) });
export type RakInput = z.infer<typeof rakInputSchema>;
export interface Rak extends MasterAudit {
  namaRak: string;
}

// ============================================================================================
// Customer, Supplier, Vehicle (FR-CUS-*, FR-SUP-*, FR-VEH-*)
// ============================================================================================

/** Kosong atau "-" dianggap tidak diisi (data lama memakai "-" karena dulu wajib diisi). */
const blankToUndefined = (v: unknown) => {
  if (v == null) return undefined;
  const s = String(v).trim();
  return s === '' || s === '-' ? undefined : s;
};

/** Email opsional; jika diisi harus valid. Disimpan "-" bila kosong (kolom NOT NULL, kebiasaan data lama). */
const optionalEmail = z.preprocess(
  blankToUndefined,
  z.email('Format email tidak valid').max(100, 'Email maksimal 100 karakter').optional(),
);

/** Telepon opsional; jika diisi hanya angka, spasi, + - ( ) . / dan minimal 5 digit. */
const optionalPhone = z.preprocess(
  blankToUndefined,
  z
    .string()
    .max(100, 'Nomor telepon maksimal 100 karakter')
    .regex(/^[0-9+()\-\s./]+$/, 'Nomor telepon hanya boleh berisi angka, spasi, dan + - ( ) . /')
    .refine((s) => (s.match(/\d/g) ?? []).length >= 5, 'Nomor telepon minimal 5 digit')
    .optional(),
);

export const customerInputSchema = z.object({
  customerName: text('Nama customer', 100),
  customerAddress: text('Alamat', 100),
  customerEmail: optionalEmail,
  customerPhone: optionalPhone,
});
export type CustomerInput = z.infer<typeof customerInputSchema>;
export interface Customer extends MasterAudit {
  oidCustomer: string;
  customerName: string;
  customerAddress: string;
  /** null bila tidak diisi ("-" di database). */
  customerEmail: string | null;
  customerPhone: string | null;
}

export const supplierInputSchema = z.object({
  supplierName: text('Nama supplier', 100),
  supplierAddress: text('Alamat', 100),
  supplierEmail: optionalEmail,
  supplierPhone: optionalPhone,
});
export type SupplierInput = z.infer<typeof supplierInputSchema>;
export interface Supplier extends MasterAudit {
  oidSupplier: string;
  supplierName: string;
  supplierAddress: string;
  supplierEmail: string | null;
  supplierPhone: string | null;
}

/** Plat nomor disimpan huruf besar dengan spasi tunggal: "dd  1234 xy" -> "DD 1234 XY". */
export function normalizePlat(plat: string): string {
  return plat.trim().replace(/\s+/g, ' ').toUpperCase();
}

export const VEHICLE_MIN_YEAR = 1990;

export const vehicleInputSchema = z.object({
  platNumber: text('Plat nomor', 50).transform(normalizePlat),
  typeId: refId('Type unit'),
  jenisId: refId('Jenis'),
  colorId: refId('Warna'),
  customerId: refId('Customer'),
  year: z.coerce
    .number({ error: 'Tahun wajib dipilih' })
    .int('Tahun tidak valid')
    .min(VEHICLE_MIN_YEAR, `Tahun minimal ${VEHICLE_MIN_YEAR}`)
    .refine((y) => y <= new Date().getFullYear() + 1, 'Tahun melebihi tahun berjalan'),
});
export type VehicleInput = z.infer<typeof vehicleInputSchema>;
export interface Vehicle extends MasterAudit {
  oidVehicle: string;
  platNumber: string;
  year: string;
  oidType: string;
  oidBrand: string;
  oidModel: string;
  oidJenis: string;
  oidColor: string;
  oidCustomer: string;
  typeId: number | null;
  /** "Brand Model Type" (seperti kolom "Unit" di aplikasi lama). */
  unitName: string | null;
  jenisId: number | null;
  jenis: string | null;
  colorId: number | null;
  colorName: string | null;
  customerId: number | null;
  customerName: string | null;
}

// ============================================================================================
// Manajemen Pekerjaan (FR-JOB-*)
// ============================================================================================

export const kategoriPekerjaanInputSchema = z.object({
  kategoriPekerjaan: text('Kategori pekerjaan', 100),
});
export type KategoriPekerjaanInput = z.infer<typeof kategoriPekerjaanInputSchema>;
export interface KategoriPekerjaan extends MasterAudit {
  kategoriPekerjaan: string;
}

/** Biaya rupiah penuh; menerima angka atau teks "150,000" (pemisah ribuan koma, BR-02). */
const rupiah = (label: string) =>
  z.preprocess(
    (v) => {
      if (v === '' || v == null) return undefined;
      if (typeof v === 'string') return Number(v.replace(/,/g, '').trim());
      return v;
    },
    z
      .number({
        error: (iss) => (iss.input === undefined ? `${label} wajib diisi` : `${label} harus berupa angka`),
      })
      .int(`${label} harus rupiah penuh (tanpa desimal)`)
      .min(0, `${label} tidak boleh negatif`)
      .max(1_000_000_000_000, `${label} terlalu besar`),
  );

export const pekerjaanInputSchema = z.object({
  kategoriId: refId('Kategori pekerjaan'),
  namaPekerjaan: text('Nama pekerjaan', 200),
  biaya: rupiah('Biaya'),
  /** Pekerjaan nonaktif tidak muncul di pilihan jasa saat membuat service (FR-JOB-04). */
  // Bukan z.coerce.boolean(): itu mengubah teks "false" menjadi true.
  aktif: z.preprocess(
    (v) =>
      typeof v === 'string' ? !['false', '0', ''].includes(v.trim().toLowerCase()) : v === 0 ? false : v,
    z.boolean({ error: 'Status tidak valid' }).default(true),
  ),
});
export type PekerjaanInput = z.infer<typeof pekerjaanInputSchema>;
export interface Pekerjaan extends MasterAudit {
  kategoriId: number;
  kategoriPekerjaan: string | null;
  namaPekerjaan: string;
  biaya: number;
  aktif: boolean;
}

// ============================================================================================
// Manajemen Stok / Parts (FR-PRT-*)
// ============================================================================================

/** Bilangan bulat >= 0 (stok); input kosong = wajib diisi (bukan 0 diam-diam). */
const qty = (label: string) =>
  z.preprocess(
    (v) => {
      if (v === '' || v == null) return undefined;
      if (typeof v === 'string') return Number(v.replace(/,/g, '').trim());
      return v;
    },
    z
      .number({
        error: (iss) => (iss.input === undefined ? `${label} wajib diisi` : `${label} harus berupa angka`),
      })
      .int(`${label} harus bilangan bulat`)
      .min(0, `${label} tidak boleh negatif`)
      .max(1_000_000, `${label} terlalu besar`),
  );

export const partInputSchema = z.object({
  partName: text('Nama part', 200),
  satuanId: refId('Satuan'),
  jenisId: refId('Jenis'),
  brandId: refId('Brand'),
  rakId: refId('Rak'),
  /**
   * Stok awal. Stok akhir TIDAK diisi lewat form (D7): saat tambah = stok awal, selanjutnya hanya berubah
   * lewat penerimaan (+) dan service (−). Stok awal hanya bisa diubah selama part belum punya mutasi.
   */
  stokAwal: qty('Stok awal'),
  hargaBeli: rupiah('Harga beli'),
  hargaJual: rupiah('Harga jual'),
  deskripsi: z.preprocess(
    (v) => (v == null ? '' : String(v).trim()),
    z.string().max(2000, 'Deskripsi maksimal 2000 karakter'),
  ),
});
export type PartInput = z.infer<typeof partInputSchema>;

export interface Part extends MasterAudit {
  oidPart: string;
  partName: string;
  satuanId: number;
  satuan: string | null;
  jenisId: number;
  jenis: string | null;
  brandId: number;
  brandName: string | null;
  rakId: number | null;
  namaRak: string | null;
  stokAwal: number;
  stokAkhir: number;
  hargaBeli: number;
  hargaJual: number;
  deskripsi: string | null;
  /** Nama file gambar di storage/parts (null bila tidak ada). URL: partImageUrl(). */
  gambar: string | null;
  /** Jumlah baris penerimaan + service untuk part ini; > 0 berarti stok awal terkunci. */
  mutasi: number;
}

/** URL gambar part (dilayani API di /storage/parts/, sama dengan URL aplikasi lama). */
export function partImageUrl(gambar: string | null | undefined): string | null {
  return gambar ? `/storage/parts/${encodeURIComponent(gambar)}` : null;
}

export const PART_IMAGE_MAX_BYTES = 2 * 1024 * 1024;
export const PART_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;

/** Satu baris mutasi kartu stok. */
export interface MutasiStok {
  tanggal: string;
  jenis: 'penerimaan' | 'service';
  /** Nomor dokumen (RV-xxx / INV-xxx). */
  nomor: string;
  /** id dokumen (tb_receive.id / tb_service.id). */
  dokumenId: number;
  masuk: number;
  keluar: number;
  harga: number;
  diskon: number;
  subTotal: number;
  /** Saldo setelah mutasi ini (stok awal + kumulatif masuk − keluar). */
  saldo: number;
}

export interface KartuStok {
  part: Part;
  ringkasan: {
    stokAwal: number;
    masuk: number;
    keluar: number;
    /** stokAwal + masuk − keluar */
    stokHitung: number;
    stokAkhir: number;
    /** stokAkhir − stokHitung; bukan 0 berarti data lama tidak konsisten (PRD B7). */
    selisih: number;
  };
  mutasi: MutasiStok[];
}

// Builder field dipakai ulang oleh schema transaksi (po.ts, dst.).
export { text as zText, refId as zRefId, rupiah as zRupiah, qty as zQty };
