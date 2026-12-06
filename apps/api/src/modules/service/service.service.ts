import { sql, type SQL } from 'drizzle-orm';
import {
  serviceTotals,
  servicePartSubTotal,
  type ListQuery,
  type ListResponse,
  type ServiceDetail,
  type ServiceInput,
  type ServiceJasaOption,
  type ServiceListItem,
  type ServiceListQuery,
  type ServicePartOption,
  type ServiceSummary,
  type ServiceUnitOption,
} from '@reparasi/shared';
import { db, transaction, type DbOrTx } from '../../db/client';
import { tbMsVehicle } from '../../db/schema';
import { canonicalLabelSql } from '../../lib/codeRef';
import { AppError, notFound } from '../../lib/errors';
import { likeContains, listMeta, pageOffset } from '../../lib/listQuery';
import { assertUniqueCode, nextCode } from '../../lib/numbering';
import { rows } from '../../lib/rows';
import { getPpnMargin } from '../../lib/settings';
import { monthRangeWita, nowWita } from '../../lib/time';
import { unitNameByTypeCode } from '../common/unit';
import { CUSTOMER_TARGET } from '../ms/ms.masters';

// Port ServiceController (FR-SRV-01..08). Perbedaan yang disengaja:
//  - BR-12: total jasa, total parts, A+B, PPN Rp, dan total net dihitung ulang server (packages/shared/service.ts).
//    Klien hanya mengirim item, diskon, dan "pakai PPN"; persen PPN diambil dari pengaturan saat simpan.
//  - BR-16 / D6: dasar PPN = A + B − diskon (lama: A + B sebelum diskon). B11: PPN selalu dihitung ulang.
//  - BR-13 / BR-14 / BR-19: satu transaksi; part dikunci (FOR UPDATE, urut id); stok dicek per part dengan
//    menjumlahkan qty semua baris, sehingga part yang sama di dua baris tidak bisa melebihi stok (B13).
//  - B6: nomor INV melanjutkan angka terbesar (INV-1001, ...), tidak berputar ke INV-101 lagi.
//  - Unit, pekerjaan, dan part divalidasi masih aktif. Diskon tidak boleh melebihi A + B.

const ACTIVE = sql`s.user_del IS NULL`;
const UNIT_NAME = unitNameByTypeCode(tbMsVehicle.oidType);
const CUSTOMER_NAME = canonicalLabelSql(CUSTOMER_TARGET, tbMsVehicle.oidCustomer);
const VEHICLE_ACTIVE = sql`tb_ms_vehicle.user_del IS NULL AND tb_ms_vehicle.crud <> 'D'`;
const PART_ACTIVE = sql`p.user_del IS NULL AND p.deleted_at IS NULL AND (p.crud IS NULL OR p.crud <> 'D')`;

const invalid = (errors: Record<string, string[]>) =>
  new AppError(422, 'Data yang dikirim tidak valid', errors);

// --------------------------------------------------------------------------------------------
// Pilihan form (FR-SRV-01..03)
// --------------------------------------------------------------------------------------------

export async function unitOptions(): Promise<ServiceUnitOption[]> {
  const r = await rows<{
    id: number;
    oid_vehicle: string;
    plat_number: string;
    unit_name: string | null;
    customer_name: string | null;
  }>(
    db,
    sql`SELECT tb_ms_vehicle.id, tb_ms_vehicle.oid_vehicle, tb_ms_vehicle.plat_number,
               ${UNIT_NAME} AS unit_name, ${CUSTOMER_NAME} AS customer_name
          FROM tb_ms_vehicle WHERE ${VEHICLE_ACTIVE}
         ORDER BY tb_ms_vehicle.plat_number`,
  );
  return r.map((x) => ({
    id: Number(x.id),
    oidVehicle: x.oid_vehicle,
    platNumber: x.plat_number,
    unitName: x.unit_name,
    customerName: x.customer_name,
  }));
}

