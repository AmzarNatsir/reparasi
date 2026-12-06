import { useMemo, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import {
  CARA_BAYAR,
  formatDateId,
  formatDateTimeId,
  formatRupiah,
  type ServiceDetail,
  type ServiceListItem,
  type ServiceSummary,
} from '@reparasi/shared';
import { api } from '../../lib/api';
import { ServerDataTable } from '../../components/ServerDataTable';
import { StatCard } from '../../components/StatCard';
import { TxHeader } from '../../components/TxHeader';
import { CaraBayarBadge } from '../../components/CaraBayarBadge';
import { SERVICE_PATHS, serviceDetailPath, servicePrintUrl } from './servicePaths';

const idNumber = new Intl.NumberFormat('id-ID');
const ICON = 'fa-solid fa-wrench';

const money = (v: number) => <span className="text-nowrap">{formatRupiah(v)}</span>;

/** /service/daftar (FR-SRV-06, FR-SRV-08). */
export function ServiceListPage() {
  const [caraBayar, setCaraBayar] = useState('');
  const [tglAwal, setTglAwal] = useState('');
  const [tglAkhir, setTglAkhir] = useState('');
  const params = {
    caraBayar: caraBayar || undefined,
    tglAwal: tglAwal || undefined,
    tglAkhir: tglAkhir || undefined,
  };

  const summary = useQuery({
    queryKey: ['service', 'ringkasan', params],
    queryFn: () => api.get<ServiceSummary>('/api/service/ringkasan', params),
  });
  const s = summary.data;
  const periode = s
    ? s.tglAwal === '1900-01-01' || s.tglAkhir === '9999-12-31'
      ? 'periode filter'
      : `${formatDateId(s.tglAwal)} – ${formatDateId(s.tglAkhir)}`
    : '';

  const exportUrl = `/api/service/export?${new URLSearchParams(
    Object.entries(params).filter((e): e is [string, string] => !!e[1]),
  ).toString()}`;

  const columns = useMemo<ColumnDef<ServiceListItem, unknown>[]>(
    () => [
      {
        id: 'no',
        header: 'No. Service',
        cell: ({ row }) => <span className="code-pill">{row.original.noService}</span>,
      },
      {
        id: 'tgl',
        header: 'Tanggal',
        cell: ({ row }) => <span className="text-nowrap">{formatDateId(row.original.tglService)}</span>,
      },
      {
        id: 'cust',
        header: 'Customer / unit',
        cell: ({ row }) => (
          <div>
            <div>{row.original.customerName ?? '-'}</div>
            <div className="small text-body-secondary">
              <span className="plat me-1">{row.original.platNumber}</span>
              {row.original.unitName}
            </div>
          </div>
        ),
      },
      {
        id: 'jasa',
        header: () => <span className="d-block text-end">Jasa</span>,
        cell: ({ row }) => <div className="text-end">{money(row.original.totalPekerjaan)}</div>,
      },
      {
        id: 'parts',
        header: () => <span className="d-block text-end">Parts</span>,
        cell: ({ row }) => <div className="text-end">{money(row.original.totalParts)}</div>,
      },
      {
        id: 'diskon',
        header: () => <span className="d-block text-end">Diskon</span>,
        cell: ({ row }) => (
          <div className="text-end">{row.original.diskon ? money(row.original.diskon) : '-'}</div>
        ),
      },
      {
        id: 'ppn',
        header: () => <span className="d-block text-end">PPN</span>,
        cell: ({ row }) => (
          <div className="text-end">{row.original.ppnRupiah ? money(row.original.ppnRupiah) : '-'}</div>
        ),
      },
      {
        id: 'net',
        header: () => <span className="d-block text-end">Total net</span>,
        cell: ({ row }) => (
          <div className="text-end fw-semibold">
            {money(row.original.totalNet)}
            <div>
              <CaraBayarBadge value={row.original.caraBayar} />
            </div>
          </div>
        ),
      },
      {
        id: 'aksi',
        header: () => <span className="visually-hidden">Aksi</span>,
        cell: ({ row }) => (
          <div className="d-flex gap-1 justify-content-end">
            <Link className="btn btn-success btn-sm" to={serviceDetailPath(row.original.id)} title="Detail">
              <i className="fa fa-eye" aria-hidden />
              <span className="visually-hidden">Detail {row.original.noService}</span>
            </Link>
            <a
              className="btn btn-outline-secondary btn-sm"
              href={servicePrintUrl(row.original.id)}
              target="_blank"
              rel="noopener"
              title="Cetak nota"
            >
              <i className="fa-solid fa-print" aria-hidden />
              <span className="visually-hidden">Cetak {row.original.noService}</span>
            </a>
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
        section="Service"
        page="Service"
        pageTo={SERVICE_PATHS.list}
        icon={ICON}
        title="Daftar Service"
        meta={periode ? `Ringkasan periode ${periode}` : 'Transaksi service dan penjualan part.'}
        actions={
          <>
            <a className="btn btn-outline-secondary btn-sm" href={exportUrl}>
              <i className="fa-solid fa-file-excel me-1" aria-hidden /> Export Excel
            </a>
            <Link to={SERVICE_PATHS.create} className="btn btn-primary btn-sm">
              <i className="fa fa-plus me-1" aria-hidden /> Service Baru
            </Link>
          </>
        }
      />

      <div className="row g-3 mb-3">
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            icon="fa-solid fa-receipt"
            tone="primary"
            label="Jumlah service"
            value={idNumber.format(s?.jumlah ?? 0)}
            loading={summary.isPending}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            icon="fa-solid fa-screwdriver-wrench"
            tone="info"
            label="Total jasa"
            value={formatRupiah(s?.totalPekerjaan ?? 0)}
            loading={summary.isPending}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            icon="fa-solid fa-boxes-stacked"
            tone="warning"
            label="Total parts"
            value={formatRupiah(s?.totalParts ?? 0)}
            loading={summary.isPending}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            icon="fa-solid fa-sack-dollar"
            tone="success"
            label="Total net"
            value={formatRupiah(s?.totalNet ?? 0)}
            loading={summary.isPending}
          />
        </div>
      </div>

      <ServerDataTable
        queryKey={['service', 'list']}
        endpoint="/api/service"
        columns={columns}
        searchPlaceholder="Cari nomor, plat, customer…"
        params={params}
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

/** /service/detail/:id — pengganti modal detail lama. */
export function ServiceDetailPage() {
  const { id } = useParams();
  const valid = !!id && /^\d+$/.test(id);
  const q = useQuery({
    queryKey: ['service', 'detail', id],
    queryFn: () => api.get<ServiceDetail>(`/api/service/${id}`),
    enabled: valid,
  });
  const d = q.data;

  const header = (
    <TxHeader
      section="Service"
      page="Service"
      pageTo={SERVICE_PATHS.list}
      crumb="Detail"
      icon={ICON}
      title={
        d ? (
          <>
            {d.noService} <CaraBayarBadge value={d.caraBayar} />
          </>
        ) : (
          'Service'
        )
      }
      meta={
        d &&
        [d.createdBy && `Dicatat oleh ${d.createdBy}`, d.createdAt && formatDateTimeId(d.createdAt)]
          .filter(Boolean)
          .join(' · ')
      }
      actions={
        <>
          <Link to={SERVICE_PATHS.list} className="btn btn-outline-secondary btn-sm">
            <i className="fa-solid fa-arrow-left me-1" aria-hidden /> Daftar
          </Link>
          {d && (
            <a
              className="btn btn-outline-secondary btn-sm"
              href={servicePrintUrl(d.id)}
              target="_blank"
              rel="noopener"
            >
              <i className="fa-solid fa-print me-1" aria-hidden /> Cetak nota
            </a>
          )}
          <Link to={SERVICE_PATHS.create} className="btn btn-primary btn-sm">
            <i className="fa fa-plus me-1" aria-hidden /> Service baru
          </Link>
        </>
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
            <p className="mb-0">{q.error?.message ?? 'Service tidak ditemukan.'}</p>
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
              <span className="fw-semibold">Informasi service</span>
            </div>
            <div className="card-body">
              <dl className="row g-3 mb-0 po-summary">
                <div className="col-6 col-md-2">
                  <dt>Tanggal</dt>
                  <dd>{formatDateId(d.tglService)}</dd>
                </div>
                <div className="col-6 col-md-4">
                  <dt>Unit</dt>
                  <dd>
                    <span className="plat me-2">{d.platNumber}</span>
                    <div className="small text-body-secondary">{d.unitName}</div>
                  </dd>
                </div>
                <div className="col-12 col-md-6">
                  <dt>Pelanggan</dt>
                  <dd>
                    {d.customer.name ?? '-'}
                    <div className="small text-body-secondary">
                      {[d.customer.address, d.customer.phone].filter((v) => v && v !== '-').join(' · ')}
                    </div>
                  </dd>
                </div>
                <div className="col-12">
                  <dt>Deskripsi / keluhan</dt>
                  <dd className="text-break" style={{ whiteSpace: 'pre-line' }}>
                    {d.deskripsi}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="row g-3">
            <div className="col-12 col-xl-7">
              {d.jasa.length > 0 && (
                <div className="card master-card mb-3">
                  <div className="card-header master-card-header">
                    <span className="fw-semibold">Pekerjaan & jasa</span>
                    <span className="small text-body-secondary">{d.jasa.length} jasa</span>
                  </div>
                  <table className="table table-sm align-middle mb-0 po-items-table">
                    <tbody>
                      {d.jasa.map((j) => (
                        <tr key={j.id}>
                          <td>
                            {j.namaPekerjaan ?? '-'}
                            <div className="small text-body-secondary">{j.kategori}</div>
                          </td>
                          <td className="text-end text-nowrap">{formatRupiah(j.biaya)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {d.parts.length > 0 && (
                <div className="card master-card mb-3">
                  <div className="card-header master-card-header">
                    <span className="fw-semibold">Parts</span>
                    <span className="small text-body-secondary">{d.parts.length} part</span>
                  </div>
                  <table className="table table-sm align-middle mb-0 po-items-table">
                    <tbody>
                      {d.parts.map((p) => (
                        <tr key={p.id}>
                          <td>
                            {p.oidPart && <span className="code-pill me-2">{p.oidPart}</span>}
                            {p.partName ?? '-'}
                            <div className="small text-body-secondary">
                              {idNumber.format(p.jumlah)} {p.satuan ?? ''} × {formatRupiah(p.harga)}
                            </div>
                          </td>
                          <td className="text-end text-nowrap">{formatRupiah(p.subTotal)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <div className="col-12 col-xl-5">
              <div className="card master-card">
                <div className="card-header master-card-header">
                  <span className="fw-semibold">Ringkasan</span>
                </div>
                <div className="card-body">
                  <table className="table table-sm table-borderless mb-0 receive-summary">
                    <tbody>
                      <tr>
                        <th>Total jasa (A)</th>
                        <td className="text-end">{formatRupiah(d.totalPekerjaan)}</td>
                      </tr>
                      <tr>
                        <th>Total parts (B)</th>
                        <td className="text-end">{formatRupiah(d.totalParts)}</td>
                      </tr>
                      <tr>
                        <th>Total A + B</th>
                        <td className="text-end">{formatRupiah(d.totalAB)}</td>
                      </tr>
                      <tr>
                        <th>Diskon</th>
                        <td className="text-end">{d.diskon ? `− ${formatRupiah(d.diskon)}` : '-'}</td>
                      </tr>
                      <tr>
                        <th>PPN ({d.ppnPersen}%)</th>
                        <td className="text-end">{formatRupiah(d.ppnRupiah)}</td>
                      </tr>
                      <tr className="receive-summary-total">
                        <th>Total net</th>
                        <td className="text-end">{formatRupiah(d.totalNet)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function ServiceIndexRedirect() {
  return <Navigate to={SERVICE_PATHS.list} replace />;
}
