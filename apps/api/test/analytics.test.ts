import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app';
import { pool } from '../src/db/client';
import { getTopItems, getYoy } from '../src/modules/home/analytics.service';
import { createClient, seedTestUser, truncate } from './helpers';

// Dashboard analitik: YoY pembelian/penjualan, pekerjaan & part terbanyak. Waktu acuan: 24 Nov 2026 WITA.
const NOW = new Date('2026-11-24T02:00:00Z');

let app: FastifyInstance;

beforeAll(async () => {
  await seedTestUser();
  await truncate(
    'tb_receive',
    'tb_service',
    'tb_service_pekerjaan',
    'tb_service_parts',
    'tb_set_pekerjaan',
    'tb_set_kategori_pekerjaan',
    'tb_ms_parts',
    'tb_com_satuan',
    'tb_ms_vehicle',
  );
  await pool.query(
    "INSERT INTO tb_ms_vehicle (id, oid_vehicle, plat_number, oid_brand, oid_model, oid_type, oid_jenis, oid_color, oid_customer, year, crud, user_at) VALUES (1,'VH-001','DD 1','BR-001','ML-001','TU-001','JS-001','CL-001','CS-001','2020','I',1)",
  );
  const conn = await pool.getConnection();
  try {
    await conn.query("SET SESSION sql_mode = ''");
    await conn.query(
      `INSERT INTO tb_receive (nomor_receive, tanggal_receive, po_reff, cara_bayar, total_net, user_at, deleted_at) VALUES
         ('RV-001','2026-01-10',1,'Cash',100000,1,NULL),
         ('RV-002','2026-01-20',1,'Cash', 50000,1,NULL),
         ('RV-003','2025-01-15',1,'Cash', 80000,1,NULL),
         ('RV-004','2026-11-05',1,'Cash', 70000,1,NULL),
         ('RV-005','2026-11-06',1,'Cash',999999,1,'2026-11-07'),
         ('RV-006','2025-12-01',1,'Cash', 30000,1,NULL)`,
    );
    await conn.query(
      `INSERT INTO tb_service (id, tgl_service, no_service, unit_id, deskripsi, cara_bayar, total_net, user_at, user_del) VALUES
         (1,'2026-11-02','INV-001',1,'-','Cash',200000,1,NULL),
         (2,'2026-11-20','INV-002',1,'-','Cash',300000,1,NULL),
         (3,'2026-03-03','INV-003',1,'-','Cash',400000,1,NULL),
         (4,'2025-11-11','INV-004',1,'-','Cash',150000,1,NULL),
         (5,'2026-11-21','INV-005',1,'-','Cash',777777,1,1),
         (6,'2025-11-28','INV-006',1,'-','Cash',50000,1,NULL)`,
    );
  } finally {
    conn.release();
  }
  await pool.query(
    `INSERT INTO tb_set_kategori_pekerjaan (id, kategori_pekerjaan, user_at) VALUES (1,'Mesin',1)`,
  );
  await pool.query(
    `INSERT INTO tb_set_pekerjaan (id, kategori_id, nama_pekerjaan, biaya, aktif, user_at) VALUES
       (1,1,'Ganti oli',25000,1,1),(2,1,'Tune up',150000,1,1)`,
  );
  await pool.query(
    `INSERT INTO tb_com_satuan (id, oid_satuan, satuan, crud, user_at) VALUES (1,'ST-001','Pcs','I',1)`,
  );
  await pool.query(
    `INSERT INTO tb_ms_parts (id, oid_part, part_name, id_satuan, id_jenis, id_brand, crud, user_at) VALUES
       (1,'PR-001','Oli',1,1,1,'I',1),(2,'PR-002','Busi',1,1,1,'I',1)`,
  );
  await pool.query(
    `INSERT INTO tb_service_pekerjaan (service_id, pekerjaan_id, biaya) VALUES
       (1,1,25000),(2,1,30000),(2,2,150000),(3,2,150000),(3,2,150000),(5,1,99999)`,
  );
  await pool.query(
    `INSERT INTO tb_service_parts (service_id, part_id, jumlah, harga, sub_total) VALUES
       (1,1,1,85000,85000),(2,1,2,85000,170000),(2,2,4,30000,120000),(3,2,10,30000,300000),(5,1,50,1,50)`,
  );
  app = await buildApp();
});
afterAll(async () => {
  await app.close();
  // Jangan tinggalkan data yang merujuk master (mis. part -> brand 1) untuk file test berikutnya.
  await truncate(
    'tb_receive',
    'tb_service',
    'tb_service_pekerjaan',
    'tb_service_parts',
    'tb_set_pekerjaan',
    'tb_set_kategori_pekerjaan',
    'tb_ms_parts',
    'tb_com_satuan',
    'tb_ms_vehicle',
  );
});

