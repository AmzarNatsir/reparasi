import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { LOGIN_FAILED_MESSAGE } from '@reparasi/shared';
import { buildApp } from '../src/app';
import { hashPassword, verifyPassword } from '../src/lib/password';
import { TEST_USER, createClient, seedTestUser } from './helpers';

let app: FastifyInstance;

beforeAll(async () => {
  await seedTestUser();
  app = await buildApp();
});
afterAll(async () => {
  await app.close();
});

describe('auth (FR-AUTH-01..04, FR-AUTH-07)', () => {
  it('menolak login tanpa token CSRF', async () => {
    const res = await createClient(app).request({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: TEST_USER.email, password: TEST_USER.password },
      csrf: false,
    });
    expect(res.statusCode).toBe(403);
  });

  it('validasi field kosong dengan pesan lama', async () => {
    const res = await createClient(app).login('', '');
    expect(res.statusCode).toBe(422);
    expect(res.json().errors).toEqual({
      email: ['Email wajib diisi'],
      password: ['Password wajib diisi'],
    });
  });

  it.each([
    ['password salah', TEST_USER.email, 'salah'],
    ['email tidak terdaftar', 'tidak-ada@test.local', TEST_USER.password],
  ])('%s -> 401 "%s"', async (_label, email, password) => {
    const res = await createClient(app).login(email, password);
    expect(res.statusCode).toBe(401);
    expect(res.json().message).toBe(LOGIN_FAILED_MESSAGE);
  });

  it('login dengan hash $2y$ dari Laravel, lalu me, lalu logout', async () => {
    const client = createClient(app);

    expect((await client.request({ method: 'GET', url: '/api/auth/me' })).statusCode).toBe(401);

    const login = await client.login();
    expect(login.statusCode).toBe(200);
    expect(login.json().user).toEqual({ id: TEST_USER.id, name: TEST_USER.name, email: TEST_USER.email });

    const me = await client.request({ method: 'GET', url: '/api/auth/me' });
    expect(me.statusCode).toBe(200);
    expect(me.json().user.email).toBe(TEST_USER.email);

    expect((await client.request({ method: 'POST', url: '/api/auth/logout' })).statusCode).toBe(200);
    expect((await client.request({ method: 'GET', url: '/api/auth/me' })).statusCode).toBe(401);
  });

  it('cookie session httpOnly + SameSite=Lax', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/auth/csrf' });
    const cookie = res.cookies[0];
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe('Lax');
  });
});

describe('password (kompatibilitas aplikasi lama)', () => {
  it('hash baru memakai prefix $2y$ dan bisa diverifikasi', async () => {
    const hash = await hashPassword('password-baru');
    expect(hash.startsWith('$2y$12$')).toBe(true);
    expect(await verifyPassword('password-baru', hash)).toBe(true);
    expect(await verifyPassword('lain', hash)).toBe(false);
  });

  it('hash kosong/rusak tidak melempar error', async () => {
    expect(await verifyPassword('x', '')).toBe(false);
    expect(await verifyPassword('x', 'bukan-hash')).toBe(false);
  });
});
