/** Ringkasan dashboard (FR-HOME-01..04). Periode = bulan berjalan dalam WITA. */
export interface DashboardSummary {
  period: {
    year: number;
    /** 1..12 */
    month: number;
    /** Tanggal awal (inklusif) dan akhir (eksklusif), format YYYY-MM-DD. */
    start: string;
    end: string;
  };
  /** FR-HOME-01: customer yang belum dihapus. */
  totalCustomers: number;
  /** FR-HOME-02: part yang belum dihapus. */
  totalParts: number;
  /** FR-HOME-03: PO berstatus Receive dengan po_date di bulan berjalan. */
  poReceivedThisMonth: number;
  /** FR-HOME-04: jumlah total_net service dengan tgl_service di bulan berjalan (rupiah). */
  salesThisMonth: number;
  /** Waktu server saat dihitung (YYYY-MM-DD HH:mm:ss WITA). */
  generatedAt: string;
}

const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

/** 11 -> "November 2026". */
export function formatPeriodId(year: number, month: number): string {
  return `${MONTHS_ID[month - 1] ?? ''} ${year}`.trim();
}

/** "2026-11-24 09:30:00" -> "24 November 2026, 09.30" (tanpa jam bila nilai hanya tanggal). */
export function formatDateTimeId(value: string | null | undefined): string {
  if (!value) return '-';
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(value);
  if (!m) return value;
  const date = `${Number(m[3])} ${MONTHS_ID[Number(m[2]) - 1] ?? ''} ${m[1]}`;
  return m[4] ? `${date}, ${m[4]}.${m[5]}` : date;
}

/** "2026-11-24 09:30:00" atau "2026-11-24" -> "24 November 2026". */
export function formatDateId(value: string | null | undefined): string {
  if (!value) return '-';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!m) return value;
  return `${Number(m[3])} ${MONTHS_ID[Number(m[2]) - 1] ?? ''} ${m[1]}`;
}

// --- Dashboard analitik (grafik YoY & peringkat) ----------------------------------------------

/** Satu bulan pada grafik year-on-year. `null` = bulan belum berjalan (garis berhenti, bukan 0). */
export interface YoyMonth {
  /** 1..12 */
  month: number;
  pembelian: number | null;
  pembelianLalu: number;
  penjualan: number | null;
  penjualanLalu: number;
}

/**
 * Pembelian = total net penerimaan barang (tanggal penerimaan); penjualan = total net service (tanggal service).
 * Dibandingkan dengan bulan yang sama tahun sebelumnya.
 */
export interface YoyData {
  year: number;
  /** Bulan terakhir yang sudah berjalan (1..12) untuk `year`. */
  throughMonth: number;
  months: YoyMonth[];
  /** Bulan yang sedang berjalan (belum lengkap) pada `year`, atau null bila tahun sudah lewat. */
  partialMonth: number | null;
  /** Tanggal terakhir (inklusif) yang dihitung pada YTD tahun ini; tahun lalu dihitung s.d. tanggal yang sama. */
  ytdThrough: string;
  /** Year-to-date: 1 Jan s.d. `ytdThrough`, dibanding 1 Jan s.d. tanggal yang sama tahun lalu (adil). */
  ytd: { pembelian: number; pembelianLalu: number; penjualan: number; penjualanLalu: number };
}

export type TopPeriode = 'bulan' | 'tahun';

export interface TopItems {
  periode: TopPeriode;
  start: string;
  /** Eksklusif. */
  end: string;
  pekerjaan: Array<{
    id: number;
    nama: string | null;
    kategori: string | null;
    jumlah: number;
    total: number;
  }>;
  parts: Array<{
    id: number;
    oidPart: string | null;
    nama: string | null;
    satuan: string | null;
    qty: number;
    total: number;
    transaksi: number;
  }>;
}

export const MONTHS_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

/** Perubahan persen (null bila pembanding 0). */
export function percentChange(now: number, before: number): number | null {
  if (!before) return null;
  return ((now - before) / before) * 100;
}
