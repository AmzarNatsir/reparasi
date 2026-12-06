import { and, asc, count, desc, eq, like, or, sql, type SQL } from 'drizzle-orm';
import type { MySqlColumn, MySqlTable } from 'drizzle-orm/mysql-core';
import {
  describeUsage,
  type ListQuery,
  type ListResponse,
  type MasterOption,
  type MasterUsage,
} from '@reparasi/shared';
import { db, transaction, type Tx } from '../db/client';
import { auditInsert, auditSoftDelete, auditUpdate } from './audit';
import type { CodeTarget } from './codeRef';
import { AppError, notFound } from './errors';
import { likeContains, listMeta, pageOffset } from './listQuery';
import { assertUniqueCode, nextCode, type CodeKind } from './numbering';
import { masterActive, type SoftDeleteColumns } from './softDelete';
import { nowWita } from './time';
import type { UsageRef } from './usage';

type Selection = Record<string, MySqlColumn | SQL>;

/**
 * Konfigurasi satu tabel master. Satu implementasi CRUD untuk semua master supaya perilakunya seragam:
 *  - daftar: hanya data aktif, pencarian LIKE, urut id naik (sama dengan aplikasi lama);
 *  - kode otomatis lewat `nextCode` (max+1 dengan lock, PRD B6);
 *  - hapus: soft delete `user_del` + `crud='D'` (B14), atau hapus permanen untuk tabel tanpa kolom audit (rak).
 */
export interface MasterConfig<TOut, TInput> {
  /** Nama untuk pesan, mis. "Brand". */
  label: string;
  table: MySqlTable;
  id: MySqlColumn;
  /**
   * full       = kolom crud/user_at/user_up/user_del + soft delete
   * timestamps = hanya created_at/updated_at, hapus permanen (tb_ms_rak)
   */
  audit: 'full' | 'timestamps';
  /** Kolom soft delete (wajib bila audit = full). */
  softDelete?: SoftDeleteColumns;
  /** Kode otomatis: nama properti Drizzle untuk kolom kode + jenis penomoran. */
  code?: { kind: CodeKind; field: string; column: MySqlColumn };
  /** Kolom yang dikirim ke klien. Boleh berisi subquery (sql``) untuk nama relasi. */
  select: Selection;
  /** Kolom/ekspresi yang dicari dengan LIKE (boleh subquery, mis. nama customer). */
  search: (MySqlColumn | SQL)[];
  /** Urutan daftar berdasarkan id (default naik, sama dengan aplikasi lama). */
  order?: 'asc' | 'desc';
  /** Ubah input tervalidasi menjadi nilai kolom (properti Drizzle). Validasi referensi dilakukan di sini. */
  /**
   * Saat ubah, dipanggil di dalam transaksi dengan baris yang diubah sudah dikunci (`FOR UPDATE`); baca data
   * yang bergantung pada transaksi lain (mis. mutasi stok part) lewat `ctx.tx` supaya tidak bertabrakan.
   */
  toValues: (input: TInput, ctx: { id?: number; tx?: Tx }) => Promise<Record<string, unknown>>;
  /** Pasca-proses baris hasil select (mis. 0/1 -> boolean). */
  map?: (row: Record<string, unknown>) => TOut;
  /** Nama data untuk pesan (mis. nama brand). */
  nameOf: (row: TOut) => string;
  /**
   * Tabel lain yang memakai master ini. Data yang sudah dipakai TIDAK BOLEH dihapus (409),
   * dan jumlah pemakaian dikirim ke klien (`usage`) supaya tombol hapus bisa dinonaktifkan.
   */
  usage?: UsageRef[];
  /** Dipanggil sebelum menghapus (setelah cek pemakaian); lempar AppError untuk menolak. */
  beforeDelete?: (id: number) => Promise<void>;
  /** Opsi dropdown. */
  options?: {
    label: MySqlColumn | SQL;
    /** Filter tambahan dari query string (mis. model per brand). */
    filter?: (query: Record<string, unknown>) => Promise<SQL | undefined>;
  };
}

