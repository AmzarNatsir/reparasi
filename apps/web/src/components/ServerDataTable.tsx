import { useEffect, useState, type ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { flexRender, getCoreRowModel, useReactTable, type ColumnDef } from '@tanstack/react-table';
import type { ListResponse } from '@reparasi/shared';
import { api } from '../lib/api';

interface Props<T> {
  /** Kunci cache TanStack Query; juga dipakai untuk invalidasi setelah mutasi. */
  queryKey: readonly unknown[];
  endpoint: string;
  columns: ColumnDef<T, unknown>[];
  searchPlaceholder?: string;
  pageSize?: number;
  /** Filter tambahan yang ikut dikirim ke endpoint (mis. status, tanggal). Halaman kembali ke 1 saat berubah. */
  params?: Record<string, string | number | undefined>;
  /** Kontrol filter tambahan, tampil di baris atas tabel. */
  toolbar?: ReactNode;
}

const PAGE_SIZES = [10, 25, 50, 100];

/** Tabel dengan pagination & pencarian di server (FR-COM-01, pengganti DataTables). */
export function ServerDataTable<T>({
  queryKey,
  endpoint,
  columns,
  searchPlaceholder = 'Cari…',
  pageSize: initialPageSize = 25,
  params,
  toolbar,
}: Props<T>) {
  // Halaman disimpan bersama "tanda" filter; filter berubah -> halaman otomatis 1 (tanpa setState di effect).
  const paramsSig = JSON.stringify(params ?? {});
  const [pageState, setPageState] = useState({ sig: paramsSig, page: 1 });
  const page = pageState.sig === paramsSig ? pageState.page : 1;
  const setPage = (p: number) => setPageState({ sig: paramsSig, page: p });
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');

  // Debounce pencarian 300 ms.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPageState((s) => ({ ...s, page: 1 }));
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const query = useQuery({
    queryKey: [...queryKey, { page, pageSize, search, ...params }],
    queryFn: () => api.get<ListResponse<T>>(endpoint, { ...params, page, pageSize, search }),
    placeholderData: keepPreviousData,
  });

  const rows = query.data?.data ?? [];
  const meta = query.data?.meta;
  const totalPages = meta ? Math.max(1, Math.ceil(meta.filtered / meta.pageSize)) : 1;

  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Table belum kompatibel React Compiler
  const table = useReactTable({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    pageCount: totalPages,
  });

  const firstNo = (page - 1) * pageSize + 1;

  return (
    <div className="card">
      <div className="card-body">
        <div className="d-flex flex-wrap gap-2 align-items-center mb-3">
          <label className="d-flex align-items-center gap-2 small mb-0">
            Tampilkan
            <select
              className="form-select form-select-sm w-auto"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
            >
              {PAGE_SIZES.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          {toolbar}
          <input
            type="search"
            className="form-control form-control-sm ms-auto"
            style={{ maxWidth: 260 }}
            placeholder={searchPlaceholder}
            aria-label="Cari"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>

        <div className="table-responsive">
          <table className="table table-sm table-hover align-middle mb-2">
            <thead>
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  <th style={{ width: 56 }}>No</th>
                  {hg.headers.map((h) => (
                    <th key={h.id}>
                      {h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {query.isPending ? (
                <tr>
                  <td colSpan={columns.length + 1} className="text-center text-body-secondary py-4">
                    Memuat data…
                  </td>
                </tr>
              ) : query.isError ? (
                <tr>
                  <td colSpan={columns.length + 1} className="text-center text-danger py-4">
                    {query.error.message}
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length + 1} className="text-center text-body-secondary py-4">
                    Tidak ada data
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row, i) => (
                  <tr key={row.id} style={{ opacity: query.isPlaceholderData ? 0.6 : 1 }}>
                    <td>{firstNo + i}</td>
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="d-flex flex-wrap align-items-center gap-2 small">
          <span className="text-body-secondary me-auto">
            {meta && meta.filtered > 0
              ? `${firstNo}–${Math.min(firstNo + rows.length - 1, meta.filtered)} dari ${meta.filtered} data` +
                (meta.filtered !== meta.total ? ` (difilter dari ${meta.total})` : '')
              : '0 data'}
          </span>
          <div className="btn-group btn-group-sm">
            <button
              type="button"
              className="btn btn-outline-secondary"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              ‹ Sebelumnya
            </button>
            <span className="btn btn-outline-secondary disabled">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              className="btn btn-outline-secondary"
              disabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
            >
              Berikutnya ›
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
