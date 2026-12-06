import { sql, type SQL } from 'drizzle-orm';
import {
  PO_STATUS,
  poSubTotal,
  type ListQuery,
  type ListResponse,
  type PoDetail,
  type PoHeaderInput,
  type PoItem,
  type PoItemInput,
  type PoListItem,
  type PoListQuery,
} from '@reparasi/shared';
import { db, transaction, type DbOrTx, type Tx } from '../../db/client';
import { AppError, notFound } from '../../lib/errors';
import { idCipher } from '../../lib/ids';
import { likeContains, listMeta, pageOffset } from '../../lib/listQuery';
import { assertUniqueCode, nextCode } from '../../lib/numbering';
import { rows } from '../../lib/rows';
import { nowWita } from '../../lib/time';

// Port POController (FR-PO-01..06). Perbedaan yang disengaja:
//  - Semua perubahan header dan item berjalan di dalam transaksi dengan header PO dikunci (FOR UPDATE) dan status
//    dicek ulang, jadi PO yang sudah diterima tidak bisa diubah (BR-06). Lama: hanya tombolnya yang disembunyikan.
//  - Sub total dihitung server = qty × harga (BR-17), bukan dikirim dari form; po_total = SUM(sub_total) (BR-07).
//  - Part yang sama tidak boleh dua kali di satu PO (ubah qty-nya saja), supaya penerimaan dan kartu stok rapi.
//  - Hapus PO (soft delete: deleted_at + user_del) hanya untuk status `Purchase Order`. Route hapus lama
//    (`pemesanan/destroy`) tidak pernah dibuat, jadi tombol hapus lama selalu gagal.
//  - Daftar: PO yang dihapus disembunyikan; urutan terbaru dulu (lama: id menaik).

const ACTIVE = sql`po.user_del IS NULL AND po.deleted_at IS NULL`;

interface PoRow {
  id: number;
  po_number: string;
  po_date: string;
  po_delivery_order: string | null;
  id_supplier: number;
  supplier_name: string | null;
  po_remark: string | null;
  po_total: number | null;
  status: string | null;
  item_count: number | string;
}

function mapListRow(r: PoRow): PoListItem {
  return {
    id: Number(r.id),
    ref: idCipher.encrypt(r.id),
    poNumber: r.po_number,
    poDate: r.po_date,
    poDeliveryDate: r.po_delivery_order,
    supplierId: Number(r.id_supplier),
    supplierName: r.supplier_name,
    poRemark: r.po_remark,
    poTotal: Number(r.po_total ?? 0),
    status: r.status ?? PO_STATUS.open,
    itemCount: Number(r.item_count),
  };
}

const LIST_COLUMNS = sql`po.id, po.po_number, po.po_date, po.po_delivery_order, po.id_supplier, s.supplier_name,
  po.po_remark, po.po_total, po.status,
  (SELECT COUNT(*) FROM tb_purchase_order_detail d WHERE d.id_head = po.id) AS item_count`;

export async function listPo(q: ListQuery & PoListQuery): Promise<ListResponse<PoListItem>> {
  const conds: SQL[] = [ACTIVE];
  if (q.status) conds.push(sql`po.status = ${q.status}`);
  if (q.tglAwal) conds.push(sql`po.po_date >= ${q.tglAwal}`);
  if (q.tglAkhir) conds.push(sql`po.po_date <= ${q.tglAkhir}`);
  if (q.search) {
    const like = likeContains(q.search);
    conds.push(sql`(po.po_number LIKE ${like} OR s.supplier_name LIKE ${like} OR po.po_remark LIKE ${like})`);
  }
  const where = sql.join(conds, sql` AND `);
  const from = sql`FROM tb_purchase_order po LEFT JOIN tb_ms_supplier s ON s.id = po.id_supplier`;

  const [data, [total], [filtered]] = await Promise.all([
    rows<PoRow>(
      db,
      sql`SELECT ${LIST_COLUMNS} ${from} WHERE ${where}
          ORDER BY po.po_date DESC, po.id DESC LIMIT ${q.pageSize} OFFSET ${pageOffset(q)}`,
    ),
    rows<{ n: number }>(db, sql`SELECT COUNT(*) AS n FROM tb_purchase_order po WHERE ${ACTIVE}`),
    rows<{ n: number }>(db, sql`SELECT COUNT(*) AS n ${from} WHERE ${where}`),
  ]);
  return { data: data.map(mapListRow), meta: listMeta(q, Number(total?.n ?? 0), Number(filtered?.n ?? 0)) };
}

type HeadRow = PoRow & {
  oid_supplier: string | null;
  supplier_address: string | null;
  supplier_email: string | null;
  supplier_phone: string | null;
  created_at: string | null;
  updated_at: string | null;
  created_by: string | null;
};

interface ItemRow {
  id: number;
  id_part: number;
  oid_part: string | null;
  part_name: string | null;
  satuan: string | null;
  qty: number;
  harga_satuan: number;
  sub_total: number;
}