/** Pekerjaan aktif (FR-JOB-04). */
export async function jasaOptions(): Promise<ServiceJasaOption[]> {
  const r = await rows<{ id: number; nama_pekerjaan: string; kategori: string | null; biaya: number }>(
    db,
    sql`SELECT j.id, j.nama_pekerjaan, k.kategori_pekerjaan AS kategori, j.biaya
          FROM tb_set_pekerjaan j LEFT JOIN tb_set_kategori_pekerjaan k ON k.id = j.kategori_id
         WHERE j.user_del IS NULL AND j.aktif = 1
         ORDER BY j.nama_pekerjaan`,
  );
  return r.map((x) => ({
    id: Number(x.id),
    namaPekerjaan: x.nama_pekerjaan,
    kategori: x.kategori,
    biaya: Number(x.biaya ?? 0),
  }));
}

export async function partOptions(): Promise<ServicePartOption[]> {
  const r = await rows<{
    id: number;
    oid_part: string;
    part_name: string;
    satuan: string | null;
    stok_akhir: number | null;
    harga_jual: number | null;
  }>(
    db,
    sql`SELECT p.id, p.oid_part, p.part_name, st.satuan, p.stok_akhir, p.harga_jual
          FROM tb_ms_parts p LEFT JOIN tb_com_satuan st ON st.id = p.id_satuan
         WHERE ${PART_ACTIVE}
         ORDER BY p.part_name`,
  );
  return r.map((x) => ({
    id: Number(x.id),
    oidPart: x.oid_part,
    partName: x.part_name,
    satuan: x.satuan,
    stokAkhir: Number(x.stok_akhir ?? 0),
    hargaJual: Number(x.harga_jual ?? 0),
  }));
}

// --------------------------------------------------------------------------------------------
// Simpan (FR-SRV-05)
// --------------------------------------------------------------------------------------------

