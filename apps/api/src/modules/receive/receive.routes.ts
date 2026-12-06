import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { listQuerySchema, receiveInputSchema, receiveListQuerySchema } from '@reparasi/shared';
import { currentUser } from '../../plugins/auth';
import {
  createReceive,
  getReceivablePo,
  getReceive,
  listReceive,
  receivablePoOptions,
} from './receive.service';

const idParams = z.object({ id: z.coerce.number().int().positive() });

/**
 * /api/penerimaan — pengganti penerimaan/* lama.
 *   GET /                daftar (search, caraBayar, tglAwal, tglAkhir)
 *   GET /po-options      PO berstatus Purchase Order (FR-RCV-01)
 *   GET /po/:id          item PO + PPN/margin pengaturan (pengganti POST getPO, FR-RCV-02)
 *   GET /:id             detail
 *   POST /               simpan (FR-RCV-06)
 */
export const receiveRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', app.requireAuth);

  app.get('/', async (req) =>
    listReceive({ ...listQuerySchema.parse(req.query), ...receiveListQuerySchema.parse(req.query) }),
  );
  app.get('/po-options', async () => receivablePoOptions());
  app.get('/po/:id', async (req) => getReceivablePo(idParams.parse(req.params).id));
  app.get('/:id', async (req) => getReceive(idParams.parse(req.params).id));

  app.post('/', async (req, reply) => {
    const created = await createReceive(receiveInputSchema.parse(req.body), currentUser(req).id);
    return reply.code(201).send(created);
  });
};
