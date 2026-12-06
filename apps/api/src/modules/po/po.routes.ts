import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import {
  formatDateTimeId,
  listQuerySchema,
  poHeaderInputSchema,
  poItemInputSchema,
  poListQuerySchema,
} from '@reparasi/shared';
import { notFound } from '../../lib/errors';
import { resolveIdRef } from '../../lib/ids';
import { nowWita } from '../../lib/time';
import { renderPoPdf } from '../../pdf/PoDocument';
import { currentUser } from '../../plugins/auth';
import {
  addPoItem,
  createPo,
  deletePo,
  deletePoItem,
  findPoOfItem,
  getPo,
  listPo,
  updatePo,
  updatePoItem,
} from './po.service';

const idParams = z.object({ id: z.coerce.number().int().positive() });
const itemParams = idParams.extend({ itemId: z.coerce.number().int().positive() });
const refParams = z.object({ ref: z.string().min(1).max(200) });

function refToId(ref: string): number {
  const id = resolveIdRef(ref);
  if (id === null) throw notFound('Purchase order tidak ditemukan');
  return id;
}

/**
 * /api/po — pengganti pemesanan/* lama (PRD §14.3).
 *   GET /            daftar (search, status, tglAwal, tglAkhir)
 *   GET /:ref        detail; ref = id angka atau token terenkripsi link lama (FR-PO-02)
 *   GET /:ref/print  PDF A4 (FR-PO-06)
 *   GET /items/:id   PO pemilik item (untuk URL lama /pemesanan/editItem/{id})
 *   POST /, PUT /:id, DELETE /:id                    header
 *   POST /:id/items, PUT|DELETE /:id/items/:itemId   item (po_total dihitung ulang)
 */
export const poRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', app.requireAuth);

  app.get('/', async (req) =>
    listPo({ ...listQuerySchema.parse(req.query), ...poListQuerySchema.parse(req.query) }),
  );

  app.get('/items/:itemId', async (req) =>
    findPoOfItem(z.object({ itemId: z.coerce.number().int().positive() }).parse(req.params).itemId),
  );

  app.get('/:ref', async (req) => getPo(refToId(refParams.parse(req.params).ref)));

  app.get('/:ref/print', async (req, reply) => {
    const po = await getPo(refToId(refParams.parse(req.params).ref));
    const pdf = await renderPoPdf(po, formatDateTimeId(nowWita()));
    return reply
      .type('application/pdf')
      .header('Content-Disposition', `inline; filename="${po.poNumber}.pdf"`)
      .header('Cache-Control', 'no-store')
      .send(pdf);
  });

  app.post('/', async (req, reply) => {
    const po = await createPo(poHeaderInputSchema.parse(req.body), currentUser(req).id);
    return reply.code(201).send(po);
  });

  app.put('/:id', async (req) =>
    updatePo(idParams.parse(req.params).id, poHeaderInputSchema.parse(req.body), currentUser(req).id),
  );

  app.delete('/:id', async (req) => {
    await deletePo(idParams.parse(req.params).id, currentUser(req).id);
    return { message: 'Purchase order berhasil dihapus' };
  });

  app.post('/:id/items', async (req, reply) => {
    const po = await addPoItem(
      idParams.parse(req.params).id,
      poItemInputSchema.parse(req.body),
      currentUser(req).id,
    );
    return reply.code(201).send(po);
  });

  app.put('/:id/items/:itemId', async (req) => {
    const { id, itemId } = itemParams.parse(req.params);
    return updatePoItem(id, itemId, poItemInputSchema.parse(req.body), currentUser(req).id);
  });

  app.delete('/:id/items/:itemId', async (req) => {
    const { id, itemId } = itemParams.parse(req.params);
    return deletePoItem(id, itemId, currentUser(req).id);
  });
};

/** URL cetak lama `/pemesanan/print/{id}` -> endpoint PDF baru (bookmark tetap berlaku, PRD §14.3). */
export const poLegacyRoutes: FastifyPluginAsync = async (app) => {
  app.get('/pemesanan/print/:id', async (req, reply) => {
    const { id } = idParams.parse(req.params);
    return reply.redirect(`/api/po/${id}/print`, 302);
  });
};