export async function getPo(id: number, conn: DbOrTx = db): Promise<PoDetail> {
  const [head] = await rows<HeadRow>(
    conn,
    sql`SELECT ${LIST_COLUMNS}, s.oid_supplier, s.supplier_address, s.supplier_email, s.supplier_phone,
               po.created_at, po.updated_at, u.name AS created_by
          FROM tb_purchase_order po
          LEFT JOIN tb_ms_supplier s ON s.id = po.id_supplier
          LEFT JOIN users u ON u.id = po.user_at
         WHERE po.id = ${id} AND ${ACTIVE}`,
  );
  if (!head) throw notFound('Purchase order tidak ditemukan');

  const [items, [receive]] = await Promise.all([
    rows<ItemRow>(
      conn,
      sql`SELECT d.id, d.id_part, p.oid_part, p.part_name, st.satuan, d.qty, d.harga_satuan, d.sub_total
            FROM tb_purchase_order_detail d
            LEFT JOIN tb_ms_parts p ON p.id = d.id_part
            LEFT JOIN tb_com_satuan st ON st.id = p.id_satuan
           WHERE d.id_head = ${id}
           ORDER BY d.id`,
    ),
    rows<{ id: number; nomor_receive: string; tanggal_receive: string }>(
      conn,
      sql`SELECT r.id, r.nomor_receive, r.tanggal_receive FROM tb_receive r
           WHERE r.po_reff = ${id} AND r.user_del IS NULL AND r.deleted_at IS NULL
           ORDER BY r.id DESC LIMIT 1`,
    ),
  ]);

  const { supplierName, ...base } = mapListRow(head);
  return {
    ...base,
    editable: base.status === PO_STATUS.open,
    supplier: {
      id: base.supplierId,
      oidSupplier: head.oid_supplier,
      name: supplierName,
      address: head.supplier_address,
      email: head.supplier_email,
      phone: head.supplier_phone,
    },
    items: items.map((r): PoItem => ({
      id: Number(r.id),
      partId: Number(r.id_part),
      oidPart: r.oid_part,
      partName: r.part_name,
      satuan: r.satuan,
      qty: Number(r.qty),
      hargaSatuan: Number(r.harga_satuan),
      subTotal: Number(r.sub_total),
    })),
    receive: receive
      ? { id: Number(receive.id), nomor: receive.nomor_receive, tanggal: receive.tanggal_receive }
      : null,
    createdAt: head.created_at,
    updatedAt: head.updated_at,
    createdBy: head.created_by,
  };
}

/** Untuk URL lama /pemesanan/editItem/{itemId}: cari PO pemilik item. */
export async function findPoOfItem(itemId: number): Promise<{ poId: number; ref: string }> {
  const [r] = await rows<{ id: number }>(
    db,
    sql`SELECT po.id FROM tb_purchase_order_detail d JOIN tb_purchase_order po ON po.id = d.id_head
         WHERE d.id = ${itemId} AND ${ACTIVE}`,
  );
  if (!r) throw notFound('Item PO tidak ditemukan');
  return { poId: Number(r.id), ref: idCipher.encrypt(r.id) };
}

// --------------------------------------------------------------------------------------------
// Perubahan data
// --------------------------------------------------------------------------------------------

const invalid = (field: string, message: string) =>
  new AppError(422, 'Data yang dikirim tidak valid', { [field]: [message] });

async function assertActiveSupplier(tx: Tx, id: number) {
  const [r] = await rows<{ id: number }>(
    tx,
    sql`SELECT id FROM tb_ms_supplier WHERE id = ${id} AND user_del IS NULL AND crud <> 'D'`,
  );
  if (!r) throw invalid('supplierId', 'Supplier tidak ditemukan atau sudah dihapus');
}

async function assertActivePart(tx: Tx, id: number) {
  const [r] = await rows<{ id: number }>(
    tx,
    sql`SELECT id FROM tb_ms_parts
         WHERE id = ${id} AND user_del IS NULL AND deleted_at IS NULL AND (crud IS NULL OR crud <> 'D')`,
  );
  if (!r) throw invalid('partId', 'Part tidak ditemukan atau sudah dihapus');
}

/**
 * Kunci header PO (FOR UPDATE) lalu pastikan masih boleh diubah. Penerimaan mengunci baris yang sama,
 * sehingga ubah item dan terima PO tidak bisa berjalan bersamaan.
 */
async function lockOpenPo(tx: Tx, id: number): Promise<void> {
  const [po] = await rows<{ status: string | null; po_number: string }>(
    tx,
    sql`SELECT po.status, po.po_number FROM tb_purchase_order po WHERE po.id = ${id} AND ${ACTIVE} FOR UPDATE`,
  );
  if (!po) throw notFound('Purchase order tidak ditemukan');
  if ((po.status ?? PO_STATUS.open) !== PO_STATUS.open) {
    throw new AppError(409, `${po.po_number} sudah diterima sehingga tidak bisa diubah lagi.`);
  }
}

