import type { FastifyPluginAsync } from 'fastify';
import { LOGIN_FAILED_MESSAGE, loginSchema } from '@reparasi/shared';
import { env } from '../../env';
import { AppError } from '../../lib/errors';
import { attemptLogin } from './auth.service';

export const authRoutes: FastifyPluginAsync = async (app) => {
  /** Token CSRF untuk header x-csrf-token. Juga membuat session (cookie) bila belum ada. */
  app.get('/auth/csrf', async (_req, reply) => {
    return { token: reply.generateCsrf() };
  });

  app.post(
    '/auth/login',
    { config: { rateLimit: { max: env.LOGIN_RATE_LIMIT_MAX, timeWindow: '1 minute' } } },
    async (req) => {
      const { email, password } = loginSchema.parse(req.body);
      const user = await attemptLogin(email, password);
      if (!user) throw new AppError(401, LOGIN_FAILED_MESSAGE);

      req.session.set('uid', user.id);
      req.log.info({ userId: user.id }, 'login');
      return { user };
    },
  );

  app.post('/auth/logout', async (req) => {
    req.session.delete();
    return { message: 'Berhasil logout' };
  });

  app.get('/auth/me', { preHandler: app.requireAuth }, async (req) => {
    return { user: req.user };
  });
};
