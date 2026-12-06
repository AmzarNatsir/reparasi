import { sql, type SQL } from 'drizzle-orm';
import {
  PO_STATUS,
  receiveHargaJual,
  receiveSubTotal,
  receiveTotals,
  type ListQuery,
  type ListResponse,
  type ReceivablePo,
  type ReceiveDetail,
  type ReceiveInput,
  type ReceiveItem,
  type ReceiveListItem,
  type ReceiveListQuery,
} from '@reparasi/shared';
import { db, transaction, type DbOrTx } from '../../db/client';
import { AppError, notFound } from '../../lib/errors';
import { likeContains, listMeta, pageOffset } from '../../lib/listQuery';
import { assertUniqueCode, nextCode } from '../../lib/numbering';
import { rows } from '../../lib/rows';
import { getPpnMargin } from '../../lib/settings';
import { nowWita } from '../../lib/time';

// Port PenerimaanController (FR-RCV-01..08). Perbedaan yang disengaja:
//  - BR-18 / B12: PO dikunci (FOR UPDATE) dan statusnya dicek ulang saat simpan; PO yang sudah diterima -> 409,
//    jadi stok tidak bisa bertambah dua kali (lama: PO yang sama bisa diterima lewat dua tab).
//  - BR-13: semua dalam satu transaksi; part dikunci (FOR UPDATE, urut id) sebelum stok ditambah.
//  - BR-12: sub total, total, total net, dan harga jual otomatis dihitung ulang server (packages/shared/receive.ts).
//    Qty dipesan diambil dari PO, bukan dari form. Harga jual boleh diisi manual per baris (seperti aplikasi lama).
//  - Semua baris PO dikirim (seperti aplikasi lama). Qty diterima 0 = barang tidak datang: baris tidak disimpan.
//    Qty diterima tidak boleh melebihi qty dipesan (D8: sekali terima, tanpa sisa/backorder).
//  - Tanggal penerimaan tidak boleh sebelum tanggal PO. Uang muka hanya untuk Credit dan tidak melebihi total net.

const ACTIVE = sql`r.user_del IS NULL AND r.deleted_at IS NULL`;
const ACTIVE_PO = sql`po.user_del IS NULL AND po.deleted_at IS NULL`;

const invalid = (errors: Record<string, string[]>) =>
  new AppError(422, 'Data yang dikirim tidak valid', errors);

// --------------------------------------------------------------------------------------------
// PO yang bisa diterima
// --------------------------------------------------------------------------------------------

/** Pilihan PO berstatus `Purchase Order` yang punya item (FR-RCV-01). Terbaru dulu, seperti `latest()` lama. */
export async function receivablePoOptions() {
  const r = await rows<{ id: number; po_number: string; po_date: string; supplier_name: string | null }>(
    db,
    sql`SELECT po.id, po.po_number, po.po_date, s.supplier_name
          FROM tb_purchase_order po LEFT JOIN tb_ms_supplier s ON s.id = po.id_supplier
         WHERE ${ACTIVE_PO} AND po.status = ${PO_STATUS.open}
           AND EXISTS (SELECT 1 FROM tb_purchase_order_detail d WHERE d.id_head = po.id)
         ORDER BY po.created_at DESC, po.id DESC`,
  );
  return r.map((x) => ({
    id: Number(x.id),
    code: x.po_number,
    label: `${x.supplier_name ?? '-'} · ${x.po_date}`,
  }));
}

