// URL penerimaan sama dengan aplikasi lama (PRD §7). Modul kecil tanpa dependensi untuk router.
export const RECEIVE_PATHS = {
  list: '/penerimaan/daftar',
  create: '/penerimaan/baru',
  /** Aplikasi lama: modal; sekarang halaman. */
  detail: '/penerimaan/detail/:id',
} as const;

export const receiveDetailPath = (id: number) => RECEIVE_PATHS.detail.replace(':id', String(id));
/** Form penerimaan dengan PO sudah terpilih. */
export const receiveCreateForPo = (poId: number) => `${RECEIVE_PATHS.create}?po=${poId}`;
