import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app';
import { pool } from '../src/db/client';
import { assertTestDatabase, createClient, seedTestUser, truncate } from './helpers';

// Validasi hapus: data master yang SUDAH DIPAKAI data lain tidak boleh dihapus (409),
// dan jumlah pemakaian dikirim ke klien (`usage`) supaya tombol hapus dinonaktifkan.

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

const TABLES = [
  'tb_com_brand',
  'tb_com_model',
  'tb_com_type',
  'tb_com_ccunit',
  'tb_com_color',
  'tb_com_jenis',
  'tb_com_satuan',
  'tb_ms_rak',
  'tb_ms_vehicle',
  'tb_ms_parts',
];

beforeEach(async () => {
  await truncate(...TABLES);
  // Beberapa baris pengisi supaya id master berbeda dari id pemakai
  // (subquery yang salah menulis kolom luar pernah lolos test karena id kebetulan sama).
  for (let i = 0; i < 3; i++) {
    await insertRaw('tb_ms_parts', { oid_part: `PR-9${i}0`, part_name: 'pengisi', deleted_at: '2026-01-01' });
    await insertRaw('tb_ms_vehicle', { oid_vehicle: `VH-9${i}0`, crud: 'D', user_del: 1 });
    await insertRaw('tb_com_model', { oid_model: `ML-9${i}0`, crud: 'D', user_del: 1 });
    await insertRaw('tb_com_type', { oid_type: `TU-9${i}0`, crud: 'D', user_del: 1 });
  }
});

/** Insert hanya kolom yang perlu (kolom NOT NULL lain diisi default MySQL). */
async function insertRaw(table: string, values: Record<string, unknown>): Promise<number> {
  assertTestDatabase();
  const cols = Object.keys(values);
  const conn = await pool.getConnection();
  try {
    await conn.query("SET SESSION sql_mode = '', FOREIGN_KEY_CHECKS = 0");
    const [res] = (await conn.query(
      `INSERT INTO \`${table}\` (${cols.map((c) => `\`${c}\``).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
      Object.values(values),
    )) as unknown as [{ insertId: number }];
    return res.insertId;
  } finally {
    await conn.query('SET SESSION sql_mode = @@GLOBAL.sql_mode, FOREIGN_KEY_CHECKS = 1');
    conn.release();
  }
}

const api = (path: string) => `/api/common/${path}`;
const get = (path: string) => client.request({ method: 'GET', url: api(path) });
const del = (path: string) => client.request({ method: 'DELETE', url: api(path) });
const create = async (path: string, payload: object) => {
  const res = await client.request({ method: 'POST', url: api(path), payload });
  expect(res.statusCode).toBe(201);
  return res.json() as { id: number; [k: string]: unknown };
};

interface Master {
  id: number;
  code: string | null;
}

interface Case {
  name: string;
  master: string;
  /** Buat master yang akan dipakai. */
  make: () => Promise<Master>;
  /** Label pemakai yang diharapkan di `usage`. */
  label: string;
  /** Buat data pemakai yang MASIH AKTIF. */
  use: (m: Master) => Promise<{ table: string; id: number }>;
  /** Cara menandai pemakai sudah dihapus. */
  retire: { set: string } | null;
}

const brand = async () => {
  const b = await create('brand', { brandName: 'Toyota' });
  return { id: b.id, code: b.oidBrand as string };
};
const model = async () => {
  const b = await brand();
  const m = await create('model', { brandId: b.id, modelName: 'Avanza' });
  return { id: m.id, code: m.oidModel as string };
};

const MASTER_ACTIVE = { set: "crud = 'D', user_del = 1" };
const PART_ACTIVE = { set: "deleted_at = '2026-01-01'" };