describe('YoY pembelian & penjualan', () => {
  it('per bulan, tahun ini vs tahun lalu; bulan belum berjalan = null; data terhapus tidak dihitung', async () => {
    const d = await getYoy(undefined, NOW);
    expect(d.year).toBe(2026);
    expect(d.throughMonth).toBe(11);
    expect(d.months[0]).toEqual({
      month: 1,
      pembelian: 150000,
      pembelianLalu: 80000,
      penjualan: 0,
      penjualanLalu: 0,
    });
    expect(d.months[10]).toEqual({
      month: 11,
      pembelian: 70000,
      pembelianLalu: 0,
      penjualan: 500000,
      penjualanLalu: 200000,
    });
    expect(d.months[11]).toEqual({
      month: 12,
      pembelian: null,
      pembelianLalu: 30000,
      penjualan: null,
      penjualanLalu: 0,
    });
    // YTD adil: 1 Jan - 24 Nov 2026 vs 1 Jan - 24 Nov 2025 (28 Nov & Desember 2025 tidak ikut).
    expect(d).toMatchObject({ partialMonth: 11, ytdThrough: '2026-11-24' });
    expect(d.ytd).toEqual({
      pembelian: 220000,
      pembelianLalu: 80000,
      penjualan: 900000,
      penjualanLalu: 150000,
    });
  });

  it('tahun lalu: semua bulan terisi', async () => {
    const d = await getYoy(2025, NOW);
    expect(d).toMatchObject({ throughMonth: 12, partialMonth: null, ytdThrough: '2025-12-31' });
    expect(d.months[11]!.pembelian).toBe(30000);
  });
});

describe('pekerjaan & part terbanyak', () => {
  it('bulan berjalan: urut jumlah, service terhapus tidak dihitung', async () => {
    const t = await getTopItems('bulan', 10, NOW);
    expect(t).toMatchObject({ start: '2026-11-01', end: '2026-12-01' });
    expect(t.pekerjaan).toEqual([
      { id: 1, nama: 'Ganti oli', kategori: 'Mesin', jumlah: 2, total: 55000 },
      { id: 2, nama: 'Tune up', kategori: 'Mesin', jumlah: 1, total: 150000 },
    ]);
    expect(t.parts).toEqual([
      { id: 2, oidPart: 'PR-002', nama: 'Busi', satuan: 'Pcs', qty: 4, total: 120000, transaksi: 1 },
      { id: 1, oidPart: 'PR-001', nama: 'Oli', satuan: 'Pcs', qty: 3, total: 255000, transaksi: 2 },
    ]);
  });

  it('tahun berjalan', async () => {
    const t = await getTopItems('tahun', 10, NOW);
    expect(t.pekerjaan.map((p) => [p.nama, p.jumlah])).toEqual([
      ['Tune up', 3],
      ['Ganti oli', 2],
    ]);
    expect(t.parts[0]).toMatchObject({ nama: 'Busi', qty: 14, transaksi: 2 });
  });

  it('endpoint butuh login dan menerima parameter', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/home/yoy' })).statusCode).toBe(401);
    const client = createClient(app);
    await client.login();
    const yoy = await client.request({ method: 'GET', url: '/api/home/yoy?tahun=2025' });
    expect(yoy.json().year).toBe(2025);
    const top = await client.request({ method: 'GET', url: '/api/home/top?periode=tahun' });
    expect(top.json().periode).toBe('tahun');
    expect((await client.request({ method: 'GET', url: '/api/home/top?periode=aneh' })).json().periode).toBe(
      'bulan',
    );
  });
});
