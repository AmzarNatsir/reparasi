import type { FastifyPluginAsync } from 'fastify';
import { ppnMarginInputSchema } from '@reparasi/shared';
import { currentUser } from '../../plugins/auth';
import { getPpnMargin, savePpnMargin } from '../../lib/settings';

/** /api/pengaturan/* (pengganti pengaturan/ppn_margin_harga_jual lama). */
export const pengaturanRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', app.requireAuth);

  app.get('/ppn-margin', async () => getPpnMargin());

  app.put('/ppn-margin', async (req) => {
    const input = ppnMarginInputSchema.parse(req.body);
    const before = await getPpnMargin();
    const saved = await savePpnMargin(input);
    // Tabel tidak punya kolom audit, jadi perubahan dicatat di log (NFR-07).
    req.log.info({ userId: currentUser(req).id, before, after: input }, 'pengaturan PPN & margin diubah');
    return saved;
  });
};