export async function createService(input: ServiceInput, userId: number): Promise<ServiceDetail> {
  const id = await transaction(async (tx) => {
    const [unit] = await rows<{ id: number }>(
      tx,
      sql`SELECT tb_ms_vehicle.id FROM tb_ms_vehicle WHERE tb_ms_vehicle.id = ${input.unitId} AND ${VEHICLE_ACTIVE}`,
    );
    if (!unit) throw invalid({ unitId: ['Unit tidak ditemukan atau sudah dihapus'] });

    const errors: Record<string, string[]> = {};

    // Pekerjaan harus ada (boleh nonaktif setelah dipilih? tidak: hanya yang aktif, FR-JOB-04).
    const jasaIds = [...new Set(input.jasa.map((j) => j.pekerjaanId))];
    if (jasaIds.length > 0) {
      const found = await rows<{ id: number }>(
        tx,
        sql`SELECT id FROM tb_set_pekerjaan WHERE user_del IS NULL AND aktif = 1
             AND id IN (${sql.join(
               jasaIds.map((x) => sql`${x}`),
               sql`, `,
             )})`,
      );
      const ok = new Set(found.map((f) => Number(f.id)));
      input.jasa.forEach((j, i) => {
        if (!ok.has(j.pekerjaanId))
          errors[`jasa.${i}.pekerjaanId`] = ['Pekerjaan tidak ditemukan atau nonaktif'];
      });
    }

    // Kunci part (urut id) lalu cek stok per part dari total qty semua baris (BR-19).
    const partIds = [...new Set(input.parts.map((p) => p.partId))].sort((a, b) => a - b);
    const stok = new Map<number, { stok: number; nama: string }>();
    if (partIds.length > 0) {
      const locked = await rows<{ id: number; stok_akhir: number | null; part_name: string }>(
        tx,
        sql`SELECT p.id, p.stok_akhir, p.part_name FROM tb_ms_parts p
             WHERE ${PART_ACTIVE} AND p.id IN (${sql.join(
               partIds.map((x) => sql`${x}`),
               sql`, `,
             )}) ORDER BY p.id FOR UPDATE`,
      );
      for (const l of locked) stok.set(Number(l.id), { stok: Number(l.stok_akhir ?? 0), nama: l.part_name });
    }
    const qtyPerPart = new Map<number, number>();
    for (const p of input.parts) qtyPerPart.set(p.partId, (qtyPerPart.get(p.partId) ?? 0) + p.jumlah);
    input.parts.forEach((p, i) => {
      const s = stok.get(p.partId);
      if (!s) {
        errors[`parts.${i}.partId`] = ['Part tidak ditemukan atau sudah dihapus'];
        return;
      }
      const total = qtyPerPart.get(p.partId)!;
      if (total > s.stok) {
        errors[`parts.${i}.jumlah`] = [
          `Stok ${s.nama} tinggal ${s.stok}${total !== p.jumlah ? ` (total diminta ${total})` : ''}`,
        ];
      }
    });
    if (Object.keys(errors).length > 0) throw invalid(errors);

    // Hitung ulang (BR-12, BR-16, BR-17).
    const setting = await getPpnMargin(tx);
    const t = serviceTotals(input.jasa, input.parts, input.diskon, input.pakaiPpn, setting.ppn);

    const code = await nextCode(tx, 'service');
    const now = nowWita();
    const [res] = (await tx.execute(
      sql`INSERT INTO tb_service
            (tgl_service, no_service, unit_id, deskripsi, cara_bayar, total_pekerjaan, total_parts,
             total_pekerjaa_parts, diskon, ppn_persen, ppn_rupiah, total_net, user_at, created_at, updated_at)
          VALUES (${input.tglService}, ${code}, ${input.unitId}, ${input.deskripsi}, ${input.caraBayar},
                  ${t.totalPekerjaan}, ${t.totalParts}, ${t.totalAB}, ${t.diskon},
                  ${Math.round(t.ppnPersen)}, ${t.ppnRupiah}, ${t.totalNet}, ${userId}, ${now}, ${now})`,
    )) as unknown as [{ insertId: number }];
    const serviceId = Number(res.insertId);
    await assertUniqueCode(tx, 'service', code);

    for (const j of input.jasa) {
      await tx.execute(
        sql`INSERT INTO tb_service_pekerjaan (service_id, pekerjaan_id, biaya, created_at, updated_at)
            VALUES (${serviceId}, ${j.pekerjaanId}, ${j.biaya}, ${now}, ${now})`,
      );
    }
    for (const p of input.parts) {
      await tx.execute(
        sql`INSERT INTO tb_service_parts (service_id, part_id, jumlah, harga, sub_total, created_at, updated_at)
            VALUES (${serviceId}, ${p.partId}, ${p.jumlah}, ${p.harga}, ${servicePartSubTotal(p.jumlah, p.harga)},
                    ${now}, ${now})`,
      );
    }
    for (const [partId, qty] of qtyPerPart) {
      await tx.execute(
        sql`UPDATE tb_ms_parts SET stok_akhir = IFNULL(stok_akhir, 0) - ${qty}, user_up = ${userId}, updated_at = ${now}
             WHERE id = ${partId}`,
      );
    }
    return serviceId;
  });
  return getService(id);
}

// --------------------------------------------------------------------------------------------
// Daftar, ringkasan, detail (FR-SRV-06)
// --------------------------------------------------------------------------------------------

interface ListRow {
  id: number;
  no_service: string;
  tgl_service: string;
  unit_id: number;
  plat_number: string | null;
  unit_name: string | null;
  customer_name: string | null;
  cara_bayar: string;
  total_pekerjaan: number | null;
  total_parts: number | null;
  diskon: number | null;
  ppn_rupiah: number | null;
  total_net: number | null;
}

const LIST_COLUMNS = sql`s.id, s.no_service, s.tgl_service, s.unit_id, tb_ms_vehicle.plat_number,
  ${UNIT_NAME} AS unit_name, ${CUSTOMER_NAME} AS customer_name, s.cara_bayar, s.total_pekerjaan, s.total_parts,
  s.diskon, s.ppn_rupiah, s.total_net`;
