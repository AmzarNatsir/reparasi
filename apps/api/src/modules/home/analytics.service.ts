import { sql } from 'drizzle-orm';
import type { TopItems, TopPeriode, YoyData, YoyMonth } from '@reparasi/shared';
import { db } from '../../db/client';
import { rows } from '../../lib/rows';
import { monthRangeWita, nowWita } from '../../lib/time';

// Dashboard analitik: grafik year-on-year pembelian vs penjualan, pekerjaan & part terbanyak.
// Data yang dihapus (soft delete) tidak dihitung. Semua tanggal dalam WITA.

type MonthSum = { y: number; m: number; total: number | null };

function monthly(kind: 'receive' | 'service', fromYear: number, toYear: number): Promise<MonthSum[]> {
  const from = `${fromYear}-01-01`;
  const to = `${toYear + 1}-01-01`;
  return rows<MonthSum>(
    db,
    kind === 'receive'
      ? sql`SELECT YEAR(r.tanggal_receive) AS y, MONTH(r.tanggal_receive) AS m, SUM(r.total_net) AS total
              FROM tb_receive r
             WHERE r.user_del IS NULL AND r.deleted_at IS NULL
               AND r.tanggal_receive >= ${from} AND r.tanggal_receive < ${to}
             GROUP BY y, m`
      : sql`SELECT YEAR(s.tgl_service) AS y, MONTH(s.tgl_service) AS m, SUM(s.total_net) AS total
              FROM tb_service s
             WHERE s.user_del IS NULL AND s.tgl_service >= ${from} AND s.tgl_service < ${to}
             GROUP BY y, m`,
  );
}

/** `at` = waktu acuan (untuk test); default sekarang. */
export async function getYoy(year?: number, at: Date = new Date()): Promise<YoyData> {
  const now = monthRangeWita(at);
  const y = year ?? now.year;
  const throughMonth = y === now.year ? now.month : y < now.year ? 12 : 0;
  const [rcv, svc] = await Promise.all([monthly('receive', y - 1, y), monthly('service', y - 1, y)]);
  const pick = (data: MonthSum[], yy: number, m: number) =>
    Math.round(Number(data.find((d) => Number(d.y) === yy && Number(d.m) === m)?.total ?? 0));

  const months: YoyMonth[] = Array.from({ length: 12 }, (_, i) => {
    const m = i + 1;
    const future = m > throughMonth;
    return {
      month: m,
      pembelian: future ? null : pick(rcv, y, m),
      pembelianLalu: pick(rcv, y - 1, m),
      penjualan: future ? null : pick(svc, y, m),
      penjualanLalu: pick(svc, y - 1, m),
    };
  });
  // YTD adil: tahun ini s.d. hari ini, tahun lalu s.d. TANGGAL YANG SAMA (bukan s.d. akhir bulan),
  // supaya bulan yang baru berjalan beberapa hari tidak dibandingkan dengan bulan penuh tahun lalu.
  const today = nowWita(at).slice(0, 10);
  const ytdThrough = y === now.year ? today : `${y}-12-31`;
  const prevThrough = sameDayPrevYear(ytdThrough);
  const [ytd] = await rows<{ b: number | null; bl: number | null; p: number | null; pl: number | null }>(
    db,
    sql`SELECT
          (SELECT SUM(r.total_net) FROM tb_receive r WHERE r.user_del IS NULL AND r.deleted_at IS NULL
             AND r.tanggal_receive BETWEEN ${`${y}-01-01`} AND ${ytdThrough}) AS b,
          (SELECT SUM(r.total_net) FROM tb_receive r WHERE r.user_del IS NULL AND r.deleted_at IS NULL
             AND r.tanggal_receive BETWEEN ${`${y - 1}-01-01`} AND ${prevThrough}) AS bl,
          (SELECT SUM(s.total_net) FROM tb_service s WHERE s.user_del IS NULL
             AND s.tgl_service BETWEEN ${`${y}-01-01`} AND ${ytdThrough}) AS p,
          (SELECT SUM(s.total_net) FROM tb_service s WHERE s.user_del IS NULL
             AND s.tgl_service BETWEEN ${`${y - 1}-01-01`} AND ${prevThrough}) AS pl`,
  );
  const r = (v: number | null | undefined) => Math.round(Number(v ?? 0));
  return {
    year: y,
    throughMonth,
    partialMonth: y === now.year ? now.month : null,
    ytdThrough,
    months,
    ytd: { pembelian: r(ytd?.b), pembelianLalu: r(ytd?.bl), penjualan: r(ytd?.p), penjualanLalu: r(ytd?.pl) },
  };
}

