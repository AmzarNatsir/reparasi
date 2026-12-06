import ExcelJS from 'exceljs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type {
  Part,
  ServiceDetail,
  ServiceListItem,
  ServicePartOption,
  ServiceSummary,
  ServiceUnitOption,
} from '@reparasi/shared';
import { buildApp } from '../src/app';
import { pool } from '../src/db/client';
import { createClient, seedTestUser, truncate } from './helpers';

// Service / penjualan (FR-SRV-01..08, BR-12, BR-14, BR-16, BR-17, BR-19, D6, B6, B11, B13).

let app: FastifyInstance;
let client: ReturnType<typeof createClient>;
let unitId: number;
let jasa: { ganti: number; tune: number };
let parts: { oli: number; busi: number };

beforeAll(async () => {
  await seedTestUser();
  app = await buildApp();
  client = createClient(app);
  expect((await client.login()).statusCode).toBe(200);
});
afterAll(async () => {
  await app.close();
});

const call = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) =>
  client.request({ method, url, payload });
const post = async (url: string, payload: object) => {
  const res = await call('POST', url, payload);
  expect(res.statusCode, res.body).toBe(201);
  return res.json();
};

beforeEach(async () => {
  await truncate(
    'tb_service',
    'tb_service_parts',
    'tb_service_pekerjaan',
    'tb_receive',
    'tb_receive_detail',
    'tb_ms_vehicle',
    'tb_ms_customer',
    'tb_com_brand',
    'tb_com_model',
    'tb_com_type',
    'tb_com_jenis',
    'tb_com_color',
    'tb_com_satuan',
    'tb_ms_rak',
    'tb_ms_parts',
    'tb_set_kategori_pekerjaan',
    'tb_set_pekerjaan',
    'set_ppn_margin_harga_jual',
  );
  const brandId = (await post('/api/common/brand', { brandName: 'Toyota' })).id;
  const modelId = (await post('/api/common/model', { brandId, modelName: 'Avanza' })).id;
  const typeId = (await post('/api/common/type', { brandId, modelId, typeName: '1.3 G' })).id;
  const jenisId = (await post('/api/common/jenis', { jenis: 'Mobil' })).id;
  const colorId = (await post('/api/common/color', { colorIdn: 'Hitam', colorEng: 'Black' })).id;
  const customerId = (await post('/api/customer', { customerName: 'Budi', customerAddress: 'Gowa' })).id;
  unitId = (
    await post('/api/vehicle', { platNumber: 'DD 1234 AB', typeId, jenisId, colorId, customerId, year: 2020 })
  ).id;

  const kategoriId = (await post('/api/manajemen-pekerjaan/kategori', { kategoriPekerjaan: 'Mesin' })).id;
  jasa = {
    ganti: (
      await post('/api/manajemen-pekerjaan/pekerjaan', {
        kategoriId,
        namaPekerjaan: 'Ganti oli',
        biaya: 25000,
      })
    ).id,
    tune: (
      await post('/api/manajemen-pekerjaan/pekerjaan', {
        kategoriId,
        namaPekerjaan: 'Tune up',
        biaya: 150000,
      })
    ).id,
  };

  const refs = {
    satuanId: (await post('/api/common/satuan', { satuan: 'Pcs' })).id,
    jenisId: (await post('/api/common/jenis', { jenis: 'Oli' })).id,
    brandId,
    rakId: (await post('/api/common/rak', { namaRak: 'A1' })).id,
  };
  const part = (partName: string, stokAwal: number, hargaJual: number) =>
    post('/api/parts', {
      partName,
      ...refs,
      stokAwal,
      hargaBeli: hargaJual - 10000,
      hargaJual,
      deskripsi: '',
    });
  parts = { oli: (await part('Oli mesin', 5, 85000)).id, busi: (await part('Busi', 10, 33333)).id };
});

const getPart = async (id: number) => (await call('GET', `/api/parts/${id}`)).json<Part>();

const body = (extra: object = {}) => ({
  tglService: '2026-12-01',
  unitId,
  deskripsi: 'Servis berkala',
  caraBayar: 'Cash',
  jasa: [
    { pekerjaanId: jasa.ganti, biaya: 25000 },
    { pekerjaanId: jasa.tune, biaya: 150000 },
  ],
  parts: [
    { partId: parts.oli, jumlah: 1, harga: 85000 },
    { partId: parts.busi, jumlah: 3, harga: 33333 },
  ],
  diskon: 0,
  pakaiPpn: false,
  ...extra,
});

