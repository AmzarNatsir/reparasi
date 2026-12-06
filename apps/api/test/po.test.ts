import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { PoDetail, PoListItem } from '@reparasi/shared';
import { buildApp } from '../src/app';
import { pool } from '../src/db/client';
import { idCipher } from '../src/lib/ids';
import { createClient, seedTestUser, truncate } from './helpers';

// Pemesanan / Purchase Order (FR-PO-01..06, BR-06, BR-07, BR-17).

let app: FastifyInstance;
let client: ReturnType<typeof createClient>;
let supplierId: number;
let parts: number[];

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
    'tb_purchase_order',
    'tb_purchase_order_detail',
    'tb_receive',
    'tb_ms_supplier',
    'tb_ms_parts',
    'tb_com_satuan',
    'tb_com_jenis',
    'tb_com_brand',
    'tb_ms_rak',
  );
  const post = async (url: string, payload: object) => {
    const res = await client.request({ method: 'POST', url, payload });
    expect(res.statusCode, res.body).toBe(201);
    return res.json().id as number;
  };
  supplierId = await post('/api/supplier', { supplierName: 'PT Sumber Oli', supplierAddress: 'Makassar' });
  const refs = {
    satuanId: await post('/api/common/satuan', { satuan: 'Pcs' }),
    jenisId: await post('/api/common/jenis', { jenis: 'Oli' }),
    brandId: await post('/api/common/brand', { brandName: 'Shell' }),
    rakId: await post('/api/common/rak', { namaRak: 'A1' }),
  };
  parts = [];
  for (const [name, harga] of [
    ['Helix HX7', 70000],
    ['Advance AX5', 45500],
    ['Busi Iridium', 33333],
  ] as const) {
    parts.push(
      await post('/api/parts', {
        partName: name,
        ...refs,
        stokAwal: 5,
        hargaBeli: harga,
        hargaJual: harga + 10000,
        deskripsi: '',
      }),
    );
  }
});

const req = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) =>
  client.request({ method, url: `/api/po${url}`, payload });

const header = (extra: object = {}) => ({
  poDate: '2026-12-01',
  poDeliveryDate: '2026-12-03',
  supplierId,
  poRemark: 'Stok oli bulanan',
  ...extra,
});

async function createPo(extra: object = {}): Promise<PoDetail> {
  const res = await req('POST', '', header(extra));
  expect(res.statusCode, res.body).toBe(201);
  return res.json<PoDetail>();
}

async function addItem(poId: number, partId: number, qty: number | string, hargaSatuan: number | string) {
  return req('POST', `/${poId}/items`, { partId, qty, hargaSatuan });
}

async function markReceived(poId: number) {
  await pool.query("UPDATE tb_purchase_order SET status = 'Receive' WHERE id = ?", [poId]);
}

describe('header PO (FR-PO-01)', () => {
  it('membuat PO dengan nomor berurutan, status awal Purchase Order, total 0', async () => {
    const a = await createPo();
    const b = await createPo();
    expect(a.poNumber).toBe('PO-001');
    expect(b.poNumber).toBe('PO-002');
    expect(a).toMatchObject({
      status: 'Purchase Order',
      editable: true,
      poTotal: 0,
      items: [],
      poDate: '2026-12-01',
      poDeliveryDate: '2026-12-03',
      poRemark: 'Stok oli bulanan',
      supplier: { id: supplierId, name: 'PT Sumber Oli' },
      createdBy: 'Admin Test',
    });
    const [[row]] = (await pool.query('SELECT user_at, created_at FROM tb_purchase_order WHERE id = ?', [
      a.id,
    ])) as unknown as [[{ user_at: number; created_at: string | null }]];
    expect(row.user_at).toBe(1);
    expect(row.created_at).not.toBeNull();
  });

  it('nomor PO melanjutkan angka terbesar (data lama dobel tidak berpengaruh)', async () => {
    await pool.query(
      "INSERT INTO tb_purchase_order (po_number, po_date, id_supplier, status, user_at) VALUES ('PO-489', '2025-01-01', ?, 'Receive', 1), ('PO-101', '2025-01-02', ?, 'Receive', 1)",
      [supplierId, supplierId],
    );
    expect((await createPo()).poNumber).toBe('PO-490');
  });

  it('semua field wajib; tanggal kirim tidak boleh sebelum tanggal PO; supplier harus aktif', async () => {
    const res = await req('POST', '', {});
    expect(res.statusCode).toBe(422);
    expect(Object.keys(res.json().errors).sort()).toEqual([
      'poDate',
      'poDeliveryDate',
      'poRemark',
      'supplierId',
    ]);

    const early = await req('POST', '', header({ poDeliveryDate: '2026-11-30' }));
    expect(early.statusCode).toBe(422);
    expect(early.json().errors.poDeliveryDate[0]).toMatch(/sebelum tanggal PO/);

    await client.request({ method: 'DELETE', url: `/api/supplier/${supplierId}` });
    const gone = await req('POST', '', header());
    expect(gone.statusCode).toBe(422);
    expect(gone.json().errors.supplierId).toBeDefined();
  });

  it('header bisa diubah selama status Purchase Order', async () => {
    const po = await createPo();
    const res = await req('PUT', `/${po.id}`, header({ poRemark: 'Revisi', poDeliveryDate: '2026-12-10' }));
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      poRemark: 'Revisi',
      poDeliveryDate: '2026-12-10',
      poNumber: po.poNumber,
    });
  });
});

