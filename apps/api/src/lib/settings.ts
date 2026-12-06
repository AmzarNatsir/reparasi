import { asc, eq, sql } from 'drizzle-orm';
import type { PpnMargin, PpnMarginInput } from '@reparasi/shared';
import { db, transaction, type DbOrTx } from '../db/client';
import { setPpnMarginHargaJual as t } from '../db/schema';
import { nowWita } from './time';

/**
 * Pengaturan PPN & margin harga jual (FR-SET-01). Port trait `GetData` + PengaturanController.
 *  - Satu baris saja; yang dipakai adalah baris PERTAMA (id terkecil), sama dengan `PpnMarginModel::first()`.
 *  - Tabel kosong -> PPN 0 dan margin 0 (BR-10).
 *  - Nilai dalam persen penuh (B4).
 */
export async function getPpnMargin(conn: DbOrTx = db): Promise<PpnMargin> {
  const [row] = await conn
    .select({ ppn: t.ppn, margin: t.margin, createdAt: t.createdAt, updatedAt: t.updatedAt })
    .from(t)
    .orderBy(asc(t.id))
    .limit(1);
  if (!row) return { ppn: 0, margin: 0, configured: false, updatedAt: null };
  return {
    ppn: Number(row.ppn ?? 0),
    margin: Number(row.margin ?? 0),
    configured: true,
    updatedAt: row.updatedAt ?? row.createdAt ?? null,
  };
}

/** Simpan: ubah baris pertama bila ada, buat baru bila belum (sama dengan aplikasi lama). */
export async function savePpnMargin(input: PpnMarginInput): Promise<PpnMargin> {
  await transaction(async (tx) => {
    // Kunci baris pertama supaya dua penyimpanan bersamaan tidak membuat dua baris.
    const [rows] = (await tx.execute(
      sql`SELECT id FROM set_ppn_margin_harga_jual ORDER BY id LIMIT 1 FOR UPDATE`,
    )) as unknown as [Array<{ id: number }>];
    const now = nowWita();
    const first = rows[0];
    if (first) {
      await tx
        .update(t)
        .set({ ppn: input.ppn, margin: input.margin, updatedAt: now })
        .where(eq(t.id, first.id));
    } else {
      await tx.insert(t).values({ ppn: input.ppn, margin: input.margin, createdAt: now, updatedAt: now });
    }
  });
  return getPpnMargin();
}
