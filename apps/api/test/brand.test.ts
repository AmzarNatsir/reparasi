import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app';
import { pool } from '../src/db/client';
import { TEST_USER, createClient, seedTestUser, truncate } from './helpers';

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
  await truncate('tb_com_brand');
});

const create = (brandName: string) =>
  client.request({ method: 'POST', url: '/api/common/brand', payload: { brandName } });

async function seedBrand(oid: string, name: string) {
  await pool.query(
    "INSERT INTO tb_com_brand (oid_brand, brand_name, crud, user_at, created_at) VALUES (?, ?, 'I', 1, NOW())",
    [oid, name],
  );
}

describe('brand API (FR-COM-01..04)', () => {
  it('wajib login', async () => {
    const res = await createClient(app).request({ method: 'GET', url: '/api/common/brand' });
    expect(res.statusCode).toBe(401);
  });

  it('membuat brand dengan kode BR-001, BR-002 berurutan', async () => {
    const a = await create('Toyota');
    const b = await create('Honda');
    expect(a.statusCode).toBe(201);
    expect(a.json()).toMatchObject({ oidBrand: 'BR-001', brandName: 'Toyota' });
    expect(b.json().oidBrand).toBe('BR-002');
  });

  it('kode diambil dari nomor terbesar, bukan record terakhir (B6)', async () => {
    await seedBrand('BR-099', 'Lama A');
    await seedBrand('BR-010', 'Lama B'); // record terakhir bernomor kecil
    expect((await create('Baru')).json().oidBrand).toBe('BR-100');
  });

  it('setelah BR-999 lanjut ke BR-1000 (kolom sudah varchar(10), D9)', async () => {
    await seedBrand('BR-999', 'Lama');
    expect((await create('Baru')).json().oidBrand).toBe('BR-1000');
  });

  it('menolak kode yang melebihi varchar(10) setelah BR-9999999', async () => {
    await seedBrand('BR-9999999', 'Penuh');
    const res = await create('Kelebihan');
    expect(res.statusCode).toBe(409);
    expect(res.json().message).toContain('batas kolom');
  });

  it('penyimpanan bersamaan tidak menghasilkan kode dobel', async () => {
    const results = await Promise.all(Array.from({ length: 6 }, (_, i) => create(`Paralel ${i}`)));
    const codes = results.map((r) => r.json().oidBrand);
    expect(results.every((r) => r.statusCode === 201)).toBe(true);
    expect(new Set(codes).size).toBe(6);
  });

  it('validasi: wajib diisi dan maksimal 20 karakter', async () => {
    const empty = await create('   ');
    expect(empty.statusCode).toBe(422);
    expect(empty.json().errors.brandName).toEqual(['Nama brand wajib diisi']);
    expect((await create('x'.repeat(21))).statusCode).toBe(422);
  });

  it('daftar: pencarian, pagination, dan meta', async () => {
    for (const n of ['Toyota', 'Honda', 'Suzuki', 'Toyo Tires']) await create(n);
    const res = await client.request({
      method: 'GET',
      url: '/api/common/brand?search=toyo&page=1&pageSize=1',
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.meta).toEqual({ page: 1, pageSize: 1, total: 4, filtered: 2 });
    expect(body.data).toHaveLength(1);
    expect(body.data[0].brandName).toBe('Toyota');
  });

  it('pencarian memperlakukan % sebagai teks', async () => {
    await create('Toyota');
    const res = await client.request({ method: 'GET', url: '/api/common/brand?search=%25' });
    expect(res.json().meta.filtered).toBe(0);
  });

  it('ubah: mengisi crud U dan user_up', async () => {
    const id = (await create('Toyta')).json().id;
    const res = await client.request({
      method: 'PUT',
      url: `/api/common/brand/${id}`,
      payload: { brandName: 'Toyota' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().brandName).toBe('Toyota');
    const [rows] = await pool.query('SELECT crud, user_up FROM tb_com_brand WHERE id = ?', [id]);
    expect(rows).toEqual([{ crud: 'U', user_up: TEST_USER.id }]);
  });

  it('hapus: soft delete (user_del + crud D), hilang dari daftar dan detail (B14)', async () => {
    const id = (await create('Hapus Saya')).json().id;
    const del = await client.request({ method: 'DELETE', url: `/api/common/brand/${id}` });
    expect(del.statusCode).toBe(200);

    const [rows] = await pool.query('SELECT crud, user_del FROM tb_com_brand WHERE id = ?', [id]);
    expect(rows).toEqual([{ crud: 'D', user_del: TEST_USER.id }]);

    const list = await client.request({ method: 'GET', url: '/api/common/brand' });
    expect(list.json().meta.total).toBe(0);
    const show = await client.request({ method: 'GET', url: `/api/common/brand/${id}` });
    expect(show.statusCode).toBe(404);
  });

  it('data dengan crud=D dari aplikasi lama juga dianggap terhapus', async () => {
    await pool.query(
      "INSERT INTO tb_com_brand (oid_brand, brand_name, crud, user_at) VALUES ('BR-001', 'Dihapus', 'D', 1)",
    );
    const list = await client.request({ method: 'GET', url: '/api/common/brand' });
    expect(list.json().meta.total).toBe(0);
  });

  it('mutasi tanpa token CSRF ditolak', async () => {
    const res = await client.request({
      method: 'POST',
      url: '/api/common/brand',
      payload: { brandName: 'X' },
      csrf: false,
    });
    expect(res.statusCode).toBe(403);
  });
});
