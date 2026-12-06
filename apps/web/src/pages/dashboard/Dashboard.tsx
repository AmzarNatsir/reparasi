import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  formatDateId,
  formatPeriodId,
  formatRupiah,
  type DashboardSummary,
  type TopItems,
  type TopPeriode,
  type YoyData,
} from '@reparasi/shared';
import { api } from '../../lib/api';
import { PageHeader } from '../../components/PageHeader';
import { StatCard } from '../../components/StatCard';
import { TopParts, TopPekerjaan } from './TopLists';
import { YoyChart } from './YoyChart';

const idNumber = new Intl.NumberFormat('id-ID');

/**
 * /dashboard — kartu ringkasan (FR-HOME-01..04, dulu di /home), grafik year-on-year pembelian & penjualan,
 * pekerjaan paling sering dan part paling banyak dipakai (bulan / tahun berjalan).
 */
export function DashboardPage() {
  const summary = useQuery({
    queryKey: ['home', 'summary'],
    queryFn: () => api.get<DashboardSummary>('/api/home/summary'),
    refetchInterval: 5 * 60_000,
  });

  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [periode, setPeriode] = useState<TopPeriode>('bulan');
  const yoy = useQuery({
    queryKey: ['home', 'yoy', year],
    queryFn: () => api.get<YoyData>('/api/home/yoy', { tahun: year }),
    placeholderData: keepPreviousData,
  });
  const top = useQuery({
    queryKey: ['home', 'top', periode],
    queryFn: () => api.get<TopItems>('/api/home/top', { periode }),
    placeholderData: keepPreviousData,
  });

  const showYear = periode === 'bulan' ? () => setPeriode('tahun') : undefined;
  const s = summary.data;
  const period = s ? formatPeriodId(s.period.year, s.period.month) : '';
  const loading = summary.isPending;

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={s ? `Data per ${formatDateId(s.generatedAt)}` : undefined}
        actions={
          <label className="d-flex align-items-center gap-2 small mb-0">
            Tahun grafik
            <select
              className="form-select form-select-sm w-auto"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
            >
              {Array.from({ length: 5 }, (_, i) => thisYear - i).map((y) => (
                <option key={y} value={y}>
                  {y} vs {y - 1}
                </option>
              ))}
            </select>
          </label>
        }
      />

      {summary.isError && (
        <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
          <span className="me-auto">Gagal memuat ringkasan: {summary.error.message}</span>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => summary.refetch()}>
            Coba lagi
          </button>
        </div>
      )}

      <div className="row g-3 mb-2">
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            icon="fa-solid fa-users"
            tone="primary"
            label="Pelanggan"
            value={s && idNumber.format(s.totalCustomers)}
            loading={loading}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            icon="fa-solid fa-cart-flatbed"
            tone="success"
            label="Stok"
            value={s && `${idNumber.format(s.totalParts)} item`}
            loading={loading}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            icon="fa-regular fa-circle-check"
            tone="info"
            label={
              <>
                PO diterima <b>{period}</b>
              </>
            }
            value={s && `${idNumber.format(s.poReceivedThisMonth)} PO`}
            loading={loading}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            icon="fa-solid fa-sack-dollar"
            tone="warning"
            label={
              <>
                Penjualan <b>{period}</b>
              </>
            }
            value={s && formatRupiah(s.salesThisMonth)}
            loading={loading}
          />
        </div>
      </div>

      {/* --- Year on year --- */}
      <h2 className="dash-section-title">
        Pembelian & penjualan · {year} vs {year - 1}
      </h2>
      {yoy.isError ? (
        <div className="alert alert-danger">Gagal memuat grafik: {yoy.error.message}</div>
      ) : !yoy.data ? (
        <div className="row g-3 placeholder-glow">
          {[0, 1].map((i) => (
            <div key={i} className="col-12 col-xl-6">
              <span className="placeholder col-12 rounded" style={{ height: 380, display: 'block' }} />
            </div>
          ))}
        </div>
      ) : (
        <div className="row g-3" style={{ opacity: yoy.isPlaceholderData ? 0.6 : 1 }}>
          <div className="col-12 col-xl-6">
            <YoyChart
              data={yoy.data}
              measure="penjualan"
              title="Penjualan (service)"
              icon="fa-solid fa-wrench"
            />
          </div>
          <div className="col-12 col-xl-6">
            <YoyChart
              data={yoy.data}
              measure="pembelian"
              title="Pembelian (penerimaan barang)"
              icon="fa-solid fa-dolly"
            />
          </div>
        </div>
      )}

      {/* --- Peringkat --- */}
      <div className="d-flex flex-wrap align-items-center gap-2 dash-section-title">
        <h2 className="h6 mb-0 me-auto">
          Paling sering · {periode === 'bulan' ? (s ? period : 'bulan ini') : `tahun ${thisYear}`}
        </h2>
        <div className="btn-group btn-group-sm" role="group" aria-label="Periode peringkat">
          {(
            [
              ['bulan', 'Bulan ini'],
              ['tahun', 'Tahun ini'],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              className={`btn ${periode === v ? 'btn-primary' : 'btn-outline-primary'}`}
              aria-pressed={periode === v}
              onClick={() => setPeriode(v)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {top.isError ? (
        <div className="alert alert-danger">Gagal memuat peringkat: {top.error.message}</div>
      ) : (
        <div className="row g-3 mb-3" style={{ opacity: top.isPlaceholderData ? 0.6 : 1 }}>
          <div className="col-12 col-lg-6">
            <div className="card master-card h-100">
              <div className="card-header master-card-header">
                <span className="fw-semibold">
                  <i className="fa-solid fa-screwdriver-wrench me-2 text-body-secondary" aria-hidden />
                  Pekerjaan paling sering dikerjakan
                </span>
                <span className="small text-body-secondary">top 10 · jumlah</span>
              </div>
              <div className="card-body">
                {top.data ? <TopPekerjaan data={top.data.pekerjaan} onShowYear={showYear} /> : <Loading />}
              </div>
            </div>
          </div>
          <div className="col-12 col-lg-6">
            <div className="card master-card h-100">
              <div className="card-header master-card-header">
                <span className="fw-semibold">
                  <i className="fa-solid fa-boxes-stacked me-2 text-body-secondary" aria-hidden />
                  Part paling banyak digunakan
                </span>
                <span className="small text-body-secondary">top 10 · qty</span>
              </div>
              <div className="card-body">
                {top.data ? <TopParts data={top.data.parts} onShowYear={showYear} /> : <Loading />}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Loading() {
  return (
    <div className="placeholder-glow" aria-busy="true">
      {Array.from({ length: 5 }, (_, i) => (
        <span
          key={i}
          className="placeholder col-12 rounded mb-3"
          style={{ height: '2.5rem', display: 'block' }}
        />
      ))}
    </div>
  );
}
