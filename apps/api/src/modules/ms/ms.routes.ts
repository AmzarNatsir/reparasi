import type { FastifyPluginAsync } from 'fastify';
import {
  customerInputSchema,
  kategoriPekerjaanInputSchema,
  pekerjaanInputSchema,
  supplierInputSchema,
  vehicleInputSchema,
} from '@reparasi/shared';
import { masterRoutes } from '../../lib/masterRoutes';
import { kategoriPekerjaanMaster, pekerjaanMaster } from '../pekerjaan/pekerjaan.masters';
import { customerMaster, supplierMaster, vehicleMaster } from './ms.masters';

/** /api/customer, /api/supplier, /api/vehicle, /api/manajemen-pekerjaan/{kategori,pekerjaan}. */
export const msRoutes: FastifyPluginAsync = async (app) => {
  await app.register(masterRoutes(customerMaster, customerInputSchema), { prefix: '/customer' });
  await app.register(masterRoutes(supplierMaster, supplierInputSchema), { prefix: '/supplier' });
  await app.register(masterRoutes(vehicleMaster, vehicleInputSchema), { prefix: '/vehicle' });
  await app.register(masterRoutes(kategoriPekerjaanMaster, kategoriPekerjaanInputSchema), {
    prefix: '/manajemen-pekerjaan/kategori',
  });
  await app.register(masterRoutes(pekerjaanMaster, pekerjaanInputSchema), {
    prefix: '/manajemen-pekerjaan/pekerjaan',
  });
};
