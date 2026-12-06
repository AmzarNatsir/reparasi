import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError } from './api';

/** Session habis di tengah pemakaian (FR-AUTH-04): kembali ke halaman login. */
function handleUnauthorized(err: unknown) {
  if (err instanceof ApiError && err.status === 401 && window.location.pathname !== '/') {
    queryClient.clear();
    window.location.assign('/');
  }
}

export const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: handleUnauthorized }),
  mutationCache: new MutationCache({ onError: handleUnauthorized }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Jangan ulangi error 4xx (mis. 401/404); ulangi sekali untuk error jaringan/5xx.
      retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 1,
    },
  },
});
