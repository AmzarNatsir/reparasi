// URL service sama dengan aplikasi lama (PRD §7). Modul kecil tanpa dependensi untuk router.
export const SERVICE_PATHS = {
  list: '/service/daftar',
  create: '/service/baru',
  /** Aplikasi lama: modal; sekarang halaman. */
  detail: '/service/detail/:id',
} as const;

export const serviceDetailPath = (id: number) => SERVICE_PATHS.detail.replace(':id', String(id));
export const servicePrintUrl = (id: number) => `/api/service/${id}/print`;
