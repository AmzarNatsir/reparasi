import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app';
import { pool } from '../src/db/client';
import { PART_IMAGE_DIR } from '../src/lib/upload';
import { TEST_USER, createClient, seedTestUser, truncate } from './helpers';

// Manajemen stok / parts (FR-PRT-*) + kartu stok + gambar. Keputusan D7: stok hanya berubah lewat
// penerimaan dan service; form part tidak bisa mengubah stok akhir.

let app: FastifyInstance;
let client: ReturnType<typeof createClient>;
let refs: { satuanId: number; jenisId: number; brandId: number; rakId: number };

beforeAll(async () => {
  expect(PART_IMAGE_DIR).toBe('/tmp/reparasi-test-parts');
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
    'tb_ms_parts',
    'tb_com_satuan',
    'tb_com_jenis',
    'tb_com_brand',
    'tb_ms_rak',
    'tb_purchase_order_detail',
    'tb_receive',
    'tb_receive_detail',
    'tb_service',
    'tb_service_parts',
  );
  fs.rmSync(PART_IMAGE_DIR, { recursive: true, force: true });
  fs.mkdirSync(PART_IMAGE_DIR, { recursive: true });
  const c = (url: string, payload: object) =>
    client.request({ method: 'POST', url: `/api/common/${url}`, payload }).then((r) => r.json().id as number);
  refs = {
    satuanId: await c('satuan', { satuan: 'Liter' }),
    jenisId: await c('jenis', { jenis: 'Oli' }),
    brandId: await c('brand', { brandName: 'Shell' }),
    rakId: await c('rak', { namaRak: 'ETALASE A' }),
  };
});

const req = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) =>
  client.request({ method, url: `/api/parts${url}`, payload });
const body = (extra: object = {}) => ({
  partName: 'Shell Helix HX7',
  ...refs,
  stokAwal: 10,
  hargaBeli: '70,000',
  hargaJual: 85000,
  deskripsi: 'Oli mesin',
  ...extra,
});
const createPart = async (extra: object = {}) => {
  const res = await req('POST', '', body(extra));
  expect(res.statusCode, JSON.stringify(res.json())).toBe(201);
  return res.json();
};

async function receive(partId: number, tanggal: string, terima: number, opts: { deleted?: boolean } = {}) {
  const conn = await pool.getConnection();
  try {
    // Kolom NOT NULL lain (cara_bayar, total, ...) tidak relevan untuk test ini.
    await conn.query("SET SESSION sql_mode = ''");
    const [h] = (await conn.query(
      "INSERT INTO tb_receive (nomor_receive, tanggal_receive, po_reff, user_at, deleted_at) VALUES (CONCAT('RV-', LPAD(FLOOR(RAND()*999),3,'0')), ?, 1, 1, ?)",
      [tanggal, opts.deleted ? '2026-01-01' : null],
    )) as unknown as [{ insertId: number }];
    await conn.query(
      'INSERT INTO tb_receive_detail (id_head, id_part, terima, `order`, harga_satuan, diskon, sub_total) VALUES (?, ?, ?, ?, 70000, 0, ?)',
      [h.insertId, partId, terima, terima, terima * 70000],
    );
    return h.insertId;
  } finally {
    await conn.query('SET SESSION sql_mode = @@GLOBAL.sql_mode');
    conn.release();
  }
}
async function sell(partId: number, tanggal: string, jumlah: number) {
  const conn = await pool.getConnection();
  try {
    await conn.query("SET SESSION sql_mode = '', FOREIGN_KEY_CHECKS = 0");
    const [h] = (await conn.query(
      "INSERT INTO tb_service (tgl_service, no_service, unit_id) VALUES (?, CONCAT('INV-', FLOOR(RAND()*999)), 1)",
      [tanggal],
    )) as unknown as [{ insertId: number }];
    await conn.query(
      'INSERT INTO tb_service_parts (service_id, part_id, jumlah, harga, sub_total) VALUES (?, ?, ?, 85000, ?)',
      [h.insertId, partId, jumlah, jumlah * 85000],
    );
  } finally {
    await conn.query('SET SESSION sql_mode = @@GLOBAL.sql_mode, FOREIGN_KEY_CHECKS = 1');
    conn.release();
  }
}

