import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { Part, PoDetail, ReceivablePo, ReceiveDetail, ReceiveListItem } from '@reparasi/shared';
import { buildApp } from '../src/app';
import { pool } from '../src/db/client';
import { createClient, seedTestUser, truncate } from './helpers';

// Penerimaan barang (FR-RCV-01..08, BR-03/B4, BR-12, BR-13, BR-17, BR-18, D8).

let app: FastifyInstance;
let client: ReturnType<typeof createClient>;
let parts: number[];
let supplierId: number;

beforeAll(async () => {
  await seedTestUser();
  app = await buildApp();
  client = createClient(app);
  expect((await client.login()).statusCode).toBe(200);
});
afterAll(async () => {
  await app.close();
});

const call = async (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) =>
  client.request({ method, url, payload });
const post = async (url: string, payload: object) => {
  const res = await call('POST', url, payload);
  expect(res.statusCode, res.body).toBe(201);
  return res.json();
};

beforeEach(async () => {
  await truncate(
    'tb_receive',
    'tb_receive_detail',
    'tb_purchase_order',
    'tb_purchase_order_detail',
    'tb_ms_supplier',
    'tb_ms_parts',
    'tb_com_satuan',
    'tb_com_jenis',
    'tb_com_brand',
    'tb_ms_rak',
    'tb_service',
    'tb_service_parts',
    'set_ppn_margin_harga_jual',
  );
  supplierId = (await post('/api/supplier', { supplierName: 'PT Sumber', supplierAddress: 'Makassar' })).id;
  const refs = {
    satuanId: (await post('/api/common/satuan', { satuan: 'Pcs' })).id,
    jenisId: (await post('/api/common/jenis', { jenis: 'Oli' })).id,
    brandId: (await post('/api/common/brand', { brandName: 'Shell' })).id,
    rakId: (await post('/api/common/rak', { namaRak: 'A1' })).id,
  };
  parts = [];
  for (const [name, stok, beli, jual] of [
    ['Helix', 4, 60000, 75000],
    ['Busi', 10, 30000, 40000],
  ] as const) {
    parts.push(
      (
        await post('/api/parts', {
          partName: name,
          ...refs,
          stokAwal: stok,
          hargaBeli: beli,
          hargaJual: jual,
          deskripsi: '',
        })
      ).id,
    );
  }
});

async function setPpnMargin(ppn: number, margin: number) {
  expect((await call('PUT', '/api/pengaturan/ppn-margin', { ppn, margin })).statusCode).toBe(200);
}

/** PO dengan 2 item: Helix 5 × 70.000, Busi 3 × 33.333. */
async function makePo(extra: object = {}): Promise<PoDetail> {
  const po: PoDetail = await post('/api/po', {
    poDate: '2026-12-01',
    poDeliveryDate: '2026-12-02',
    supplierId,
    poRemark: 'Stok',
    ...extra,
  });
  await post(`/api/po/${po.id}/items`, { partId: parts[0], qty: 5, hargaSatuan: 70000 });
  return post(`/api/po/${po.id}/items`, { partId: parts[1], qty: 3, hargaSatuan: 33333 });
}

const getPart = async (id: number) => (await call('GET', `/api/parts/${id}`)).json<Part>();

function body(po: PoDetail, extra: object = {}, items?: object[]) {
  return {
    tanggalReceive: '2026-12-03',
    ketReceive: 'Barang datang lengkap',
    poId: po.id,
    caraBayar: 'Cash',
    biayaLain: 0,
    ppn: 0,
    uangMuka: 0,
    items:
      items ??
      po.items.map((i) => ({
        poDetailId: i.id,
        terima: i.qty,
        hargaSatuan: i.hargaSatuan,
        diskon: 0,
        hargaJual: null,
      })),
    ...extra,
  };
}

describe('form penerimaan (FR-RCV-01, FR-RCV-02)', () => {
  it('pilihan PO hanya status Purchase Order yang punya item; data PO memuat item + PPN/margin', async () => {
    const po = await makePo();
    await post('/api/po', {
      poDate: '2026-12-01',
      poDeliveryDate: '2026-12-01',
      supplierId,
      poRemark: 'Kosong',
    });
    await setPpnMargin(11, 20);

    const opts = (await call('GET', '/api/penerimaan/po-options')).json();
    expect(opts).toEqual([{ id: po.id, code: 'PO-001', label: 'PT Sumber · 2026-12-01' }]);

    const r = (await call('GET', `/api/penerimaan/po/${po.id}`)).json<ReceivablePo>();
    expect(r.setting).toEqual({ ppn: 11, margin: 20, configured: true });
    expect(r.items).toHaveLength(2);
    expect(r.items[0]).toMatchObject({
      partName: 'Helix',
      order: 5,
      hargaSatuan: 70000,
      stokAkhir: 4,
      satuan: 'Pcs',
    });
  });
});

