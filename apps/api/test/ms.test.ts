import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app';
import { pool } from '../src/db/client';
import { TEST_USER, createClient, seedTestUser, truncate } from './helpers';

// Customer, Supplier, Vehicle, Kategori Pekerjaan, Pekerjaan & Jasa (FR-CUS/SUP/VEH/JOB).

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
  await truncate(
    'tb_ms_customer',
    'tb_ms_supplier',
    'tb_ms_vehicle',
    'tb_com_brand',
    'tb_com_model',
    'tb_com_type',
    'tb_com_jenis',
    'tb_com_color',
    'tb_purchase_order',
    'tb_service',
    'tb_service_pekerjaan',
    'tb_set_kategori_pekerjaan',
    'tb_set_pekerjaan',
  );
});

const req = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) =>
  client.request({ method, url: `/api/${url}`, payload });
const created = async (url: string, payload: object) => {
  const res = await req('POST', url, payload);
  expect(res.statusCode, JSON.stringify(res.json())).toBe(201);
  return res.json();
};
const rawInsert = async (sqlText: string, params: unknown[] = []) => {
  const conn = await pool.getConnection();
  try {
    await conn.query("SET SESSION sql_mode = '', FOREIGN_KEY_CHECKS = 0");
    const [res] = (await conn.query(sqlText, params)) as unknown as [{ insertId: number }];
    return res.insertId;
  } finally {
    await conn.query('SET SESSION sql_mode = @@GLOBAL.sql_mode, FOREIGN_KEY_CHECKS = 1');
    conn.release();
  }
};

// --- Customer & Supplier -----------------------------------------------------------------------
describe.each([
  { url: 'customer', p: 'customer', code: 'oidCustomer', prefix: 'CS-' },
  { url: 'supplier', p: 'supplier', code: 'oidSupplier', prefix: 'SP-' },
])('$url', ({ url, p, code, prefix }) => {
  const body = (extra: object = {}) => ({
    [`${p}Name`]: 'Budi',
    [`${p}Address`]: 'Jl. Poros Pattallassang',
    ...extra,
  });

  it('kode otomatis; email & telepon opsional (disimpan "-", dikirim null)', async () => {
    const c = await created(url, body());
    expect(c[code]).toBe(`${prefix}001`);
    expect(c[`${p}Email`]).toBeNull();
    expect(c[`${p}Phone`]).toBeNull();
    const [rows] = await pool.query(`SELECT ${p}_email e, ${p}_phone ph FROM tb_ms_${p} WHERE id = ?`, [
      c.id,
    ]);
    expect(rows).toEqual([{ e: '-', ph: '-' }]);
  });

  it('"-" dianggap kosong; nilai valid disimpan apa adanya', async () => {
    const c = await created(url, body({ [`${p}Email`]: '-', [`${p}Phone`]: '0812-3456-7890' }));
    expect(c[`${p}Email`]).toBeNull();
    expect(c[`${p}Phone`]).toBe('0812-3456-7890');
    const d = await created(url, body({ [`${p}Email`]: 'budi@mail.com' }));
    expect(d[`${p}Email`]).toBe('budi@mail.com');
  });

  it.each([
    [{ Email: 'bukan-email' }, 'Email', 'Format email'],
    [{ Phone: 'abc123' }, 'Phone', 'hanya boleh'],
    [{ Phone: '12' }, 'Phone', 'minimal 5 digit'],
    [{ Name: '' }, 'Name', 'wajib diisi'],
  ])('validasi %j', async (patch, field, message) => {
    const payload = body(Object.fromEntries(Object.entries(patch).map(([k, v]) => [`${p}${k}`, v])));
    const res = await req('POST', url, payload);
    expect(res.statusCode).toBe(422);
    expect(res.json().errors[`${p}${field}`][0]).toContain(message);
  });
});

it('customer dipakai kendaraan tidak bisa dihapus', async () => {
  const c = await created('customer', { customerName: 'Budi', customerAddress: 'x' });
  await rawInsert("INSERT INTO tb_ms_vehicle (oid_vehicle, oid_customer, crud) VALUES ('VH-001', ?, 'I')", [
    c.oidCustomer,
  ]);
  const res = await req('DELETE', `customer/${c.id}`);
  expect(res.statusCode).toBe(409);
  expect(res.json().message).toContain('1 kendaraan');
});

