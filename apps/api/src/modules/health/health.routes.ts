import type { FastifyPluginAsync } from 'fastify';
import type { RowDataPacket } from 'mysql2';
import { formatRupiah } from '@reparasi/shared';
import { pool } from '../../db/client';

interface HealthRow extends RowDataPacket {
  db: string;
  version: string;
  now: string;
  users: number;
  parts: number;
}

export const healthRoutes: FastifyPluginAsync = async (app) => {
  app.get('/health', async () => {
    const [rows] = await pool.query<HealthRow[]>(
      `SELECT DATABASE() AS db,
              VERSION() AS version,
              NOW() AS now,
              (SELECT COUNT(*) FROM users) AS users,
              (SELECT COUNT(*) FROM tb_ms_parts WHERE deleted_at IS NULL) AS parts`,
    );
    const row = rows[0];
    return {
      status: 'ok',
      db: row?.db,
      mysql: row?.version,
      dbTime: row?.now,
      users: row?.users,
      parts: row?.parts,
      sharedCheck: formatRupiah(1500000),
    };
  });
};