const FROM = sql`FROM tb_service s LEFT JOIN tb_ms_vehicle ON tb_ms_vehicle.id = s.unit_id`;

function mapListRow(r: ListRow): ServiceListItem {
  return {
    id: Number(r.id),
    noService: r.no_service,
    tglService: r.tgl_service,
    unitId: Number(r.unit_id),
    platNumber: r.plat_number,
    unitName: r.unit_name,
    customerName: r.customer_name,
    caraBayar: r.cara_bayar,
    totalPekerjaan: Number(r.total_pekerjaan ?? 0),
    totalParts: Number(r.total_parts ?? 0),
    diskon: Number(r.diskon ?? 0),
    ppnRupiah: Number(r.ppn_rupiah ?? 0),
    totalNet: Number(r.total_net ?? 0),
  };
}

function filters(q: ListQuery & ServiceListQuery): SQL {
  const conds: SQL[] = [ACTIVE];
  if (q.caraBayar) conds.push(sql`s.cara_bayar = ${q.caraBayar}`);
  if (q.tglAwal) conds.push(sql`s.tgl_service >= ${q.tglAwal}`);
  if (q.tglAkhir) conds.push(sql`s.tgl_service <= ${q.tglAkhir}`);
  if (q.search) {
    const like = likeContains(q.search);
    // Lama: hanya nomor service. Sekarang juga plat nomor dan nama customer.
    conds.push(
      sql`(s.no_service LIKE ${like} OR tb_ms_vehicle.plat_number LIKE ${like} OR ${CUSTOMER_NAME} LIKE ${like})`,
    );
  }
  return sql.join(conds, sql` AND `);
}

export async function listService(q: ListQuery & ServiceListQuery): Promise<ListResponse<ServiceListItem>> {
  const where = filters(q);
  const [data, [total], [filtered]] = await Promise.all([
    rows<ListRow>(
      db,
      sql`SELECT ${LIST_COLUMNS} ${FROM} WHERE ${where}
          ORDER BY s.tgl_service DESC, s.id DESC LIMIT ${q.pageSize} OFFSET ${pageOffset(q)}`,
    ),
    rows<{ n: number }>(db, sql`SELECT COUNT(*) AS n FROM tb_service s WHERE ${ACTIVE}`),
    rows<{ n: number }>(db, sql`SELECT COUNT(*) AS n ${FROM} WHERE ${where}`),
  ]);
  return { data: data.map(mapListRow), meta: listMeta(q, Number(total?.n ?? 0), Number(filtered?.n ?? 0)) };
}

/** Kartu ringkasan di daftar: rentang filter, atau bulan berjalan bila tanpa tanggal (FR-SRV-06). */
export async function serviceSummary(q: ServiceListQuery): Promise<ServiceSummary> {
  const month = monthRangeWita();
  const lastDayOfMonth = new Date(Date.parse(`${month.end}T00:00:00Z`) - 86_400_000)
    .toISOString()
    .slice(0, 10);
  const tglAwal = q.tglAwal ?? (q.tglAkhir ? '1900-01-01' : month.start);
  const tglAkhir = q.tglAkhir ?? (q.tglAwal ? '9999-12-31' : lastDayOfMonth);
  const [r] = await rows<{ n: number; jasa: number | null; parts: number | null; net: number | null }>(
    db,
    sql`SELECT COUNT(*) AS n, SUM(s.total_pekerjaan) AS jasa, SUM(s.total_parts) AS parts, SUM(s.total_net) AS net
          FROM tb_service s
         WHERE ${ACTIVE} AND s.tgl_service >= ${tglAwal} AND s.tgl_service <= ${tglAkhir}
           ${q.caraBayar ? sql`AND s.cara_bayar = ${q.caraBayar}` : sql``}`,
  );
  return {
    tglAwal,
    tglAkhir,
    jumlah: Number(r?.n ?? 0),
    totalPekerjaan: Number(r?.jasa ?? 0),
    totalParts: Number(r?.parts ?? 0),
    totalNet: Number(r?.net ?? 0),
  };
}