it('supplier dipakai PO tidak bisa dihapus; PO terhapus tidak dihitung', async () => {
  const s = await created('supplier', { supplierName: 'PT ABC', supplierAddress: 'x' });
  const po = await rawInsert("INSERT INTO tb_purchase_order (po_number, id_supplier) VALUES ('PO-001', ?)", [
    s.id,
  ]);
  expect((await req('DELETE', `supplier/${s.id}`)).statusCode).toBe(409);
  await pool.query('UPDATE tb_purchase_order SET deleted_at = NOW() WHERE id = ?', [po]);
  expect((await req('DELETE', `supplier/${s.id}`)).statusCode).toBe(200);
});

// --- Vehicle -------------------------------------------------------------------------------
describe('vehicle', () => {
  async function refs() {
    const brand = await created('common/brand', { brandName: 'Toyota' });
    const model = await created('common/model', { brandId: brand.id, modelName: 'Avanza' });
    const type = await created('common/type', { brandId: brand.id, modelId: model.id, typeName: 'G 1.3' });
    const jenis = await created('common/jenis', { jenis: 'MPV' });
    const color = await created('common/color', { colorIdn: 'Hitam', colorEng: 'Black' });
    const customer = await created('customer', { customerName: 'Budi', customerAddress: 'x' });
    return { brand, model, type, jenis, color, customer };
  }
  const body = (r: Awaited<ReturnType<typeof refs>>, extra: object = {}) => ({
    platNumber: 'dd  1234   xy',
    typeId: r.type.id,
    jenisId: r.jenis.id,
    colorId: r.color.id,
    customerId: r.customer.id,
    year: 2020,
    ...extra,
  });

  it('simpan: plat dinormalisasi, brand & model mengikuti type, nama unit & relasi tampil', async () => {
    const r = await refs();
    const v = await created('vehicle', body(r));
    expect(v).toMatchObject({
      oidVehicle: 'VH-001',
      platNumber: 'DD 1234 XY',
      year: '2020',
      oidType: r.type.oidType,
      oidBrand: r.brand.oidBrand,
      oidModel: r.model.oidModel,
      unitName: 'Toyota Avanza G 1.3',
      jenis: 'MPV',
      colorName: 'Hitam',
      customerName: 'Budi',
      typeId: r.type.id,
      customerId: r.customer.id,
    });
  });

  it('plat nomor tidak boleh sama dengan kendaraan aktif lain (abaikan spasi/huruf)', async () => {
    const r = await refs();
    const v = await created('vehicle', body(r));
    const dup = await req('POST', 'vehicle', body(r, { platNumber: 'DD1234XY' }));
    expect(dup.statusCode).toBe(422);
    expect(dup.json().errors.platNumber[0]).toMatch(/sudah terdaftar \(VH-001, milik Budi\)/);

    // Ubah kendaraan sendiri dengan plat yang sama: boleh.
    expect((await req('PUT', `vehicle/${v.id}`, body(r, { year: 2021 }))).statusCode).toBe(200);
    // Plat milik kendaraan yang sudah dihapus boleh dipakai lagi.
    expect((await req('DELETE', `vehicle/${v.id}`)).statusCode).toBe(200);
    expect((await req('POST', 'vehicle', body(r))).statusCode).toBe(201);
  });

  it.each([
    [{ year: 1989 }, 'year'],
    [{ year: new Date().getFullYear() + 2 }, 'year'],
    [{ typeId: 9999 }, 'typeId'],
    [{ customerId: 9999 }, 'customerId'],
    [{ platNumber: ' ' }, 'platNumber'],
  ])('validasi %j', async (patch, field) => {
    const r = await refs();
    const res = await req('POST', 'vehicle', body(r, patch));
    expect(res.statusCode).toBe(422);
    expect(res.json().errors[field]).toBeDefined();
  });

  it('kendaraan yang punya service tidak bisa dihapus', async () => {
    const r = await refs();
    const v = await created('vehicle', body(r));
    await rawInsert("INSERT INTO tb_service (no_service, unit_id) VALUES ('INV-001', ?)", [v.id]);
    const res = await req('DELETE', `vehicle/${v.id}`);
    expect(res.statusCode).toBe(409);
    expect(res.json().message).toContain('1 service');
  });

  it('pencarian: plat, nama customer, dan unit', async () => {
    const r = await refs();
    await created('vehicle', body(r));
    for (const term of ['1234', 'budi', 'avanza']) {
      expect((await req('GET', `vehicle?search=${term}`)).json().meta.filtered).toBe(1);
    }
  });
});