/** "2026-12-02" -> "2025-12-02"; 29 Feb -> 28 Feb. */
function sameDayPrevYear(date: string): string {
  const [yy, mm, dd] = date.split('-');
  const y = Number(yy) - 1;
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return `${y}-${mm}-${mm === '02' && dd === '29' && !leap ? '28' : dd}`;
}

function periodRange(periode: TopPeriode, at: Date) {
  const m = monthRangeWita(at);
  return periode === 'bulan'
    ? { start: m.start, end: m.end }
    : { start: `${m.year}-01-01`, end: `${m.year + 1}-01-01` };
}

/** Pekerjaan paling sering dikerjakan & part paling banyak dipakai (bulan atau tahun berjalan). */
export async function getTopItems(periode: TopPeriode, limit = 10, at: Date = new Date()): Promise<TopItems> {
  const { start, end } = periodRange(periode, at);
  const inRange = sql`s.user_del IS NULL AND s.tgl_service >= ${start} AND s.tgl_service < ${end}`;
  const [pekerjaan, parts] = await Promise.all([
    rows<{ id: number; nama: string | null; kategori: string | null; jumlah: number; total: number | null }>(
      db,
      sql`SELECT sp.pekerjaan_id AS id, j.nama_pekerjaan AS nama, k.kategori_pekerjaan AS kategori,
                 COUNT(*) AS jumlah, SUM(sp.biaya) AS total
            FROM tb_service_pekerjaan sp
            JOIN tb_service s ON s.id = sp.service_id
            LEFT JOIN tb_set_pekerjaan j ON j.id = sp.pekerjaan_id
            LEFT JOIN tb_set_kategori_pekerjaan k ON k.id = j.kategori_id
           WHERE ${inRange}
           GROUP BY sp.pekerjaan_id, j.nama_pekerjaan, k.kategori_pekerjaan
           ORDER BY jumlah DESC, total DESC
           LIMIT ${limit}`,
    ),
    rows<{
      id: number;
      oid_part: string | null;
      nama: string | null;
      satuan: string | null;
      qty: number;
      total: number | null;
      transaksi: number;
    }>(
      db,
      sql`SELECT sp.part_id AS id, p.oid_part, p.part_name AS nama, st.satuan,
                 SUM(sp.jumlah) AS qty, SUM(sp.sub_total) AS total, COUNT(DISTINCT sp.service_id) AS transaksi
            FROM tb_service_parts sp
            JOIN tb_service s ON s.id = sp.service_id
            LEFT JOIN tb_ms_parts p ON p.id = sp.part_id
            LEFT JOIN tb_com_satuan st ON st.id = p.id_satuan
           WHERE ${inRange}
           GROUP BY sp.part_id, p.oid_part, p.part_name, st.satuan
           ORDER BY qty DESC, total DESC
           LIMIT ${limit}`,
    ),
  ]);
  return {
    periode,
    start,
    end,
    pekerjaan: pekerjaan.map((r) => ({
      id: Number(r.id),
      nama: r.nama,
      kategori: r.kategori,
      jumlah: Number(r.jumlah),
      total: Number(r.total ?? 0),
    })),
    parts: parts.map((r) => ({
      id: Number(r.id),
      oidPart: r.oid_part,
      nama: r.nama,
      satuan: r.satuan,
      qty: Number(r.qty),
      total: Number(r.total ?? 0),
      transaksi: Number(r.transaksi),
    })),
  };
}
