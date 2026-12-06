import { eq, sql } from 'drizzle-orm';
import type { MySqlColumn } from 'drizzle-orm/mysql-core';
import type { Part, PartInput } from '@reparasi/shared';
import { db } from '../../db/client';
import { tbComBrand, tbComJenis, tbComSatuan, tbMsParts as p, tbMsRak } from '../../db/schema';
import { outer } from '../../lib/codeRef';
import { AppError } from '../../lib/errors';
import { defineMaster } from '../../lib/master';
import { assertActiveRef } from '../../lib/refs';
import { usedBy } from '../../lib/usage';

// Port PartsController (FR-PRT-01..05). Perbedaan yang disengaja:
//  - D7 / BR-20: stok akhir TIDAK bisa diisi lewat form. Saat tambah = stok awal; selanjutnya hanya berubah
//    lewat penerimaan (+) dan service (−). Stok awal hanya bisa diubah selama part belum punya mutasi.
//  - B7: stok awal disimpan sebagai angka (lama: key dobel menimpa dengan teks mentah "1,000").
//  - Hapus: soft delete (deleted_at + user_del + crud D), ditolak bila sudah dipakai PO/penerimaan/service.
//  - Rujukan brand/jenis/satuan/rak lewat id (sama dengan tabel lama) dan divalidasi masih aktif.

/** Jumlah baris mutasi stok (penerimaan + service) untuk part. */
const mutasiCount = sql<number>`((SELECT COUNT(*) FROM tb_receive_detail rd JOIN tb_receive r ON r.id = rd.id_head AND r.deleted_at IS NULL WHERE rd.id_part = ${outer(p.id)})
  + (SELECT COUNT(*) FROM tb_service_parts sp WHERE sp.part_id = ${outer(p.id)}))`;

const nameById = (table: string, column: string, fk: MySqlColumn) =>
  sql<string | null>`(SELECT x.${sql.raw(column)} FROM ${sql.raw(table)} x WHERE x.id = ${outer(fk)})`;

export const partsMaster = defineMaster<Part, PartInput>({
  label: 'Part',
  table: p,
  id: p.id,
  audit: 'full',
  softDelete: { crud: p.crud, userDel: p.userDel, deletedAt: p.deletedAt },
  code: { kind: 'part', field: 'oidPart', column: p.oidPart },
  select: {
    id: p.id,
    oidPart: p.oidPart,
    partName: p.partName,
    satuanId: p.idSatuan,
    satuan: nameById('tb_com_satuan', 'satuan', p.idSatuan),
    jenisId: p.idJenis,
    jenis: nameById('tb_com_jenis', 'jenis', p.idJenis),
    brandId: p.idBrand,
    brandName: nameById('tb_com_brand', 'brand_name', p.idBrand),
    rakId: p.idRak,
    namaRak: nameById('tb_ms_rak', 'nama_rak', p.idRak),
    stokAwal: p.stokAwal,
    stokAkhir: p.stokAkhir,
    hargaBeli: p.hargaBeli,
    hargaJual: p.hargaJual,
    deskripsi: p.deskripsi,
    gambar: p.gambar,
    mutasi: mutasiCount,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  },
  search: [p.partName, p.oidPart],
  nameOf: (r) => r.partName,
  usage: [
    usedBy('PO', 'tb_purchase_order_detail', 'id_part', p.id, 'all'),
    usedBy('penerimaan', 'tb_receive_detail', 'id_part', p.id, 'all'),
    usedBy('service', 'tb_service_parts', 'part_id', p.id, 'all'),
  ],
  toValues: async (i, { id, tx }) => {
    await Promise.all([
      assertActiveRef({
        table: tbComSatuan,
        id: tbComSatuan.id,
        softDelete: { crud: tbComSatuan.crud, userDel: tbComSatuan.userDel },
        value: i.satuanId,
        field: 'satuanId',
        label: 'Satuan',
      }),
      assertActiveRef({
        table: tbComJenis,
        id: tbComJenis.id,
        softDelete: { crud: tbComJenis.crud, userDel: tbComJenis.userDel },
        value: i.jenisId,
        field: 'jenisId',
        label: 'Jenis',
      }),
      assertActiveRef({
        table: tbComBrand,
        id: tbComBrand.id,
        softDelete: { crud: tbComBrand.crud, userDel: tbComBrand.userDel },
        value: i.brandId,
        field: 'brandId',
        label: 'Brand',
      }),
      assertActiveRef({ table: tbMsRak, id: tbMsRak.id, value: i.rakId, field: 'rakId', label: 'Rak' }),
    ]);

    const values: Record<string, unknown> = {
      partName: i.partName,
      idSatuan: i.satuanId,
      idJenis: i.jenisId,
      idBrand: i.brandId,
      idRak: i.rakId,
      hargaBeli: i.hargaBeli,
      hargaJual: i.hargaJual,
      deskripsi: i.deskripsi === '' ? null : i.deskripsi,
    };

    if (id === undefined) {
      // Tambah: stok akhir = stok awal.
      return { ...values, stokAwal: i.stokAwal, stokAkhir: i.stokAwal };
    }

    // Ubah: stok awal hanya boleh berubah selama belum ada mutasi; stok akhir ikut supaya tetap konsisten.
    // Dibaca di transaksi yang sudah mengunci baris part (lib/master update), bukan koneksi lain.
    const [cur] = await (tx ?? db)
      .select({ stokAwal: p.stokAwal, mutasi: mutasiCount })
      .from(p)
      .where(eq(p.id, id))
      .limit(1);
    if (cur && Number(cur.stokAwal ?? 0) !== i.stokAwal) {
      if (Number(cur.mutasi) > 0) {
        throw new AppError(422, 'Data yang dikirim tidak valid', {
          stokAwal: [
            'Stok awal tidak bisa diubah karena part sudah punya riwayat penerimaan/service. Stok hanya berubah lewat penerimaan dan service.',
          ],
        });
      }
      return { ...values, stokAwal: i.stokAwal, stokAkhir: i.stokAwal };
    }
    return values;
  },
  map: (r) =>
    ({
      ...r,
      satuanId: Number(r.satuanId),
      jenisId: Number(r.jenisId),
      brandId: Number(r.brandId),
      rakId: r.rakId == null ? null : Number(r.rakId),
      stokAwal: Number(r.stokAwal ?? 0),
      stokAkhir: Number(r.stokAkhir ?? 0),
      hargaBeli: Number(r.hargaBeli ?? 0),
      hargaJual: Number(r.hargaJual ?? 0),
      mutasi: Number(r.mutasi ?? 0),
    }) as Part,
  // Label pilihan part (PO / service / kartu stok): nama + stok saat ini.
  options: { label: sql<string>`CONCAT(${p.partName}, ' — stok ', IFNULL(${p.stokAkhir}, 0))` },
});
