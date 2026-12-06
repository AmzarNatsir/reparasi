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

const post = (path: string, payload: object) => client.request({ method: 'POST', url: path, payload });
const put = (path: string, payload: object) => client.request({ method: 'PUT', url: path, payload });
const get = (path: string) => client.request({ method: 'GET', url: path });
const del = (path: string) => client.request({ method: 'DELETE', url: path });

/** Master sederhana: satu tabel, kode otomatis, soft delete. */
const SIMPLE = [
  {
    name: 'ccunit',
    table: 'tb_com_ccunit',
    codeCol: 'oid_ccunit',
    codeField: 'oidCcunit',
    prefix: 'CC-',
    payload: { ccUnit: '1500 CC' },
    emptyField: 'ccUnit',
    seedCols: "(oid_ccunit, cc_unit, crud, user_at) VALUES (?, 'x', 'I', 1)",
  },
  {
    name: 'color',
    table: 'tb_com_color',
    codeCol: 'oid_color',
    codeField: 'oidColor',
    prefix: 'CL-',
    payload: { colorIdn: 'Merah', colorEng: 'Red' },
    emptyField: 'colorEng',
    seedCols: "(oid_color, color_idn, color_eng, crud, user_at) VALUES (?, 'x', 'x', 'I', 1)",
  },
  {
    name: 'jenis',
    table: 'tb_com_jenis',
    codeCol: 'oid_jenis',
    codeField: 'oidJenis',
    prefix: 'JS-',
    payload: { jenis: 'Sedan' },
    emptyField: 'jenis',
    seedCols: "(oid_jenis, jenis, crud, user_at) VALUES (?, 'x', 'I', 1)",
  },
  {
    name: 'satuan',
    table: 'tb_com_satuan',
    codeCol: 'oid_satuan',
    codeField: 'oidSatuan',
    prefix: 'ST-',
    payload: { satuan: 'Liter' },
    emptyField: 'satuan',
    seedCols: "(oid_satuan, satuan, crud, user_at) VALUES (?, 'x', 'I', 1)",
  },
  {
    name: 'brand',
    table: 'tb_com_brand',
    codeCol: 'oid_brand',
    codeField: 'oidBrand',
    prefix: 'BR-',
    payload: { brandName: 'Toyota' },
    emptyField: 'brandName',
    seedCols: "(oid_brand, brand_name, crud, user_at) VALUES (?, 'x', 'I', 1)",
  },
] as const;

describe.each(SIMPLE)('master $name: CRUD + kode $prefix', (m) => {
  const base = `/api/common/${m.name}`;
  beforeEach(async () => {
    await truncate(m.table);
  });

  it('kode pertama 001 lalu berurutan', async () => {
    const a = await post(base, m.payload);
    const b = await post(base, m.payload);
    expect(a.statusCode).toBe(201);
    expect(a.json()[m.codeField]).toBe(`${m.prefix}001`);
    expect(b.json()[m.codeField]).toBe(`${m.prefix}002`);
  });

  it('kode = nomor terbesar + 1, walau record terakhir bernomor kecil & ada data terhapus (B6)', async () => {
    await pool.query(`INSERT INTO ${m.table} ${m.seedCols}`, [`${m.prefix}050`]);
    await pool.query(`INSERT INTO ${m.table} ${m.seedCols}`, [`${m.prefix}007`]);
    await pool.query(`UPDATE ${m.table} SET crud = 'D', user_del = 1 WHERE ${m.codeCol} = ?`, [
      `${m.prefix}050`,
    ]);
    // Kode milik data terhapus tetap dihitung, supaya tidak dipakai ulang.
    expect((await post(base, m.payload)).json()[m.codeField]).toBe(`${m.prefix}051`);
  });

  it('kode dobel lama tidak memengaruhi nomor baru', async () => {
    await pool.query(`INSERT INTO ${m.table} ${m.seedCols}`, [`${m.prefix}016`]);
    await pool.query(`INSERT INTO ${m.table} ${m.seedCols}`, [`${m.prefix}016`]);
    await pool.query(`INSERT INTO ${m.table} ${m.seedCols}`, [`${m.prefix}015`]); // generator lama -> 016 (dobel)
    expect((await post(base, m.payload)).json()[m.codeField]).toBe(`${m.prefix}017`);
  });

  it('6 penyimpanan paralel -> 6 kode unik', async () => {
    const res = await Promise.all(Array.from({ length: 6 }, () => post(base, m.payload)));
    expect(res.every((r) => r.statusCode === 201)).toBe(true);
    expect(new Set(res.map((r) => r.json()[m.codeField])).size).toBe(6);
  });

  it('999 -> 1000, dan batas kolom varchar(10) ditolak 409 (B15, D9)', async () => {
    await pool.query(`INSERT INTO ${m.table} ${m.seedCols}`, [`${m.prefix}999`]);
    expect((await post(base, m.payload)).json()[m.codeField]).toBe(`${m.prefix}1000`);
    await pool.query(`INSERT INTO ${m.table} ${m.seedCols}`, [`${m.prefix}9999999`]);
    expect((await post(base, m.payload)).statusCode).toBe(409);
  });

  it('validasi field wajib', async () => {
    const res = await post(base, { ...m.payload, [m.emptyField]: ' ' });
    expect(res.statusCode).toBe(422);
    expect(res.json().errors[m.emptyField]?.[0]).toMatch(/wajib diisi/);
  });

  it('ubah, lalu hapus = soft delete (crud D + user_del), hilang dari daftar & opsi', async () => {
    const created = (await post(base, m.payload)).json();
    const updated = await put(`${base}/${created.id}`, m.payload);
    expect(updated.statusCode).toBe(200);
    expect(updated.json()[m.codeField]).toBe(created[m.codeField]); // kode tidak berubah saat ubah

    expect((await del(`${base}/${created.id}`)).statusCode).toBe(200);
    const [rows] = await pool.query(`SELECT crud, user_del FROM ${m.table} WHERE id = ?`, [created.id]);
    expect(rows).toEqual([{ crud: 'D', user_del: TEST_USER.id }]);
    expect((await get(base)).json().meta.total).toBe(0);
    expect((await get(`${base}/options`)).json()).toEqual([]);
    expect((await get(`${base}/${created.id}`)).statusCode).toBe(404);
  });
});

