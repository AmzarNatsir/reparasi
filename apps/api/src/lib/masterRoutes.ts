import type { FastifyPluginAsync } from 'fastify';
import { z, type ZodType } from 'zod';
import { listQuerySchema } from '@reparasi/shared';
import { currentUser } from '../plugins/auth';
import type { MasterService } from './master';

const idParams = z.object({ id: z.coerce.number().int().positive() });

/**
 * Route REST standar untuk satu master (pengganti route GET/POST lama; hapus memakai DELETE, B8):
 *   GET / (daftar)  GET /options  GET /:id  POST /  PUT /:id  DELETE /:id
 */
export function masterRoutes<TOut, TInput>(
  service: MasterService<TOut, TInput>,
  inputSchema: ZodType<TInput>,
): FastifyPluginAsync {
  const { label } = service.config;
  return async (app) => {
    app.addHook('preHandler', app.requireAuth);

    app.get('/', async (req) => service.list(listQuerySchema.parse(req.query)));

    if (service.config.options) {
      app.get('/options', async (req) => service.options(req.query as Record<string, unknown>));
    }

    app.get('/:id', async (req) => service.get(idParams.parse(req.params).id));

    app.post('/', async (req, reply) => {
      const created = await service.create(inputSchema.parse(req.body), currentUser(req).id);
      return reply.code(201).send(created);
    });

    app.put('/:id', async (req) => {
      const { id } = idParams.parse(req.params);
      return service.update(id, inputSchema.parse(req.body), currentUser(req).id);
    });

    app.delete('/:id', async (req) => {
      await service.remove(idParams.parse(req.params).id, currentUser(req).id);
      return { message: `${label} berhasil dihapus` };
    });
  };
}
