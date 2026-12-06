import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { PO_STATUS, formatDateId, formatRupiah, type PoListItem } from '@reparasi/shared';
import { api } from '../../lib/api';
import { confirmDelete, notify } from '../../lib/notify';
import { ServerDataTable } from '../../components/ServerDataTable';
import { PoHeader, PoStatusBadge, useApplyPo, poKeys } from './PoParts';
import { PO_PATHS, poDetailPath, poItemsPath, poPrintUrl } from './poPaths';

/** /pemesanan/daftar — daftar PO (FR-PO-05). */
export function PoListPage() {
  const [status, setStatus] = useState('');
  const [tglAwal, setTglAwal] = useState('');
  const [tglAkhir, setTglAkhir] = useState('');
  const applyPo = useApplyPo();

  const remove = useMutation({
    mutationFn: (id: number) => api.delete<{ message: string }>(`/api/po/${id}`),
    onSuccess: async (res) => {
      notify.success(res.message);
      await applyPo(null);
    },
    onError: notify.error,
  });

  const columns = useMemo<ColumnDef<PoListItem, unknown>[]>(
    () => [
      {
        id: 'nomor',
        header: 'No. PO',
        cell: ({ row }) => <span className="code-pill">{row.original.poNumber}</span>,
      },
      {
        id: 'tanggal',
        header: 'Tanggal',
        cell: ({ row }) => <span className="text-nowrap">{formatDateId(row.original.poDate)}</span>,
      },
      {
        id: 'kirim',
        header: 'Tgl. kirim',
        cell: ({ row }) => (
          <span className="text-nowrap">
            {row.original.poDeliveryDate ? formatDateId(row.original.poDeliveryDate) : '-'}
          </span>
        ),
      },
      { id: 'supplier', header: 'Supplier', cell: ({ row }) => row.original.supplierName ?? '-' },
      {
        id: 'ket',
        header: 'Keterangan',
        cell: ({ row }) => (
          <span className="text-truncate d-inline-block po-remark">{row.original.poRemark}</span>
        ),
      },
      {
        id: 'total',
        header: () => <span className="d-block text-end">Total</span>,
        cell: ({ row }) => (
          <div className="text-end text-nowrap">
            {formatRupiah(row.original.poTotal)}
            <div className="small text-body-secondary">{row.original.itemCount} item</div>
          </div>
        ),
      },
      { id: 'status', header: 'Status', cell: ({ row }) => <PoStatusBadge status={row.original.status} /> },
      {
        id: 'aksi',
        header: () => <span className="visually-hidden">Aksi</span>,
        cell: ({ row }) => {
          const r = row.original;
          const open = r.status === PO_STATUS.open;
          return (
            <div className="d-flex gap-1 justify-content-end">
              {open ? (
                <>
                  <Link className="btn btn-primary btn-sm" to={poItemsPath(r.ref)} title="Ubah / tambah item">
                    <i className="fa fa-edit" aria-hidden />
                    <span className="visually-hidden">Ubah {r.poNumber}</span>
                  </Link>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    title="Hapus"
                    disabled={remove.isPending}
                    onClick={async () => {
                      if (await confirmDelete(`Purchase order ${r.poNumber}`)) remove.mutate(r.id);
                    }}
                  >
                    <i className="fa fa-times" aria-hidden />
                    <span className="visually-hidden">Hapus {r.poNumber}</span>
                  </button>
                </>
              ) : (
                <Link className="btn btn-success btn-sm" to={poDetailPath(r.id)} title="Detail">
                  <i className="fa fa-eye" aria-hidden />
                  <span className="visually-hidden">Detail {r.poNumber}</span>
                </Link>
              )}
              <a
                className="btn btn-outline-secondary btn-sm"
                href={poPrintUrl(r.id)}
                target="_blank"
                rel="noopener"
                title="Cetak PDF"
              >
                <i className="fa-solid fa-print" aria-hidden />
                <span className="visually-hidden">Cetak {r.poNumber}</span>
              </a>
            </div>
          );
        },
      },
    ],
    [remove],
  );

  const filtered = status !== '' || tglAwal !== '' || tglAkhir !== '';

  return (
    <>
      <PoHeader
        title="Purchase Order"
        meta="Pemesanan barang ke supplier. PO yang sudah diterima tidak bisa diubah."
        actions={
          <Link to={PO_PATHS.create} className="btn btn-primary btn-sm">
            <i className="fa fa-plus me-1" aria-hidden /> Buat PO
          </Link>
        }
      />
      <ServerDataTable
        queryKey={poKeys.list}
        endpoint="/api/po"
        columns={columns}
        searchPlaceholder="Cari nomor PO, supplier, keterangan…"
        params={{
          status: status || undefined,
          tglAwal: tglAwal || undefined,
          tglAkhir: tglAkhir || undefined,
        }}
        toolbar={
          <div className="d-flex flex-wrap align-items-center gap-2 small">
            <select
              className="form-select form-select-sm w-auto"
              aria-label="Filter status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">Semua status</option>
              <option value={PO_STATUS.open}>{PO_STATUS.open}</option>
              <option value={PO_STATUS.received}>{PO_STATUS.received}</option>
            </select>
            <input
              type="date"
              className="form-control form-control-sm w-auto"
              aria-label="Tanggal PO dari"
              value={tglAwal}
              max={tglAkhir || undefined}
              onChange={(e) => setTglAwal(e.target.value)}
            />
            <span className="text-body-secondary">s/d</span>
            <input
              type="date"
              className="form-control form-control-sm w-auto"
              aria-label="Tanggal PO sampai"
              value={tglAkhir}
              min={tglAwal || undefined}
              onChange={(e) => setTglAkhir(e.target.value)}
            />
            {filtered && (
              <button
                type="button"
                className="btn btn-link btn-sm px-1"
                onClick={() => {
                  setStatus('');
                  setTglAwal('');
                  setTglAkhir('');
                }}
              >
                Reset
              </button>
            )}
          </div>
        }
      />
    </>
  );
}
