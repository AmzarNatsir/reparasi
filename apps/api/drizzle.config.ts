import { defineConfig } from 'drizzle-kit';

// Skema database dikelola oleh database lama, BUKAN oleh drizzle (PRD §5.4).
// Yang boleh: `drizzle-kit pull` ke database dev. Yang dilarang: push/migrate ke db_reparasi.
const database = process.env.DB_NAME ?? 'db_reparasi_dev';
if (database === 'db_reparasi') {
  throw new Error('drizzle-kit ke db_reparasi ditolak. Gunakan db_reparasi_dev.');
}

export default defineConfig({
  dialect: 'mysql',
  out: './drizzle',
  schema: './src/db/schema.ts',
  dbCredentials: {
    host: process.env.DB_HOST ?? 'db',
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? 'reparasi',
    password: process.env.DB_PASSWORD ?? 'reparasi',
    database,
  },
});