describe('model & type: relasi lewat kode (FR-COM-05)', () => {
  let toyota: number;
  let honda: number;

  beforeEach(async () => {
    await truncate('tb_com_brand', 'tb_com_model', 'tb_com_type');
    toyota = (await post('/api/common/brand', { brandName: 'Toyota' })).json().id; // BR-001
    honda = (await post('/api/common/brand', { brandName: 'Honda' })).json().id; // BR-002
  });

  it('model menyimpan oid_brand dan menampilkan nama brand', async () => {
    const res = await post('/api/common/model', { brandId: toyota, modelName: 'Avanza' });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      oidModel: 'ML-001',
      oidBrand: 'BR-001',
      brandId: toyota,
      brandName: 'Toyota',
    });
  });

  it('model wajib brand yang ada & aktif', async () => {
    expect((await post('/api/common/model', { modelName: 'X' })).json().errors.brandId).toBeDefined();
    const res = await post('/api/common/model', { brandId: 9999, modelName: 'X' });
    expect(res.statusCode).toBe(422);
    expect(res.json().errors.brandId[0]).toMatch(/tidak ditemukan/);
  });

  it('opsi model per brand (pengganti getJsonModel)', async () => {
    await post('/api/common/model', { brandId: toyota, modelName: 'Avanza' });
    await post('/api/common/model', { brandId: honda, modelName: 'Jazz' });
    const opts = (await get(`/api/common/model/options?brandId=${honda}`)).json();
    expect(opts.map((o: { label: string }) => o.label)).toEqual(['Jazz']);
  });

  it('data lama dengan kode dobel tidak menghalangi; data baru tetap dapat kode unik', async () => {
    // Data lama: brand ketiga ikut berkode BR-001 (generator lama).
    await pool.query(
      "INSERT INTO tb_com_brand (oid_brand, brand_name, crud, user_at) VALUES ('BR-001', 'Duplikat', 'I', 1)",
    );

    // Semua brand aktif bisa dipilih.
    const opts = (await get('/api/common/brand/options')).json() as Array<{ id: number }>;
    expect(opts.map((o) => o.id)).toContain(toyota);
    expect((await post('/api/common/model', { brandId: toyota, modelName: 'Baru' })).statusCode).toBe(201);

    // Brand baru: BR-003 (nomor terbesar BR-002 + 1), bukan BR-001/BR-002 lagi.
    const suzuki = (await post('/api/common/brand', { brandName: 'Suzuki' })).json();
    expect(suzuki.oidBrand).toBe('BR-003');
    const [rows] = await pool.query("SELECT COUNT(*) AS n FROM tb_com_brand WHERE oid_brand = 'BR-003'");
    expect(rows).toEqual([{ n: 1 }]);

    // Relasi dari data baru selalu menunjuk brand yang benar.
    const jazz = (await post('/api/common/model', { brandId: suzuki.id, modelName: 'Ertiga' })).json();
    expect(jazz).toMatchObject({ oidBrand: 'BR-003', brandId: suzuki.id, brandName: 'Suzuki' });
  });

  it('type wajib brand + model, dan model harus milik brand', async () => {
    const avanza = (await post('/api/common/model', { brandId: toyota, modelName: 'Avanza' })).json().id;
    const ok = await post('/api/common/type', { brandId: toyota, modelId: avanza, typeName: 'G 1.3' });
    expect(ok.statusCode).toBe(201);
    expect(ok.json()).toMatchObject({
      oidType: 'TU-001',
      oidBrand: 'BR-001',
      oidModel: 'ML-001',
      brandName: 'Toyota',
      modelName: 'Avanza',
    });

    const mismatch = await post('/api/common/type', { brandId: honda, modelId: avanza, typeName: 'X' });
    expect(mismatch.statusCode).toBe(422);
    expect(mismatch.json().errors.modelId[0]).toMatch(/bukan milik brand/);
  });

  it('ubah model: brand boleh diganti', async () => {
    const m = (await post('/api/common/model', { brandId: toyota, modelName: 'Jazz' })).json();
    const res = await put(`/api/common/model/${m.id}`, { brandId: honda, modelName: 'Jazz' });
    expect(res.json()).toMatchObject({ oidModel: 'ML-001', oidBrand: 'BR-002', brandName: 'Honda' });
  });
});
