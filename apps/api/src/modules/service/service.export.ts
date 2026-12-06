import ExcelJS from 'exceljs';
import type { ServiceListItem } from '@reparasi/shared';

/**
 * Export Excel daftar service (FR-SRV-08). Kolom sama dengan service/export.blade.php lama, ditambah
 * cara bayar. Angka dikirim sebagai angka (bukan teks) dengan format ribuan, plus baris total.
 */
export async function serviceExcel(
  data: ServiceListItem[],
  periode: { tglAwal?: string; tglAkhir?: string },
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Pattallassang Reparasi';
  wb.created = new Date();
  const ws = wb.addWorksheet('Service', { views: [{ state: 'frozen', ySplit: 3 }] });

  const label =
    periode.tglAwal || periode.tglAkhir
      ? `Periode ${periode.tglAwal ?? '...'} s/d ${periode.tglAkhir ?? '...'}`
      : 'Semua periode';
  ws.addRow([`Laporan Service — ${label}`]).font = { bold: true, size: 13 };
  ws.addRow([]);

  const header = ws.addRow([
    'No',
    'No. Service',
    'Tgl. Service',
    'Customer',
    'No. Polisi',
    'Unit',
    'Cara Bayar',
    'Total Pekerjaan',
    'Total Parts',
    'Diskon',
    'PPN',
    'Total Net',
  ]);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.eachCell((c) => {
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF8A241B' } };
    c.alignment = { vertical: 'middle' };
  });

  data.forEach((r, i) => {
    ws.addRow([
      i + 1,
      r.noService,
      new Date(`${r.tglService}T00:00:00Z`),
      r.customerName ?? '',
      r.platNumber ?? '',
      r.unitName ?? '',
      r.caraBayar,
      r.totalPekerjaan,
      r.totalParts,
      r.diskon,
      r.ppnRupiah,
      r.totalNet,
    ]);
  });

  if (data.length > 0) {
    const first = 4;
    const last = 3 + data.length;
    const total = ws.addRow([
      '',
      'TOTAL',
      '',
      '',
      '',
      '',
      '',
      ...['H', 'I', 'J', 'K', 'L'].map((col) => ({ formula: `SUM(${col}${first}:${col}${last})` })),
    ]);
    total.font = { bold: true };
  }

  const widths = [6, 14, 13, 28, 13, 30, 11, 16, 16, 13, 13, 16];
  widths.forEach((w, i) => (ws.getColumn(i + 1).width = w));
  ws.getColumn(3).numFmt = 'dd-mm-yyyy';
  for (let c = 8; c <= 12; c++) ws.getColumn(c).numFmt = '#,##0';

  return Buffer.from(await wb.xlsx.writeBuffer());
}
