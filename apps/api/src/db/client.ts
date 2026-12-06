import mysql from 'mysql2/promise';
import { drizzle } from 'drizzle-orm/mysql2';
import { env } from '../env';
import * as schema from './schema';
import * as relations from './relations';

export const pool = mysql.createPool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.DB_NAME,
  connectionLimit: 10,
  // WITA. Kolom DATE/DATETIME/TIMESTAMP dikembalikan sebagai string apa adanya (tanpa geseran zona waktu).
  timezone: '+08:00',
  dateStrings: true,
  // DECIMAL dikembalikan sebagai number (rupiah penuh aman untuk number).
  decimalNumbers: true,
  charset: 'utf8mb4_unicode_ci',
});

// Samakan zona waktu sesi MySQL dengan aplikasi, apa pun setting server.
pool.on('connection', (conn) => {
  conn.query("SET time_zone = '+08:00'");
});

export const db = drizzle(pool, { schema: { ...schema, ...relations }, mode: 'default' });
export type Db = typeof db;
/** Transaksi Drizzle (parameter callback db.transaction). */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
/** Bisa dipakai di dalam maupun di luar transaksi. */
export type DbOrTx = Db | Tx;

const RETRYABLE = new Set(['ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT']);

function isRetryable(err: unknown): boolean {
  for (let e: unknown = err; e && typeof e === 'object'; e = (e as { cause?: unknown }).cause) {
    if (RETRYABLE.has(String((e as { code?: unknown }).code))) return true;
  }
  return false;
}

/**
 * db.transaction yang diulang bila InnoDB membatalkannya karena deadlock.
 * Penomoran (`SELECT … FOR UPDATE` lalu INSERT) bisa deadlock saat dua transaksi memegang gap lock yang sama;
 * MySQL membatalkan salah satunya, dan pengulangan membaca nomor terbaru sehingga hasilnya tetap unik.
 */
export async function transaction<T>(fn: (tx: Tx) => Promise<T>, attempts = 5): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await db.transaction(fn);
    } catch (err) {
      if (i >= attempts || !isRetryable(err)) throw err;
      await new Promise((r) => setTimeout(r, 10 * i + Math.random() * 20));
    }
  }
}