describe('item PO (FR-PO-03, FR-PO-04, BR-07, BR-17)', () => {
  it('3 item -> po_total = jumlah sub total; sub total dihitung server', async () => {
    const po = await createPo();
    expect((await addItem(po.id, parts[0]!, 2, 70000)).statusCode).toBe(201);
    expect((await addItem(po.id, parts[1]!, '3', '45,500')).statusCode).toBe(201);
    const last = await addItem(po.id, parts[2]!, 3, 33333);
    expect(last.statusCode).toBe(201);
    const d = last.json<PoDetail>();
    expect(d.items.map((i) => [i.qty, i.hargaSatuan, i.subTotal])).toEqual([
      [2, 70000, 140000],
      [3, 45500, 136500],
      [3, 33333, 99999],
    ]);
    expect(d.poTotal).toBe(140000 + 136500 + 99999);
    expect(d.items[0]).toMatchObject({ partName: 'Helix HX7', satuan: 'Pcs' });

    const [[row]] = (await pool.query('SELECT po_total FROM tb_purchase_order WHERE id = ?', [
      po.id,
    ])) as unknown as [[{ po_total: number }]];
    expect(row.po_total).toBe(376499);
  });

  it('ubah dan hapus item menghitung ulang po_total', async () => {
    const po = await createPo();
    await addItem(po.id, parts[0]!, 2, 70000);
    const d = (await addItem(po.id, parts[1]!, 1, 45500)).json<PoDetail>();
    const [first, second] = d.items;

    const upd = await req('PUT', `/${po.id}/items/${first!.id}`, {
      partId: parts[0],
      qty: 5,
      hargaSatuan: 68000,
    });
    expect(upd.statusCode).toBe(200);
    expect(upd.json<PoDetail>().poTotal).toBe(5 * 68000 + 45500);

    const del = await req('DELETE', `/${po.id}/items/${second!.id}`);
    expect(del.statusCode).toBe(200);
    expect(del.json<PoDetail>()).toMatchObject({ poTotal: 340000, items: [{ id: first!.id }] });
  });

  it('qty minimal 1, harga rupiah penuh, part harus ada dan tidak boleh dobel di satu PO', async () => {
    const po = await createPo();
    const bad = await addItem(po.id, parts[0]!, 0, 1.5);
    expect(bad.statusCode).toBe(422);
    expect(Object.keys(bad.json().errors).sort()).toEqual(['hargaSatuan', 'qty']);

    expect((await addItem(po.id, 9999, 1, 1000)).json().errors.partId).toBeDefined();

    await addItem(po.id, parts[0]!, 1, 70000);
    const dup = await addItem(po.id, parts[0]!, 2, 70000);
    expect(dup.statusCode).toBe(422);
    expect(dup.json().errors.partId[0]).toMatch(/sudah ada di PO/);
  });

  it('item milik PO lain tidak bisa diubah lewat PO ini', async () => {
    const a = await createPo();
    const b = await createPo();
    const item = (await addItem(a.id, parts[0]!, 1, 70000)).json<PoDetail>().items[0]!;
    expect((await req('DELETE', `/${b.id}/items/${item.id}`)).statusCode).toBe(404);
    expect(
      (await req('PUT', `/${b.id}/items/${item.id}`, { partId: parts[0], qty: 9, hargaSatuan: 1 }))
        .statusCode,
    ).toBe(404);
  });
});

