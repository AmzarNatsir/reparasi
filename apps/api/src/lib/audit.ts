import { nowWita } from './time';

// Kolom audit tabel master (BR-11). Eloquent dulu mengisi timestamp otomatis; sekarang diisi di sini.
// `withCrud: false` untuk tabel tanpa kolom crud (tb_set_kategori_pekerjaan, tb_set_pekerjaan).

export function auditInsert(userId: number, withCrud = true) {
  const now = nowWita();
  return { ...(withCrud ? { crud: 'I' } : {}), userAt: userId, createdAt: now, updatedAt: now };
}

export function auditUpdate(userId: number, withCrud = true) {
  return { ...(withCrud ? { crud: 'U' } : {}), userUp: userId, updatedAt: nowWita() };
}

/** Soft delete master: isi user_del DAN crud='D' agar tersembunyi di kedua jenis filter aplikasi lama (B14). */
export function auditSoftDelete(userId: number, withCrud = true) {
  return { ...(withCrud ? { crud: 'D' } : {}), userDel: userId, updatedAt: nowWita() };
}
