import { z } from 'zod';

const boolFromString = z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().positive().default(3000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().positive().default(3306),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string().default(''),
  DB_NAME: z.string().min(1),

  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET minimal 32 karakter'),
  SESSION_TTL_HOURS: z.coerce.number().positive().default(8),
  /** Default: true di produksi. Set false hanya jika belum ada HTTPS. */
  COOKIE_SECURE: boolFromString.optional(),

  ID_CIPHER_SECRET: z.string().min(1),
  ID_CIPHER_IV: z.string().min(1),

  LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(5),
  UPLOAD_DIR: z.string().default('storage/parts'),
  WEB_DIST: z.string().optional(),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Konfigurasi .env tidak valid:\n' + z.prettifyError(parsed.error));
  process.exit(1);
}

export const env = {
  ...parsed.data,
  COOKIE_SECURE: parsed.data.COOKIE_SECURE ?? parsed.data.NODE_ENV === 'production',
};

// Pengaman PRD §5.4: database asli hanya boleh dipakai di produksi.
if (env.NODE_ENV !== 'production' && env.DB_NAME === 'db_reparasi') {
  console.error(
    `DB_NAME=db_reparasi ditolak pada NODE_ENV=${env.NODE_ENV}. Gunakan db_reparasi_dev / db_reparasi_test.`,
  );
  process.exit(1);
}