// --- Kategori & Pekerjaan ------------------------------------------------------------------
describe('manajemen pekerjaan', () => {
  const kategori = () => created('manajemen-pekerjaan/kategori', { kategoriPekerjaan: 'Servis Berkala' });

  it('pekerjaan: biaya teks "150,000", status nonaktif disimpan aktif = 2', async () => {
    const k = await kategori();
    const p = await created('manajemen-pekerjaan/pekerjaan', {
      kategoriId: k.id,
      namaPekerjaan: 'Ganti oli',
      biaya: '150,000',
      aktif: false,
    });
    expect(p).toMatchObject({ biaya: 150000, aktif: false, kategoriPekerjaan: 'Servis Berkala' });
    const [rows] = await pool.query('SELECT aktif, biaya, user_at FROM tb_set_pekerjaan WHERE id = ?', [
      p.id,
    ]);
    expect(rows).toEqual([{ aktif: 2, biaya: 150000, user_at: TEST_USER.id }]);
  });

  it('status "false" (teks) tetap nonaktif', async () => {
    const k = await kategori();
    const p = await created('manajemen-pekerjaan/pekerjaan', {
      kategoriId: k.id,
      namaPekerjaan: 'Tune up',
      biaya: 100000,
      aktif: 'false',
    });
    expect(p.aktif).toBe(false);
  });

  it('opsi pekerjaan hanya yang aktif (FR-JOB-04); daftar urut terbaru dulu', async () => {
    const k = await kategori();
    await created('manajemen-pekerjaan/pekerjaan', {
      kategoriId: k.id,
      namaPekerjaan: 'A',
      biaya: 1,
      aktif: true,
    });
    await created('manajemen-pekerjaan/pekerjaan', {
      kategoriId: k.id,
      namaPekerjaan: 'B',
      biaya: 1,
      aktif: false,
    });
    const opts = (await req('GET', 'manajemen-pekerjaan/pekerjaan/options')).json();
    expect(opts.map((o: { label: string }) => o.label)).toEqual(['A']);
    const list = (await req('GET', 'manajemen-pekerjaan/pekerjaan')).json();
    expect(list.data.map((x: { namaPekerjaan: string }) => x.namaPekerjaan)).toEqual(['B', 'A']);
  });

  it.each([
    [{ biaya: -1 }, 'biaya'],
    [{ biaya: 1500.5 }, 'biaya'],
    [{ biaya: '' }, 'biaya'],
    [{ kategoriId: 9999 }, 'kategoriId'],
    [{ namaPekerjaan: '' }, 'namaPekerjaan'],
  ])('validasi %j', async (patch, field) => {
    const k = await kategori();
    const res = await req('POST', 'manajemen-pekerjaan/pekerjaan', {
      kategoriId: k.id,
      namaPekerjaan: 'X',
      biaya: 1000,
      ...patch,
    });
    expect(res.statusCode).toBe(422);
    expect(res.json().errors[field]).toBeDefined();
  });

  it('kategori dipakai pekerjaan tidak bisa dihapus; pekerjaan terhapus tidak dihitung', async () => {
    const k = await kategori();
    const p = await created('manajemen-pekerjaan/pekerjaan', {
      kategoriId: k.id,
      namaPekerjaan: 'A',
      biaya: 1,
    });
    const res = await req('DELETE', `manajemen-pekerjaan/kategori/${k.id}`);
    expect(res.statusCode).toBe(409);
    expect(res.json().message).toContain('1 pekerjaan');
    expect((await req('DELETE', `manajemen-pekerjaan/pekerjaan/${p.id}`)).statusCode).toBe(200);
    expect((await req('DELETE', `manajemen-pekerjaan/kategori/${k.id}`)).statusCode).toBe(200);
    const [rows] = await pool.query('SELECT user_del FROM tb_set_kategori_pekerjaan WHERE id = ?', [k.id]);
    expect(rows).toEqual([{ user_del: TEST_USER.id }]);
  });

  it('pekerjaan yang dipakai service tidak bisa dihapus (tetap bisa dinonaktifkan)', async () => {
    const k = await kategori();
    const p = await created('manajemen-pekerjaan/pekerjaan', {
      kategoriId: k.id,
      namaPekerjaan: 'A',
      biaya: 1,
    });
    await rawInsert('INSERT INTO tb_service_pekerjaan (service_id, pekerjaan_id) VALUES (1, ?)', [p.id]);
    expect((await req('DELETE', `manajemen-pekerjaan/pekerjaan/${p.id}`)).statusCode).toBe(409);
    const off = await req('PUT', `manajemen-pekerjaan/pekerjaan/${p.id}`, {
      kategoriId: k.id,
      namaPekerjaan: 'A',
      biaya: 1,
      aktif: false,
    });
    expect(off.json().aktif).toBe(false);
  });
});
