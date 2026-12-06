import { and, isNull, ne, type SQL } from 'drizzle-orm';
import type { MySqlColumn } from 'drizzle-orm/mysql-core';

/**
 * Kolom soft delete tabel master.
 *  - `crud` tidak ada di sebagian tabel (mis. kategori/pekerjaan).
 *  - `deletedAt` dipakai tabel yang di aplikasi lama memakai SoftDeletes Laravel (mis. tb_ms_parts).
 */
export interface SoftDeleteColumns {
  userDel: MySqlColumn;
  crud?: MySqlColumn;
  deletedAt?: MySqlColumn;
}

/**
 * Filter "data aktif" untuk tabel master yang memakai kolom audit (PRD §5.4, B14).
 * Aplikasi lama memakai beberapa penanda berbeda (`user_del`, `crud = 'D'`, `deleted_at`);
 * data dianggap terhapus jika SALAH SATUNYA menandai terhapus.
 */
export function masterActive(table: SoftDeleteColumns): SQL {
  const conds = [
    isNull(table.userDel),
    table.crud ? ne(table.crud, 'D') : undefined,
    table.deletedAt ? isNull(table.deletedAt) : undefined,
  ];
  return and(...conds) as SQL;
}