describe('simpan penerimaan (FR-RCV-06, BR-04, BR-12, BR-17)', () => {
  it('stok bertambah, harga beli & jual diperbarui, status PO Receive, RV-001, total dihitung server', async () => {
    await setPpnMargin(11, 20);
    const po = await makePo();
    const items = [
      { poDetailId: po.items[0]!.id, terima: 5, hargaSatuan: 72000, diskon: 10000, hargaJual: null },
      { poDetailId: po.items[1]!.id, terima: 2, hargaSatuan: 33333, diskon: 0, hargaJual: 45000 },
    ];
    const res = await call(
      'POST',
      '/api/penerimaan',
      body(po, { biayaLain: 15000, ppn: 40000, caraBayar: 'Credit', uangMuka: 100000 }, items),
    );
    expect(res.statusCode, res.body).toBe(201);
    const rv = res.json<ReceiveDetail>();
    const total = 5 * 72000 - 10000 + 2 * 33333;
    expect(rv).toMatchObject({
      nomorReceive: 'RV-001',
      poNumber: 'PO-001',
      caraBayar: 'Credit',
      total,
      biayaLain: 15000,
      ppn: 40000,
      totalNet: total + 15000 + 40000,
      uangMuka: 100000,
      createdBy: 'Admin Test',
    });
    expect(rv.items.map((i) => [i.terima, i.order, i.hargaSatuan, i.diskon, i.subTotal])).toEqual([
      [5, 5, 72000, 10000, 350000],
      [2, 3, 33333, 0, 66666],
    ]);

    // Harga jual otomatis: (72.000 + 11%) × 1,2 = 95.904; baris 2 manual 45.000.
    expect(await getPart(parts[0]!)).toMatchObject({
      stokAkhir: 9,
      hargaBeli: 72000,
      hargaJual: 95904,
      mutasi: 1,
    });
    expect(await getPart(parts[1]!)).toMatchObject({ stokAkhir: 12, hargaBeli: 33333, hargaJual: 45000 });

    const poAfter = (await call('GET', `/api/po/${po.id}`)).json<PoDetail>();
    expect(poAfter).toMatchObject({ status: 'Receive', editable: false, receive: { nomor: 'RV-001' } });

    const [[row]] = (await pool.query('SELECT status, user_at, total_net FROM tb_receive WHERE id = ?', [
      rv.id,
    ])) as unknown as [[{ status: string; user_at: number; total_net: number }]];
    expect(row).toEqual({ status: 'Receive', user_at: 1, total_net: total + 55000 });
  });

  it('nilai total dari klien diabaikan (dihitung ulang server)', async () => {
    const po = await makePo();
    const res = await call('POST', '/api/penerimaan', { ...body(po), total: 1, totalNet: 1 });
    expect(res.json<ReceiveDetail>().totalNet).toBe(5 * 70000 + 3 * 33333);
  });

  it('qty 0 = tidak datang: baris tidak disimpan, stok part itu tetap', async () => {
    const po = await makePo();
    const items = po.items.map((i, idx) => ({
      poDetailId: i.id,
      terima: idx === 1 ? 0 : 2,
      hargaSatuan: i.hargaSatuan,
      diskon: 0,
    }));
    const rv = (await call('POST', '/api/penerimaan', body(po, {}, items))).json<ReceiveDetail>();
    expect(rv.items).toHaveLength(1);
    expect((await getPart(parts[0]!)).stokAkhir).toBe(6);
    expect(await getPart(parts[1]!)).toMatchObject({ stokAkhir: 10, hargaBeli: 30000, hargaJual: 40000 });
  });

  it('pengaturan PPN/margin kosong: harga jual otomatis = harga beli (seperti aplikasi lama)', async () => {
    const po = await makePo();
    await call('POST', '/api/penerimaan', body(po));
    expect((await getPart(parts[0]!)).hargaJual).toBe(70000);
  });
});

