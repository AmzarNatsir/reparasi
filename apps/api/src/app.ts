import fs from 'node:fs';
import path from 'node:path';
import Fastify, { type FastifyServerOptions } from 'fastify';
import fastifyStatic from '@fastify/static';
import { env } from './env';
import { registerErrorHandler } from './plugins/errors';
import { securityPlugin } from './plugins/security';
import { authPlugin } from './plugins/auth';
import { healthRoutes } from './modules/health/health.routes';
import { authRoutes } from './modules/auth/auth.routes';
import { commonRoutes } from './modules/common/common.routes';
import { homeRoutes } from './modules/home/home.routes';
import { pengaturanRoutes } from './modules/pengaturan/pengaturan.routes';
import { msRoutes } from './modules/ms/ms.routes';
import { partsRoutes } from './modules/parts/parts.routes';
import { poLegacyRoutes, poRoutes } from './modules/po/po.routes';
import { receiveRoutes } from './modules/receive/receive.routes';
import { serviceLegacyRoutes, serviceRoutes } from './modules/service/service.routes';
import { PART_IMAGE_DIR } from './lib/upload';

function loggerOptions(): FastifyServerOptions['logger'] {
  if (env.NODE_ENV === 'test') return false;
  if (env.NODE_ENV === 'development') {
    return { level: env.LOG_LEVEL, transport: { target: 'pino-pretty' } };
  }
  return {
    level: env.LOG_LEVEL,
    redact: ['req.headers.cookie', 'req.headers["x-csrf-token"]'],
  };
}

/** Membangun instance Fastify tanpa listen (dipakai server.ts dan test). */
export async function buildApp() {
  const app = Fastify({ logger: loggerOptions(), trustProxy: true });

  registerErrorHandler(app);
  await app.register(securityPlugin);
  await app.register(authPlugin);

  await app.register(
    async (api) => {
      await api.register(healthRoutes);
      await api.register(authRoutes);
      await api.register(homeRoutes, { prefix: '/home' });
      await api.register(commonRoutes, { prefix: '/common' });
      await api.register(pengaturanRoutes, { prefix: '/pengaturan' });
      await api.register(msRoutes);
      await api.register(partsRoutes, { prefix: '/parts' });
      await api.register(poRoutes, { prefix: '/po' });
      await api.register(receiveRoutes, { prefix: '/penerimaan' });
      await api.register(serviceRoutes, { prefix: '/service' });
    },
    { prefix: '/api' },
  );

  // URL file lama (print) -> endpoint /api baru.
  await app.register(poLegacyRoutes);
  await app.register(serviceLegacyRoutes);

  // Gambar part di URL yang sama dengan aplikasi lama: /storage/parts/<file> (publik, tanpa daftar isi folder).
  fs.mkdirSync(PART_IMAGE_DIR, { recursive: true });
  await app.register(fastifyStatic, {
    root: PART_IMAGE_DIR,
    prefix: '/storage/parts/',
    decorateReply: false,
    index: false,
    list: false,
    maxAge: '7d',
  });

  // Produksi: satu origin. Fastify juga melayani hasil build SPA (TECH-STACK §1).
  const webDist = env.WEB_DIST ?? path.resolve(process.cwd(), 'apps/web/dist');
  const serveSpa = env.NODE_ENV === 'production' && fs.existsSync(webDist);
  if (serveSpa) await app.register(fastifyStatic, { root: webDist });

  app.setNotFoundHandler((req, reply) => {
    if (serveSpa && req.method === 'GET' && !req.url.startsWith('/api/')) {
      return reply.sendFile('index.html');
    }
    return reply.code(404).send({ message: 'Endpoint tidak ditemukan' });
  });

  return app;
}