const CASES: Case[] = [
  {
    name: 'brand dipakai model (oid_brand)',
    master: 'brand',
    make: brand,
    label: 'model',
    use: async (b) => ({
      table: 'tb_com_model',
      id: await insertRaw('tb_com_model', { oid_model: 'ML-001', oid_brand: b.code, crud: 'I' }),
    }),
    retire: MASTER_ACTIVE,
  },
  {
    name: 'brand dipakai type (oid_brand)',
    master: 'brand',
    make: brand,
    label: 'type',
    use: async (b) => ({
      table: 'tb_com_type',
      id: await insertRaw('tb_com_type', { oid_type: 'TU-001', oid_brand: b.code, crud: 'I' }),
    }),
    retire: MASTER_ACTIVE,
  },
  {
    name: 'brand dipakai kendaraan (oid_brand)',
    master: 'brand',
    make: brand,
    label: 'kendaraan',
    use: async (b) => ({
      table: 'tb_ms_vehicle',
      id: await insertRaw('tb_ms_vehicle', { oid_vehicle: 'VH-001', oid_brand: b.code, crud: 'I' }),
    }),
    retire: MASTER_ACTIVE,
  },
  {
    name: 'brand dipakai part (id_brand)',
    master: 'brand',
    make: brand,
    label: 'part',
    use: async (b) => ({
      table: 'tb_ms_parts',
      id: await insertRaw('tb_ms_parts', { oid_part: 'PR-001', id_brand: b.id }),
    }),
    retire: PART_ACTIVE,
  },
  {
    name: 'model dipakai type (oid_model)',
    master: 'model',
    make: model,
    label: 'type',
    use: async (m) => ({
      table: 'tb_com_type',
      id: await insertRaw('tb_com_type', { oid_type: 'TU-001', oid_model: m.code, crud: 'I' }),
    }),
    retire: MASTER_ACTIVE,
  },
  {
    name: 'model dipakai kendaraan (oid_model)',
    master: 'model',
    make: model,
    label: 'kendaraan',
    use: async (m) => ({
      table: 'tb_ms_vehicle',
      id: await insertRaw('tb_ms_vehicle', { oid_vehicle: 'VH-001', oid_model: m.code, crud: 'I' }),
    }),
    retire: MASTER_ACTIVE,
  },
  {
    name: 'type dipakai kendaraan (oid_type)',
    master: 'type',
    make: async () => {
      const b = await brand();
      const m = await create('model', { brandId: b.id, modelName: 'Avanza' });
      const t = await create('type', { brandId: b.id, modelId: m.id, typeName: 'G' });
      return { id: t.id, code: t.oidType as string };
    },
    label: 'kendaraan',
    use: async (t) => ({
      table: 'tb_ms_vehicle',
      id: await insertRaw('tb_ms_vehicle', { oid_vehicle: 'VH-001', oid_type: t.code, crud: 'I' }),
    }),
    retire: MASTER_ACTIVE,
  },
  {
    name: 'color dipakai kendaraan (oid_color)',
    master: 'color',
    make: async () => {
      const c = await create('color', { colorIdn: 'Merah', colorEng: 'Red' });
      return { id: c.id, code: c.oidColor as string };
    },
    label: 'kendaraan',
    use: async (c) => ({
      table: 'tb_ms_vehicle',
      id: await insertRaw('tb_ms_vehicle', { oid_vehicle: 'VH-001', oid_color: c.code, crud: 'U' }),
    }),
    retire: MASTER_ACTIVE,
  },
  {
    name: 'jenis dipakai kendaraan (oid_jenis)',
    master: 'jenis',
    make: async () => {
      const j = await create('jenis', { jenis: 'Sedan' });
      return { id: j.id, code: j.oidJenis as string };
    },
    label: 'kendaraan',
    use: async (j) => ({
      table: 'tb_ms_vehicle',
      id: await insertRaw('tb_ms_vehicle', { oid_vehicle: 'VH-001', oid_jenis: j.code, crud: 'I' }),
    }),
    retire: MASTER_ACTIVE,
  },
  {
    name: 'jenis dipakai part (id_jenis)',
    master: 'jenis',
    make: async () => {
      const j = await create('jenis', { jenis: 'Oli' });
      return { id: j.id, code: j.oidJenis as string };
    },
    label: 'part',
    use: async (j) => ({
      table: 'tb_ms_parts',
      id: await insertRaw('tb_ms_parts', { oid_part: 'PR-001', id_jenis: j.id }),
    }),
    retire: PART_ACTIVE,
  },
  {
    name: 'satuan dipakai part (id_satuan)',
    master: 'satuan',
    make: async () => {
      const s = await create('satuan', { satuan: 'Liter' });
      return { id: s.id, code: s.oidSatuan as string };
    },
    label: 'part',
    use: async (s) => ({
      table: 'tb_ms_parts',
      id: await insertRaw('tb_ms_parts', { oid_part: 'PR-001', id_satuan: s.id }),
    }),
    retire: PART_ACTIVE,
  },
  {
    name: 'rak dipakai part (id_rak), termasuk part yang sudah dihapus',
    master: 'rak',
    make: async () => ({ id: (await create('rak', { namaRak: 'ETALASE A' })).id, code: null }),
    label: 'part',
    use: async (r) => ({
      table: 'tb_ms_parts',
      id: await insertRaw('tb_ms_parts', { oid_part: 'PR-001', id_rak: r.id }),
    }),
    retire: null, // rak dihapus permanen: part terhapus pun tetap memblokir
  },
];

