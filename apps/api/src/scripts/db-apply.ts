/**
 * Jalankan file SQL di apps/api/db/migrations yang belum pernah dijalankan (PRD §5.4).
 *
 *   pnpm --filter @reparasi/api db:apply              # database dari DB_NAME (dev/test)
 *   pnpm --filter @reparasi/api db:apply --dry-run    # hanya tampilkan yang akan dijalankan
 *   NODE_ENV=production ... db:apply --confirm-production   # produksi: wajib flag eksplisit + backup dulu
 *
 * Catatan:
 *  - File dicatat di tabel `app_schema_migrations` (nama + checksum). File yang sudah dijalankan
 *    lalu diubah isinya akan ditolak (checksum beda) supaya tidak ada perubahan skema diam-diam.
 *  - ALTER TABLE di MySQL melakukan commit otomatis; satu file dijalankan utuh lalu dicatat.
 *  - Tabel lama TIDAK pernah dibuat/dihapus oleh skrip ini; isi file SQL ditinjau manual.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import mysql from 'mysql2/promise';

const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');
const env = process.env;
const database = env.DB_NAME ?? '';

if (!database) fail('DB_NAME belum diisi.');
if (database === 'db_reparasi' && (env.NODE_ENV !== 'production' || !args.has('--confirm-production'))) {
  fail(
    'Menulis ke db_reparasi hanya boleh dengan NODE_ENV=production dan flag --confirm-production (setelah backup).',
  );
}

const dir = path.resolve(import.meta.dirname, '../../db/migrations');
const files = fs
  .readdirSync(dir)
  .filter((f) => /^\d{4}_.+\.sql$/.test(f))
  .sort();

const conn = await mysql.createConnection({
  host: env.DB_HOST,
  port: Number(env.DB_PORT ?? 3306),
  user: env.DB_USER,
  password: env.DB_PASSWORD ?? '',
  database,
  multipleStatements: true,
});

try {
  await conn.query(`CREATE TABLE IF NOT EXISTS app_schema_migrations (
      name VARCHAR(255) NOT NULL PRIMARY KEY,
      checksum CHAR(64) NOT NULL,
      applied_at DATETIME NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  const [rows] = (await conn.query('SELECT name, checksum FROM app_schema_migrations')) as unknown as [
    Array<{ name: string; checksum: string }>,
  ];
  const applied = new Map(rows.map((r) => [r.name, r.checksum]));

  let count = 0;
  for (const file of files) {
    const sqlText = fs.readFileSync(path.join(dir, file), 'utf8');
    const checksum = crypto.createHash('sha256').update(sqlText).digest('hex');
    const done = applied.get(file);
    if (done) {
      if (done !== checksum) fail(`${file} sudah dijalankan tetapi isinya berubah. Buat file migrasi baru.`);
      continue;
    }
    console.log(`${dryRun ? '[dry-run] ' : ''}menjalankan ${file} -> ${database}`);
    if (!dryRun) {
      await conn.query(sqlText);
      await conn.query(
        'INSERT INTO app_schema_migrations (name, checksum, applied_at) VALUES (?, ?, NOW())',
        [file, checksum],
      );
    }
    count++;
  }
  console.log(
    count === 0 ? 'Tidak ada migrasi baru.' : `${count} migrasi ${dryRun ? 'akan' : 'sudah'} dijalankan.`,
  );
} finally {
  await conn.end();
}

function fail(message: string): never {
  console.error(`db:apply ditolak: ${message}`);
  process.exit(1);
}