describe('pilihan form (FR-SRV-01..03)', () => {
  it('unit berisi plat, nama unit, customer; part berisi stok & harga jual; jasa hanya yang aktif', async () => {
    const units = (await call('GET', '/api/service/pilihan/unit')).json<ServiceUnitOption[]>();
    expect(units).toEqual([
      {
        id: unitId,
        oidVehicle: 'VH-001',
        platNumber: 'DD 1234 AB',
        unitName: 'Toyota Avanza 1.3 G',
        customerName: 'Budi',
      },
    ]);
    const ps = (await call('GET', '/api/service/pilihan/part')).json<ServicePartOption[]>();
    expect(ps.find((p) => p.id === parts.oli)).toMatchObject({
      stokAkhir: 5,
      hargaJual: 85000,
      satuan: 'Pcs',
    });

    await pool.query('UPDATE tb_set_pekerjaan SET aktif = 2 WHERE id = ?', [jasa.tune]);
    const js = (await call('GET', '/api/service/pilihan/jasa')).json();
    expect(js).toEqual([{ id: jasa.ganti, namaPekerjaan: 'Ganti oli', kategori: 'Mesin', biaya: 25000 }]);
  });
});

describe('simpan service (FR-SRV-04, FR-SRV-05)', () => {
  it('2 jasa + 2 part + diskon + PPN: total dihitung server, PPN dari (A+B − diskon), stok berkurang', async () => {
    await call('PUT', '/api/pengaturan/ppn-margin', { ppn: 11, margin: 20 });
    const res = await call('POST', '/api/service', {
      ...body({ diskon: 20000, pakaiPpn: true }),
      totalNet: 1, // diabaikan
    });
    expect(res.statusCode, res.body).toBe(201);
    const sv = res.json<ServiceDetail>();
    const A = 175000;
    const B = 85000 + 99999;
    const dasar = A + B - 20000;
    const ppn = Math.round((dasar * 11) / 100);
    expect(sv).toMatchObject({
      noService: 'INV-001',
      totalPekerjaan: A,
      totalParts: B,
      totalAB: A + B,
      diskon: 20000,
      ppnPersen: 11,
      ppnRupiah: ppn,
      totalNet: dasar + ppn,
      platNumber: 'DD 1234 AB',
      unitName: 'Toyota Avanza 1.3 G',
      customerName: 'Budi',
      createdBy: 'Admin Test',
    });
    expect(sv.jasa.map((j) => [j.namaPekerjaan, j.kategori, j.biaya])).toEqual([
      ['Ganti oli', 'Mesin', 25000],
      ['Tune up', 'Mesin', 150000],
    ]);
    expect(sv.parts.map((p) => [p.partName, p.jumlah, p.harga, p.subTotal])).toEqual([
      ['Oli mesin', 1, 85000, 85000],
      ['Busi', 3, 33333, 99999],
    ]);
    expect((await getPart(parts.oli)).stokAkhir).toBe(4);
    expect((await getPart(parts.busi)).stokAkhir).toBe(7);
  });

  it('tanpa PPN: ppn 0; jasa saja atau part saja boleh', async () => {
    await call('PUT', '/api/pengaturan/ppn-margin', { ppn: 11, margin: 0 });
    const a = (await call('POST', '/api/service', body({ parts: [] }))).json<ServiceDetail>();
    expect(a).toMatchObject({ ppnPersen: 0, ppnRupiah: 0, totalNet: 175000 });
    const b = await call('POST', '/api/service', body({ jasa: [] }));
    expect(b.statusCode).toBe(201);
    expect(b.json<ServiceDetail>().noService).toBe('INV-002');
  });

  it('B6: nomor melanjutkan angka terbesar (data lama INV-1000 lalu berputar ke INV-101)', async () => {
    await pool.query(
      "INSERT INTO tb_service (tgl_service, no_service, unit_id, deskripsi, cara_bayar, total_pekerjaan, total_parts, total_pekerjaa_parts, total_net, user_at) VALUES ('2025-12-20', 'INV-1000', ?, '-', 'Cash', 0, 0, 0, 0, 1), ('2025-12-21', 'INV-101', ?, '-', 'Cash', 0, 0, 0, 0, 1)",
      [unitId, unitId],
    );
    expect((await call('POST', '/api/service', body())).json<ServiceDetail>().noService).toBe('INV-1001');
  });
});

