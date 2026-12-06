import type { FastifyError, FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import type { ApiErrorBody } from '@reparasi/shared';
import { AppError } from '../lib/errors';

/** Ubah ZodError menjadi { field: [pesan] }. */
export function zodFieldErrors(err: ZodError): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const issue of err.issues) {
    const key = issue.path.join('.') || '_';
    (out[key] ??= []).push(issue.message);
  }
  return out;
}

const CLIENT_MESSAGES: Record<string, string> = {
  FST_CSRF_MISSING_SECRET: 'Sesi tidak valid. Muat ulang halaman lalu coba lagi.',
  FST_CSRF_INVALID_TOKEN: 'Sesi tidak valid. Muat ulang halaman lalu coba lagi.',
  FST_ERR_CTP_EMPTY_JSON_BODY: 'Body JSON kosong.',
  FST_ERR_CTP_INVALID_MEDIA_TYPE: 'Content-Type tidak didukung.',
};

/**
 * Format error API seragam (TECH-STACK §7): { message, errors? }.
 * Error tak terduga dicatat lengkap di log, tetapi ke klien hanya "Terjadi kesalahan pada server" (B10, NFR-03).
 */
export function registerErrorHandler(app: FastifyInstance) {
  app.setErrorHandler((err: FastifyError | Error, req, reply) => {
    let status = 500;
    let body: ApiErrorBody = { message: 'Terjadi kesalahan pada server' };

    if (err instanceof AppError) {
      status = err.statusCode;
      body = { message: err.message, ...(err.errors ? { errors: err.errors } : {}) };
    } else if (err instanceof ZodError) {
      status = 422;
      body = { message: 'Data yang dikirim tidak valid', errors: zodFieldErrors(err) };
    } else if ('statusCode' in err && err.statusCode && err.statusCode < 500) {
      status = err.statusCode;
      const code = 'code' in err ? String(err.code) : '';
      body = {
        message:
          CLIENT_MESSAGES[code] ??
          (status === 429 ? 'Terlalu banyak percobaan. Coba lagi sebentar lagi.' : err.message),
      };
    }

    if (status >= 500) {
      req.log.error(
        { err, userId: req.user?.id, method: req.method, route: req.routeOptions.url },
        'Unhandled error',
      );
    }
    return reply.code(status).send(body);
  });
}
