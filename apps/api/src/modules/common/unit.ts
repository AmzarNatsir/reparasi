import { sql, type SQL } from 'drizzle-orm';
import type { MySqlColumn } from 'drizzle-orm/mysql-core';
import { outer } from '../../lib/codeRef';

/**
 * Nama unit "Brand Model Type" dari baris tb_com_type (kolom "Unit" di daftar kendaraan lama).
 * Brand/Model diambil dari baris kanonik (id terbesar) untuk kodenya, sama dengan Eloquent lama.
 */
function unitFromTypeAlias(alias: string): SQL<string | null> {
  const t = sql.raw(alias);
  return sql<string | null>`NULLIF(TRIM(CONCAT_WS(' ',
    (SELECT b.brand_name FROM tb_com_brand b WHERE b.id = (SELECT MAX(b2.id) FROM tb_com_brand b2 WHERE b2.oid_brand = ${t}.oid_brand)),
    (SELECT m.model_name FROM tb_com_model m WHERE m.id = (SELECT MAX(m2.id) FROM tb_com_model m2 WHERE m2.oid_model = ${t}.oid_model)),
    ${t}.type_name)), '')`;
}

/** Untuk query dari tb_com_type (label dropdown type). */
export const unitNameOfTypeRow: SQL<string | null> = unitFromTypeAlias('`tb_com_type`');

/** Untuk query dari tabel lain yang menyimpan kode type (mis. tb_ms_vehicle.oid_type). */
export function unitNameByTypeCode(oidType: MySqlColumn): SQL<string | null> {
  return sql<string | null>`(SELECT ${unitFromTypeAlias('ut')} FROM tb_com_type ut
    WHERE ut.id = (SELECT MAX(ut2.id) FROM tb_com_type ut2 WHERE ut2.oid_type = ${outer(oidType)}))`;
}