describe('validasi', () => {
  it('BR-19 / B13: part yang sama di dua baris dijumlahkan saat cek stok', async () => {
    const res = await call(
      'POST',
      '/api/service',
      body({
        parts: [
          { partId: parts.oli, jumlah: 3, harga: 85000 },
          { partId: parts.oli, jumlah: 3, harga: 85000 },
        ],
      }),
    );
    expect(res.statusCode).toBe(422);
    expect(res.json().errors['parts.0.jumlah'][0]).toMatch(/tinggal 5 \(total diminta 6\)/);
    expect((await getPart(parts.oli)).stokAkhir).toBe(5);
  });

  it('BR-14: dua service bersamaan tidak bisa menghabiskan stok melebihi sisa', async () => {
    const b = body({ jasa: [], parts: [{ partId: parts.oli, jumlah: 3, harga: 85000 }] });
    const [x, y] = await Promise.all([call('POST', '/api/service', b), call('POST', '/api/service', b)]);
    expect([x.statusCode, y.statusCode].sort()).toEqual([201, 422]);
    expect((await getPart(parts.oli)).stokAkhir).toBe(2);
  });

  it('wajib isi, minimal satu item, diskon ≤ A+B, qty ≥ 1, unit/pekerjaan/part harus aktif', async () => {
    const empty = await call('POST', '/api/service', {});
    expect(Object.keys(empty.json().errors)).toEqual(
      expect.arrayContaining(['tglService', 'unitId', 'deskripsi', 'caraBayar']),
    );
    expect((await call('POST', '/api/service', body({ jasa: [], parts: [] }))).json().errors.jasa[0]).toMatch(
      /minimal satu/,
    );
    expect(
      (await call('POST', '/api/service', body({ diskon: 999_999_999 }))).json().errors.diskon,
    ).toBeDefined();
    const q0 = await call(
      'POST',
      '/api/service',
      body({ parts: [{ partId: parts.oli, jumlah: 0, harga: 1 }] }),
    );
    expect(q0.json().errors['parts.0.jumlah']).toBeDefined();

    await pool.query('UPDATE tb_set_pekerjaan SET aktif = 2 WHERE id = ?', [jasa.tune]);
    expect((await call('POST', '/api/service', body())).json().errors['jasa.1.pekerjaanId']).toBeDefined();
    expect((await call('POST', '/api/service', body({ unitId: 9999 }))).json().errors.unitId).toBeDefined();
    const noPart = await call(
      'POST',
      '/api/service',
      body({ jasa: [], parts: [{ partId: 9999, jumlah: 1, harga: 1 }] }),
    );
    expect(noPart.json().errors['parts.0.partId']).toBeDefined();
  });
});

describe('daftar, ringkasan, nota, export (FR-SRV-06..08)', () => {
  it('filter & pencarian plat/customer, ringkasan periode, detail, PDF, Excel, redirect URL lama', async () => {
    await call('POST', '/api/service', body({ tglService: '2026-11-15' }));
    await call('POST', '/api/service', body({ caraBayar: 'Credit', parts: [] }));

    const list = (await call('GET', '/api/service')).json<{ data: ServiceListItem[] }>();
    expect(list.data.map((r) => r.noService)).toEqual(['INV-002', 'INV-001']);
    const q = async (qs: string) =>
      (await call('GET', `/api/service?${qs}`))
        .json<{ data: ServiceListItem[] }>()
        .data.map((r) => r.noService);
    expect(await q('search=1234')).toEqual(['INV-002', 'INV-001']);
    expect(await q('search=budi&caraBayar=Credit')).toEqual(['INV-002']);
    expect(await q('tglAwal=2026-11-01&tglAkhir=2026-11-30')).toEqual(['INV-001']);

    const sum = (
      await call('GET', '/api/service/ringkasan?tglAwal=2026-11-01&tglAkhir=2026-12-31')
    ).json<ServiceSummary>();
    expect(sum).toMatchObject({ jumlah: 2, totalPekerjaan: 350000, totalParts: 184999 });

    const pdf = await call('GET', '/api/service/1/print');
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(pdf.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');

    const xlsx = await call('GET', '/api/service/export?tglAwal=2026-11-01&tglAkhir=2026-11-30');
    expect(xlsx.statusCode).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(xlsx.rawPayload as unknown as ArrayBuffer);
    const ws = wb.getWorksheet('Service')!;
    expect(ws.getRow(4).getCell(2).value).toBe('INV-001');
    expect(ws.getRow(4).getCell(12).value).toBe(175000 + 184999);

    const old = await client.request({ method: 'GET', url: '/service/servicExport/2026-11-01/2026-11-30' });
    expect(old.statusCode).toBe(302);
    expect(old.headers.location).toBe('/api/service/export?tglAwal=2026-11-01&tglAkhir=2026-11-30');
    expect((await client.request({ method: 'GET', url: '/service/print/1' })).headers.location).toBe(
      '/api/service/1/print',
    );
    expect((await call('GET', '/api/service/9999')).statusCode).toBe(404);
  });

  it('kartu stok mencatat service sebagai keluar', async () => {
    await call('POST', '/api/service', body());
    const kartu = (await call('GET', `/api/parts/${parts.busi}/kartu-stok`)).json();
    expect(kartu.ringkasan).toMatchObject({ stokAwal: 10, keluar: 3, stokAkhir: 7, selisih: 0 });
  });
});