/** Data form penerimaan untuk satu PO (pengganti `penerimaan/getPO`, FR-RCV-02). */
export async function getReceivablePo(poId: number): Promise<ReceivablePo> {
  const [po] = await rows<{
    id: number;
    po_number: string;
    po_date: string;
    po_remark: string | null;
    po_total: number | null;
    status: string | null;
    supplier_name: string | null;
  }>(
    db,
    sql`SELECT po.id, po.po_number, po.po_date, po.po_remark, po.po_total, po.status, s.supplier_name
          FROM tb_purchase_order po LEFT JOIN tb_ms_supplier s ON s.id = po.id_supplier
         WHERE po.id = ${poId} AND ${ACTIVE_PO}`,
  );
  if (!po) throw notFound('Purchase order tidak ditemukan');
  if ((po.status ?? PO_STATUS.open) !== PO_STATUS.open) {
    throw new AppError(409, `${po.po_number} sudah diterima.`);
  }
  const [items, setting] = await Promise.all([
    rows<{
      id: number;
      id_part: number;
      oid_part: string | null;
      part_name: string | null;
      satuan: string | null;
      qty: number;
      harga_satuan: number;
      harga_beli: number | null;
      harga_jual: number | null;
      stok_akhir: number | null;
    }>(
      db,
      sql`SELECT d.id, d.id_part, p.oid_part, p.part_name, st.satuan, d.qty, d.harga_satuan,
                 p.harga_beli, p.harga_jual, p.stok_akhir
            FROM tb_purchase_order_detail d
            LEFT JOIN tb_ms_parts p ON p.id = d.id_part
            LEFT JOIN tb_com_satuan st ON st.id = p.id_satuan
           WHERE d.id_head = ${poId}
           ORDER BY d.id`,
    ),
    getPpnMargin(),
  ]);
  return {
    id: Number(po.id),
    poNumber: po.po_number,
    poDate: po.po_date,
    poRemark: po.po_remark,
    supplierName: po.supplier_name,
    poTotal: Number(po.po_total ?? 0),
    items: items.map((i) => ({
      poDetailId: Number(i.id),
      partId: Number(i.id_part),
      oidPart: i.oid_part,
      partName: i.part_name,
      satuan: i.satuan,
      order: Number(i.qty),
      hargaSatuan: Number(i.harga_satuan),
      hargaBeliSaatIni: Number(i.harga_beli ?? 0),
      hargaJualSaatIni: Number(i.harga_jual ?? 0),
      stokAkhir: Number(i.stok_akhir ?? 0),
    })),
    setting: { ppn: setting.ppn, margin: setting.margin, configured: setting.configured },
  };
}

// --------------------------------------------------------------------------------------------
// Simpan (FR-RCV-06)
// --------------------------------------------------------------------------------------------

