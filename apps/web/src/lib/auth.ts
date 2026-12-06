import { queryOptions, useQuery } from '@tanstack/react-query';
import { redirect } from 'react-router';
import type { AuthUser } from '@reparasi/shared';
import { api, ApiError } from './api';
import { queryClient } from './queryClient';

export const meQuery = queryOptions({
  queryKey: ['auth', 'me'],
  queryFn: async (): Promise<AuthUser | null> => {
    try {
      return (await api.get<{ user: AuthUser }>('/api/auth/me')).user;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return null;
      throw err;
    }
  },
  staleTime: 5 * 60_000,
});

export function useMe() {
  return useQuery(meQuery);
}

/** Loader route terproteksi (FR-AUTH-04): belum login -> halaman login. */
export async function requireAuthLoader() {
  const user = await queryClient.ensureQueryData(meQuery);
  if (!user) throw redirect('/');
  return null;
}

/** Loader halaman login (FR-AUTH-02): sudah login -> /home. */
export async function guestOnlyLoader() {
  const user = await queryClient.ensureQueryData(meQuery);
  if (user) throw redirect('/home');
  return null;
}
