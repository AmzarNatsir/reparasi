import fp from 'fastify-plugin';
import type { FastifyRequest } from 'fastify';
import type { AuthUser } from '@reparasi/shared';
import { unauthorized } from '../lib/errors';
import { findAuthUserById } from '../modules/auth/auth.service';

declare module 'fastify' {
  interface FastifyRequest {
    user: AuthUser | null;
  }
  interface FastifyInstance {
    requireAuth: (req: FastifyRequest) => Promise<void>;
  }
}

/** Guard login (FR-AUTH-04). Pakai sebagai `preHandler: app.requireAuth` atau hook di plugin modul. */
export const authPlugin = fp(async (app) => {
  app.decorateRequest('user', null);

  app.decorate('requireAuth', async (req: FastifyRequest) => {
    const uid = req.session.get('uid');
    if (!uid) throw unauthorized();

    const user = await findAuthUserById(uid);
    if (!user) {
      req.session.delete();
      throw unauthorized();
    }
    req.user = user;
    req.session.touch(); // perpanjang masa berlaku session (sliding)
  });
});

/** User yang sudah dipastikan login (dipanggil setelah requireAuth). */
export function currentUser(req: FastifyRequest): AuthUser {
  if (!req.user) throw unauthorized();
  return req.user;
}
