import { sql } from 'drizzle-orm';
import type { Tx } from '../db/client';
import { AppError } from './errors';

/**
 * Penomoran kode dokumen/master. Port `GenerateOid` dengan perbaikan B6:
 *  - nomor = angka TERBESAR setelah '-' + 1. Kode lama memakai substr 3 digit dari record terakhir,
 *    sehingga setelah INV-1000 nomor berputar ke INV-101 dan menghasilkan ratusan nomor dobel.
 *  - padding minimal 3 digit (INV-1000, INV-1001, ...).
 *  - dibaca dengan FOR UPDATE di dalam transaksi supaya penyimpanan bersamaan tidak dapat nomor sama.
 *  - ditolak jika kode melebihi panjang kolom (mis. varchar(6) -> maksimal PR-999), bukan terpotong diam-diam.
 *
 * Kode milik data yang sudah dihapus tetap dihitung, jadi tidak pernah dipakai ulang.
 * Kode dobel di data lama tidak memengaruhi: nomor baru selalu lebih besar dari SEMUA nomor yang ada.
 *
 * WAJIB dipanggil di dalam `transaction(...)` yang juga melakukan INSERT, lalu `assertUniqueCode`.
 */
export const CODE_SPECS = {
  brand: { table: 'tb_com_brand', column: 'oid_brand', prefix: 'BR-', maxLength: 10 },
  model: { table: 'tb_com_model', column: 'oid_model', prefix: 'ML-', maxLength: 10 },
  type: { table: 'tb_com_type', column: 'oid_type', prefix: 'TU-', maxLength: 10 },
  ccunit: { table: 'tb_com_ccunit', column: 'oid_ccunit', prefix: 'CC-', maxLength: 10 },
  color: { table: 'tb_com_color', column: 'oid_color', prefix: 'CL-', maxLength: 10 },
  jenis: { table: 'tb_com_jenis', column: 'oid_jenis', prefix: 'JS-', maxLength: 10 },
  satuan: { table: 'tb_com_satuan', column: 'oid_satuan', prefix: 'ST-', maxLength: 10 },
  customer: { table: 'tb_ms_customer', column: 'oid_customer', prefix: 'CS-', maxLength: 10 },
  supplier: { table: 'tb_ms_supplier', column: 'oid_supplier', prefix: 'SP-', maxLength: 10 },
  vehicle: { table: 'tb_ms_vehicle', column: 'oid_vehicle', prefix: 'VH-', maxLength: 10 },
  part: { table: 'tb_ms_parts', column: 'oid_part', prefix: 'PR-', maxLength: 10 },
  po: { table: 'tb_purchase_order', column: 'po_number', prefix: 'PO-', maxLength: 30 },
  receive: { table: 'tb_receive', column: 'nomor_receive', prefix: 'RV-', maxLength: 30 },
  service: { table: 'tb_service', column: 'no_service', prefix: 'INV-', maxLength: 50 },
} as const;

export type CodeKind = keyof typeof CODE_SPECS;

export function formatCode(prefix: string, n: number): string {
  return prefix + String(n).padStart(3, '0');
}

/**
 * Pengaman terakhir: dipanggil SETELAH insert, masih di dalam transaksi yang sama.
 * Jika kode ternyata dipakai baris lain (mis. aplikasi lama menyimpan bersamaan tanpa lock),
 * transaksi dibatalkan dengan 409 sehingga data baru tidak pernah tersimpan dengan kode dobel.
 */
export async function assertUniqueCode(tx: Tx, kind: CodeKind, code: string): Promise<void> {
  const { table, column } = CODE_SPECS[kind];
  const [rows] = (await tx.execute(
    sql`SELECT COUNT(*) AS n FROM ${sql.raw(`\`${table}\``)} WHERE ${sql.raw(`\`${column}\``)} = ${code}`,
  )) as unknown as [Array<{ n: number | string }>];
  if (Number(rows[0]?.n ?? 0) !== 1) {
    throw new AppError(409, `Kode ${code} bentrok dengan data lain. Silakan simpan ulang.`);
  }
}

/** Sisa nomor yang masih muat di kolom kode (mis. varchar(6) -> sampai XX-999). */
export function codeCapacity(kind: CodeKind): number {
  const { prefix, maxLength } = CODE_SPECS[kind];
  return 10 ** (maxLength - prefix.length) - 1;
}

export async function nextCode(tx: Tx, kind: CodeKind): Promise<string> {
  const { table, column, prefix, maxLength } = CODE_SPECS[kind];
  // Nama tabel/kolom/prefix berasal dari konstanta di atas (bukan input pengguna).
  const [rows] = (await tx.execute(
    sql.raw(
      `SELECT MAX(CAST(SUBSTRING_INDEX(\`${column}\`, '-', -1) AS UNSIGNED)) AS n
         FROM \`${table}\`
        WHERE \`${column}\` LIKE '${prefix}%'
        FOR UPDATE`,
    ),
  )) as unknown as [Array<{ n: number | string | null }>];
  const code = formatCode(prefix, Number(rows[0]?.n ?? 0) + 1);
  if (code.length > maxLength) {
    throw new AppError(
      409,
      `Nomor ${prefix}xxx sudah mencapai batas kolom (${maxLength} karakter). Hubungi admin untuk memperlebar kolom ${table}.${column}.`,
    );
  }
  return code;
}
