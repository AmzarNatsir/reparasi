import type { SQL } from 'drizzle-orm';
import type { DbOrTx } from '../db/client';

/** Jalankan SQL mentah dan kembalikan baris hasilnya (mysql2 mengembalikan [rows, fields]). */
export async function rows<T>(conn: DbOrTx, query: SQL): Promise<T[]> {
  const [r] = (await conn.execute(query)) as unknown as [T[]];
  return r;
}