async function recalcTotal(tx: Tx, id: number, userId: number) {
  await tx.execute(
    sql`UPDATE tb_purchase_order
           SET po_total = (SELECT IFNULL(SUM(d.sub_total), 0) FROM tb_purchase_order_detail d WHERE d.id_head = ${id}),
               user_up = ${userId}, updated_at = ${nowWita()}
         WHERE id = ${id}`,
  );
}

async function assertPartNotInPo(tx: Tx, poId: number, partId: number, exceptItemId?: number) {
  const [dup] = await rows<{ id: number }>(
    tx,
    sql`SELECT id FROM tb_purchase_order_detail
         WHERE id_head = ${poId} AND id_part = ${partId} ${exceptItemId ? sql`AND id <> ${exceptItemId}` : sql``}
         LIMIT 1`,
  );
  if (dup) throw invalid('partId', 'Part ini sudah ada di PO. Ubah qty pada baris yang sudah ada.');
}

async function assertItemOfPo(tx: Tx, poId: number, itemId: number) {
  const [r] = await rows<{ id: number }>(
    tx,
    sql`SELECT id FROM tb_purchase_order_detail WHERE id = ${itemId} AND id_head = ${poId}`,
  );
  if (!r) throw notFound('Item PO tidak ditemukan');
}

export async function createPo(input: PoHeaderInput, userId: number): Promise<PoDetail> {
  return transaction(async (tx) => {
    await assertActiveSupplier(tx, input.supplierId);
    const code = await nextCode(tx, 'po');
    const now = nowWita();
    const [res] = (await tx.execute(
      sql`INSERT INTO tb_purchase_order
            (po_number, po_date, po_delivery_order, id_supplier, po_remark, po_total, status, user_at, created_at, updated_at)
          VALUES (${code}, ${input.poDate}, ${input.poDeliveryDate}, ${input.supplierId}, ${input.poRemark}, 0,
                  ${PO_STATUS.open}, ${userId}, ${now}, ${now})`,
    )) as unknown as [{ insertId: number }];
    await assertUniqueCode(tx, 'po', code);
    return getPo(Number(res.insertId), tx);
  });
}

export async function updatePo(id: number, input: PoHeaderInput, userId: number): Promise<PoDetail> {
  return transaction(async (tx) => {
    await lockOpenPo(tx, id);
    await assertActiveSupplier(tx, input.supplierId);
    await tx.execute(
      sql`UPDATE tb_purchase_order
             SET po_date = ${input.poDate}, po_delivery_order = ${input.poDeliveryDate},
                 id_supplier = ${input.supplierId}, po_remark = ${input.poRemark},
                 user_up = ${userId}, updated_at = ${nowWita()}
           WHERE id = ${id}`,
    );
    return getPo(id, tx);
  });
}

export async function deletePo(id: number, userId: number): Promise<void> {
  await transaction(async (tx) => {
    await lockOpenPo(tx, id);
    const now = nowWita();
    await tx.execute(
      sql`UPDATE tb_purchase_order SET user_del = ${userId}, deleted_at = ${now}, updated_at = ${now} WHERE id = ${id}`,
    );
  });
}

export async function addPoItem(poId: number, input: PoItemInput, userId: number): Promise<PoDetail> {
  return transaction(async (tx) => {
    await lockOpenPo(tx, poId);
    await assertActivePart(tx, input.partId);
    await assertPartNotInPo(tx, poId, input.partId);
    const now = nowWita();
    await tx.execute(
      sql`INSERT INTO tb_purchase_order_detail (id_head, id_part, qty, harga_satuan, sub_total, created_at, updated_at)
          VALUES (${poId}, ${input.partId}, ${input.qty}, ${input.hargaSatuan},
                  ${poSubTotal(input.qty, input.hargaSatuan)}, ${now}, ${now})`,
    );
    await recalcTotal(tx, poId, userId);
    return getPo(poId, tx);
  });
}

export async function updatePoItem(
  poId: number,
  itemId: number,
  input: PoItemInput,
  userId: number,
): Promise<PoDetail> {
  return transaction(async (tx) => {
    await lockOpenPo(tx, poId);
    await assertItemOfPo(tx, poId, itemId);
    await assertActivePart(tx, input.partId);
    await assertPartNotInPo(tx, poId, input.partId, itemId);
    await tx.execute(
      sql`UPDATE tb_purchase_order_detail
             SET id_part = ${input.partId}, qty = ${input.qty}, harga_satuan = ${input.hargaSatuan},
                 sub_total = ${poSubTotal(input.qty, input.hargaSatuan)}, updated_at = ${nowWita()}
           WHERE id = ${itemId}`,
    );
    await recalcTotal(tx, poId, userId);
    return getPo(poId, tx);
  });
}

export async function deletePoItem(poId: number, itemId: number, userId: number): Promise<PoDetail> {
  return transaction(async (tx) => {
    await lockOpenPo(tx, poId);
    await assertItemOfPo(tx, poId, itemId);
    // Detail PO tidak punya kolom soft delete; dihapus permanen seperti aplikasi lama.
    await tx.execute(sql`DELETE FROM tb_purchase_order_detail WHERE id = ${itemId}`);
    await recalcTotal(tx, poId, userId);
    return getPo(poId, tx);
  });
}
