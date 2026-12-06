import type { FastifyInstance, InjectOptions, LightMyRequestResponse } from 'fastify';
import { pool } from '../src/db/client';
import { SESSION_COOKIE } from '../src/plugins/security';
import laravelBcrypt from './fixtures/laravel-bcrypt.json';

/** Semua test yang menulis data HARUS memastikan ini dulu. */
export function assertTestDatabase() {
  if (process.env.DB_NAME !== 'db_reparasi_test') {
    throw new Error(`Test hanya boleh berjalan di db_reparasi_test (sekarang: ${process.env.DB_NAME})`);
  }
}

/** Kosongkan tabel di db_reparasi_test. Satu koneksi khusus supaya FOREIGN_KEY_CHECKS=0 berlaku. */
export async function truncate(...tables: string[]) {
  assertTestDatabase();
  const conn = await pool.getConnection();
  try {
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const t of tables) {
      if (!/^[a-z_]+$/.test(t)) throw new Error(`Nama tabel tidak valid: ${t}`);
      await conn.query(`TRUNCATE TABLE \`${t}\``);
    }
  } finally {
    await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    conn.release();
  }
}

/** User dengan hash $2y$ asli dari PHP password_hash (fixture). */
export const TEST_USER = {
  id: 1,
  name: 'Admin Test',
  email: 'admin@test.local',
  password: laravelBcrypt.password,
  hash: laravelBcrypt.hash,
};

export async function seedTestUser() {
  await truncate('users');
  await pool.query(
    'INSERT INTO users (id, name, email, password, created_at, updated_at) VALUES (?, ?, ?, ?, NOW(), NOW())',
    [TEST_USER.id, TEST_USER.name, TEST_USER.email, TEST_USER.hash],
  );
}

/** Klien kecil di atas app.inject yang menyimpan cookie session dan token CSRF, seperti browser. */
export function createClient(app: FastifyInstance) {
  let cookie = '';
  let csrf = '';

  async function request(opts: InjectOptions & { csrf?: boolean }): Promise<LightMyRequestResponse> {
    const { csrf: withCsrf = true, ...rest } = opts;
    const headers: Record<string, string> = { ...(rest.headers as Record<string, string>) };
    if (cookie) headers.cookie = cookie;
    if (withCsrf && csrf) headers['x-csrf-token'] = csrf;

    const res = await app.inject({ ...rest, headers });
    const setCookie = res.cookies.find((c) => c.name === SESSION_COOKIE);
    // res.cookies sudah di-decode; nilai secure-session mengandung ';' sehingga harus di-encode lagi.
    if (setCookie) {
      cookie = setCookie.value ? `${SESSION_COOKIE}=${encodeURIComponent(setCookie.value)}` : '';
    }
    return res;
  }

  return {
    request,
    async fetchCsrf() {
      const res = await request({ method: 'GET', url: '/api/auth/csrf' });
      csrf = res.json<{ token: string }>().token;
      return csrf;
    },
    async login(email = TEST_USER.email, password = TEST_USER.password) {
      await this.fetchCsrf();
      return request({ method: 'POST', url: '/api/auth/login', payload: { email, password } });
    },
  };
}
