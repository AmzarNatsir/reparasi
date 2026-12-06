import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { getTopItems, getYoy } from './analytics.service';
import { getDashboardSummary } from './home.service';

/**
 *   GET /api/home/summary              kartu dashboard (FR-HOME-01..04)
 *   GET /api/home/yoy?tahun=2026       grafik year-on-year pembelian & penjualan
 *   GET /api/home/top?periode=bulan    pekerjaan & part terbanyak (bulan | tahun berjalan)
 */
export const homeRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', app.requireAuth);
  app.get('/summary', async () => getDashboardSummary());
  app.get('/yoy', async (req) => {
    const { tahun } = z
      .object({ tahun: z.coerce.number().int().min(2000).max(2100).optional().catch(undefined) })
      .parse(req.query);
    return getYoy(tahun);
  });
  app.get('/top', async (req) => {
    const { periode } = z.object({ periode: z.enum(['bulan', 'tahun']).catch('bulan') }).parse(req.query);
    return getTopItems(periode);
  });
};
