import type { ListMeta, ListQuery } from '@reparasi/shared';

export function pageOffset(q: ListQuery): number {
  return (q.page - 1) * q.pageSize;
}

export function listMeta(q: ListQuery, total: number, filtered: number): ListMeta {
  return { page: q.page, pageSize: q.pageSize, total, filtered };
}

/** Escape wildcard LIKE supaya input pengguna diperlakukan sebagai teks biasa. */
export function likeContains(term: string): string {
  return `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}
