import { Link, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import Select from 'react-select';
import {
  formatDateId,
  formatRupiah,
  partImageUrl,
  type KartuStok,
  type MasterOption,
} from '@reparasi/shared';
import { api } from '../../lib/api';
import { Breadcrumb } from '../../components/Breadcrumb';
import { MASTER_PATHS } from '../common/masterPaths';
import { pathOf } from '../common/MasterPages';

const idNumber = new Intl.NumberFormat('id-ID');
const n = (v: number) => idNumber.format(v);

/** /manajemen_stok/kartu_stok — kartu stok per part (FR-PRT-06). Part terpilih disimpan di URL (?part=). */
export function KartuStokPage() {
  const [params, setParams] = useSearchParams();
  const partId = Number(params.get('part')) || null;

  const options = useQuery({
    queryKey: ['master-options', '/api/parts/options', ''],
    queryFn: () => api.get<MasterOption[]>('/api/parts/options'),
  });
  const kartu = useQuery({
    queryKey: ['kartu-stok', partId],
    queryFn: () => api.get<KartuStok>(`/api/parts/${partId}/kartu-stok`),
    enabled: partId !== null,
  });

  const selected = options.data?.find((o) => o.id === partId) ?? null;
  const k = kartu.data;

  return (
    <div className="settings-page">
      <div className="master-header">
        <Breadcrumb items={[{ label: 'Manajemen Stok' }, { label: 'Kartu Stok' }]} />
        <div className="d-flex align-items-center gap-3">
          <div className="master-icon" aria-hidden>
            <i className="fa-solid fa-clipboard-list" />
          </div>
          <div className="flex-grow-1 min-w-0">
            <h1 className="h4 mb-0">Kartu Stok</h1>
            <div className="text-body-secondary small">
              Riwayat keluar-masuk stok per part: penerimaan barang (masuk) dan service (keluar).
            </div>
          </div>
        </div>
      </div>

      <div className="card master-card mb-3">
        <div className="card-body">
          <label className="form-label fw-medium" htmlFor="kartu-part">
            Part
          </label>
          <Select<MasterOption, false>
            inputId="kartu-part"
            instanceId="kartu-part"
            className="rs-field"
            classNamePrefix="rs"
            options={options.data ?? []}
            value={selected}
            isLoading={options.isPending}
            getOptionValue={(o) => String(o.id)}
            getOptionLabel={(o) => (o.code ? `${o.code} · ${o.label}` : o.label)}
            onChange={(o) => setParams(o ? { part: String(o.id) } : {}, { replace: true })}
            placeholder="Cari nama atau kode part…"
            noOptionsMessage={() => 'Tidak ada part yang cocok'}
            autoFocus={partId === null}
          />
        </div>
      </div>

      {partId === null ? (
        <div className="card master-card">
          <div className="card-body text-center text-body-secondary py-5">
            <i className="fa-solid fa-magnifying-glass fa-2x mb-3 text-body-tertiary" aria-hidden />
            <p className="mb-0">Pilih part untuk melihat kartu stoknya.</p>
          </div>
        </div>
      ) : kartu.isError ? (
        <div className="alert alert-danger">{kartu.error.message}</div>
      ) : !k ? (
        <div className="placeholder-glow" aria-busy="true">
          <span className="placeholder col-12 rounded mb-3" style={{ height: '6rem', display: 'block' }} />
          <span className="placeholder col-12 rounded" style={{ height: '14rem', display: 'block' }} />
        </div>
      ) : (
        <>
          <div className="d-flex flex-wrap align-items-center gap-3 mb-3">
            {partImageUrl(k.part.gambar) && (
              <img src={partImageUrl(k.part.gambar)!} alt="" className="part-thumb part-thumb-lg" />
            )}
            <div className="me-auto">
              <div className="fw-semibold">
                <span className="code-pill me-2">{k.part.oidPart}</span>
                {k.part.partName}
              </div>
              <div className="small text-body-secondary">
                {[k.part.brandName, k.part.jenis, k.part.namaRak && `Rak ${k.part.namaRak}`]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            </div>
            <Link
              to={pathOf(MASTER_PATHS.parts.show, k.part.id)}
              className="btn btn-outline-secondary btn-sm"
            >
              Detail part
            </Link>
          </div>

          <div className="row g-3 mb-3">
            <Stat label="Stok awal" value={n(k.ringkasan.stokAwal)} />
            <Stat label="Total masuk" value={`+${n(k.ringkasan.masuk)}`} tone="success" />
            <Stat label="Total keluar" value={`−${n(k.ringkasan.keluar)}`} tone="danger" />
            <Stat label="Stok akhir" value={n(k.ringkasan.stokAkhir)} strong />
          </div>

          {k.ringkasan.selisih !== 0 && (
            <div className="alert alert-warning d-flex gap-2 align-items-start" role="status">
              <i className="fa-solid fa-triangle-exclamation mt-1" aria-hidden />
              <span>
                <strong>Stok tidak cocok dengan riwayat.</strong> Stok awal + masuk − keluar ={' '}
                {n(k.ringkasan.stokHitung)}, sedangkan stok akhir tercatat {n(k.ringkasan.stokAkhir)} (selisih{' '}
                {k.ringkasan.selisih > 0 ? '+' : ''}
                {n(k.ringkasan.selisih)}). Ini berasal dari data lama; perlu dicek pemilik.
              </span>
            </div>
          )}

          <div className="card master-card">
            <div className="card-header master-card-header">
              <span className="fw-semibold">Mutasi stok</span>
              <span className="small text-body-secondary">{k.mutasi.length} transaksi</span>
            </div>
            <div className="table-responsive">
              <table className="table table-sm table-hover align-middle mb-0 mutasi-table">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Transaksi</th>
                    <th className="text-end">Masuk</th>
                    <th className="text-end">Keluar</th>
                    <th className="text-end">Saldo</th>
                    <th className="text-end">Harga</th>
                    <th className="text-end">Sub total</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="table-light">
                    <td colSpan={4} className="text-body-secondary">
                      Stok awal
                    </td>
                    <td className="text-end fw-semibold">{n(k.ringkasan.stokAwal)}</td>
                    <td colSpan={2} />
                  </tr>
                  {k.mutasi.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center text-body-secondary py-4">
                        Belum ada penerimaan atau service untuk part ini.
                      </td>
                    </tr>
                  ) : (
                    k.mutasi.map((m, i) => (
                      <tr key={`${m.jenis}-${m.dokumenId}-${i}`}>
                        <td className="text-nowrap">{formatDateId(m.tanggal)}</td>
                        <td className="text-nowrap">
                          <span
                            className={`badge me-2 ${m.jenis === 'penerimaan' ? 'badge-masuk' : 'badge-keluar'}`}
                          >
                            {m.jenis === 'penerimaan' ? 'Penerimaan' : 'Service'}
                          </span>
                          <span className="code-pill">{m.nomor}</span>
                        </td>
                        <td className="text-end text-success">{m.masuk ? `+${n(m.masuk)}` : ''}</td>
                        <td className="text-end text-danger">{m.keluar ? `−${n(m.keluar)}` : ''}</td>
                        <td className="text-end fw-semibold">{n(m.saldo)}</td>
                        <td className="text-end text-nowrap">{formatRupiah(m.harga)}</td>
                        <td className="text-end text-nowrap">{formatRupiah(m.subTotal)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
  strong,
}: {
  label: string;
  value: string;
  tone?: 'success' | 'danger';
  strong?: boolean;
}) {
  return (
    <div className="col-6 col-lg-3">
      <div className={`card stat-card h-100 ${strong ? 'stat-card-strong' : ''}`}>
        <div className="card-body py-3">
          <div className="stat-label mb-1">{label}</div>
          <div className={`stat-value ${tone ? `text-${tone}` : ''}`}>{value}</div>
        </div>
      </div>
    </div>
  );
}
