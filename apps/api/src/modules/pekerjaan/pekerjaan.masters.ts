import { eq, sql } from 'drizzle-orm';
import type { KategoriPekerjaan, KategoriPekerjaanInput, Pekerjaan, PekerjaanInput } from '@reparasi/shared';
import { tbSetKategoriPekerjaan as kat, tbSetPekerjaan as pek } from '../../db/schema';
import { outer } from '../../lib/codeRef';
import { defineMaster } from '../../lib/master';
import { assertActiveRef } from '../../lib/refs';
import { usedBy } from '../../lib/usage';

// Port ManajemenPekerjaanController (FR-JOB-*). Kedua tabel tidak punya kolom `crud`:
// data aktif = user_del IS NULL.
//
// Perbedaan yang disengaja:
//  - Kategori: lama dihapus permanen bila tidak dipakai; sekarang soft delete (user_del), tetap ditolak bila dipakai.
//  - Pekerjaan: lama "hapus" = menonaktifkan (aktif = 2). Sekarang status Aktif/Nonaktif diatur di form ubah,
//    dan tombol Hapus benar-benar menghapus (soft delete) — ditolak bila sudah dipakai di service.

const AKTIF = 1;
const NONAKTIF = 2;

// --- Kategori pekerjaan --------------------------------------------------------------------
export const kategoriPekerjaanMaster = defineMaster<KategoriPekerjaan, KategoriPekerjaanInput>({
  label: 'Kategori pekerjaan',
  table: kat,
  id: kat.id,
  audit: 'full',
  softDelete: { userDel: kat.userDel },
  select: {
    id: kat.id,
    kategoriPekerjaan: kat.kategoriPekerjaan,
    createdAt: kat.createdAt,
    updatedAt: kat.updatedAt,
  },
  search: [kat.kategoriPekerjaan],
  nameOf: (r) => r.kategoriPekerjaan,
  usage: [usedBy('pekerjaan', 'tb_set_pekerjaan', 'kategori_id', kat.id, 'userDel')],
  toValues: async (i) => ({ kategoriPekerjaan: i.kategoriPekerjaan }),
  options: { label: kat.kategoriPekerjaan },
});

// --- Pekerjaan & jasa ----------------------------------------------------------------------
const kategoriName = sql<
  string | null
>`(SELECT k.kategori_pekerjaan FROM tb_set_kategori_pekerjaan k WHERE k.id = ${outer(pek.kategoriId)})`;

export const pekerjaanMaster = defineMaster<Pekerjaan, PekerjaanInput>({
  label: 'Pekerjaan',
  table: pek,
  id: pek.id,
  audit: 'full',
  softDelete: { userDel: pek.userDel },
  select: {
    id: pek.id,
    kategoriId: pek.kategoriId,
    kategoriPekerjaan: kategoriName,
    namaPekerjaan: pek.namaPekerjaan,
    biaya: pek.biaya,
    aktif: pek.aktif,
    createdAt: pek.createdAt,
    updatedAt: pek.updatedAt,
  },
  // Daftar lama diurutkan id menurun (pekerjaan terbaru di atas).
  order: 'desc',
  search: [pek.namaPekerjaan, kategoriName],
  nameOf: (r) => r.namaPekerjaan,
  usage: [usedBy('service', 'tb_service_pekerjaan', 'pekerjaan_id', pek.id, 'all')],
  toValues: async (i) => {
    await assertActiveRef({
      table: kat,
      id: kat.id,
      softDelete: { userDel: kat.userDel },
      value: i.kategoriId,
      field: 'kategoriId',
      label: 'Kategori pekerjaan',
    });
    return {
      kategoriId: i.kategoriId,
      namaPekerjaan: i.namaPekerjaan,
      biaya: i.biaya,
      aktif: i.aktif ? AKTIF : NONAKTIF,
    };
  },
  map: (r) => ({ ...r, biaya: Number(r.biaya), aktif: Number(r.aktif) === AKTIF }) as Pekerjaan,
  options: {
    label: pek.namaPekerjaan,
    // Pilihan jasa untuk service hanya pekerjaan AKTIF (FR-JOB-04); ?semua=1 untuk semua.
    filter: async (q) => (q.semua === '1' ? undefined : eq(pek.aktif, AKTIF)),
  },
});
