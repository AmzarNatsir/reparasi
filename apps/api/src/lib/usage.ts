import { sql, type SQL } from 'drizzle-orm';
import type { MySqlColumn } from 'drizzle-orm/mysql-core';
import { outer } from './codeRef';

/**
 * Hitung berapa data lain yang MEMAKAI satu baris master (untuk validasi hapus).
 *
 * Kolom rujukan bisa berupa kode (mis. tb_com_model.oid_brand -> tb_com_brand.oid_brand)
 * atau id (mis. tb_ms_parts.id_brand -> tb_com_brand.id).
 */
export interface UsageRef {
  /** Nama pemakai untuk pesan, mis. "model", "part". */
  label: string;
  count: SQL<number>;
}

/**
 * Data pemakai yang dihitung:
 *  master = belum dihapus (user_del IS NULL dan crud <> 'D')
 *  deletedAt = belum dihapus (deleted_at IS NULL, SoftDeletes Laravel: part, PO, penerimaan)
 *  userDel   = belum dihapus (user_del IS NULL; tabel tanpa kolom crud: kategori/pekerjaan)
 *  all    = semua baris, termasuk yang sudah dihapus (dipakai bila master dihapus PERMANEN, mis. rak)
 */
type ActiveRule = 'master' | 'deletedAt' | 'userDel' | 'all';

const ACTIVE: Record<ActiveRule, string> = {
  master: " AND u.`user_del` IS NULL AND u.`crud` <> 'D'",
  deletedAt: ' AND u.`deleted_at` IS NULL',
  userDel: ' AND u.`user_del` IS NULL',
  all: '',
};

export function usedBy(
  label: string,
  table: string,
  column: string,
  /** Kolom di tabel master yang dirujuk (kode atau id). */
  key: MySqlColumn,
  active: ActiveRule,
): UsageRef {
  // Nama tabel/kolom berasal dari konstanta di kode (bukan input pengguna).
  return {
    label,
    count: sql<number>`(SELECT COUNT(*) FROM ${sql.raw(`\`${table}\``)} u WHERE u.${sql.raw(`\`${column}\``)} = ${outer(key)}${sql.raw(ACTIVE[active])})`,
  };
}
