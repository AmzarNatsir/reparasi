import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import {
  formatDateTimeId,
  listQuerySchema,
  serviceInputSchema,
  serviceListQuerySchema,
} from '@reparasi/shared';
import { nowWita } from '../../lib/time';
import { renderServiceNota } from '../../pdf/ServiceNota';
import { currentUser } from '../../plugins/auth';
import { serviceExcel } from './service.export';
import {
  createService,
  getService,
  jasaOptions,
  listService,
  partOptions,
  serviceForExport,
  serviceSummary,
  unitOptions,
} from './service.service';

const idParams = z.object({ id: z.coerce.number().int().positive() });

/**
 * /api/service — pengganti service/* lama.
 *   GET /                    daftar (search, caraBayar, tglAwal, tglAkhir)
 *   GET /ringkasan           kartu total jasa & parts (rentang filter atau bulan berjalan)
 *   GET /export              Excel (tglAwal, tglAkhir)
 *   GET /pilihan/unit|jasa|part   pilihan form (FR-SRV-01..03)
 *   GET /:id, GET /:id/print  detail, nota PDF
 *   POST /                   simpan (FR-SRV-05)
 */
export const serviceRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', app.requireAuth);

  app.get('/', async (req) =>
    listService({ ...listQuerySchema.parse(req.query), ...serviceListQuerySchema.parse(req.query) }),
  );
  app.get('/ringkasan', async (req) => serviceSummary(serviceListQuerySchema.parse(req.query)));
  app.get('/export', async (req, reply) => {
    const q = serviceListQuerySchema.parse(req.query);
    const buf = await serviceExcel(await serviceForExport(q), q);
    const name = `report-service-${q.tglAwal ?? 'awal'}-${q.tglAkhir ?? 'akhir'}.xlsx`;
    return reply
      .type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .header('Content-Disposition', `attachment; filename="${name}"`)
      .header('Cache-Control', 'no-store')
      .send(buf);
  });

  app.get('/pilihan/unit', async () => unitOptions());
  app.get('/pilihan/jasa', async () => jasaOptions());
  app.get('/pilihan/part', async () => partOptions());

  app.get('/:id', async (req) => getService(idParams.parse(req.params).id));
  app.get('/:id/print', async (req, reply) => {
    const sv = await getService(idParams.parse(req.params).id);
    const pdf = await renderServiceNota(sv, formatDateTimeId(nowWita()));
    return reply
      .type('application/pdf')
      .header('Content-Disposition', `inline; filename="${sv.noService}.pdf"`)
      .header('Cache-Control', 'no-store')
      .send(pdf);
  });

  app.post('/', async (req, reply) => {
    const created = await createService(serviceInputSchema.parse(req.body), currentUser(req).id);
    return reply.code(201).send(created);
  });
};

/** URL file lama -> endpoint /api baru (bookmark tetap berlaku, PRD §14.3). */
export const serviceLegacyRoutes: FastifyPluginAsync = async (app) => {
  app.get('/service/print/:id', async (req, reply) => {
    const { id } = idParams.parse(req.params);
    return reply.redirect(`/api/service/${id}/print`, 302);
  });
  app.get('/service/servicExport/:awal/:akhir', async (req, reply) => {
    const p = z.object({ awal: z.iso.date(), akhir: z.iso.date() }).parse(req.params);
    return reply.redirect(`/api/service/export?tglAwal=${p.awal}&tglAkhir=${p.akhir}`, 302);
  });
};
