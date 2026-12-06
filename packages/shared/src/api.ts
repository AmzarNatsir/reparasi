import { z } from 'zod';

/** Query daftar standar (TECH-STACK §7). */
export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().max(100).optional().default(''),
});
export type ListQuery = z.infer<typeof listQuerySchema>;

export interface ListMeta {
  page: number;
  pageSize: number;
  total: number;
  filtered: number;
}

export interface ListResponse<T> {
  data: T[];
  meta: ListMeta;
}

/** Bentuk error dari API (422, 401, 403, 404, 409, 500). */
export interface ApiErrorBody {
  message: string;
  errors?: Record<string, string[]>;
}

export interface MessageResponse {
  message: string;
}