describe('PO yang sudah diterima terkunci (BR-06)', () => {
  it('header, item, dan hapus PO ditolak 409', async () => {
    const po = await createPo();
    const item = (await addItem(po.id, parts[0]!, 1, 70000)).json<PoDetail>().items[0]!;
    await markReceived(po.id);

    const detail = (await req('GET', `/${po.id}`)).json<PoDetail>();
    expect(detail.editable).toBe(false);

    for (const res of [
      await req('PUT', `/${po.id}`, header()),
      await addItem(po.id, parts[1]!, 1, 1000),
      await req('PUT', `/${po.id}/items/${item.id}`, { partId: parts[0], qty: 3, hargaSatuan: 1 }),
      await req('DELETE', `/${po.id}/items/${item.id}`),
      await req('DELETE', `/${po.id}`),
    ]) {
      expect(res.statusCode).toBe(409);
      expect(res.json().message).toMatch(/sudah diterima/);
    }
    expect((await req('GET', `/${po.id}`)).json<PoDetail>().poTotal).toBe(70000);
  });
});

describe('hapus PO', () => {
  it('soft delete: hilang dari daftar dan detail, baris tetap ada', async () => {
    const po = await createPo();
    const res = await req('DELETE', `/${po.id}`);
    expect(res.statusCode).toBe(200);
    expect((await req('GET', `/${po.id}`)).statusCode).toBe(404);
    expect((await req('GET', '')).json().meta.total).toBe(0);
    const [[row]] = (await pool.query('SELECT user_del, deleted_at FROM tb_purchase_order WHERE id = ?', [
      po.id,
    ])) as unknown as [[{ user_del: number; deleted_at: string | null }]];
    expect(row.user_del).toBe(1);
    expect(row.deleted_at).not.toBeNull();
    // Nomor yang sudah terpakai tidak dipakai ulang.
    expect((await createPo()).poNumber).toBe('PO-002');
  });
});

describe('daftar PO (FR-PO-05)', () => {
  it('filter search / status / tanggal, terbaru dulu', async () => {
    const a = await createPo({ poDate: '2026-11-01', poDeliveryDate: '2026-11-02', poRemark: 'Ban' });
    const b = await createPo({ poDate: '2026-12-01', poRemark: 'Pelumas' });
    await addItem(b.id, parts[0]!, 2, 70000);
    await markReceived(a.id);

    const all = (await req('GET', '')).json<{ data: PoListItem[]; meta: { total: number } }>();
    expect(all.data.map((r) => r.poNumber)).toEqual(['PO-002', 'PO-001']);
    expect(all.data[0]).toMatchObject({ supplierName: 'PT Sumber Oli', poTotal: 140000, itemCount: 1 });
    expect(all.data[0]!.ref).toBe(idCipher.encrypt(b.id));

    const q = async (qs: string) =>
      (await req('GET', `?${qs}`)).json<{ data: PoListItem[] }>().data.map((r) => r.poNumber);
    expect(await q('search=pelumas')).toEqual(['PO-002']);
    expect(await q('search=sumber')).toEqual(['PO-002', 'PO-001']);
    expect(await q('status=Receive')).toEqual(['PO-001']);
    expect(await q('tglAwal=2026-11-15&tglAkhir=2026-12-31')).toEqual(['PO-002']);
    expect(await q('status=bukan-status')).toEqual(['PO-002', 'PO-001']);
  });
});

describe('link lama dan cetak (FR-PO-02, FR-PO-06)', () => {
  it('detail bisa dibuka dengan id angka atau token terenkripsi aplikasi lama', async () => {
    const po = await createPo();
    const token = idCipher.encrypt(po.id);
    const res = await req('GET', `/${encodeURIComponent(token)}`);
    expect(res.statusCode).toBe(200);
    expect(res.json<PoDetail>().id).toBe(po.id);
    expect((await req('GET', '/bukan-token')).statusCode).toBe(404);
  });

  it('item lama /pemesanan/editItem/{id} bisa ditelusuri ke PO-nya', async () => {
    const po = await createPo();
    const item = (await addItem(po.id, parts[0]!, 1, 70000)).json<PoDetail>().items[0]!;
    expect((await req('GET', `/items/${item.id}`)).json()).toEqual({
      poId: po.id,
      ref: idCipher.encrypt(po.id),
    });
  });

  it('PDF A4 dan redirect URL cetak lama', async () => {
    const po = await createPo();
    await addItem(po.id, parts[0]!, 2, 70000);
    const pdf = await req('GET', `/${po.id}/print`);
    expect(pdf.statusCode).toBe(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(pdf.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');

    const legacy = await client.request({ method: 'GET', url: `/pemesanan/print/${po.id}` });
    expect(legacy.statusCode).toBe(302);
    expect(legacy.headers.location).toBe(`/api/po/${po.id}/print`);
  });

  it('wajib login', async () => {
    const anon = await app.inject({ method: 'GET', url: '/api/po' });
    expect(anon.statusCode).toBe(401);
  });
});