export async function createReceive(input: ReceiveInput, userId: number): Promise<ReceiveDetail> {
  const id = await transaction(async (tx) => {
    // 1. Kunci PO dan cek ulang status (BR-18).
    const [po] = await rows<{ id: number; po_number: string; po_date: string; status: string | null }>(
      tx,
      sql`SELECT po.id, po.po_number, po.po_date, po.status FROM tb_purchase_order po
           WHERE po.id = ${input.poId} AND ${ACTIVE_PO} FOR UPDATE`,
    );
    if (!po) throw invalid({ poId: ['Purchase order tidak ditemukan atau sudah dihapus'] });
    if ((po.status ?? PO_STATUS.open) !== PO_STATUS.open) {
      throw new AppError(409, `${po.po_number} sudah diterima. Stok tidak ditambah lagi.`);
    }
    if (input.tanggalReceive < po.po_date) {
      throw invalid({
        tanggalReceive: [`Tanggal penerimaan tidak boleh sebelum tanggal PO (${po.po_date})`],
      });
    }

    // 2. Item harus persis baris-baris PO ini; qty dipesan dari database.
    const poItems = await rows<{ id: number; id_part: number; qty: number }>(
      tx,
      sql`SELECT id, id_part, qty FROM tb_purchase_order_detail WHERE id_head = ${po.id} ORDER BY id`,
    );
    const byId = new Map(poItems.map((d) => [Number(d.id), d]));
    const seen = new Set<number>();
    const errors: Record<string, string[]> = {};
    input.items.forEach((it, idx) => {
      const d = byId.get(it.poDetailId);
      if (!d || seen.has(it.poDetailId)) {
        errors[`items.${idx}.poDetailId`] = ['Item tidak termasuk dalam PO ini'];
        return;
      }
      seen.add(it.poDetailId);
      if (it.terima > Number(d.qty)) {
        errors[`items.${idx}.terima`] = [`Qty diterima maksimal ${Number(d.qty)} (qty dipesan)`];
      }
    });
    if (seen.size !== poItems.length && Object.keys(errors).length === 0) {
      errors.items = ['Data item tidak lengkap. Muat ulang PO lalu coba lagi.'];
    }
    if (Object.keys(errors).length > 0) throw invalid(errors);

    // 3. Hitung ulang di server (BR-12, BR-17).
    const received = input.items.filter((i) => i.terima > 0);
    const totals = receiveTotals(received, input.biayaLain, input.ppn);
    if (input.uangMuka > totals.totalNet) {
      throw invalid({ uangMuka: ['Uang muka tidak boleh melebihi total net'] });
    }
    const setting = await getPpnMargin(tx);

    // 4. Kunci part (urut id supaya tidak deadlock dengan transaksi lain).
    const partIds = [...new Set(received.map((i) => Number(byId.get(i.poDetailId)!.id_part)))].sort(
      (a, b) => a - b,
    );
    const parts = await rows<{ id: number }>(
      tx,
      sql`SELECT id FROM tb_ms_parts WHERE id IN (${sql.join(
        partIds.map((p) => sql`${p}`),
        sql`, `,
      )}) ORDER BY id FOR UPDATE`,
    );
    const found = new Set(parts.map((p) => Number(p.id)));
    const missing = received.findIndex((i) => !found.has(Number(byId.get(i.poDetailId)!.id_part)));
    if (missing >= 0) {
      throw invalid({
        [`items.${input.items.indexOf(received[missing]!)}.poDetailId`]: ['Part tidak ditemukan'],
      });
    }

    // 5. Header + detail + update part + status PO.
    const code = await nextCode(tx, 'receive');
    const now = nowWita();
    const [res] = (await tx.execute(
      sql`INSERT INTO tb_receive
            (nomor_receive, tanggal_receive, ket_receive, po_reff, cara_bayar, uang_muka, biaya_lain, ppn, total,
             total_net, status, user_at, created_at, updated_at)
          VALUES (${code}, ${input.tanggalReceive}, ${input.ketReceive}, ${po.id}, ${input.caraBayar},
                  ${input.uangMuka}, ${input.biayaLain}, ${input.ppn}, ${totals.total}, ${totals.totalNet},
                  ${PO_STATUS.received}, ${userId}, ${now}, ${now})`,
    )) as unknown as [{ insertId: number }];
    const receiveId = Number(res.insertId);
    await assertUniqueCode(tx, 'receive', code);

    for (const it of received) {
      const d = byId.get(it.poDetailId)!;
      const partId = Number(d.id_part);
      await tx.execute(
        sql`INSERT INTO tb_receive_detail
              (id_head, id_part, terima, \`order\`, harga_satuan, diskon, sub_total, created_at, updated_at)
            VALUES (${receiveId}, ${partId}, ${it.terima}, ${Number(d.qty)}, ${it.hargaSatuan}, ${it.diskon},
                    ${receiveSubTotal(it.terima, it.hargaSatuan, it.diskon)}, ${now}, ${now})`,
      );
      await tx.execute(
        sql`UPDATE tb_ms_parts
               SET stok_akhir = IFNULL(stok_akhir, 0) + ${it.terima},
                   harga_beli = ${it.hargaSatuan},
                   harga_jual = ${receiveHargaJual(it.hargaSatuan, it.hargaJual, setting)},
                   user_up = ${userId}, updated_at = ${now}
             WHERE id = ${partId}`,
      );
    }

    await tx.execute(
      sql`UPDATE tb_purchase_order SET status = ${PO_STATUS.received}, user_up = ${userId}, updated_at = ${now}
           WHERE id = ${po.id}`,
    );
    return receiveId;
  });
  return getReceive(id);
}

// --------------------------------------------------------------------------------------------
// Daftar & detail (FR-RCV-07)
// --------------------------------------------------------------------------------------------

interface ListRow {
  id: number;
  nomor_receive: string;
  tanggal_receive: string;
  po_reff: number;
  po_number: string | null;
  supplier_name: string | null;
  ket_receive: string | null;
  cara_bayar: string;
  total_net: number | null;
  uang_muka: number | null;
  item_count: number | string;
}

const LIST_COLUMNS = sql`r.id, r.nomor_receive, r.tanggal_receive, r.po_reff, po.po_number, s.supplier_name,
  r.ket_receive, r.cara_bayar, r.total_net, r.uang_muka,
  (SELECT COUNT(*) FROM tb_receive_detail d WHERE d.id_head = r.id) AS item_count`;
const FROM = sql`FROM tb_receive r
  LEFT JOIN tb_purchase_order po ON po.id = r.po_reff
  LEFT JOIN tb_ms_supplier s ON s.id = po.id_supplier`;

