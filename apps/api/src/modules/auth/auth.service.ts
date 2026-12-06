import { eq } from 'drizzle-orm';
import type { AuthUser } from '@reparasi/shared';
import { db } from '../../db/client';
import { users } from '../../db/schema';
import { burnPasswordCheck, verifyPassword } from '../../lib/password';

const authUserColumns = { id: users.id, name: users.name, email: users.email };

export async function findAuthUserById(id: number): Promise<AuthUser | null> {
  const [row] = await db.select(authUserColumns).from(users).where(eq(users.id, id)).limit(1);
  return row ?? null;
}

/** Cocokkan email + password terhadap tabel `users` Laravel (hash $2y$). */
export async function attemptLogin(email: string, password: string): Promise<AuthUser | null> {
  const [row] = await db
    .select({ ...authUserColumns, password: users.password })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (!row) return burnPasswordCheck(password).then(() => null);
  if (!(await verifyPassword(password, row.password))) return null;
  return { id: row.id, name: row.name, email: row.email };
}
