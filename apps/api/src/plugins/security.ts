import fp from 'fastify-plugin';
import helmet from '@fastify/helmet';
import cookie from '@fastify/cookie';
import secureSession from '@fastify/secure-session';
import csrf from '@fastify/csrf-protection';
import rateLimit from '@fastify/rate-limit';
import { env } from '../env';

export const SESSION_COOKIE = 'reparasi_session';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

declare module '@fastify/secure-session' {
  interface SessionData {
    uid: number;
  }
}

/**
 * Header keamanan, session cookie terenkripsi, CSRF, dan rate limit (TECH-STACK §3, NFR-03).
 * Session hanya berisi `uid`; masa berlaku SESSION_TTL_HOURS, diperpanjang setiap request terautentikasi.
 */
export const securityPlugin = fp(async (app) => {
  await app.register(helmet, {
    // CSP aktif di produksi (SPA dilayani dari origin yang sama). Di dev, Vite butuh inline script.
    contentSecurityPolicy: env.NODE_ENV === 'production' ? undefined : false,
  });

  await app.register(cookie);
  await app.register(secureSession, {
    cookieName: SESSION_COOKIE,
    secret: env.SESSION_SECRET,
    salt: 'reparasi-session', // 16 byte, tetap; kunci sebenarnya diturunkan dari SESSION_SECRET
    expiry: Math.round(env.SESSION_TTL_HOURS * 3600),
    cookie: {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: env.COOKIE_SECURE,
    },
  });

  await app.register(csrf, { sessionPlugin: '@fastify/secure-session' });

  // Semua mutasi di /api wajib membawa header x-csrf-token (didapat dari GET /api/auth/csrf).
  app.addHook('onRequest', (req, reply, done) => {
    if (SAFE_METHODS.has(req.method) || !req.url.startsWith('/api/')) return done();
    app.csrfProtection(req, reply, done);
  });

  // Rate limit hanya untuk route yang memintanya (mis. login).
  await app.register(rateLimit, { global: false });
});
