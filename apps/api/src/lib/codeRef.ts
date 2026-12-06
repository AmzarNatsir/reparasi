import { SQL, sql } from 'drizzle-orm';
import { getTableConfig, type MySqlColumn, type MySqlTable } from 'drizzle-orm/mysql-core';

/**
 * Relasi lewat KODE (mis. tb_com_model.oid_brand -> tb_com_brand.oid_brand).
 *
 * Data lama punya kode dobel (PRD B6): satu kode bisa dipakai beberapa baris. Eloquent `belongsTo`
 * di aplikasi lama memetakan kode ke baris TERAKHIR yang ditemukan (id terbesar, termasuk yang sudah dihapus),
 * jadi perilaku itu ditiru di sini supaya tampilan sama dengan aplikasi lama. Baris itu disebut "kanonik".
 */
export interface CodeTarget {
  table: MySqlTable;
  code: MySqlColumn;
  label: MySqlColumn;
}

function ident(name: string) {
  return sql.raw(`\`${name.replace(/`/g, '')}\``);
}

/**
 * Kolom luar ditulis lengkap `tabel`.`kolom`. Drizzle menulis kolom tanpa nama tabel pada query satu tabel,
 * sehingga di dalam subquery `x.kode = kode` akan terbaca sebagai kolom subquery itu sendiri.
 */
export function outer(expr: SQL | MySqlColumn): SQL | MySqlColumn {
  if (expr instanceof SQL) return expr;
  return sql`${ident(getTableConfig(expr.table).name)}.${ident(expr.name)}`;
}

function parts(target: CodeTarget) {
  return {
    table: ident(getTableConfig(target.table).name),
    code: ident(target.code.name),
    label: ident(target.label.name),
  };
}

/** id baris kanonik untuk kode `codeExpr` (NULL jika kode tidak ada). */
export function canonicalIdSql(target: CodeTarget, codeExpr: SQL | MySqlColumn): SQL<number | null> {
  const p = parts(target);
  return sql<number | null>`(SELECT MAX(x.id) FROM ${p.table} x WHERE x.${p.code} = ${outer(codeExpr)})`;
}

/** Label baris kanonik. */
export function canonicalLabelSql(target: CodeTarget, codeExpr: SQL | MySqlColumn): SQL<string | null> {
  const p = parts(target);
  return sql<
    string | null
  >`(SELECT y.${p.label} FROM ${p.table} y WHERE y.id = ${canonicalIdSql(target, outer(codeExpr))})`;
}