function mapListRow(r: ListRow): ReceiveListItem {
  return {
    id: Number(r.id),
    nomorReceive: r.nomor_receive,
    tanggalReceive: r.tanggal_receive,
    poId: Number(r.po_reff),
    poNumber: r.po_number,
    supplierName: r.supplier_name,
    ketReceive: r.ket_receive,
    caraBayar: r.cara_bayar,
    totalNet: Number(r.total_net ?? 0),
    uangMuka: Number(r.uang_muka ?? 0),
    itemCount: Number(r.item_count),
  };
}

export async function listReceive(q: ListQuery & ReceiveListQuery): Promise<ListResponse<ReceiveListItem>> {
  const conds: SQL[] = [ACTIVE];
  if (q.caraBayar) conds.push(sql`r.cara_bayar = ${q.caraBayar}`);
  if (q.tglAwal) conds.push(sql`r.tanggal_receive >= ${q.tglAwal}`);
  if (q.tglAkhir) conds.push(sql`r.tanggal_receive <= ${q.tglAkhir}`);
  if (q.search) {
    const like = likeContains(q.search);
    conds.push(
      sql`(r.nomor_receive LIKE ${like} OR po.po_number LIKE ${like} OR s.supplier_name LIKE ${like} OR r.ket_receive LIKE ${like})`,
    );
  }
  const where = sql.join(conds, sql` AND `);
  const [data, [total], [filtered]] = await Promise.all([
    rows<ListRow>(
      db,
      sql`SELECT ${LIST_COLUMNS} ${FROM} WHERE ${where}
          ORDER BY r.tanggal_receive DESC, r.id DESC LIMIT ${q.pageSize} OFFSET ${pageOffset(q)}`,
    ),
    rows<{ n: number }>(db, sql`SELECT COUNT(*) AS n FROM tb_receive r WHERE ${ACTIVE}`),
    rows<{ n: number }>(db, sql`SELECT COUNT(*) AS n ${FROM} WHERE ${where}`),
  ]);
  return { data: data.map(mapListRow), meta: listMeta(q, Number(total?.n ?? 0), Number(filtered?.n ?? 0)) };
}

export async function getReceive(id: number, conn: DbOrTx = db): Promise<ReceiveDetail> {
  const [head] = await rows<
    ListRow & {
      po_date: string | null;
      po_remark: string | null;
      total: number | null;
      biaya_lain: number | null;
      ppn: number | null;
      created_at: string | null;
      created_by: string | null;
    }
  >(
    conn,
    sql`SELECT ${LIST_COLUMNS}, po.po_date, po.po_remark, r.total, r.biaya_lain, r.ppn, r.created_at,
               u.name AS created_by
          ${FROM} LEFT JOIN users u ON u.id = r.user_at
         WHERE r.id = ${id} AND ${ACTIVE}`,
  );
  if (!head) throw notFound('Penerimaan tidak ditemukan');
  const items = await rows<{
    id: number;
    id_part: number;
    oid_part: string | null;
    part_name: string | null;
    satuan: string | null;
    terima: number;
    order: number;
    harga_satuan: number;
    diskon: number;
    sub_total: number;
  }>(
    conn,
    sql`SELECT d.id, d.id_part, p.oid_part, p.part_name, st.satuan, d.terima, d.\`order\`, d.harga_satuan,
               d.diskon, d.sub_total
          FROM tb_receive_detail d
          LEFT JOIN tb_ms_parts p ON p.id = d.id_part
          LEFT JOIN tb_com_satuan st ON st.id = p.id_satuan
         WHERE d.id_head = ${id}
         ORDER BY d.id`,
  );
  return {
    ...mapListRow(head),
    poDate: head.po_date,
    poRemark: head.po_remark,
    total: Number(head.total ?? 0),
    biayaLain: Number(head.biaya_lain ?? 0),
    ppn: Number(head.ppn ?? 0),
    createdAt: head.created_at,
    createdBy: head.created_by,
    items: items.map((i): ReceiveItem => ({
      id: Number(i.id),
      partId: Number(i.id_part),
      oidPart: i.oid_part,
      partName: i.part_name,
      satuan: i.satuan,
      terima: Number(i.terima),
      order: Number(i.order),
      hargaSatuan: Number(i.harga_satuan),
      diskon: Number(i.diskon),
      subTotal: Number(i.sub_total),
    })),
  };
}
