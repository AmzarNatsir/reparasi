import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app';
import { pool } from '../src/db/client';
import { getDashboardSummary } from '../src/modules/home/home.service';
import { monthRangeWita } from '../src/lib/time';
import { createClient, seedTestUser, truncate } from './helpers';

// Waktu acuan tetap: 24 Nov 2026 10:00 WITA.
const NOW = new Date('2026-11-24T02:00:00Z');

let app: FastifyInstance;

async function seed() {
  await truncate('tb_service', 'tb_ms_vehicle', 'tb_ms_customer', 'tb_ms_parts', 'tb_purchase_order');

  await pool.query(
    `INSERT INTO tb_ms_customer (oid_customer, customer_name, customer_address, customer_email, customer_phone, crud, user_at, user_del) VALUES
       ('CS-001','Aktif','-','-','-','I',1,NULL),
       ('CS-002','Diubah','-','-','-','U',1,NULL),
       ('CS-003','Dihapus crud','-','-','-','D',1,1),
       ('CS-004','Dihapus user_del','-','-','-','I',1,1)`,
  );
  await pool.query(
    `INSERT INTO tb_ms_parts (oid_part, part_name, id_satuan, id_jenis, id_brand, crud, user_at, deleted_at) VALUES
       ('PR-001','A',1,1,1,'I',1,NULL), ('PR-002','B',1,1,1,'U',1,NULL), ('PR-003','C',1,1,1,'I',1,NOW())`,
  );
  await pool.query(
    `INSERT INTO tb_purchase_order (po_number, po_date, id_supplier, user_at, status, deleted_at) VALUES
       ('PO-001','2026-11-01',1,1,'Receive',NULL),
       ('PO-002','2026-11-30',1,1,'Receive',NULL),
       ('PO-003','2026-11-15',1,1,'Purchase Order',NULL),
       ('PO-004','2026-10-31',1,1,'Receive',NULL),
       ('PO-005','2026-12-01',1,1,'Receive',NULL),
       ('PO-006','2026-11-10',1,1,'Receive',NOW())`,
  );
  await pool.query(
    `INSERT INTO tb_ms_vehicle (oid_vehicle, plat_number, oid_brand, oid_model, oid_type, oid_jenis, oid_color, oid_customer, year, crud, user_at)
     VALUES ('VH-001','DD 1234 XY','BR-001','ML-001','TU-001','JS-001','CL-001','CS-001','2020','I',1)`,
  );
  const svc = (no: string, tgl: string, net: number) =>
    pool.query(
      `INSERT INTO tb_service (tgl_service, no_service, unit_id, deskripsi, cara_bayar, total_pekerjaan, total_parts, total_pekerjaa_parts, total_net, user_at)
       VALUES (?, ?, 1, '-', 'Cash', 0, 0, 0, ?, 1)`,
      [tgl, no, net],
    );
  await svc('INV-001', '2026-11-01', 150000);
  await svc('INV-002', '2026-11-30', 250000.4);
  await svc('INV-003', '2026-10-31', 999999); // bulan lalu
  await svc('INV-004', '2026-12-01', 888888); // bulan depan
}

beforeAll(async () => {
  await seedTestUser();
  await seed();
  app = await buildApp();
});
afterAll(async () => {
  await app.close();
});

describe('monthRangeWita', () => {
  it('memakai bulan WITA, bukan UTC', () => {
    // 31 Okt 2026 17:00 UTC = 1 Nov 2026 01:00 WITA
    expect(monthRangeWita(new Date('2026-10-31T17:00:00Z'))).toEqual({
      year: 2026,
      month: 11,
      start: '2026-11-01',
      end: '2026-12-01',
    });
  });
  it('Desember -> Januari tahun berikutnya', () => {
    expect(monthRangeWita(new Date('2026-12-15T00:00:00Z')).end).toBe('2027-01-01');
  });
});

describe('dashboard (FR-HOME-01..04)', () => {
  it('menghitung kartu sesuai aturan', async () => {
    const s = await getDashboardSummary(NOW);
    expect(s.period).toEqual({ year: 2026, month: 11, start: '2026-11-01', end: '2026-12-01' });
    expect(s.totalCustomers).toBe(2); // tanpa crud=D maupun user_del
    expect(s.totalParts).toBe(2); // tanpa deleted_at
    expect(s.poReceivedThisMonth).toBe(2); // PO-001, PO-002
    expect(s.salesThisMonth).toBe(400000); // 150000 + 250000.4, dibulatkan (B3)
    expect(s.generatedAt).toBe('2026-11-24 10:00:00');
  });

  it('endpoint wajib login', async () => {
    const res = await createClient(app).request({ method: 'GET', url: '/api/home/summary' });
    expect(res.statusCode).toBe(401);
  });

  it('endpoint mengembalikan ringkasan untuk user login', async () => {
    const client = createClient(app);
    await client.login();
    const res = await client.request({ method: 'GET', url: '/api/home/summary' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      totalCustomers: 2,
      totalParts: 2,
      period: { start: expect.stringMatching(/^\d{4}-\d{2}-01$/) },
    });
  });
});
