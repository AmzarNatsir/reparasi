import { useEffect, useState } from 'react';
import { useForm, useWatch, type Control, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  formatDateTimeId,
  formatRupiah,
  hargaJualPenerimaan,
  parseMoney,
  ppnMarginInputSchema,
  type PpnMargin,
} from '@reparasi/shared';
import { api, ApiError } from '../../lib/api';
import { applyFieldErrors, notify } from '../../lib/notify';
import { Breadcrumb } from '../../components/Breadcrumb';
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard';

const QUERY_KEY = ['pengaturan', 'ppn-margin'] as const;

/** Nilai form disimpan sebagai teks supaya pengguna bisa mengetik "11,5"; schema yang mengubah ke angka. */
interface FormValues {
  ppn: string;
  margin: string;
}

const toForm = (s: PpnMargin): FormValues => ({ ppn: String(s.ppn), margin: String(s.margin) });

/** Angka persen dari input teks; null jika belum valid (simulasi menampilkan "-"). */
function percentOf(value: string): number | null {
  if (value.trim() === '') return null;
  const n = Number(value.trim().replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

const formatPercent = (n: number) => `${n.toLocaleString('id-ID', { maximumFractionDigits: 2 })}%`;

/** /pengaturan/ppn_margin_harga_jual — FR-SET-01. */
export function PpnMarginPage() {
  const queryClient = useQueryClient();
  const settings = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => api.get<PpnMargin>('/api/pengaturan/ppn-margin'),
  });
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    control,
    formState: { errors, isDirty },
  } = useForm<FormValues>({
    resolver: zodResolver(ppnMarginInputSchema as never) as Resolver<FormValues>,
    defaultValues: { ppn: '', margin: '' },
  });

  useEffect(() => {
    if (settings.data) reset(toForm(settings.data));
  }, [settings.data, reset]);

  useUnsavedChangesGuard(isDirty);

  const save = useMutation({
    mutationFn: (values: FormValues) => api.put<PpnMargin>('/api/pengaturan/ppn-margin', values),
    onSuccess: (saved) => {
      queryClient.setQueryData(QUERY_KEY, saved);
      reset(toForm(saved));
      notify.success('Pengaturan PPN & margin berhasil disimpan');
    },
    onError: (err) => {
      if (applyFieldErrors(err, setError)) return;
      setFormError(err instanceof ApiError ? err.message : 'Tidak dapat terhubung ke server');
    },
  });

  const s = settings.data;

  return (
    <div className="settings-page">
      <div className="master-header">
        <Breadcrumb items={[{ label: 'Pengaturan' }, { label: 'PPN & Margin Pricing' }]} />
        <div className="d-flex align-items-center gap-3">
          <div className="master-icon" aria-hidden>
            <i className="fa-solid fa-percent" />
          </div>
          <div className="flex-grow-1 min-w-0">
            <h1 className="h4 mb-0">PPN & Margin Pricing</h1>
            <div className="text-body-secondary small">
              Dipakai untuk menghitung harga jual part saat penerimaan barang dan PPN pada transaksi service.
            </div>
          </div>
        </div>
      </div>

      {settings.isError && (
        <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
          <span className="me-auto">Gagal memuat pengaturan: {settings.error.message}</span>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => settings.refetch()}>
            Coba lagi
          </button>
        </div>
      )}

      {s && !s.configured && (
        <div className="alert alert-warning d-flex gap-2 align-items-start" role="status">
          <i className="fa-solid fa-triangle-exclamation mt-1" aria-hidden />
          <span>
            <strong>Belum diatur.</strong> Selama belum disimpan, PPN dan margin dihitung <strong>0%</strong>,
            sehingga harga jual = harga beli.
          </span>
        </div>
      )}

      <div className="row g-4">
        <div className="col-12 col-lg-6">
          <form
            className="card master-card h-100"
            noValidate
            onSubmit={handleSubmit((v) => {
              setFormError(null);
              save.mutate(v);
            })}
          >
            <div className="card-header master-card-header">
              <span className="fw-semibold">Nilai pengaturan</span>
              {s?.updatedAt && (
                <span className="small text-body-secondary">Diubah {formatDateTimeId(s.updatedAt)}</span>
              )}
            </div>
            <div className="card-body">
              {formError && (
                <div className="alert alert-danger py-2" role="alert">
                  {formError}
                </div>
              )}
              {settings.isPending ? (
                <div className="placeholder-glow" aria-busy="true">
                  <span
                    className="placeholder col-12 rounded mb-4"
                    style={{ height: '4.5rem', display: 'block' }}
                  />
                  <span
                    className="placeholder col-12 rounded"
                    style={{ height: '4.5rem', display: 'block' }}
                  />
                </div>
              ) : (
                <>
                  <PercentField
                    id="ppn"
                    label="PPN"
                    error={errors.ppn?.message}
                    help="Pajak Pertambahan Nilai, mis. 11 untuk 11%."
                    inputProps={register('ppn')}
                  />
                  <PercentField
                    id="margin"
                    label="Margin harga jual"
                    error={errors.margin?.message}
                    help="Keuntungan di atas harga beli + PPN. Isi persen penuh: 20 untuk 20% (bukan 0,2)."
                    inputProps={register('margin')}
                  />
                </>
              )}
            </div>
            <div className="card-footer master-card-footer">
              <button
                type="button"
                className="btn btn-outline-secondary"
                disabled={!isDirty || save.isPending}
                onClick={() => s && reset(toForm(s))}
              >
                Batalkan perubahan
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!isDirty || save.isPending || settings.isPending}
              >
                {save.isPending ? (
                  <>
                    <span className="spinner-border spinner-border-sm me-2" aria-hidden />
                    Menyimpan…
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-floppy-disk me-2" aria-hidden />
                    Simpan Perubahan
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        <div className="col-12 col-lg-6">
          <Simulation control={control} />
        </div>
      </div>
    </div>
  );
}

