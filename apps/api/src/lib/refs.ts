import { and, eq } from 'drizzle-orm';
import type { MySqlColumn, MySqlTable } from 'drizzle-orm/mysql-core';
import { db } from '../db/client';
import { AppError } from './errors';
import { masterActive, type SoftDeleteColumns } from './softDelete';

/** Pastikan data rujukan (lewat id) ada dan belum dihapus; jika tidak -> 422 pada field terkait. */
export async function assertActiveRef(opts: {
  table: MySqlTable;
  id: MySqlColumn;
  /** Tanpa softDelete = cukup ada (mis. rak, tidak punya kolom soft delete). */
  softDelete?: SoftDeleteColumns;
  value: number;
  field: string;
  label: string;
}): Promise<void> {
  const [row] = await db
    .select({ id: opts.id })
    .from(opts.table)
    .where(and(opts.softDelete ? masterActive(opts.softDelete) : undefined, eq(opts.id, opts.value)))
    .limit(1);
  if (!row) {
    throw new AppError(422, 'Data yang dikirim tidak valid', {
      [opts.field]: [`${opts.label} tidak ditemukan atau sudah dihapus`],
    });
  }
}
