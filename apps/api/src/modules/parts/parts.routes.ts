import type { FastifyPluginAsync } from 'fastify';
import multipart from '@fastify/multipart';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { PART_IMAGE_MAX_BYTES, partInputSchema } from '@reparasi/shared';
import { db } from '../../db/client';
import { tbMsParts } from '../../db/schema';
import { AppError } from '../../lib/errors';
import { masterRoutes } from '../../lib/masterRoutes';
import { nowWita } from '../../lib/time';
import { deletePartImage, savePartImage } from '../../lib/upload';
import { currentUser } from '../../plugins/auth';
import { getKartuStok } from './kartuStok';
import { partsMaster } from './parts.master';

const idParams = z.object({ id: z.coerce.number().int().positive() });

/** /api/parts (pengganti manajemen_stok/* lama) + gambar + kartu stok. */
export const partsRoutes: FastifyPluginAsync = async (app) => {
  await app.register(masterRoutes(partsMaster, partInputSchema));

  await app.register(async (sub) => {
    sub.addHook('preHandler', sub.requireAuth);
    await sub.register(multipart, { limits: { fileSize: PART_IMAGE_MAX_BYTES + 1, files: 1, fields: 0 } });

    /** Kartu stok (FR-PRT-06; pengganti getData/getPenerimaanStok + getPenjualanStok). */
    sub.get('/:id/kartu-stok', async (req) => getKartuStok(idParams.parse(req.params).id));

    /** Unggah / ganti gambar (FR-PRT-02). Gambar lama dihapus setelah gambar baru tersimpan. */
    sub.post('/:id/gambar', async (req) => {
      const { id } = idParams.parse(req.params);
      const part = await partsMaster.get(id);
      const file = await req.file();
      if (!file) throw new AppError(422, 'Pilih file gambar', { gambar: ['Pilih file gambar'] });
      const buf = await file.toBuffer().catch((err: { code?: string }) => {
        if (err.code === 'FST_REQ_FILE_TOO_LARGE') {
          throw new AppError(422, 'Ukuran gambar maksimal 2 MB', { gambar: ['Ukuran gambar maksimal 2 MB'] });
        }
        throw err;
      });
      const name = await savePartImage(buf, file.filename);
      await db
        .update(tbMsParts)
        .set({ gambar: name, userUp: currentUser(req).id, updatedAt: nowWita() })
        .where(eq(tbMsParts.id, id));
      await deletePartImage(part.gambar);
      return partsMaster.get(id);
    });

    sub.delete('/:id/gambar', async (req) => {
      const { id } = idParams.parse(req.params);
      const part = await partsMaster.get(id);
      await db
        .update(tbMsParts)
        .set({ gambar: null, userUp: currentUser(req).id, updatedAt: nowWita() })
        .where(eq(tbMsParts.id, id));
      await deletePartImage(part.gambar);
      return partsMaster.get(id);
    });
  });
};