function PercentField({
  id,
  label,
  help,
  error,
  inputProps,
}: {
  id: string;
  label: string;
  help: string;
  error?: string;
  inputProps: ReturnType<ReturnType<typeof useForm<FormValues>>['register']>;
}) {
  return (
    <div className="mb-4">
      <label className="form-label fw-medium" htmlFor={id}>
        {label}{' '}
        <span className="text-danger" aria-hidden>
          *
        </span>
      </label>
      <div className={`input-group ${error ? 'has-validation' : ''}`} style={{ maxWidth: 220 }}>
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          className={`form-control text-end ${error ? 'is-invalid' : ''}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-help`}
          {...inputProps}
        />
        <span className="input-group-text">%</span>
        {error && <div className="invalid-feedback">{error}</div>}
      </div>
      <div id={`${id}-help`} className="form-text">
        {help}
      </div>
    </div>
  );
}

/** Simulasi harga jual memakai rumus yang sama dengan server (shared/pricing.ts). */
function Simulation({ control }: { control: Control<FormValues> }) {
  const [ppnText, marginText] = useWatch({ control, name: ['ppn', 'margin'] });
  const [hargaText, setHargaText] = useState('100,000');
  const harga = parseMoney(hargaText);
  const ppn = percentOf(ppnText ?? '');
  const margin = percentOf(marginText ?? '');
  const ready = ppn !== null && margin !== null && harga > 0;
  const r = ready ? hargaJualPenerimaan(harga, ppn, margin) : null;

  return (
    <div className="card master-card h-100">
      <div className="card-header master-card-header">
        <span className="fw-semibold">Simulasi harga jual</span>
        <span className="small text-body-secondary">mengikuti nilai di form</span>
      </div>
      <div className="card-body">
        <label className="form-label fw-medium" htmlFor="sim-harga">
          Contoh harga beli
        </label>
        <div className="input-group mb-4" style={{ maxWidth: 260 }}>
          <span className="input-group-text">Rp</span>
          <input
            id="sim-harga"
            type="text"
            inputMode="numeric"
            className="form-control text-end"
            value={hargaText}
            onChange={(e) => {
              const n = parseMoney(e.target.value.replace(/[^\d,]/g, ''));
              setHargaText(n > 0 ? n.toLocaleString('en-US') : '');
            }}
          />
        </div>

        <table className="table table-sm sim-table mb-3">
          <tbody>
            <tr>
              <th scope="row">Harga beli</th>
              <td>{harga > 0 ? formatRupiah(harga) : '-'}</td>
            </tr>
            <tr>
              <th scope="row">PPN {ppn !== null ? formatPercent(ppn) : ''}</th>
              <td>{r ? `+ ${formatRupiah(r.ppnRp)}` : '-'}</td>
            </tr>
            <tr className="sim-subtotal">
              <th scope="row">Harga + PPN</th>
              <td>{r ? formatRupiah(r.hargaPlusPpn) : '-'}</td>
            </tr>
            <tr>
              <th scope="row">Margin {margin !== null ? formatPercent(margin) : ''}</th>
              <td>{r ? `+ ${formatRupiah(r.marginRp)}` : '-'}</td>
            </tr>
            <tr className="sim-total">
              <th scope="row">Harga jual</th>
              <td>{r ? formatRupiah(r.hargaJual) : '-'}</td>
            </tr>
          </tbody>
        </table>
        <p className="small text-body-secondary mb-0">
          Harga jual = (harga beli + PPN) + margin, dibulatkan ke rupiah terdekat. Nilai ini dipakai saat
          menerima barang dari PO.
        </p>
      </div>
    </div>
  );
}