describe.each(CASES)('$name', (c) => {
  it('belum dipakai: usage 0 dan boleh dihapus', async () => {
    const m = await c.make();
    expect((await get(`${c.master}/${m.id}`)).json().usage).toEqual({ total: 0, items: [] });
    expect((await del(`${c.master}/${m.id}`)).statusCode).toBe(200);
  });

  it('dipakai: usage dihitung, hapus ditolak 409, data tetap ada', async () => {
    const m = await c.make();
    const user = await c.use(m);

    const detail = (await get(`${c.master}/${m.id}`)).json();
    expect(detail.usage).toEqual({ total: 1, items: [{ label: c.label, count: 1 }] });
    const row = (await get(`${c.master}?pageSize=100`))
      .json()
      .data.find((r: { id: number }) => r.id === m.id);
    expect(row.usage.total).toBe(1);

    const res = await del(`${c.master}/${m.id}`);
    expect(res.statusCode).toBe(409);
    expect(res.json().message).toMatch(new RegExp(`masih dipakai oleh 1 ${c.label}`));
    expect((await get(`${c.master}/${m.id}`)).statusCode).toBe(200);

    if (c.retire) {
      // Pemakai sudah dihapus -> tidak dihitung lagi -> master boleh dihapus.
      await pool.query(`UPDATE \`${user.table}\` SET ${c.retire.set} WHERE id = ?`, [user.id]);
      expect((await get(`${c.master}/${m.id}`)).json().usage.total).toBe(0);
      expect((await del(`${c.master}/${m.id}`)).statusCode).toBe(200);
    } else {
      await pool.query(`UPDATE \`${user.table}\` SET deleted_at = '2026-01-01' WHERE id = ?`, [user.id]);
      expect((await del(`${c.master}/${m.id}`)).statusCode).toBe(409);
    }
  });
});

describe('pemakaian gabungan & master yang tidak dipakai tabel lain', () => {
  it('pesan menyebut semua pemakai', async () => {
    const b = await brand();
    await insertRaw('tb_com_model', { oid_model: 'ML-001', oid_brand: b.code, crud: 'I' });
    await insertRaw('tb_com_model', { oid_model: 'ML-002', oid_brand: b.code, crud: 'U' });
    await insertRaw('tb_ms_parts', { oid_part: 'PR-001', id_brand: b.id });
    const detail = (await get(`brand/${b.id}`)).json();
    expect(detail.usage).toEqual({
      total: 3,
      items: [
        { label: 'model', count: 2 },
        { label: 'part', count: 1 },
      ],
    });
    expect((await del(`brand/${b.id}`)).json().message).toBe(
      'Brand "Toyota" tidak bisa dihapus karena masih dipakai oleh 2 model, 1 part.',
    );
  });

  it('CC Unit tidak dirujuk tabel mana pun: selalu boleh dihapus', async () => {
    const cc = await create('ccunit', { ccUnit: '1500 CC' });
    expect(cc.usage).toEqual({ total: 0, items: [] });
    expect((await del(`ccunit/${cc.id}`)).statusCode).toBe(200);
  });
});
