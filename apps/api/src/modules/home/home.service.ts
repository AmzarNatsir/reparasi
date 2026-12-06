import { and, count, eq, gte, isNull, lt, sum } from 'drizzle-orm';
import type { DashboardSummary } from '@reparasi/shared';
import { roundRupiah } from '@reparasi/shared';
import { db } from '../../db/client';
import { tbMsCustomer, tbMsParts, tbPurchaseOrder, tbService } from '../../db/schema';
import { masterActive } from '../../lib/softDelete';
import { monthRangeWita, nowWita } from '../../lib/time';

/**
 * Port HomeController@index.
 *  - FR-HOME-01 pelanggan: lama `crud IN (I,U)`; baru memakai aturan aktif yang sama dengan master lain (B14).
 *    Hasil pada data asli sama (839).
 *  - FR-HOME-03 PO: `deleted_at IS NULL` ikut diterapkan seperti Eloquent SoftDeletes lama.
 *  - FR-HOME-04 penjualan: perbaikan B3. Lama memfilter tahun dari `no_service` dan `sum()` tanpa kolom
 *    sehingga selalu 0; baru = SUM(total_net) dengan tgl_service di bulan berjalan.
 */
export async function getDashboardSummary(now: Date = new Date()): Promise<DashboardSummary> {
  const period = monthRangeWita(now);

  const [[customers], [parts], [po], [sales]] = await Promise.all([
    db.select({ n: count() }).from(tbMsCustomer).where(masterActive(tbMsCustomer)),
    db.select({ n: count() }).from(tbMsParts).where(isNull(tbMsParts.deletedAt)),
    db
      .select({ n: count() })
      .from(tbPurchaseOrder)
      .where(
        and(
          eq(tbPurchaseOrder.status, 'Receive'),
          gte(tbPurchaseOrder.poDate, period.start),
          lt(tbPurchaseOrder.poDate, period.end),
          isNull(tbPurchaseOrder.deletedAt),
        ),
      ),
    db
      .select({ total: sum(tbService.totalNet) })
      .from(tbService)
      .where(and(gte(tbService.tglService, period.start), lt(tbService.tglService, period.end))),
  ]);

  return {
    period,
    totalCustomers: customers?.n ?? 0,
    totalParts: parts?.n ?? 0,
    poReceivedThisMonth: po?.n ?? 0,
    // SUM() dikembalikan MySQL sebagai string/decimal; kolom double bisa punya pecahan -> bulatkan (BR-17).
    salesThisMonth: roundRupiah(Number(sales?.total ?? 0)),
    generatedAt: nowWita(now),
  };
}