describe('parts CRUD (FR-PRT-01, FR-PRT-05)', () => {
  it('tambah: kode PR-001, stok akhir = stok awal, harga teks "70,000" diterima, nama relasi tampil', async () => {
    const p = await createPart();
    expect(p).toMatchObject({
      oidPart: 'PR-001',
      stokAwal: 10,
      stokAkhir: 10,
      hargaBeli: 70000,
      hargaJual: 85000,
      satuan: 'Liter',
      jenis: 'Oli',
      brandName: 'Shell',
      namaRak: 'ETALASE A',
      mutasi: 0,
      gambar: null,
    });
  });

  it('stok akhir tidak bisa dikirim lewat form (D7)', async () => {
    const p = await createPart({ stokAkhir: 999 });
    expect(p.stokAkhir).toBe(10);
  });

  it.each([
    [{ stokAwal: '' }, 'stokAwal'],
    [{ stokAwal: -1 }, 'stokAwal'],
    [{ stokAwal: 1.5 }, 'stokAwal'],
    [{ rakId: '' }, 'rakId'],
    [{ hargaJual: -5 }, 'hargaJual'],
  ])('validasi %j', async (patch, field) => {
    const res = await req('POST', '', body(patch));
    expect(res.statusCode).toBe(422);
    expect(res.json().errors[field]).toBeDefined();
  });

  it('brand yang sudah dihapus / rak yang tidak ada ditolak', async () => {
    await pool.query("UPDATE tb_com_brand SET crud = 'D', user_del = 1 WHERE id = ?", [refs.brandId]);
    expect((await req('POST', '', body())).json().errors.brandId[0]).toMatch(/tidak ditemukan/);
    // Rujukan divalidasi paralel: pakai brand aktif supaya yang gagal hanya rak.
    await pool.query("UPDATE tb_com_brand SET crud = 'U', user_del = NULL WHERE id = ?", [refs.brandId]);
    expect((await req('POST', '', body({ rakId: 9999 }))).json().errors.rakId).toBeDefined();
  });

  it('ubah stok awal sebelum ada mutasi: stok akhir ikut', async () => {
    const p = await createPart();
    const res = await req('PUT', `/${p.id}`, body({ stokAwal: 25 }));
    expect(res.json()).toMatchObject({ stokAwal: 25, stokAkhir: 25 });
  });

  it('setelah ada mutasi: stok awal terkunci, ubah field lain tidak menyentuh stok akhir', async () => {
    const p = await createPart();
    await receive(p.id, '2026-11-01', 5);
    await pool.query('UPDATE tb_ms_parts SET stok_akhir = 15 WHERE id = ?', [p.id]); // efek penerimaan

    const locked = await req('PUT', `/${p.id}`, body({ stokAwal: 30 }));
    expect(locked.statusCode).toBe(422);
    expect(locked.json().errors.stokAwal[0]).toMatch(/tidak bisa diubah/);

    const ok = await req('PUT', `/${p.id}`, body({ partName: 'Shell Helix HX8', hargaJual: 90000 }));
    expect(ok.json()).toMatchObject({ partName: 'Shell Helix HX8', stokAwal: 10, stokAkhir: 15, mutasi: 1 });
  });

  it('hapus: soft delete (deleted_at + user_del + crud D) bila belum dipakai', async () => {
    const p = await createPart();
    expect((await req('DELETE', `/${p.id}`)).statusCode).toBe(200);
    const [rows] = (await pool.query('SELECT crud, user_del, deleted_at FROM tb_ms_parts WHERE id = ?', [
      p.id,
    ])) as unknown as [Array<{ crud: string; user_del: number; deleted_at: string | null }>];
    expect(rows[0]).toMatchObject({ crud: 'D', user_del: TEST_USER.id });
    expect(rows[0]!.deleted_at).not.toBeNull();
    expect((await req('GET', '')).json().meta.total).toBe(0);
  });

  it.each([
    [
      'PO',
      'INSERT INTO tb_purchase_order_detail (id_head, id_part, qty, harga_satuan, sub_total) VALUES (1, ?, 1, 1, 1)',
    ],
    ['penerimaan', null],
    ['service', null],
  ])('dipakai %s -> tidak bisa dihapus', async (label, sqlText) => {
    const p = await createPart();
    if (label === 'PO') await pool.query(sqlText!, [p.id]);
    if (label === 'penerimaan') await receive(p.id, '2026-11-01', 1);
    if (label === 'service') await sell(p.id, '2026-11-01', 1);
    const res = await req('DELETE', `/${p.id}`);
    expect(res.statusCode).toBe(409);
    expect(res.json().message).toContain(`1 ${label}`);
  });
});

