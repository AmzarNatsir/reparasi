import { sql } from 'drizzle-orm';
import type { KartuStok, MutasiStok } from '@reparasi/shared';
import { db } from '../../db/client';
import { partsMaster } from './parts.master';

interface Row {
  tanggal: string;
  jenis: 'penerimaan' | 'service';
  nomor: string;
  dokumenId: number;
  qty: number;
  harga: number;
  diskon: number;
  subTotal: number;
}

/**
 * Kartu stok satu part (FR-PRT-06). Port getPenerimaanStok + getPenjualanStok, digabung kronologis
 * dengan saldo berjalan.
 *  - Penerimaan yang sudah dihapus (tb_receive.deleted_at) tidak dihitung, sama dengan SoftDeletes lama.
 *  - Urutan: tanggal dokumen, lalu waktu baris dibuat, lalu id.
 */
export async function getKartuStok(partId: number): Promise<KartuStok> {
  const part = await partsMaster.get(partId);

  const [rows] = (await db.execute(sql`
    SELECT * FROM (
      SELECT r.tanggal_receive AS tanggal, 'penerimaan' AS jenis, r.nomor_receive AS nomor, r.id AS dokumenId,
             rd.terima AS qty, rd.harga_satuan AS harga, IFNULL(rd.diskon, 0) AS diskon, rd.sub_total AS subTotal,
             rd.created_at AS dibuat, rd.id AS baris, 0 AS urutJenis
        FROM tb_receive_detail rd
        JOIN tb_receive r ON r.id = rd.id_head AND r.deleted_at IS NULL
       WHERE rd.id_part = ${partId}
      UNION ALL
      SELECT s.tgl_service, 'service', s.no_service, s.id,
             sp.jumlah, sp.harga, 0, sp.sub_total,
             sp.created_at, sp.id, 1
        FROM tb_service_parts sp
        JOIN tb_service s ON s.id = sp.service_id
       WHERE sp.part_id = ${partId}
    ) m
    ORDER BY m.tanggal, m.dibuat, m.urutJenis, m.baris
  `)) as unknown as [Row[]];

  let saldo = part.stokAwal;
  let masuk = 0;
  let keluar = 0;
  const mutasi: MutasiStok[] = rows.map((r) => {
    const qty = Number(r.qty ?? 0);
    const isMasuk = r.jenis === 'penerimaan';
    if (isMasuk) {
      masuk += qty;
      saldo += qty;
    } else {
      keluar += qty;
      saldo -= qty;
    }
    return {
      tanggal: String(r.tanggal).slice(0, 10),
      jenis: r.jenis,
      nomor: String(r.nomor),
      dokumenId: Number(r.dokumenId),
      masuk: isMasuk ? qty : 0,
      keluar: isMasuk ? 0 : qty,
      harga: Number(r.harga ?? 0),
      diskon: Number(r.diskon ?? 0),
      subTotal: Number(r.subTotal ?? 0),
      saldo,
    };
  });

  const stokHitung = part.stokAwal + masuk - keluar;
  return {
    part,
    ringkasan: {
      stokAwal: part.stokAwal,
      masuk,
      keluar,
      stokHitung,
      stokAkhir: part.stokAkhir,
      selisih: part.stokAkhir - stokHitung,
    },
    mutasi,
  };
}
