import type { ReactNode } from 'react';
import { Link } from 'react-router';
import {
  brandInputSchema,
  ccUnitInputSchema,
  colorInputSchema,
  jenisInputSchema,
  modelInputSchema,
  rakInputSchema,
  satuanInputSchema,
  typeInputSchema,
  type Brand,
  type CcUnit,
  type Color,
  type Jenis,
  type Model,
  type Rak,
  type Satuan,
  type Type,
  customerInputSchema,
  supplierInputSchema,
  vehicleInputSchema,
  kategoriPekerjaanInputSchema,
  pekerjaanInputSchema,
  formatRupiah,
  VEHICLE_MIN_YEAR,
  type Customer,
  type Supplier,
  type Vehicle,
  type KategoriPekerjaan,
  type Pekerjaan,
  type MasterOption,
  partInputSchema,
  partImageUrl,
  PART_IMAGE_MAX_BYTES,
  type Part,
} from '@reparasi/shared';
import type { FieldValues } from 'react-hook-form';
import type { ZodType } from 'zod';
import type { MasterPageConfig, MasterRow } from './MasterPages';
import { MASTER_PATHS, type MasterKey } from './masterPaths';
import { PartImageCard, PartThumb } from '../parts/PartImage';

const idNumber = new Intl.NumberFormat('id-ID');

/** Stok dengan penanda habis. */
function StokCell({ value, satuan }: { value: number; satuan?: string | null }) {
  return value <= 0 ? (
    <span className="badge text-bg-danger-subtle border border-danger-subtle text-danger-emphasis">
      Habis
    </span>
  ) : (
    <span className="fw-semibold">
      {idNumber.format(value)}
      {satuan ? ` ${satuan}` : ''}
    </span>
  );
}

const schema = (s: ZodType) => s as unknown as ZodType<FieldValues>;
const define = <T extends MasterRow>(c: MasterPageConfig<T>) => c as unknown as MasterPageConfig;

const code = (c: string) => <span className="code-pill">{c}</span>;

const dash = <span className="text-body-secondary">-</span>;

/** Tahun kendaraan: tahun berjalan s.d. 1990 (sama dengan aplikasi lama). */
function yearOptions(): MasterOption[] {
  const now = new Date().getFullYear();
  return Array.from({ length: now - VEHICLE_MIN_YEAR + 1 }, (_, i) => {
    const y = now - i;
    return { id: y, code: null, label: String(y) };
  });
}

function StatusBadge({ aktif }: { aktif: boolean }) {
  return aktif ? (
    <span className="badge text-bg-success-subtle border border-success-subtle text-success-emphasis">
      Aktif
    </span>
  ) : (
    <span className="badge text-bg-secondary-subtle border text-secondary-emphasis">Tidak aktif</span>
  );
}

/** Tautan ke detail data lain (mis. brand milik model), dengan kode-nya. */
function RefLink({
  to,
  codeValue,
  name,
}: {
  to: string | null;
  codeValue: string;
  name: string | null;
}): ReactNode {
  const content = (
    <>
      {code(codeValue)} <span className="ms-1">{name ?? '-'}</span>
    </>
  );
  return to ? (
    <Link to={to} className="text-decoration-none">
      {content}
    </Link>
  ) : (
    content
  );
}

