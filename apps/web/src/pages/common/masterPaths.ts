// URL halaman master (sama dengan aplikasi lama, PRD §7). Modul kecil tanpa dependensi supaya router
// bisa mendaftarkan route tanpa memuat konfigurasi halaman yang di-lazy-load.

export interface MasterPaths {
  list: string;
  create: string;
  /** Memakai placeholder `:id`. */
  edit: string;
  show: string;
}

/** Master umum: /common/x, /common/xCreate, /common/xEdit/:id, /common/xShow/:id. */
const common = (k: string): MasterPaths => ({
  list: `/common/${k}`,
  create: `/common/${k}Create`,
  edit: `/common/${k}Edit/:id`,
  show: `/common/${k}Show/:id`,
});

/** Customer/supplier/vehicle: /x, /x/create, /x/edit/:id, /x/show/:id. */
const crud = (k: string): MasterPaths => ({
  list: `/${k}`,
  create: `/${k}/create`,
  edit: `/${k}/edit/:id`,
  show: `/${k}/show/:id`,
});

export const MASTER_PATHS = {
  brand: common('brand'),
  model: common('model'),
  type: common('type'),
  ccunit: common('ccunit'),
  color: common('color'),
  jenis: common('jenis'),
  satuan: common('satuan'),
  rak: common('rak'),
  customer: crud('customer'),
  supplier: crud('supplier'),
  vehicle: crud('vehicle'),
  // Manajemen stok: /manajemen_stok, /manajemen_stok/create, /manajemen_stok/edit/:id, /manajemen_stok/show/:id
  parts: crud('manajemen_stok'),
  // Manajemen pekerjaan: URL lama tidak punya halaman detail; *_show ditambahkan aplikasi baru.
  kategori: {
    list: '/manajemen_pekerjaan/kategori_pekerjaan',
    create: '/manajemen_pekerjaan/baru_kategori_pekerjaan',
    edit: '/manajemen_pekerjaan/kategori_pekerjaan_edit/:id',
    show: '/manajemen_pekerjaan/kategori_pekerjaan_show/:id',
  },
  pekerjaan: {
    list: '/manajemen_pekerjaan/pekerjaan',
    create: '/manajemen_pekerjaan/pekerjaan_baru',
    edit: '/manajemen_pekerjaan/pekerjaan_edit/:id',
    show: '/manajemen_pekerjaan/pekerjaan_show/:id',
  },
} satisfies Record<string, MasterPaths>;

export type MasterKey = keyof typeof MASTER_PATHS;
export const MASTER_KEYS = Object.keys(MASTER_PATHS) as MasterKey[];
