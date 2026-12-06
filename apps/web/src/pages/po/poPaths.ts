// URL pemesanan sama dengan aplikasi lama (PRD §7). Modul kecil tanpa dependensi untuk router.
export const PO_PATHS = {
  list: '/pemesanan/daftar',
  create: '/pemesanan/baru',
  /** `:ref` = token terenkripsi (format link lama) atau id angka. */
  items: '/pemesanan/tambahItem/:ref',
  /** URL lama halaman ubah item; diarahkan ke halaman item PO-nya. */
  editItem: '/pemesanan/editItem/:itemId',
  detail: '/pemesanan/detail/:id',
} as const;

export const poItemsPath = (ref: string) => PO_PATHS.items.replace(':ref', encodeURIComponent(ref));
export const poDetailPath = (id: number) => PO_PATHS.detail.replace(':id', String(id));
export const poPrintUrl = (id: number) => `/api/po/${id}/print`;