/** Kolom daftar & field form per master. Kolom mengikuti tabel daftar aplikasi lama. */
export const MASTERS = {
  brand: define<Brand>({
    key: 'brand',
    title: 'Brand',
    icon: 'fa-solid fa-tag',
    api: '/api/common/brand',
    paths: MASTER_PATHS.brand,
    codePrefix: 'BR-',
    codeOf: (r) => r.oidBrand,
    nameOf: (r) => r.brandName,
    columns: [
      { header: 'Kode', cell: (r) => code(r.oidBrand) },
      { header: 'Nama Brand', cell: (r) => r.brandName },
    ],
    fields: [
      {
        kind: 'text',
        name: 'brandName',
        label: 'Nama Brand',
        maxLength: 20,
        placeholder: 'Contoh: Toyota',
        help: 'Merek kendaraan atau part.',
      },
    ],
    schema: schema(brandInputSchema),
    defaults: { brandName: '' },
    toForm: (r) => ({ brandName: r.brandName }),
    details: [{ label: 'Nama Brand', value: (r) => r.brandName }],
    searchPlaceholder: 'Cari nama brand…',
  }),

  model: define<Model>({
    key: 'model',
    title: 'Model',
    icon: 'fa-solid fa-car-side',
    api: '/api/common/model',
    paths: MASTER_PATHS.model,
    codePrefix: 'ML-',
    codeOf: (r) => r.oidModel,
    nameOf: (r) => r.modelName,
    columns: [
      { header: 'Kode', cell: (r) => code(r.oidModel) },
      { header: 'Nama Model', cell: (r) => r.modelName },
      {
        header: 'Brand',
        cell: (r) => r.brandName ?? <span className="text-body-secondary">({r.oidBrand})</span>,
      },
    ],
    fields: [
      {
        kind: 'select',
        name: 'brandId',
        label: 'Brand',
        options: '/api/common/brand/options',
        help: 'Brand pemilik model ini.',
      },
      {
        kind: 'text',
        name: 'modelName',
        label: 'Nama Model',
        maxLength: 30,
        placeholder: 'Contoh: Avanza',
      },
    ],
    schema: schema(modelInputSchema),
    defaults: { brandId: '', modelName: '' },
    toForm: (r) => ({ brandId: r.brandId ?? '', modelName: r.modelName }),
    details: [
      { label: 'Nama Model', value: (r) => r.modelName },
      {
        label: 'Brand',
        value: (r) => (
          <RefLink
            to={r.brandId ? `/common/brandShow/${r.brandId}` : null}
            codeValue={r.oidBrand}
            name={r.brandName}
          />
        ),
      },
    ],
    searchPlaceholder: 'Cari nama model…',
  }),

  type: define<Type>({
    key: 'type',
    title: 'Type',
    icon: 'fa-solid fa-layer-group',
    api: '/api/common/type',
    paths: MASTER_PATHS.type,
    codePrefix: 'TU-',
    codeOf: (r) => r.oidType,
    nameOf: (r) => r.typeName,
    columns: [
      { header: 'Kode', cell: (r) => code(r.oidType) },
      { header: 'Nama Type', cell: (r) => r.typeName },
      {
        header: 'Model',
        cell: (r) => r.modelName ?? <span className="text-body-secondary">({r.oidModel})</span>,
      },
      {
        header: 'Brand',
        cell: (r) => r.brandName ?? <span className="text-body-secondary">({r.oidBrand})</span>,
      },
    ],
    fields: [
      { kind: 'select', name: 'brandId', label: 'Brand', options: '/api/common/brand/options' },
      {
        kind: 'select',
        name: 'modelId',
        label: 'Model',
        options: '/api/common/model/options',
        dependsOn: { field: 'brandId', param: 'brandId' },
        help: 'Hanya model milik brand yang dipilih.',
      },
      {
        kind: 'text',
        name: 'typeName',
        label: 'Nama Type',
        maxLength: 50,
        placeholder: 'Contoh: G 1.3 M/T',
      },
    ],
    schema: schema(typeInputSchema),
    defaults: { brandId: '', modelId: '', typeName: '' },
    toForm: (r) => ({ brandId: r.brandId ?? '', modelId: r.modelId ?? '', typeName: r.typeName }),
    details: [
      { label: 'Nama Type', value: (r) => r.typeName },
      {
        label: 'Brand',
        value: (r) => (
          <RefLink
            to={r.brandId ? `/common/brandShow/${r.brandId}` : null}
            codeValue={r.oidBrand}
            name={r.brandName}
          />
        ),
      },
      {
        label: 'Model',
        value: (r) => (
          <RefLink
            to={r.modelId ? `/common/modelShow/${r.modelId}` : null}
            codeValue={r.oidModel}
            name={r.modelName}
          />
        ),
      },
    ],
    searchPlaceholder: 'Cari nama type…',
  }),

  ccunit: define<CcUnit>({
    key: 'ccunit',
    title: 'CC Unit',
    icon: 'fa-solid fa-gauge-high',
    api: '/api/common/ccunit',
    paths: MASTER_PATHS.ccunit,
    codePrefix: 'CC-',
    codeOf: (r) => r.oidCcunit,
    nameOf: (r) => r.ccUnit,
    columns: [
      { header: 'Kode', cell: (r) => code(r.oidCcunit) },
      { header: 'CC Unit', cell: (r) => r.ccUnit },
    ],
    fields: [
      {
        kind: 'text',
        name: 'ccUnit',
        label: 'CC Unit',
        maxLength: 20,
        placeholder: 'Contoh: 1500 CC',
        help: 'Kapasitas mesin.',
      },
    ],
    schema: schema(ccUnitInputSchema),
    defaults: { ccUnit: '' },
    toForm: (r) => ({ ccUnit: r.ccUnit }),
    details: [{ label: 'CC Unit', value: (r) => r.ccUnit }],
    searchPlaceholder: 'Cari CC unit…',
  }),

  color: define<Color>({
    key: 'color',
    title: 'Color',
    icon: 'fa-solid fa-palette',
    api: '/api/common/color',
    paths: MASTER_PATHS.color,
    codePrefix: 'CL-',
    codeOf: (r) => r.oidColor,
    nameOf: (r) => r.colorIdn,
    columns: [
      { header: 'Kode', cell: (r) => code(r.oidColor) },
      { header: 'Warna (Indonesia)', cell: (r) => r.colorIdn },
      { header: 'Warna (Inggris)', cell: (r) => r.colorEng },
    ],
    fields: [
      {
        kind: 'text',
        name: 'colorIdn',
        label: 'Warna (Indonesia)',
        maxLength: 30,
        placeholder: 'Contoh: Merah',
      },
      {
        kind: 'text',
        name: 'colorEng',
        label: 'Warna (Inggris)',
        maxLength: 30,
        placeholder: 'Contoh: Red',
      },
    ],
    schema: schema(colorInputSchema),
    defaults: { colorIdn: '', colorEng: '' },
    toForm: (r) => ({ colorIdn: r.colorIdn, colorEng: r.colorEng }),
    details: [
      { label: 'Warna (Indonesia)', value: (r) => r.colorIdn },
      { label: 'Warna (Inggris)', value: (r) => r.colorEng },
    ],
    searchPlaceholder: 'Cari warna…',
  }),

  jenis: define<Jenis>({
    key: 'jenis',
    title: 'Jenis',
    icon: 'fa-solid fa-shapes',
    api: '/api/common/jenis',
    paths: MASTER_PATHS.jenis,
    codePrefix: 'JS-',
    codeOf: (r) => r.oidJenis,
    nameOf: (r) => r.jenis,
    columns: [
      { header: 'Kode', cell: (r) => code(r.oidJenis) },
      { header: 'Jenis', cell: (r) => r.jenis },
    ],
    fields: [
      {
        kind: 'text',
        name: 'jenis',
        label: 'Jenis',
        maxLength: 30,
        placeholder: 'Contoh: Sedan',
        help: 'Jenis kendaraan atau kategori part.',
      },
    ],
    schema: schema(jenisInputSchema),
    defaults: { jenis: '' },
    toForm: (r) => ({ jenis: r.jenis }),
    details: [{ label: 'Jenis', value: (r) => r.jenis }],
    searchPlaceholder: 'Cari jenis…',
  }),

  satuan: define<Satuan>({
    key: 'satuan',
    title: 'Satuan',
    icon: 'fa-solid fa-ruler-combined',
    api: '/api/common/satuan',
    paths: MASTER_PATHS.satuan,
    codePrefix: 'ST-',
    codeOf: (r) => r.oidSatuan,
    nameOf: (r) => r.satuan,
    columns: [
      { header: 'Kode', cell: (r) => code(r.oidSatuan) },
      { header: 'Satuan', cell: (r) => r.satuan },
    ],
    fields: [
      {
        kind: 'text',
        name: 'satuan',
        label: 'Satuan',
        maxLength: 30,
        placeholder: 'Contoh: Liter',
        help: 'Satuan stok part.',
      },
    ],
    schema: schema(satuanInputSchema),
    defaults: { satuan: '' },
    toForm: (r) => ({ satuan: r.satuan }),
    details: [{ label: 'Satuan', value: (r) => r.satuan }],
    searchPlaceholder: 'Cari satuan…',
  }),

  rak: define<Rak>({
    key: 'rak',
    title: 'Rak',
    icon: 'fa-solid fa-warehouse',
    api: '/api/common/rak',
    paths: MASTER_PATHS.rak,
    nameOf: (r) => r.namaRak,
    columns: [{ header: 'Nama Rak', cell: (r) => r.namaRak }],
    fields: [
      {
        kind: 'text',
        name: 'namaRak',
        label: 'Nama Rak',
        maxLength: 50,
        placeholder: 'Contoh: ETALASE A',
        help: 'Lokasi penyimpanan part di gudang.',
      },
    ],
    schema: schema(rakInputSchema),
    defaults: { namaRak: '' },
    toForm: (r) => ({ namaRak: r.namaRak }),
    details: [{ label: 'Nama Rak', value: (r) => r.namaRak }],
    searchPlaceholder: 'Cari nama rak…',
  }),

  // ==========================================================================================
  // Customer, Supplier, Vehicle — URL lama: /x, /x/create, /x/edit/:id, /x/show/:id
  // ==========================================================================================
  customer: define<Customer>({
    key: 'customer',
    title: 'Customer',
    section: 'Pelanggan',
    icon: 'fa-solid fa-users',
    api: '/api/customer',
    paths: MASTER_PATHS.customer,
    codePrefix: 'CS-',
    codeOf: (r) => r.oidCustomer,
    nameOf: (r) => r.customerName,
    columns: [
      { header: 'Kode', cell: (r) => code(r.oidCustomer) },
      { header: 'Nama', cell: (r) => r.customerName },
      { header: 'Alamat', cell: (r) => r.customerAddress },
      { header: 'Telepon', cell: (r) => r.customerPhone ?? dash },
      { header: 'Email', cell: (r) => r.customerEmail ?? dash },
    ],
    fields: [
      {
        kind: 'text',
        name: 'customerName',
        label: 'Nama Customer',
        maxLength: 100,
        placeholder: 'Contoh: Budi Santoso',
      },
      { kind: 'text', name: 'customerAddress', label: 'Alamat', maxLength: 100 },
      {
        kind: 'text',
        name: 'customerPhone',
        label: 'Telepon',
        maxLength: 100,
        required: false,
        inputMode: 'tel',
        placeholder: 'Contoh: 0812-3456-7890',
        col: 6,
      },
      {
        kind: 'text',
        name: 'customerEmail',
        label: 'Email',
        maxLength: 100,
        required: false,
        inputMode: 'email',
        placeholder: 'nama@contoh.com',
        col: 6,
      },
    ],
    schema: schema(customerInputSchema),
    defaults: { customerName: '', customerAddress: '', customerPhone: '', customerEmail: '' },
    toForm: (r) => ({
      customerName: r.customerName,
      customerAddress: r.customerAddress,
      customerPhone: r.customerPhone ?? '',
      customerEmail: r.customerEmail ?? '',
    }),
    details: [
      { label: 'Nama', value: (r) => r.customerName },
      { label: 'Alamat', value: (r) => r.customerAddress },
      { label: 'Telepon', value: (r) => r.customerPhone ?? dash },
      { label: 'Email', value: (r) => r.customerEmail ?? dash },
    ],
    searchPlaceholder: 'Cari nama, kode, atau telepon…',
  }),

  supplier: define<Supplier>({
    key: 'supplier',
    title: 'Supplier',
    section: 'Pemasok',
    icon: 'fa-solid fa-truck',
    api: '/api/supplier',
    paths: MASTER_PATHS.supplier,
    codePrefix: 'SP-',
    codeOf: (r) => r.oidSupplier,
    nameOf: (r) => r.supplierName,
    columns: [
      { header: 'Kode', cell: (r) => code(r.oidSupplier) },
      { header: 'Nama', cell: (r) => r.supplierName },
      { header: 'Alamat', cell: (r) => r.supplierAddress },
      { header: 'Telepon', cell: (r) => r.supplierPhone ?? dash },
      { header: 'Email', cell: (r) => r.supplierEmail ?? dash },
    ],
    fields: [
      {
        kind: 'text',
        name: 'supplierName',
        label: 'Nama Supplier',
        maxLength: 100,
        placeholder: 'Contoh: CV Sumber Jaya',
      },
      { kind: 'text', name: 'supplierAddress', label: 'Alamat', maxLength: 100 },
      {
        kind: 'text',
        name: 'supplierPhone',
        label: 'Telepon',
        maxLength: 100,
        required: false,
        inputMode: 'tel',
        placeholder: 'Contoh: 0411-123456',
        col: 6,
      },
      {
        kind: 'text',
        name: 'supplierEmail',
        label: 'Email',
        maxLength: 100,
        required: false,
        inputMode: 'email',
        placeholder: 'nama@contoh.com',
        col: 6,
      },
    ],
    schema: schema(supplierInputSchema),
    defaults: { supplierName: '', supplierAddress: '', supplierPhone: '', supplierEmail: '' },
    toForm: (r) => ({
      supplierName: r.supplierName,
      supplierAddress: r.supplierAddress,
      supplierPhone: r.supplierPhone ?? '',
      supplierEmail: r.supplierEmail ?? '',
    }),
    details: [
      { label: 'Nama', value: (r) => r.supplierName },
      { label: 'Alamat', value: (r) => r.supplierAddress },
      { label: 'Telepon', value: (r) => r.supplierPhone ?? dash },
      { label: 'Email', value: (r) => r.supplierEmail ?? dash },
    ],
    searchPlaceholder: 'Cari nama, kode, atau telepon…',
  }),

  vehicle: define<Vehicle>({
    key: 'vehicle',
    title: 'Kendaraan',
    section: 'Vehicle',
    icon: 'fa-solid fa-car',
    api: '/api/vehicle',
    paths: MASTER_PATHS.vehicle,
    codePrefix: 'VH-',
    codeOf: (r) => r.oidVehicle,
    nameOf: (r) => r.platNumber,
    columns: [
      { header: 'Plat Nomor', cell: (r) => <span className="plat">{r.platNumber}</span> },
      { header: 'Unit', cell: (r) => r.unitName ?? dash },
      { header: 'Jenis', cell: (r) => r.jenis ?? dash },
      { header: 'Warna', cell: (r) => r.colorName ?? dash },
      { header: 'Tahun', cell: (r) => r.year },
      { header: 'Customer', cell: (r) => r.customerName ?? dash },
    ],
    fields: [
      {
        kind: 'text',
        name: 'platNumber',
        label: 'Plat Nomor',
        maxLength: 50,
        uppercase: true,
        placeholder: 'Contoh: DD 1234 XY',
        help: 'Tidak boleh sama dengan kendaraan lain yang masih terdaftar.',
        col: 6,
      },
      {
        kind: 'select',
        name: 'customerId',
        label: 'Customer (pemilik)',
        options: '/api/customer/options',
        col: 6,
      },
      {
        kind: 'select',
        name: 'typeId',
        label: 'Unit (Brand Model Type)',
        options: '/api/common/type/options',
        help: 'Brand dan model kendaraan mengikuti type yang dipilih.',
      },
      { kind: 'select', name: 'jenisId', label: 'Jenis', options: '/api/common/jenis/options', col: 4 },
      { kind: 'select', name: 'colorId', label: 'Warna', options: '/api/common/color/options', col: 4 },
      { kind: 'select', name: 'year', label: 'Tahun', options: yearOptions(), col: 4 },
    ],
    schema: schema(vehicleInputSchema),
    defaults: { platNumber: '', customerId: '', typeId: '', jenisId: '', colorId: '', year: '' },
    toForm: (r) => ({
      platNumber: r.platNumber,
      customerId: r.customerId ?? '',
      typeId: r.typeId ?? '',
      jenisId: r.jenisId ?? '',
      colorId: r.colorId ?? '',
      year: Number(r.year) || '',
    }),
    details: [
      { label: 'Plat Nomor', value: (r) => <span className="plat">{r.platNumber}</span> },
      {
        label: 'Customer',
        value: (r) => (
          <RefLink
            to={r.customerId ? `/customer/show/${r.customerId}` : null}
            codeValue={r.oidCustomer}
            name={r.customerName}
          />
        ),
      },
      {
        label: 'Unit',
        value: (r) => (
          <RefLink
            to={r.typeId ? `/common/typeShow/${r.typeId}` : null}
            codeValue={r.oidType}
            name={r.unitName}
          />
        ),
      },
      { label: 'Jenis', value: (r) => r.jenis ?? dash },
      { label: 'Warna', value: (r) => r.colorName ?? dash },
      { label: 'Tahun', value: (r) => r.year },
    ],
    searchPlaceholder: 'Cari plat, customer, atau unit…',
  }),

  // ==========================================================================================
  // Manajemen Pekerjaan — URL lama
  // ==========================================================================================
  kategori: define<KategoriPekerjaan>({
    key: 'kategori',
    title: 'Kategori Pekerjaan',
    section: 'Manajemen Pekerjaan',
    icon: 'fa-solid fa-folder-tree',
    api: '/api/manajemen-pekerjaan/kategori',
    paths: MASTER_PATHS.kategori,
    nameOf: (r) => r.kategoriPekerjaan,
    columns: [{ header: 'Kategori Pekerjaan', cell: (r) => r.kategoriPekerjaan }],
    fields: [
      {
        kind: 'text',
        name: 'kategoriPekerjaan',
        label: 'Kategori Pekerjaan',
        maxLength: 100,
        placeholder: 'Contoh: Servis Berkala',
      },
    ],
    schema: schema(kategoriPekerjaanInputSchema),
    defaults: { kategoriPekerjaan: '' },
    toForm: (r) => ({ kategoriPekerjaan: r.kategoriPekerjaan }),
    details: [{ label: 'Kategori Pekerjaan', value: (r) => r.kategoriPekerjaan }],
    searchPlaceholder: 'Cari kategori…',
  }),

  pekerjaan: define<Pekerjaan>({
    key: 'pekerjaan',
    title: 'Pekerjaan & Jasa',
    section: 'Manajemen Pekerjaan',
    icon: 'fa-solid fa-screwdriver-wrench',
    api: '/api/manajemen-pekerjaan/pekerjaan',
    paths: MASTER_PATHS.pekerjaan,
    nameOf: (r) => r.namaPekerjaan,
    columns: [
      { header: 'Kategori', cell: (r) => r.kategoriPekerjaan ?? dash },
      { header: 'Nama Pekerjaan', cell: (r) => r.namaPekerjaan },
      { header: 'Biaya', cell: (r) => <span className="text-nowrap">{formatRupiah(r.biaya)}</span> },
      { header: 'Status', cell: (r) => <StatusBadge aktif={r.aktif} /> },
    ],
    fields: [
      {
        kind: 'select',
        name: 'kategoriId',
        label: 'Kategori Pekerjaan',
        options: '/api/manajemen-pekerjaan/kategori/options',
      },
      {
        kind: 'text',
        name: 'namaPekerjaan',
        label: 'Nama Pekerjaan',
        maxLength: 200,
        placeholder: 'Contoh: Ganti oli mesin',
      },
      {
        kind: 'money',
        name: 'biaya',
        label: 'Biaya Default',
        placeholder: '0',
        help: 'Biaya awal saat jasa dipilih di transaksi service; masih bisa diubah per transaksi.',
        col: 6,
      },
      {
        kind: 'switch',
        name: 'aktif',
        label: 'Status',
        onLabel: 'Aktif — muncul di pilihan jasa service',
        offLabel: 'Tidak aktif — disembunyikan dari pilihan jasa',
        col: 6,
      },
    ],
    schema: schema(pekerjaanInputSchema),
    defaults: { kategoriId: '', namaPekerjaan: '', biaya: '', aktif: true },
    toForm: (r) => ({
      kategoriId: r.kategoriId,
      namaPekerjaan: r.namaPekerjaan,
      biaya: r.biaya,
      aktif: r.aktif,
    }),
    details: [
      { label: 'Nama Pekerjaan', value: (r) => r.namaPekerjaan },
      { label: 'Kategori', value: (r) => r.kategoriPekerjaan ?? dash },
      { label: 'Biaya Default', value: (r) => formatRupiah(r.biaya) },
      { label: 'Status', value: (r) => <StatusBadge aktif={r.aktif} /> },
    ],
    searchPlaceholder: 'Cari pekerjaan atau kategori…',
  }),

  // ==========================================================================================
  // Manajemen Stok — /manajemen_stok (FR-PRT-*). Stok akhir tidak bisa diubah lewat form (D7).
  // ==========================================================================================
  parts: define<Part>({
    key: 'parts',
    title: 'Part',
    section: 'Manajemen Stok',
    icon: 'fa-solid fa-boxes-stacked',
    api: '/api/parts',
    paths: MASTER_PATHS.parts,
    codePrefix: 'PR-',
    codeOf: (r) => r.oidPart,
    nameOf: (r) => r.partName,
    columns: [
      { header: 'Kode', cell: (r) => code(r.oidPart) },
      {
        header: 'Nama Part',
        cell: (r) => (
          <span className="d-inline-flex align-items-center gap-2">
            <PartThumb gambar={r.gambar} />
            {r.partName}
          </span>
        ),
      },
      { header: 'Satuan', cell: (r) => r.satuan ?? dash },
      { header: 'Jenis', cell: (r) => r.jenis ?? dash },
      { header: 'Brand', cell: (r) => r.brandName ?? dash },
      { header: 'Rak', cell: (r) => r.namaRak ?? dash },
      { header: 'Stok', cell: (r) => <StokCell value={r.stokAkhir} /> },
      { header: 'Harga Beli', cell: (r) => <span className="text-nowrap">{formatRupiah(r.hargaBeli)}</span> },
      { header: 'Harga Jual', cell: (r) => <span className="text-nowrap">{formatRupiah(r.hargaJual)}</span> },
    ],
    fields: [
      {
        kind: 'text',
        name: 'partName',
        label: 'Nama Part',
        maxLength: 200,
        placeholder: 'Contoh: Shell Helix HX7',
      },
      { kind: 'select', name: 'brandId', label: 'Brand', options: '/api/common/brand/options', col: 6 },
      { kind: 'select', name: 'jenisId', label: 'Jenis', options: '/api/common/jenis/options', col: 6 },
      { kind: 'select', name: 'satuanId', label: 'Satuan', options: '/api/common/satuan/options', col: 6 },
      { kind: 'select', name: 'rakId', label: 'Rak', options: '/api/common/rak/options', col: 6 },
      {
        kind: 'number',
        name: 'stokAwal',
        label: 'Stok Awal',
        suffix: 'unit',
        col: 6,
        help: 'Hanya bisa diubah selama part belum pernah masuk penerimaan atau service.',
        lockedWhen: (r: Part) =>
          r.mutasi > 0
            ? `Terkunci: sudah ada ${r.mutasi} mutasi (penerimaan/service). Stok hanya berubah lewat penerimaan dan service.`
            : null,
      },
      {
        kind: 'info',
        name: 'stokAkhir',
        label: 'Stok Saat Ini',
        col: 6,
        render: (r: Part | null) =>
          r ? (
            <span className="fs-5 fw-semibold">
              {idNumber.format(r.stokAkhir)} <span className="fs-6 fw-normal text-body-secondary">unit</span>
            </span>
          ) : (
            <span className="text-body-secondary">Sama dengan stok awal saat disimpan</span>
          ),
        help: 'Bertambah lewat penerimaan barang, berkurang lewat service. Tidak bisa diubah manual.',
      },
      {
        kind: 'money',
        name: 'hargaBeli',
        label: 'Harga Beli',
        col: 6,
        help: 'Diperbarui otomatis saat penerimaan barang.',
      },
      {
        kind: 'money',
        name: 'hargaJual',
        label: 'Harga Jual',
        col: 6,
        help: 'Diperbarui otomatis saat penerimaan (harga beli + PPN + margin).',
      },
      { kind: 'textarea', name: 'deskripsi', label: 'Deskripsi', maxLength: 2000, required: false, rows: 3 },
      {
        kind: 'image',
        name: 'gambar',
        label: 'Gambar',
        maxBytes: PART_IMAGE_MAX_BYTES,
        urlOf: (r: Part) => partImageUrl(r.gambar),
      },
    ],
    schema: schema(partInputSchema),
    defaults: {
      partName: '',
      brandId: '',
      jenisId: '',
      satuanId: '',
      rakId: '',
      stokAwal: 0,
      hargaBeli: '',
      hargaJual: '',
      deskripsi: '',
    },
    toForm: (r) => ({
      partName: r.partName,
      brandId: r.brandId,
      jenisId: r.jenisId,
      satuanId: r.satuanId,
      rakId: r.rakId ?? '',
      stokAwal: r.stokAwal,
      hargaBeli: r.hargaBeli,
      hargaJual: r.hargaJual,
      deskripsi: r.deskripsi ?? '',
    }),
    details: [
      { label: 'Nama Part', value: (r) => r.partName },
      { label: 'Brand', value: (r) => r.brandName ?? dash },
      { label: 'Jenis', value: (r) => r.jenis ?? dash },
      { label: 'Satuan', value: (r) => r.satuan ?? dash },
      { label: 'Rak', value: (r) => r.namaRak ?? dash },
      { label: 'Stok Awal', value: (r) => `${idNumber.format(r.stokAwal)} ${r.satuan ?? ''}` },
      { label: 'Stok Saat Ini', value: (r) => <StokCell value={r.stokAkhir} satuan={r.satuan} /> },
      { label: 'Harga Beli', value: (r) => formatRupiah(r.hargaBeli) },
      { label: 'Harga Jual', value: (r) => formatRupiah(r.hargaJual) },
      {
        label: 'Deskripsi',
        value: (r) => (r.deskripsi ? <span className="fw-normal pre-line">{r.deskripsi}</span> : dash),
      },
    ],
    searchPlaceholder: 'Cari nama atau kode part…',
    showActions: (r) => (
      <Link to={`/manajemen_stok/kartu_stok?part=${r.id}`} className="btn btn-outline-primary btn-sm">
        <i className="fa-solid fa-clipboard-list me-1" aria-hidden /> Kartu Stok
      </Link>
    ),
    showExtra: (r) => <PartImageCard gambar={r.gambar} name={r.partName} />,
  }),
} satisfies Record<MasterKey, MasterPageConfig>;
