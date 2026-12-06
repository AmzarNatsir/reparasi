import { beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { pool, transaction, type Tx } from '../src/db/client';
import { CODE_SPECS, assertUniqueCode, codeCapacity, nextCode, type CodeKind } from '../src/lib/numbering';
import { AppError } from '../src/lib/errors';
import { assertTestDatabase, truncate } from './helpers';

// Penomoran untuk SEMUA jenis kode (termasuk modul yang belum dibuat: customer, vehicle, part, PO, RV, INV).
// Fokus: data BARU tidak pernah mendapat kode yang sama, apa pun kondisi data lama.

const KINDS = Object.keys(CODE_SPECS) as CodeKind[];

/** Isi kolom kode saja (kolom lain diisi default MySQL) untuk mensimulasikan data lama. */
async function seedCodes(kind: CodeKind, codes: string[]) {
  assertTestDatabase();
  const { table, column } = CODE_SPECS[kind];
  const conn = await pool.getConnection();
  try {
    await conn.query("SET SESSION sql_mode = '', FOREIGN_KEY_CHECKS = 0");
    for (const code of codes) await conn.query(`INSERT INTO \`${table}\` (\`${column}\`) VALUES (?)`, [code]);
  } finally {
    await conn.query('SET SESSION sql_mode = @@GLOBAL.sql_mode, FOREIGN_KEY_CHECKS = 1');
    conn.release();
  }
}

async function insertCode(tx: Tx, kind: CodeKind, code: string) {
  const { table, column } = CODE_SPECS[kind];
  await tx.execute(
    sql`INSERT INTO ${sql.raw(`\`${table}\``)} (${sql.raw(`\`${column}\``)}) VALUES (${code})`,
  );
}

/** Alur yang sama dengan penyimpanan sungguhan: nextCode -> INSERT -> assertUniqueCode dalam satu transaksi. */
function createWithCode(kind: CodeKind) {
  return transaction(async (tx) => {
    await tx.execute(sql`SET SESSION sql_mode = '', FOREIGN_KEY_CHECKS = 0`);
    try {
      const code = await nextCode(tx, kind);
      await insertCode(tx, kind, code);
      await assertUniqueCode(tx, kind, code);
      return code;
    } finally {
      await tx.execute(sql`SET SESSION sql_mode = @@GLOBAL.sql_mode, FOREIGN_KEY_CHECKS = 1`);
    }
  });
}

const peek = (kind: CodeKind) => transaction((tx) => nextCode(tx, kind));

describe.each(KINDS)('penomoran %s', (kind) => {
  const { table, prefix, maxLength } = CODE_SPECS[kind];
  const p = (n: number) => prefix + String(n).padStart(3, '0');

  beforeEach(async () => {
    await truncate(table);
  });

  it(`tabel kosong -> ${prefix}001`, async () => {
    expect(await createWithCode(kind)).toBe(p(1));
    expect(await createWithCode(kind)).toBe(p(2));
  });

  it('melanjutkan nomor TERBESAR, walau data terakhir bernomor kecil & ada kode dobel', async () => {
    await seedCodes(kind, [p(50), p(16), p(16), p(7)]); // generator lama akan memberi p(8)
    expect(await createWithCode(kind)).toBe(p(51));
  });

  it('10 penyimpanan bersamaan -> 10 kode unik dan berurutan', async () => {
    await seedCodes(kind, [p(20)]);
    const codes = await Promise.all(Array.from({ length: 10 }, () => createWithCode(kind)));
    expect([...codes].sort()).toEqual(Array.from({ length: 10 }, (_, i) => p(21 + i)));
  });

  it('setelah 999 lanjut ke 1000 dan tidak berputar ke 101 (bug INV/VH lama, D9)', async () => {
    await seedCodes(kind, [p(998)]);
    expect(await createWithCode(kind)).toBe(p(999));
    expect(await createWithCode(kind)).toBe(`${prefix}1000`);
    // Data produksi: INV-1000, lalu generator lama membuat INV-101, INV-102, INV-103.
    await seedCodes(kind, [p(101), p(102), p(103)]);
    expect(await createWithCode(kind)).toBe(`${prefix}1001`);
  });

  if (maxLength <= 10) {
    const last = prefix + '9'.repeat(maxLength - prefix.length);
    it(`batas kolom varchar(${maxLength}): ${last} adalah nomor terakhir, berikutnya ditolak`, async () => {
      expect(codeCapacity(kind)).toBe(10 ** (maxLength - prefix.length) - 1);
      await seedCodes(kind, [last]);
      await expect(peek(kind)).rejects.toMatchObject({ statusCode: 409 });
    });
  }
});

describe('assertUniqueCode (pengaman terakhir)', () => {
  it('membatalkan transaksi jika kode ternyata sudah dipakai', async () => {
    await truncate('tb_com_brand');
    await seedCodes('brand', ['BR-005']);
    const attempt = transaction(async (tx) => {
      await tx.execute(sql`SET SESSION sql_mode = ''`);
      try {
        await insertCode(tx, 'brand', 'BR-005'); // dobel (mis. disisipkan aplikasi lama)
        await assertUniqueCode(tx, 'brand', 'BR-005');
      } finally {
        await tx.execute(sql`SET SESSION sql_mode = @@GLOBAL.sql_mode`);
      }
    });
    await expect(attempt).rejects.toBeInstanceOf(AppError);
    // Rollback: hanya baris lama yang tersisa.
    const [rows] = await pool.query("SELECT COUNT(*) AS n FROM tb_com_brand WHERE oid_brand = 'BR-005'");
    expect(rows).toEqual([{ n: 1 }]);
  });
});
