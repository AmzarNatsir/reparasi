import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app';
import { pool } from '../src/db/client';
import { createClient, seedTestUser, truncate } from './helpers';

let app: FastifyInstance;
let client: ReturnType<typeof createClient>;

beforeAll(async () => {
  await seedTestUser();
  app = await buildApp();
  client = createClient(app);
  expect((await client.login()).statusCode).toBe(200);
});
afterAll(async () => {
  await app.close();
});
beforeEach(async () => {
  await truncate('set_ppn_margin_harga_jual');
});

const URL = '/api/pengaturan/ppn-margin';
const get = () => client.request({ method: 'GET', url: URL });
const put = (payload: object) => client.request({ method: 'PUT', url: URL, payload });
const rowCount = async () => {
  const [rows] = await pool.query('SELECT COUNT(*) AS n FROM set_ppn_margin_harga_jual');
  return (rows as Array<{ n: number }>)[0]!.n;
};

describe('pengaturan PPN & margin (FR-SET-01)', () => {
  it('wajib login', async () => {
    expect((await createClient(app).request({ method: 'GET', url: URL })).statusCode).toBe(401);
  });

  it('tabel kosong -> 0 / 0 dan belum dikonfigurasi (BR-10)', async () => {
    expect((await get()).json()).toEqual({ ppn: 0, margin: 0, configured: false, updatedAt: null });
  });

  it('simpan pertama membuat satu baris, simpan berikutnya mengubah baris yang sama', async () => {
    const a = await put({ ppn: 11, margin: 20 });
    expect(a.statusCode).toBe(200);
    expect(a.json()).toMatchObject({ ppn: 11, margin: 20, configured: true });
    expect(a.json().updatedAt).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);

    const b = await put({ ppn: 12, margin: 15.5 });
    expect(b.json()).toMatchObject({ ppn: 12, margin: 15.5 });
    expect(await rowCount()).toBe(1);
    expect((await get()).json()).toMatchObject({ ppn: 12, margin: 15.5 });
  });

  it('memakai baris PERTAMA bila data lama punya lebih dari satu baris', async () => {
    await pool.query(
      'INSERT INTO set_ppn_margin_harga_jual (id, ppn, margin) VALUES (2, 11, 0.2), (5, 99, 99)',
    );
    expect((await get()).json()).toMatchObject({ ppn: 11, margin: 0.2 });
    await put({ ppn: 11, margin: 20 });
    const [rows] = await pool.query('SELECT id, ppn, margin FROM set_ppn_margin_harga_jual ORDER BY id');
    expect(rows).toEqual([
      { id: 2, ppn: 11, margin: 20 },
      { id: 5, ppn: 99, margin: 99 },
    ]);
  });

  it('penyimpanan bersamaan tetap satu baris', async () => {
    const res = await Promise.all([1, 2, 3, 4, 5].map((n) => put({ ppn: n, margin: n })));
    expect(res.every((r) => r.statusCode === 200)).toBe(true);
    expect(await rowCount()).toBe(1);
  });

  it.each([
    [{ ppn: '', margin: 20 }, 'ppn'],
    [{ ppn: 11, margin: -1 }, 'margin'],
    [{ ppn: 150, margin: 20 }, 'ppn'],
    [{ ppn: 11.555, margin: 20 }, 'ppn'],
  ])('validasi %j -> 422 pada %s', async (payload, field) => {
    const res = await put(payload);
    expect(res.statusCode).toBe(422);
    expect(res.json().errors[field]).toBeDefined();
    expect(await rowCount()).toBe(0);
  });

  it('tanpa token CSRF ditolak', async () => {
    const res = await client.request({
      method: 'PUT',
      url: URL,
      payload: { ppn: 11, margin: 20 },
      csrf: false,
    });
    expect(res.statusCode).toBe(403);
  });
});