export async function getService(id: number, conn: DbOrTx = db): Promise<ServiceDetail> {
  const [head] = await rows<
    ListRow & {
      deskripsi: string;
      total_pekerjaa_parts: number | null;
      ppn_persen: number | null;
      created_at: string | null;
      created_by: string | null;
      customer_address: string | null;
      customer_email: string | null;
      customer_phone: string | null;
    }
  >(
    conn,
    sql`SELECT ${LIST_COLUMNS}, s.deskripsi, s.total_pekerjaa_parts, s.ppn_persen, s.created_at, u.name AS created_by,
               c.customer_address, c.customer_email, c.customer_phone
          ${FROM}
          LEFT JOIN tb_ms_customer c ON c.id = (SELECT MAX(c2.id) FROM tb_ms_customer c2
                                                 WHERE c2.oid_customer = tb_ms_vehicle.oid_customer)
          LEFT JOIN users u ON u.id = s.user_at
         WHERE s.id = ${id} AND ${ACTIVE}`,
  );
  if (!head) throw notFound('Service tidak ditemukan');
  const [jasa, parts] = await Promise.all([
    rows<{
      id: number;
      pekerjaan_id: number;
      nama_pekerjaan: string | null;
      kategori: string | null;
      biaya: number;
    }>(
      conn,
      sql`SELECT sp.id, sp.pekerjaan_id, j.nama_pekerjaan, k.kategori_pekerjaan AS kategori, sp.biaya
            FROM tb_service_pekerjaan sp
            LEFT JOIN tb_set_pekerjaan j ON j.id = sp.pekerjaan_id
            LEFT JOIN tb_set_kategori_pekerjaan k ON k.id = j.kategori_id
           WHERE sp.service_id = ${id} ORDER BY sp.id`,
    ),
    rows<{
      id: number;
      part_id: number;
      oid_part: string | null;
      part_name: string | null;
      satuan: string | null;
      jumlah: number;
      harga: number;
      sub_total: number;
    }>(
      conn,
      sql`SELECT sp.id, sp.part_id, p.oid_part, p.part_name, st.satuan, sp.jumlah, sp.harga, sp.sub_total
            FROM tb_service_parts sp
            LEFT JOIN tb_ms_parts p ON p.id = sp.part_id
            LEFT JOIN tb_com_satuan st ON st.id = p.id_satuan
           WHERE sp.service_id = ${id} ORDER BY sp.id`,
    ),
  ]);
  return {
    ...mapListRow(head),
    deskripsi: head.deskripsi,
    totalAB: Number(head.total_pekerjaa_parts ?? 0),
    ppnPersen: Number(head.ppn_persen ?? 0),
    customer: {
      name: head.customer_name,
      address: head.customer_address,
      email: head.customer_email,
      phone: head.customer_phone,
    },
    jasa: jasa.map((j) => ({
      id: Number(j.id),
      pekerjaanId: Number(j.pekerjaan_id),
      namaPekerjaan: j.nama_pekerjaan,
      kategori: j.kategori,
      biaya: Number(j.biaya),
    })),
    parts: parts.map((p) => ({
      id: Number(p.id),
      partId: Number(p.part_id),
      oidPart: p.oid_part,
      partName: p.part_name,
      satuan: p.satuan,
      jumlah: Number(p.jumlah),
      harga: Number(p.harga),
      subTotal: Number(p.sub_total),
    })),
    createdAt: head.created_at,
    createdBy: head.created_by,
  };
}

/** Semua service dalam rentang (export Excel, FR-SRV-08). Urut tanggal lalu id, seperti laporan. */
export async function serviceForExport(q: ServiceListQuery): Promise<ServiceListItem[]> {
  const where = filters({ page: 1, pageSize: 1, search: '', ...q });
  const r = await rows<ListRow>(
    db,
    sql`SELECT ${LIST_COLUMNS} ${FROM} WHERE ${where} ORDER BY s.tgl_service, s.id`,
  );
  return r.map(mapListRow);
}