describe('kartu stok (FR-PRT-06)', () => {
  it('mutasi kronologis dengan saldo berjalan; penerimaan terhapus tidak dihitung', async () => {
    const p = await createPart({ stokAwal: 10 });
    await sell(p.id, '2026-11-03', 4);
    await receive(p.id, '2026-11-01', 5);
    await receive(p.id, '2026-11-02', 100, { deleted: true });
    await receive(p.id, '2026-11-05', 2);
    await pool.query('UPDATE tb_ms_parts SET stok_akhir = 13 WHERE id = ?', [p.id]);

    const k = (await req('GET', `/${p.id}/kartu-stok`)).json();
    expect(k.ringkasan).toEqual({
      stokAwal: 10,
      masuk: 7,
      keluar: 4,
      stokHitung: 13,
      stokAkhir: 13,
      selisih: 0,
    });
    expect(
      k.mutasi.map((m: { tanggal: string; masuk: number; keluar: number; saldo: number }) => [
        m.tanggal,
        m.masuk,
        m.keluar,
        m.saldo,
      ]),
    ).toEqual([
      ['2026-11-01', 5, 0, 15],
      ['2026-11-03', 0, 4, 11],
      ['2026-11-05', 2, 0, 13],
    ]);
  });

  it('selisih dilaporkan bila stok akhir tidak cocok (data lama)', async () => {
    const p = await createPart({ stokAwal: 0 });
    await pool.query('UPDATE tb_ms_parts SET stok_akhir = 10 WHERE id = ?', [p.id]); // seperti PR-020
    const k = (await req('GET', `/${p.id}/kartu-stok`)).json();
    expect(k.ringkasan).toMatchObject({ stokHitung: 0, stokAkhir: 10, selisih: 10 });
  });
});

describe('gambar part (FR-PRT-02)', () => {
  const PNG = Buffer.from(
    '89504e470d0a1a0a0000000d4948445200000001000000010806000000' +
      '1f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082',
    'hex',
  );

  function multipart(filename: string, content: Buffer, type = 'image/png') {
    const boundary = '----reparasiTest';
    const head = Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="gambar"; filename="${filename}"\r\nContent-Type: ${type}\r\n\r\n`,
    );
    const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
    return {
      payload: Buffer.concat([head, content, tail]),
      headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
    };
  }
  const upload = (id: number, filename: string, content: Buffer, type?: string) => {
    const m = multipart(filename, content, type);
    return client.request({
      method: 'POST',
      url: `/api/parts/${id}/gambar`,
      payload: m.payload,
      headers: m.headers,
    });
  };

  it('unggah PNG -> tersimpan, dilayani di /storage/parts/, ganti gambar menghapus yang lama', async () => {
    const p = await createPart();
    const a = await upload(p.id, 'oli shell.png', PNG);
    expect(a.statusCode, a.body).toBe(200);
    const first = a.json().gambar as string;
    expect(first).toMatch(/^\d+_oli-shell\.png$/);
    expect(fs.existsSync(path.join(PART_IMAGE_DIR, first))).toBe(true);

    const served = await app.inject({ method: 'GET', url: `/storage/parts/${encodeURIComponent(first)}` });
    expect(served.statusCode).toBe(200);
    expect(served.headers['content-type']).toContain('image/png');

    // Nama berbeda supaya tidak bentrok di detik yang sama.
    const b = await upload(p.id, 'baru.png', PNG);
    const second = b.json().gambar as string;
    expect(second).not.toBe(first);
    expect(fs.existsSync(path.join(PART_IMAGE_DIR, first))).toBe(false);
    expect(fs.existsSync(path.join(PART_IMAGE_DIR, second))).toBe(true);

    const del = await client.request({ method: 'DELETE', url: `/api/parts/${p.id}/gambar` });
    expect(del.json().gambar).toBeNull();
    expect(fs.existsSync(path.join(PART_IMAGE_DIR, second))).toBe(false);
  });

  it('bukan gambar (dicek dari isi, bukan nama/Content-Type) -> 422', async () => {
    const p = await createPart();
    const res = await upload(p.id, 'virus.png', Buffer.from('<?php echo 1; ?>'), 'image/png');
    expect(res.statusCode).toBe(422);
    expect(res.json().errors.gambar[0]).toMatch(/JPG, PNG, WEBP, atau GIF/);
  });

  it('lebih dari 2 MB -> 422', async () => {
    const p = await createPart();
    const big = Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)]);
    const res = await upload(p.id, 'besar.png', big);
    expect(res.statusCode).toBe(422);
    expect(res.json().errors.gambar[0]).toMatch(/2 MB/);
  });

  it('nama file berbahaya dibersihkan (tidak bisa keluar folder)', async () => {
    const p = await createPart();
    const res = await upload(p.id, '../../etc/passwd.png', PNG);
    const name = res.json().gambar as string;
    expect(name).not.toContain('/');
    expect(name).not.toContain('..');
    expect(fs.existsSync(path.join(PART_IMAGE_DIR, name))).toBe(true);
  });
});
