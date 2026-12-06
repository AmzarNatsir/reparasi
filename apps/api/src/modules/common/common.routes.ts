import type { FastifyPluginAsync } from 'fastify';
import {
  brandInputSchema,
  ccUnitInputSchema,
  colorInputSchema,
  jenisInputSchema,
  modelInputSchema,
  rakInputSchema,
  satuanInputSchema,
  typeInputSchema,
} from '@reparasi/shared';
import { masterRoutes } from '../../lib/masterRoutes';
import {
  brandMaster,
  ccUnitMaster,
  colorMaster,
  jenisMaster,
  modelMaster,
  rakMaster,
  satuanMaster,
  typeMaster,
} from './masters';

/** /api/common/* — data master umum (FR-COM-*). */
export const commonRoutes: FastifyPluginAsync = async (app) => {
  await app.register(masterRoutes(brandMaster, brandInputSchema), { prefix: '/brand' });
  await app.register(masterRoutes(modelMaster, modelInputSchema), { prefix: '/model' });
  await app.register(masterRoutes(typeMaster, typeInputSchema), { prefix: '/type' });
  await app.register(masterRoutes(ccUnitMaster, ccUnitInputSchema), { prefix: '/ccunit' });
  await app.register(masterRoutes(colorMaster, colorInputSchema), { prefix: '/color' });
  await app.register(masterRoutes(jenisMaster, jenisInputSchema), { prefix: '/jenis' });
  await app.register(masterRoutes(satuanMaster, satuanInputSchema), { prefix: '/satuan' });
  await app.register(masterRoutes(rakMaster, rakInputSchema), { prefix: '/rak' });
};
