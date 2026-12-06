import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Controller, useFieldArray, useForm, useWatch, type Control, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Select from 'react-select';
import { NumericFormat } from 'react-number-format';
import {
  CARA_BAYAR,
  formatRupiah,
  serviceInputSchema,
  servicePartSubTotal,
  serviceTotals,
  type PpnMargin,
  type ServiceDetail,
  type ServiceJasaOption,
  type ServicePartOption,
  type ServiceUnitOption,
} from '@reparasi/shared';
import { api, ApiError } from '../../lib/api';
import { todayWita } from '../../lib/date';
import { applyFieldErrors, notify } from '../../lib/notify';
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard';
import { TxHeader } from '../../components/TxHeader';
import { FieldLabel } from '../common/MasterFields';
import { SERVICE_PATHS, serviceDetailPath, servicePrintUrl } from './servicePaths';

const idNumber = new Intl.NumberFormat('id-ID');
const n = (v: number | '' | null | undefined) => (typeof v === 'number' ? v : 0);

interface Values {
  tglService: string;
  unitId: number | '';
  deskripsi: string;
  caraBayar: (typeof CARA_BAYAR)[number];
  jasa: Array<{ pekerjaanId: number; biaya: number | '' }>;
  parts: Array<{ partId: number; jumlah: number | ''; harga: number | '' }>;
  diskonAktif: boolean;
  diskon: number | '';
  pakaiPpn: boolean;
}

const DEFAULTS = (): Values => ({
  tglService: todayWita(),
  unitId: '',
  deskripsi: '',
  caraBayar: 'Cash',
  jasa: [],
  parts: [],
  diskonAktif: false,
  diskon: 0,
  pakaiPpn: false,
});

function NumInput({
  control,
  name,
  invalid,
  ariaLabel,
  disabled,
  max,
  center,
}: {
  control: Control<Values>;
  name: Parameters<Control<Values>['register']>[0];
  invalid?: boolean;
  ariaLabel: string;
  disabled?: boolean;
  max?: number;
  center?: boolean;
}) {
  return (
    <Controller
      name={name}
      control={control}
      render={({ field: c }) => (
        <NumericFormat
          name={c.name}
          getInputRef={c.ref}
          className={`form-control form-control-sm ${center ? 'text-center' : 'text-end'} ${invalid ? 'is-invalid' : ''}`}
          thousandSeparator=","
          decimalScale={0}
          allowNegative={false}
          inputMode="numeric"
          aria-label={ariaLabel}
          aria-invalid={invalid ? true : undefined}
          disabled={disabled}
          isAllowed={max === undefined ? undefined : (v) => v.floatValue === undefined || v.floatValue <= max}
          value={(c.value as number | '') ?? ''}
          onValueChange={(v) => c.onChange(v.floatValue ?? '')}
          onBlur={c.onBlur}
        />
      )}
    />
  );
}

