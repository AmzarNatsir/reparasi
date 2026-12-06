import { useMemo, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import {
  CARA_BAYAR,
  formatDateId,
  formatDateTimeId,
  formatRupiah,
  type ReceiveDetail,
  type ReceiveListItem,
} from '@reparasi/shared';
import { api } from '../../lib/api';
import { ServerDataTable } from '../../components/ServerDataTable';
import { TxHeader } from '../../components/TxHeader';
import { CaraBayarBadge } from '../../components/CaraBayarBadge';
import { poDetailPath } from '../po/poPaths';
import { RECEIVE_PATHS, receiveDetailPath } from './receivePaths';

const idNumber = new Intl.NumberFormat('id-ID');
const ICON = 'fa-solid fa-dolly';

/** /penerimaan/daftar (FR-RCV-07). */
export function ReceiveListPage() {
  const [caraBayar, setCaraBayar] = useState('');
  const [tglAwal, setTglAwal] = useState('');
  const [tglAkhir, setTglAkhir] = useState('');

  const columns = useMemo<ColumnDef<ReceiveListItem, unknown>[]>(
    () => [
      {
        id: 'nomor',
        header: 'No. Terima',
        cell: ({ row }) => <span className="code-pill">{row.original.nomorReceive}</span>,
      },
      {
        id: 'tanggal',
        header: 'Tanggal',
        cell: ({ row }) => <span className="text-nowrap">{formatDateId(row.original.tanggalReceive)}</span>,
      },
      {
        id: 'po',
        header: 'PO',
        cell: ({ row }) =>
          row.original.poNumber ? (
            <Link
              to={poDetailPath(row.original.poId)}
              className="code-pill code-pill-muted text-decoration-none"
            >
              {row.original.poNumber}
            </Link>
          ) : (
            '-'
          ),
      },
      { id: 'supplier', header: 'Supplier', cell: ({ row }) => row.original.supplierName ?? '-' },
      {
        id: 'ket',
        header: 'Keterangan',
        cell: ({ row }) => (
          <span className="text-truncate d-inline-block po-remark">{row.original.ketReceive}</span>
        ),
      },
      { id: 'bayar', header: 'Bayar', cell: ({ row }) => <CaraBayarBadge value={row.original.caraBayar} /> },
      {
        id: 'net',
        header: () => <span className="d-block text-end">Total net</span>,
        cell: ({ row }) => (
          <div className="text-end text-nowrap">
            {formatRupiah(row.original.totalNet)}
            <div className="small text-body-secondary">{row.original.itemCount} item</div>
          </div>
        ),
      },
      {
        id: 'aksi',
        header: () => <span className="visually-hidden">Aksi</span>,
        cell: ({ row }) => (
          <div className="text-end">
            <Link className="btn btn-success btn-sm" to={receiveDetailPath(row.original.id)} title="Detail">
              <i className="fa fa-eye" aria-hidden />
              <span className="visually-hidden">Detail {row.original.nomorReceive}</span>
            </Link>
          </div>
        ),
      },
    ],
    [],
  );

  const filtered = caraBayar !== '' || tglAwal !== '' || tglAkhir !== '';

  return (
    <>
      <TxHeader
        section="Penerimaan"
        page="Penerimaan Barang"
        pageTo={RECEIVE_PATHS.list}
        icon={ICON}
        title="Penerimaan Barang"
        meta="Barang masuk dari supplier berdasarkan purchase order."
        actions={
          <Link to={RECEIVE_PATHS.create} className="btn btn-primary btn-sm">
            <i className="fa fa-plus me-1" aria-hidden /> Terima Barang
          </Link>
        }
      />
      <ServerDataTable
        queryKey={['receive', 'list']}
        endpoint="/api/penerimaan"
        columns={columns}
        searchPlaceholder="Cari nomor, PO, supplier, keterangan…"
        params={{
          caraBayar: caraBayar || undefined,
          tglAwal: tglAwal || undefined,
          tglAkhir: tglAkhir || undefined,
        }}
        toolbar={
          <div className="d-flex flex-wrap align-items-center gap-2 small">
            <select
              className="form-select form-select-sm w-auto"
              aria-label="Filter cara bayar"
              value={caraBayar}
              onChange={(e) => setCaraBayar(e.target.value)}
            >
              <option value="">Semua cara bayar</option>
              {CARA_BAYAR.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="date"
              className="form-control form-control-sm w-auto"
              aria-label="Tanggal dari"
              value={tglAwal}
              max={tglAkhir || undefined}
              onChange={(e) => setTglAwal(e.target.value)}
            />
            <span className="text-body-secondary">s/d</span>
            <input
              type="date"
              className="form-control form-control-sm w-auto"
              aria-label="Tanggal sampai"
              value={tglAkhir}
              min={tglAwal || undefined}
              onChange={(e) => setTglAkhir(e.target.value)}
            />
            {filtered && (
              <button
                type="button"
                className="btn btn-link btn-sm px-1"
                onClick={() => {
                  setCaraBayar('');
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

/** /penerimaan/detail/:id — pengganti modal detail lama. */
export function ReceiveDetailPage() {
  const { id } = useParams();
  const valid = !!id && /^\d+$/.test(id);
  const q = useQuery({
    queryKey: ['receive', 'detail', id],
    queryFn: () => api.get<ReceiveDetail>(`/api/penerimaan/${id}`),
    enabled: valid,
  });
  const d = q.data;

  const header = (
    <TxHeader
      section="Penerimaan"
      page="Penerimaan Barang"
      pageTo={RECEIVE_PATHS.list}
      crumb="Detail"
      icon={ICON}
      title={
        d ? (
          <>
            {d.nomorReceive} <CaraBayarBadge value={d.caraBayar} />
          </>
        ) : (
          'Penerimaan Barang'
        )
      }
      meta={
        d &&
        [d.createdBy && `Dicatat oleh ${d.createdBy}`, d.createdAt && formatDateTimeId(d.createdAt)]
          .filter(Boolean)
          .join(' · ')
      }
      actions={
        <Link to={RECEIVE_PATHS.list} className="btn btn-outline-secondary btn-sm">
          <i className="fa-solid fa-arrow-left me-1" aria-hidden /> Daftar
        </Link>
      }
    />
  );

  if (!valid || q.isError) {
    return (
      <div className="settings-page">
        {header}
        <div className="card master-card">
          <div className="card-body text-center py-5">
            <i className="fa-regular fa-folder-open fa-2x text-body-tertiary mb-3" aria-hidden />
            <p className="mb-0">{q.error?.message ?? 'Penerimaan tidak ditemukan.'}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="settings-page">
      {header}
      {!d ? (
        <div className="placeholder-glow" aria-busy="true">
          <span className="placeholder col-12 rounded mb-3" style={{ height: '7rem', display: 'block' }} />
          <span className="placeholder col-12 rounded" style={{ height: '14rem', display: 'block' }} />
        </div>
      ) : (
        <>
          <div className="card master-card mb-3">
            <div className="card-header master-card-header">
              <span className="fw-semibold">Informasi penerimaan</span>
            </div>
            <div className="card-body">
              <dl className="row g-3 mb-0 po-summary">
                <div className="col-6 col-md-3">
                  <dt>Tanggal terima</dt>
                  <dd>{formatDateId(d.tanggalReceive)}</dd>
                </div>
                <div className="col-6 col-md-3">
                  <dt>Purchase order</dt>
                  <dd>
                    {d.poNumber ? (
                      <Link to={poDetailPath(d.poId)} className="code-pill text-decoration-none">
                        {d.poNumber}
                      </Link>
                    ) : (
                      '-'
                    )}
                    {d.poDate && <div className="small text-body-secondary">{formatDateId(d.poDate)}</div>}
                  </dd>
                </div>
                <div className="col-12 col-md-3">
                  <dt>Supplier</dt>
                  <dd>{d.supplierName ?? '-'}</dd>
                </div>
                <div className="col-12 col-md-3">
                  <dt>Keterangan</dt>
                  <dd className="text-break">{d.ketReceive || '-'}</dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="card master-card">
            <div className="card-header master-card-header">
              <span className="fw-semibold">Barang diterima</span>
              <span className="small text-body-secondary">{d.items.length} item</span>
            </div>
            <div className="table-responsive">
              <table className="table table-sm table-hover align-middle mb-0 po-items-table">
                <thead>
                  <tr>
                    <th>Part</th>
                    <th className="text-end">Dipesan</th>
                    <th className="text-end">Diterima</th>
                    <th className="text-end">Harga beli</th>
                    <th className="text-end">Diskon</th>
                    <th className="text-end">Sub total</th>
                  </tr>
                </thead>
                <tbody>
                  {d.items.map((it) => (
                    <tr key={it.id}>
                      <td>
                        {it.oidPart && <span className="code-pill me-2">{it.oidPart}</span>}
                        {it.partName ?? '-'}
                        {it.satuan && <span className="small text-body-secondary ms-1">({it.satuan})</span>}
                      </td>
                      <td className="text-end">{idNumber.format(it.order)}</td>
                      <td className="text-end fw-medium">
                        {idNumber.format(it.terima)}
                        {it.terima < it.order && (
                          <div className="small text-warning-emphasis">
                            kurang {idNumber.format(it.order - it.terima)}
                          </div>
                        )}
                      </td>
                      <td className="text-end text-nowrap">{formatRupiah(it.hargaSatuan)}</td>
                      <td className="text-end text-nowrap">{it.diskon ? formatRupiah(it.diskon) : '-'}</td>
                      <td className="text-end text-nowrap">{formatRupiah(it.subTotal)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="receive-detail-foot">
                  <SummaryRow label="Total barang" value={d.total} />
                  <SummaryRow label="Biaya lain-lain" value={d.biayaLain} />
                  <SummaryRow label="PPN" value={d.ppn} />
                  <SummaryRow label="Total net" value={d.totalNet} strong />
                  {d.caraBayar === 'Credit' && (
                    <>
                      <SummaryRow label="Uang muka" value={d.uangMuka} />
                      <SummaryRow label="Sisa hutang" value={Math.max(0, d.totalNet - d.uangMuka)} />
                    </>
                  )}
                </tfoot>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function SummaryRow({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <tr className={strong ? 'receive-summary-total' : undefined}>
      <th colSpan={5} className="text-end fw-medium">
        {label}
      </th>
      <td className="text-end text-nowrap">{formatRupiah(value)}</td>
    </tr>
  );
}

export function ReceiveIndexRedirect() {
  return <Navigate to={RECEIVE_PATHS.list} replace />;
}