describe('validasi', () => {
  it('BR-18: PO yang sama tidak bisa diterima dua kali (juga bila bersamaan)', async () => {
    const po = await makePo();
    const [a, b] = await Promise.all([
      call('POST', '/api/penerimaan', body(po)),
      call('POST', '/api/penerimaan', body(po)),
    ]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([201, 409]);
    expect((await getPart(parts[0]!)).stokAkhir).toBe(4 + 5);
    const again = await call('POST', '/api/penerimaan', body(po));
    expect(again.statusCode).toBe(409);
    expect(again.json().message).toMatch(/sudah diterima/);
    expect((await call('GET', `/api/penerimaan/po/${po.id}`)).statusCode).toBe(409);
    expect((await call('GET', '/api/penerimaan/po-options')).json()).toEqual([]);
  });

  it('D8: qty diterima tidak boleh melebihi qty dipesan; item harus dari PO itu dan lengkap', async () => {
    const po = await makePo();
    const over = po.items.map((i) => ({ poDetailId: i.id, terima: i.qty + 1, hargaSatuan: 1, diskon: 0 }));
    const r1 = await call('POST', '/api/penerimaan', body(po, {}, over));
    expect(r1.statusCode).toBe(422);
    expect(r1.json().errors['items.0.terima'][0]).toMatch(/maksimal 5/);

    const other = await makePo();
    const foreign = [{ poDetailId: other.items[0]!.id, terima: 1, hargaSatuan: 1, diskon: 0 }];
    expect(
      (await call('POST', '/api/penerimaan', body(po, {}, foreign))).json().errors['items.0.poDetailId'],
    ).toBeDefined();

    const partial = [{ poDetailId: po.items[0]!.id, terima: 1, hargaSatuan: 1, diskon: 0 }];
    expect((await call('POST', '/api/penerimaan', body(po, {}, partial))).json().errors.items).toBeDefined();
    expect((await getPart(parts[0]!)).stokAkhir).toBe(4);
  });

  it('wajib isi, semua qty 0 ditolak, diskon > sub total, uang muka hanya Credit dan ≤ total net', async () => {
    const po = await makePo();
    const empty = await call('POST', '/api/penerimaan', {});
    expect(Object.keys(empty.json().errors).sort()).toEqual(
      expect.arrayContaining(['caraBayar', 'ketReceive', 'poId', 'tanggalReceive']),
    );

    const zero = po.items.map((i) => ({ poDetailId: i.id, terima: 0, hargaSatuan: 1, diskon: 0 }));
    expect((await call('POST', '/api/penerimaan', body(po, {}, zero))).json().errors.items[0]).toMatch(
      /Minimal satu/,
    );

    const disc = po.items.map((i) => ({ poDetailId: i.id, terima: 1, hargaSatuan: 100, diskon: 101 }));
    expect(
      (await call('POST', '/api/penerimaan', body(po, {}, disc))).json().errors['items.0.diskon'],
    ).toBeDefined();

    expect(
      (await call('POST', '/api/penerimaan', body(po, { uangMuka: 5 }))).json().errors.uangMuka[0],
    ).toMatch(/Credit/);
    const tooMuch = await call(
      'POST',
      '/api/penerimaan',
      body(po, { caraBayar: 'Credit', uangMuka: 999_999_999 }),
    );
    expect(tooMuch.json().errors.uangMuka[0]).toMatch(/total net/);

    const early = await call('POST', '/api/penerimaan', body(po, { tanggalReceive: '2026-11-30' }));
    expect(early.json().errors.tanggalReceive[0]).toMatch(/sebelum tanggal PO/);
  });

  it('stok awal part terkunci setelah penerimaan (BR-20)', async () => {
    const po = await makePo();
    await call('POST', '/api/penerimaan', body(po));
    const p = await getPart(parts[0]!);
    const res = await call('PUT', `/api/parts/${p.id}`, {
      partName: p.partName,
      satuanId: p.satuanId,
      jenisId: p.jenisId,
      brandId: p.brandId,
      rakId: p.rakId,
      stokAwal: 100,
      hargaBeli: p.hargaBeli,
      hargaJual: p.hargaJual,
      deskripsi: '',
    });
    expect(res.statusCode).toBe(422);
    expect((await getPart(p.id)).stokAkhir).toBe(9);
  });
});

describe('daftar & detail (FR-RCV-07)', () => {
  it('filter, kartu stok, dan detail', async () => {
    const a = await makePo();
    const b = await makePo();
    await call('POST', '/api/penerimaan', body(a, { tanggalReceive: '2026-12-02', ketReceive: 'Pertama' }));
    await call('POST', '/api/penerimaan', body(b, { caraBayar: 'Credit', uangMuka: 1000 }));

    const list = (await call('GET', '/api/penerimaan')).json<{ data: ReceiveListItem[] }>();
    expect(list.data.map((r) => r.nomorReceive)).toEqual(['RV-002', 'RV-001']);
    expect(list.data[1]).toMatchObject({ poNumber: 'PO-001', supplierName: 'PT Sumber', itemCount: 2 });

    const q = async (qs: string) =>
      (await call('GET', `/api/penerimaan?${qs}`))
        .json<{ data: ReceiveListItem[] }>()
        .data.map((r) => r.nomorReceive);
    expect(await q('caraBayar=Credit')).toEqual(['RV-002']);
    expect(await q('search=pertama')).toEqual(['RV-001']);
    expect(await q('search=PO-002')).toEqual(['RV-002']);
    expect(await q('tglAkhir=2026-12-02')).toEqual(['RV-001']);

    const kartu = (await call('GET', `/api/parts/${parts[0]}/kartu-stok`)).json();
    expect(kartu.ringkasan).toMatchObject({ stokAwal: 4, masuk: 10, stokAkhir: 14, selisih: 0 });

    expect((await call('GET', '/api/penerimaan/9999')).statusCode).toBe(404);
  });
});