export function defineMaster<TOut, TInput>(cfg: MasterConfig<TOut, TInput>) {
  const active = cfg.softDelete ? masterActive(cfg.softDelete) : undefined;
  const withCrud = Boolean(cfg.softDelete?.crud);
  const usageRefs = cfg.usage ?? [];

  // Jumlah pemakaian ikut di-select sebagai kolom __u0, __u1, ... lalu dipindah ke `usage`.
  const selection: Selection = { ...cfg.select };
  usageRefs.forEach((u, i) => {
    selection[`__u${i}`] = u.count;
  });

  const mapRow = (raw: Record<string, unknown>): TOut => {
    const row = { ...raw };
    const items = usageRefs.map((u, i) => {
      const n = Number(row[`__u${i}`] ?? 0);
      delete row[`__u${i}`];
      return { label: u.label, count: n };
    });
    const usage: MasterUsage = {
      total: items.reduce((s, x) => s + x.count, 0),
      items: items.filter((x) => x.count > 0),
    };
    const mapped = cfg.map ? cfg.map(row) : (row as TOut);
    return { ...mapped, usage } as TOut;
  };

  function searchWhere(term: string): SQL | undefined {
    if (!term) return active;
    const pattern = likeContains(term);
    const match = or(...cfg.search.map((c) => like(c, pattern)));
    return active ? and(active, match) : match;
  }

  async function list(q: ListQuery): Promise<ListResponse<TOut>> {
    const where = searchWhere(q.search);
    const [[totalRow], [filteredRow], rows] = await Promise.all([
      db.select({ n: count() }).from(cfg.table).where(active),
      db.select({ n: count() }).from(cfg.table).where(where),
      db
        .select(selection)
        .from(cfg.table)
        .where(where)
        .orderBy(cfg.order === 'desc' ? desc(cfg.id) : asc(cfg.id))
        .limit(q.pageSize)
        .offset(pageOffset(q)),
    ]);
    return {
      data: rows.map((r) => mapRow(r as Record<string, unknown>)),
      meta: listMeta(q, totalRow?.n ?? 0, filteredRow?.n ?? 0),
    };
  }

  async function get(id: number): Promise<TOut> {
    const idWhere = eq(cfg.id, id);
    const [row] = await db
      .select(selection)
      .from(cfg.table)
      .where(active ? and(active, idWhere) : idWhere)
      .limit(1);
    if (!row) throw notFound(`${cfg.label} tidak ditemukan`);
    return mapRow(row as Record<string, unknown>);
  }

  async function create(input: TInput, userId: number): Promise<TOut> {
    const values = await cfg.toValues(input, {});
    const id = await transaction(async (tx) => {
      const code = cfg.code ? await nextCode(tx, cfg.code.kind) : null;
      const codeValues = cfg.code && code ? { [cfg.code.field]: code } : {};
      const auditValues =
        cfg.audit === 'full' ? auditInsert(userId, withCrud) : { createdAt: nowWita(), updatedAt: nowWita() };
      const [res] = await tx.insert(cfg.table).values({ ...values, ...codeValues, ...auditValues } as never);
      if (cfg.code && code) await assertUniqueCode(tx, cfg.code.kind, code);
      return res.insertId;
    });
    return get(id);
  }

  async function update(id: number, input: TInput, userId: number): Promise<TOut> {
    await get(id);
    await transaction(async (tx) => {
      // Kunci baris dulu: penerimaan/service mengunci baris part yang sama, jadi perubahan stok awal
      // tidak bisa bertabrakan dengan mutasi stok yang sedang berjalan.
      await tx.select({ id: cfg.id }).from(cfg.table).where(eq(cfg.id, id)).for('update');
      const values = await cfg.toValues(input, { id, tx });
      const auditValues = cfg.audit === 'full' ? auditUpdate(userId, withCrud) : { updatedAt: nowWita() };
      await tx
        .update(cfg.table)
        .set({ ...values, ...auditValues } as never)
        .where(eq(cfg.id, id));
    });
    return get(id);
  }

  async function remove(id: number, userId: number): Promise<void> {
    const row = await get(id);
    const { usage } = row as TOut & { usage: MasterUsage };
    if (usage.total > 0) {
      throw new AppError(
        409,
        `${cfg.label} "${cfg.nameOf(row)}" tidak bisa dihapus karena masih dipakai oleh ${describeUsage(usage)}.`,
      );
    }
    await cfg.beforeDelete?.(id);
    if (cfg.audit === 'full') {
      await db
        .update(cfg.table)
        .set({
          ...auditSoftDelete(userId, withCrud),
          // Tabel SoftDeletes Laravel (mis. parts): isi deleted_at juga, supaya aplikasi lama ikut menyembunyikannya.
          ...(cfg.softDelete?.deletedAt ? { deletedAt: nowWita() } : {}),
        } as never)
        .where(eq(cfg.id, id));
    } else {
      await db.delete(cfg.table).where(eq(cfg.id, id));
    }
  }

  async function options(query: Record<string, unknown> = {}): Promise<MasterOption[]> {
    const opt = cfg.options;
    if (!opt) throw new AppError(404, 'Endpoint tidak ditemukan');
    const extra = opt.filter ? await opt.filter(query) : undefined;
    const rows = await db
      .select({
        id: cfg.id,
        code: cfg.code ? cfg.code.column : sql<null>`NULL`,
        label: opt.label,
      })
      .from(cfg.table)
      .where(and(active, extra))
      .orderBy(asc(opt.label), asc(cfg.id));

    return rows.map((r) => ({
      id: Number(r.id),
      code: (r.code as string | null) ?? null,
      label: String(r.label),
    }));
  }

  return { config: cfg, list, get, create, update, remove, options };
}

export type MasterService<TOut = unknown, TInput = unknown> = ReturnType<typeof defineMaster<TOut, TInput>>;

/**
 * Ambil KODE dari data aktif yang dipilih (mis. brandId -> oid_brand), untuk disimpan sebagai referensi.
 * Tabel lama merujuk lewat kode, bukan id.
 */
export async function resolveCodeReference(opts: {
  field: string;
  label: string;
  id: number;
  target: CodeTarget;
  idColumn: MySqlColumn;
  softDelete: SoftDeleteColumns;
}): Promise<{ code: string; label: string }> {
  const { target } = opts;
  const [row] = await db
    .select({ code: target.code, label: target.label })
    .from(target.table)
    .where(and(masterActive(opts.softDelete), eq(opts.idColumn, opts.id)))
    .limit(1);

  if (!row) {
    throw new AppError(422, 'Data yang dikirim tidak valid', {
      [opts.field]: [`${opts.label} tidak ditemukan atau sudah dihapus`],
    });
  }
  return { code: String(row.code), label: String(row.label) };
}