/** /service/baru — transaksi service (FR-SRV-01..05). */
export function ServiceCreatePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);

  const units = useQuery({
    queryKey: ['service', 'pilihan', 'unit'],
    queryFn: () => api.get<ServiceUnitOption[]>('/api/service/pilihan/unit'),
  });
  const jasaOpts = useQuery({
    queryKey: ['service', 'pilihan', 'jasa'],
    queryFn: () => api.get<ServiceJasaOption[]>('/api/service/pilihan/jasa'),
  });
  const partOpts = useQuery({
    queryKey: ['service', 'pilihan', 'part'],
    queryFn: () => api.get<ServicePartOption[]>('/api/service/pilihan/part'),
  });
  const setting = useQuery({
    queryKey: ['pengaturan', 'ppn-margin'],
    queryFn: () => api.get<PpnMargin>('/api/pengaturan/ppn-margin'),
  });
  const ppnPersen = setting.data?.ppn ?? 0;

  const jasaById = useMemo(() => new Map((jasaOpts.data ?? []).map((j) => [j.id, j])), [jasaOpts.data]);
  const partById = useMemo(() => new Map((partOpts.data ?? []).map((p) => [p.id, p])), [partOpts.data]);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    reset,
    formState: { errors, isDirty },
  } = useForm<Values>({
    resolver: zodResolver(serviceInputSchema as never) as Resolver<Values>,
    defaultValues: DEFAULTS(),
  });
  const jasaArr = useFieldArray({ control, name: 'jasa' });
  const partArr = useFieldArray({ control, name: 'parts' });
  const allowLeave = useUnsavedChangesGuard(isDirty);

  const [unitId, jasa, parts, diskonAktif, diskon, pakaiPpn, caraBayar] = useWatch({
    control,
    name: ['unitId', 'jasa', 'parts', 'diskonAktif', 'diskon', 'pakaiPpn', 'caraBayar'],
  });
  const unit = units.data?.find((u) => u.id === unitId) ?? null;
  const t = serviceTotals(
    jasa.map((j) => ({ biaya: n(j.biaya) })),
    parts.map((p) => ({ jumlah: n(p.jumlah), harga: n(p.harga) })),
    diskonAktif ? n(diskon) : 0,
    pakaiPpn,
    ppnPersen,
  );
  // Qty per part di semua baris (BR-19) untuk peringatan stok di layar.
  const qtyPerPart = new Map<number, number>();
  for (const p of parts) qtyPerPart.set(p.partId, (qtyPerPart.get(p.partId) ?? 0) + n(p.jumlah));

  const addPart = (o: ServicePartOption) => {
    const idx = parts.findIndex((p) => p.partId === o.id);
    if (idx >= 0) {
      // Part sama dipilih lagi -> qty baris yang ada ditambah (FR-SRV-03).
      const next = n(parts[idx]!.jumlah) + 1;
      if (next > o.stokAkhir) {
        notify.error(new Error(`Stok ${o.partName} hanya ${o.stokAkhir}`));
        return;
      }
      setValue(`parts.${idx}.jumlah`, next, { shouldDirty: true });
      return;
    }
    partArr.append({ partId: o.id, jumlah: 1, harga: o.hargaJual });
  };

  const save = useMutation({
    mutationFn: (v: Values) =>
      api.post<ServiceDetail>('/api/service', {
        tglService: v.tglService,
        unitId: v.unitId,
        deskripsi: v.deskripsi,
        caraBayar: v.caraBayar,
        jasa: v.jasa,
        parts: v.parts,
        // diskonAktif bukan bagian skema (dibuang resolver); diskon sudah 0 saat centang dilepas.
        diskon: v.diskon,
        pakaiPpn: v.pakaiPpn,
      }),
    onSuccess: async (sv) => {
      allowLeave();
      await Promise.all(
        [['service'], ['parts'], ['kartu-stok'], ['home'], ['master-options']].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
      const { default: Swal } = await import('sweetalert2');
      const res = await Swal.fire({
        icon: 'success',
        title: `${sv.noService} tersimpan`,
        html: `Total net <b>${formatRupiah(sv.totalNet)}</b>`,
        showDenyButton: true,
        confirmButtonText: '<i class="fa-solid fa-print me-1"></i> Cetak nota',
        denyButtonText: 'Lihat detail',
        confirmButtonColor: '#c8382b',
        denyButtonColor: '#6c757d',
      });
      if (res.isConfirmed) window.open(servicePrintUrl(sv.id), '_blank', 'noopener');
      reset(DEFAULTS());
      navigate(serviceDetailPath(sv.id));
    },
    onError: (err) => {
      if (applyFieldErrors(err, setError)) {
        setFormError('Periksa kembali isian yang ditandai.');
        return;
      }
      setFormError(err instanceof ApiError ? err.message : 'Tidak dapat terhubung ke server');
    },
  });

  const rowErr = (arr: 'jasa' | 'parts', i: number, f: string) =>
    (errors[arr]?.[i] as Record<string, { message?: string }> | undefined)?.[f]?.message;
  const arrErr =
    (errors.jasa as { message?: string; root?: { message?: string } } | undefined)?.message ??
    (errors.jasa as { root?: { message?: string } } | undefined)?.root?.message;
  const empty = jasaArr.fields.length === 0 && partArr.fields.length === 0;

  return (
    <div className="settings-page">
      <TxHeader
        section="Service"
        page="Service"
        pageTo={SERVICE_PATHS.list}
        crumb="Baru"
        icon="fa-solid fa-wrench"
        title="Service Baru"
        meta="Catat jasa dan parts. Stok part berkurang saat disimpan."
        actions={
          <Link to={SERVICE_PATHS.list} className="btn btn-outline-secondary btn-sm">
            <i className="fa-solid fa-list me-1" aria-hidden /> Daftar
          </Link>
        }
      />

      <form
        noValidate
        onSubmit={handleSubmit(async (v) => {
          setFormError(null);
          const { default: Swal } = await import('sweetalert2');
          const ok = await Swal.fire({
            title: 'Simpan service?',
            html: `Total net <b>${formatRupiah(t.totalNet)}</b>.${v.parts.length ? `<br>Stok ${v.parts.length} part akan berkurang.` : ''}`,
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'Ya, simpan',
            cancelButtonText: 'Periksa lagi',
            confirmButtonColor: '#c8382b',
            reverseButtons: true,
          });
          if (ok.isConfirmed) save.mutate(v);
        })}
      >
        {formError && (
          <div className="alert alert-danger d-flex align-items-center gap-2 py-2" role="alert">
            <i className="fa-solid fa-circle-exclamation" aria-hidden />
            {formError}
          </div>
        )}

        <div className="card master-card mb-3">
          <div className="card-header master-card-header">
            <span className="fw-semibold">Informasi service</span>
            <span className="small text-body-secondary">
              Nomor <span className="code-pill code-pill-muted">INV-xxx</span> dibuat otomatis
            </span>
          </div>
          <div className="card-body">
            <div className="row gx-4">
              <div className="col-12 col-md-3">
                <div className="mb-3">
                  <FieldLabel htmlFor="tglService" label="Tanggal service" />
                  <input
                    id="tglService"
                    type="date"
                    className={`form-control ${errors.tglService ? 'is-invalid' : ''}`}
                    {...register('tglService')}
                  />
                  {errors.tglService && <div className="invalid-feedback">{errors.tglService.message}</div>}
                </div>
              </div>
              <div className="col-12 col-md-9">
                <div className="mb-3">
                  <FieldLabel htmlFor="unitId" label="Unit (kendaraan)" />
                  <Controller
                    name="unitId"
                    control={control}
                    render={({ field: c }) => (
                      <Select<ServiceUnitOption, false>
                        inputId="unitId"
                        instanceId="unitId"
                        ref={c.ref}
                        className={`rs-field ${errors.unitId ? 'is-invalid' : ''}`}
                        classNamePrefix="rs"
                        options={units.data ?? []}
                        value={unit}
                        isLoading={units.isPending}
                        getOptionValue={(o) => String(o.id)}
                        getOptionLabel={(o) =>
                          `${o.platNumber} · ${o.unitName ?? '-'} · ${o.customerName ?? '-'}`
                        }
                        formatOptionLabel={(o) => (
                          <span>
                            <span className="plat me-2">{o.platNumber}</span>
                            {o.unitName ?? '-'}
                            <span className="text-body-secondary"> · {o.customerName ?? '-'}</span>
                          </span>
                        )}
                        onChange={(o) => c.onChange(o ? o.id : '')}
                        onBlur={c.onBlur}
                        placeholder="Cari plat nomor, unit, atau nama customer…"
                        noOptionsMessage={() => 'Kendaraan tidak ditemukan'}
                        autoFocus
                      />
                    )}
                  />
                  {errors.unitId && <div className="invalid-feedback d-block">{errors.unitId.message}</div>}
                  <div className="form-text">
                    {unit ? (
                      <>
                        Pelanggan: <strong>{unit.customerName ?? '-'}</strong>
                      </>
                    ) : (
                      <>
                        Kendaraan belum terdaftar? <Link to="/vehicle/create">Tambah kendaraan</Link>
                      </>
                    )}
                  </div>
                </div>
              </div>
              <div className="col-12">
                <div className="mb-1">
                  <FieldLabel htmlFor="deskripsi" label="Deskripsi service / keluhan" />
                  <textarea
                    id="deskripsi"
                    rows={2}
                    maxLength={2000}
                    className={`form-control ${errors.deskripsi ? 'is-invalid' : ''}`}
                    placeholder="Mis. servis berkala 40.000 km, bunyi di roda depan"
                    {...register('deskripsi')}
                  />
                  {errors.deskripsi && <div className="invalid-feedback">{errors.deskripsi.message}</div>}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* --- Jasa (A) --- */}
        <div className="card master-card mb-3">
          <div className="card-header master-card-header">
            <span className="fw-semibold">Pekerjaan & jasa (A)</span>
            <span className="small text-body-secondary">{jasaArr.fields.length} jasa</span>
          </div>
          <div className="card-body pb-2">
            <Select<ServiceJasaOption, false>
              instanceId="add-jasa"
              aria-label="Tambah jasa"
              className="rs-field"
              classNamePrefix="rs"
              options={jasaOpts.data ?? []}
              value={null}
              isLoading={jasaOpts.isPending}
              getOptionValue={(o) => String(o.id)}
              getOptionLabel={(o) => `${o.namaPekerjaan} ${o.kategori ?? ''}`}
              formatOptionLabel={(o) => (
                <span className="d-flex gap-2">
                  <span className="me-auto">
                    {o.namaPekerjaan} <span className="text-body-secondary small">· {o.kategori ?? '-'}</span>
                  </span>
                  <span className="text-nowrap">{formatRupiah(o.biaya)}</span>
                </span>
              )}
              onChange={(o) => o && jasaArr.append({ pekerjaanId: o.id, biaya: o.biaya })}
              placeholder="+ Tambah jasa (cari nama pekerjaan)…"
              noOptionsMessage={() => 'Pekerjaan tidak ditemukan'}
            />
          </div>
          {jasaArr.fields.length > 0 && (
            <div className="table-responsive">
              <table className="table table-sm align-middle mb-0 tx-table">
                <thead>
                  <tr>
                    <th style={{ width: 44 }}>No</th>
                    <th>Pekerjaan</th>
                    <th>Kategori</th>
                    <th className="text-end" style={{ width: 170 }}>
                      Biaya
                    </th>
                    <th style={{ width: 52 }} />
                  </tr>
                </thead>
                <tbody>
                  {jasaArr.fields.map((f, i) => {
                    const o = jasaById.get(f.pekerjaanId);
                    return (
                      <tr key={f.id}>
                        <td>{i + 1}</td>
                        <td>
                          {o?.namaPekerjaan ?? `#${f.pekerjaanId}`}
                          {rowErr('jasa', i, 'pekerjaanId') && (
                            <div className="small text-danger">{rowErr('jasa', i, 'pekerjaanId')}</div>
                          )}
                        </td>
                        <td className="text-body-secondary">{o?.kategori ?? '-'}</td>
                        <td>
                          <NumInput
                            control={control}
                            name={`jasa.${i}.biaya`}
                            invalid={!!rowErr('jasa', i, 'biaya')}
                            ariaLabel={`Biaya ${o?.namaPekerjaan ?? ''}`}
                          />
                        </td>
                        <td className="text-end">
                          <button
                            type="button"
                            className="btn btn-outline-danger btn-sm"
                            title="Hapus baris"
                            onClick={() => jasaArr.remove(i)}
                          >
                            <i className="fa fa-times" aria-hidden />
                            <span className="visually-hidden">Hapus</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <th colSpan={3} className="text-end">
                      Total jasa
                    </th>
                    <th className="text-end">{formatRupiah(t.totalPekerjaan)}</th>
                    <th />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>

        {/* --- Parts (B) --- */}
        <div className="card master-card mb-3">
          <div className="card-header master-card-header">
            <span className="fw-semibold">Parts (B)</span>
            <span className="small text-body-secondary">{partArr.fields.length} part</span>
          </div>
          <div className="card-body pb-2">
            <Select<ServicePartOption, false>
              instanceId="add-part"
              aria-label="Tambah part"
              className="rs-field"
              classNamePrefix="rs"
              options={partOpts.data ?? []}
              value={null}
              isLoading={partOpts.isPending}
              isOptionDisabled={(o) => o.stokAkhir <= 0}
              getOptionValue={(o) => String(o.id)}
              getOptionLabel={(o) => `${o.oidPart} ${o.partName}`}
              formatOptionLabel={(o) => (
                <span className="d-flex gap-2">
                  <span className="me-auto">
                    <span className="code-pill me-2">{o.oidPart}</span>
                    {o.partName}
                  </span>
                  <span
                    className={`small text-nowrap ${o.stokAkhir <= 0 ? 'text-danger' : 'text-body-secondary'}`}
                  >
                    stok {idNumber.format(o.stokAkhir)}
                  </span>
                  <span className="text-nowrap" style={{ minWidth: 100, textAlign: 'right' }}>
                    {formatRupiah(o.hargaJual)}
                  </span>
                </span>
              )}
              onChange={(o) => o && addPart(o)}
              placeholder="+ Tambah part (cari nama atau kode)…"
              noOptionsMessage={() => 'Part tidak ditemukan'}
            />
          </div>
          {partArr.fields.length > 0 && (
            <div className="table-responsive">
              <table className="table table-sm align-middle mb-0 tx-table">
                <thead>
                  <tr>
                    <th style={{ width: 44 }}>No</th>
                    <th>Part</th>
                    <th className="text-end">Stok</th>
                    <th className="text-center" style={{ width: 100 }}>
                      Qty
                    </th>
                    <th className="text-end" style={{ width: 150 }}>
                      Harga
                    </th>
                    <th className="text-end">Sub total</th>
                    <th style={{ width: 52 }} />
                  </tr>
                </thead>
                <tbody>
                  {partArr.fields.map((f, i) => {
                    const o = partById.get(f.partId);
                    const row = parts[i];
                    const stok = o?.stokAkhir ?? 0;
                    const over = (qtyPerPart.get(f.partId) ?? 0) > stok;
                    const err = rowErr('parts', i, 'jumlah') ?? rowErr('parts', i, 'partId');
                    return (
                      <tr key={f.id}>
                        <td>{i + 1}</td>
                        <td>
                          {o && <span className="code-pill me-2">{o.oidPart}</span>}
                          {o?.partName ?? `#${f.partId}`}
                          <span className="small text-body-secondary ms-1">{o?.satuan ?? ''}</span>
                          {(err || over) && (
                            <div className="small text-danger">{err ?? `Melebihi stok (${stok})`}</div>
                          )}
                        </td>
                        <td className="text-end">{idNumber.format(stok)}</td>
                        <td>
                          <NumInput
                            control={control}
                            name={`parts.${i}.jumlah`}
                            invalid={!!err || over}
                            ariaLabel={`Qty ${o?.partName ?? ''}`}
                            max={stok}
                            center
                          />
                        </td>
                        <td>
                          <NumInput
                            control={control}
                            name={`parts.${i}.harga`}
                            invalid={!!rowErr('parts', i, 'harga')}
                            ariaLabel={`Harga ${o?.partName ?? ''}`}
                          />
                        </td>
                        <td className="text-end text-nowrap fw-medium">
                          {formatRupiah(servicePartSubTotal(n(row?.jumlah), n(row?.harga)))}
                        </td>
                        <td className="text-end">
                          <button
                            type="button"
                            className="btn btn-outline-danger btn-sm"
                            title="Hapus baris"
                            onClick={() => partArr.remove(i)}
                          >
                            <i className="fa fa-times" aria-hidden />
                            <span className="visually-hidden">Hapus</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <th colSpan={5} className="text-end">
                      Total parts
                    </th>
                    <th className="text-end">{formatRupiah(t.totalParts)}</th>
                    <th />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
        {arrErr && <div className="alert alert-danger py-2">{arrErr}</div>}

        {/* --- Pembayaran & ringkasan --- */}
        <div className="card master-card mb-3">
          <div className="card-header master-card-header">
            <span className="fw-semibold">Pembayaran & ringkasan</span>
          </div>
          <div className="card-body">
            <div className="row g-4">
              <div className="col-12 col-lg-6">
                <span className="form-label fw-medium d-block">Cara bayar</span>
                <div className="btn-group" role="group" aria-label="Cara bayar">
                  {CARA_BAYAR.map((cb) => (
                    <label
                      key={cb}
                      className={`btn ${caraBayar === cb ? 'btn-primary' : 'btn-outline-primary'}`}
                    >
                      <input type="radio" className="btn-check" value={cb} {...register('caraBayar')} />
                      <i
                        className={`fa-solid ${cb === 'Cash' ? 'fa-money-bill-wave' : 'fa-file-invoice'} me-2`}
                      />
                      {cb}
                    </label>
                  ))}
                </div>
              </div>
              <div className="col-12 col-lg-6">
                <table className="table table-sm table-borderless mb-0 receive-summary">
                  <tbody>
                    <tr>
                      <th>Total jasa (A)</th>
                      <td className="text-end">{formatRupiah(t.totalPekerjaan)}</td>
                    </tr>
                    <tr>
                      <th>Total parts (B)</th>
                      <td className="text-end">{formatRupiah(t.totalParts)}</td>
                    </tr>
                    <tr>
                      <th>Total A + B</th>
                      <td className="text-end fw-semibold">{formatRupiah(t.totalAB)}</td>
                    </tr>
                    <tr>
                      <th className="align-middle">
                        <div className="form-check mb-0">
                          <input
                            className="form-check-input"
                            type="checkbox"
                            id="diskonAktif"
                            {...register('diskonAktif', {
                              onChange: (e: { target: { checked: boolean } }) =>
                                !e.target.checked && setValue('diskon', 0, { shouldValidate: true }),
                            })}
                          />
                          <label className="form-check-label" htmlFor="diskonAktif">
                            Diskon
                          </label>
                        </div>
                      </th>
                      <td style={{ width: 180 }}>
                        <NumInput
                          control={control}
                          name="diskon"
                          disabled={!diskonAktif}
                          invalid={!!errors.diskon}
                          ariaLabel="Diskon rupiah"
                          max={t.totalAB}
                        />
                        {errors.diskon && <div className="small text-danger">{errors.diskon.message}</div>}
                      </td>
                    </tr>
                    <tr>
                      <th className="align-middle">
                        <div className="form-check mb-0">
                          <input
                            className="form-check-input"
                            type="checkbox"
                            id="pakaiPpn"
                            {...register('pakaiPpn')}
                          />
                          <label className="form-check-label" htmlFor="pakaiPpn">
                            PPN {idNumber.format(ppnPersen)}%
                          </label>
                        </div>
                        {pakaiPpn && (
                          <div className="small fw-normal">
                            dari {formatRupiah(t.dasarPpn)} (setelah diskon)
                          </div>
                        )}
                        {ppnPersen === 0 && (
                          <div className="small fw-normal">
                            <Link to="/pengaturan/ppn_margin_harga_jual">PPN belum diatur</Link>
                          </div>
                        )}
                      </th>
                      <td className="text-end">{formatRupiah(t.ppnRupiah)}</td>
                    </tr>
                    <tr className="receive-summary-total">
                      <th>Total net</th>
                      <td className="text-end">{formatRupiah(t.totalNet)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          <div className="card-footer master-card-footer">
            <Link to={SERVICE_PATHS.list} className="btn btn-outline-secondary">
              Batal
            </Link>
            <button type="submit" className="btn btn-primary" disabled={save.isPending || empty}>
              {save.isPending ? (
                <>
                  <span className="spinner-border spinner-border-sm me-2" aria-hidden />
                  Menyimpan…
                </>
              ) : (
                <>
                  <i className="fa-solid fa-floppy-disk me-2" aria-hidden />
                  Simpan Service
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
