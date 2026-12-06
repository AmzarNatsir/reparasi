import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Controller, useForm, useWatch, type Control, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Select from 'react-select';
import { NumericFormat } from 'react-number-format';
import {
  formatDateId,
  formatRupiah,
  hargaJualPenerimaan,
  receiveInputSchema,
  receiveSubTotal,
  receiveTotals,
  roundRupiah,
  type MasterOption,
  type ReceivablePo,
  type ReceiveDetail,
} from '@reparasi/shared';
import { api, ApiError } from '../../lib/api';
import { todayWita } from '../../lib/date';
import { applyFieldErrors, notify } from '../../lib/notify';
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard';
import { TxHeader } from '../../components/TxHeader';
import { FieldLabel } from '../common/MasterFields';
import { PO_PATHS, poDetailPath } from '../po/poPaths';
import { RECEIVE_PATHS, receiveDetailPath } from './receivePaths';

const idNumber = new Intl.NumberFormat('id-ID');

/** /penerimaan/baru — penerimaan barang dari PO (FR-RCV-01..06). `?po=<id>` memilih PO langsung. */
export function ReceiveCreatePage() {
  const [params, setParams] = useSearchParams();
  const poId = Number(params.get('po')) || null;

  const options = useQuery({
    queryKey: ['receive', 'po-options'],
    queryFn: () => api.get<MasterOption[]>('/api/penerimaan/po-options'),
  });
  const po = useQuery({
    queryKey: ['receive', 'po', poId],
    queryFn: () => api.get<ReceivablePo>(`/api/penerimaan/po/${poId}`),
    enabled: poId !== null,
    retry: false,
  });

  const selected = options.data?.find((o) => o.id === poId) ?? null;

  return (
    <div className="settings-page">
      <TxHeader
        section="Penerimaan"
        page="Penerimaan Barang"
        pageTo={RECEIVE_PATHS.list}
        crumb="Baru"
        icon="fa-solid fa-dolly"
        title="Penerimaan Barang"
        meta="Terima barang dari purchase order. Stok, harga beli, dan harga jual part diperbarui otomatis."
        actions={
          <Link to={RECEIVE_PATHS.list} className="btn btn-outline-secondary btn-sm">
            <i className="fa-solid fa-list me-1" aria-hidden /> Daftar
          </Link>
        }
      />

      <div className="card master-card mb-3">
        <div className="card-body">
          <FieldLabel htmlFor="po-select" label="Purchase order" />
          <Select<MasterOption, false>
            inputId="po-select"
            instanceId="po-select"
            className="rs-field"
            classNamePrefix="rs"
            options={options.data ?? []}
            value={selected}
            isLoading={options.isPending}
            getOptionValue={(o) => String(o.id)}
            getOptionLabel={(o) => `${o.code} · ${o.label}`}
            onChange={(o) => setParams(o ? { po: String(o.id) } : {}, { replace: true })}
            placeholder="Pilih PO yang barangnya datang…"
            noOptionsMessage={() => 'Tidak ada PO yang menunggu penerimaan'}
            autoFocus={poId === null}
          />
          <div className="form-text">
            Hanya PO berstatus <em>Purchase Order</em> yang sudah punya item.{' '}
            <Link to={PO_PATHS.create}>Buat PO baru</Link>
          </div>
        </div>
      </div>

      {poId === null ? (
        <div className="card master-card">
          <div className="card-body text-center text-body-secondary py-5">
            <i className="fa-solid fa-truck-ramp-box fa-2x mb-3 text-body-tertiary" aria-hidden />
            <p className="mb-0">Pilih purchase order untuk mulai mencatat barang yang diterima.</p>
          </div>
        </div>
      ) : po.isError ? (
        <div className="alert alert-warning d-flex gap-2 align-items-center">
          <i className="fa-solid fa-triangle-exclamation" aria-hidden />
          <span className="me-auto">{po.error.message}</span>
          <Link to={poDetailPath(poId)} className="alert-link">
            Lihat PO
          </Link>
        </div>
      ) : !po.data ? (
        <div className="placeholder-glow" aria-busy="true">
          <span className="placeholder col-12 rounded mb-3" style={{ height: '6rem', display: 'block' }} />
          <span className="placeholder col-12 rounded" style={{ height: '16rem', display: 'block' }} />
        </div>
      ) : (
        <ReceiveForm key={po.data.id} po={po.data} />
      )}
    </div>
  );
}

interface ItemValues {
  poDetailId: number;
  terima: number | '';
  hargaSatuan: number | '';
  diskon: number | '';
  hargaJual: number | null;
}
interface Values {
  tanggalReceive: string;
  ketReceive: string;
  poId: number;
  caraBayar: 'Cash' | 'Credit';
  biayaLain: number | '';
  ppn: number | '';
  uangMuka: number | '';
  items: ItemValues[];
}

const n = (v: number | '' | null | undefined) => (typeof v === 'number' ? v : 0);

/** Input angka (rupiah / qty) dengan pemisah ribuan koma, terhubung ke react-hook-form. */
function NumInput({
  control,
  name,
  invalid,
  disabled,
  placeholder,
  nullable,
  ariaLabel,
  max,
}: {
  control: Control<Values>;
  name: Parameters<Control<Values>['register']>[0];
  invalid?: boolean;
  disabled?: boolean;
  placeholder?: string;
  /** Kosong = null (bukan ''), mis. harga jual otomatis. */
  nullable?: boolean;
  ariaLabel: string;
  max?: number;
}) {
  return (
    <Controller
      name={name}
      control={control}
      render={({ field: c }) => (
        <NumericFormat
          name={c.name}
          getInputRef={c.ref}
          className={`form-control form-control-sm text-end ${invalid ? 'is-invalid' : ''}`}
          thousandSeparator=","
          decimalScale={0}
          allowNegative={false}
          inputMode="numeric"
          aria-label={ariaLabel}
          aria-invalid={invalid ? true : undefined}
          disabled={disabled}
          placeholder={placeholder}
          isAllowed={max === undefined ? undefined : (v) => v.floatValue === undefined || v.floatValue <= max}
          value={(c.value as number | '' | null) ?? ''}
          onValueChange={(v) => c.onChange(v.floatValue ?? (nullable ? null : ''))}
          onBlur={c.onBlur}
        />
      )}
    />
  );
}

function ReceiveForm({ po }: { po: ReceivablePo }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isDirty },
  } = useForm<Values>({
    resolver: zodResolver(receiveInputSchema as never) as Resolver<Values>,
    defaultValues: {
      tanggalReceive: todayWita(),
      ketReceive: '',
      poId: po.id,
      caraBayar: 'Cash',
      biayaLain: 0,
      ppn: 0,
      uangMuka: 0,
      items: po.items.map((i) => ({
        poDetailId: i.poDetailId,
        terima: i.order,
        hargaSatuan: i.hargaSatuan,
        diskon: 0,
        hargaJual: null,
      })),
    },
  });
  const allowLeave = useUnsavedChangesGuard(isDirty);

  const [items, biayaLain, ppn, uangMuka, caraBayar] = useWatch({
    control,
    name: ['items', 'biayaLain', 'ppn', 'uangMuka', 'caraBayar'],
  });
  const rowsNum = items.map((i) => ({
    terima: n(i.terima),
    hargaSatuan: n(i.hargaSatuan),
    diskon: n(i.diskon),
  }));
  const totals = receiveTotals(
    rowsNum.filter((r) => r.terima > 0),
    n(biayaLain),
    n(ppn),
  );
  const receivedCount = rowsNum.filter((r) => r.terima > 0).length;
  const sisa = Math.max(0, totals.totalNet - n(uangMuka));

  const save = useMutation({
    mutationFn: (v: Values) => api.post<ReceiveDetail>('/api/penerimaan', v),
    onSuccess: async (rv) => {
      allowLeave();
      notify.success(`${rv.nomorReceive} tersimpan. Stok ${rv.items.length} part bertambah.`);
      await Promise.all(
        [['receive'], ['po'], ['master-options'], ['parts'], ['kartu-stok'], ['home']].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
      navigate(receiveDetailPath(rv.id));
    },
    onError: (err) => {
      if (applyFieldErrors(err, setError)) {
        setFormError('Periksa kembali isian yang ditandai.');
        return;
      }
      setFormError(err instanceof ApiError ? err.message : 'Tidak dapat terhubung ke server');
    },
  });

  const onSubmit = handleSubmit(async (v) => {
    setFormError(null);
    const { default: Swal } = await import('sweetalert2');
    const ok = await Swal.fire({
      title: 'Simpan penerimaan?',
      html: `${po.poNumber} akan ditandai <b>diterima</b> dan tidak bisa diubah lagi.<br>Stok ${receivedCount} part bertambah. Total net <b>${formatRupiah(totals.totalNet)}</b>.`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Ya, simpan',
      cancelButtonText: 'Periksa lagi',
      confirmButtonColor: '#c8382b',
      reverseButtons: true,
    });
    if (ok.isConfirmed) save.mutate(v);
  });

  const itemErr = (i: number, f: keyof ItemValues) => errors.items?.[i]?.[f]?.message;
  const itemsErr =
    (errors.items as { message?: string; root?: { message?: string } } | undefined)?.message ??
    (errors.items as { root?: { message?: string } } | undefined)?.root?.message;
  const { ppn: ppnPersen, margin, configured } = po.setting;

  return (
    <form onSubmit={onSubmit} noValidate>
      {formError && (
        <div className="alert alert-danger d-flex align-items-center gap-2 py-2" role="alert">
          <i className="fa-solid fa-circle-exclamation" aria-hidden />
          {formError}
        </div>
      )}

      <div className="card master-card mb-3">
        <div className="card-header master-card-header">
          <span className="fw-semibold">Informasi penerimaan</span>
          <span className="small text-body-secondary">
            Nomor <span className="code-pill code-pill-muted">RV-xxx</span> dibuat otomatis
          </span>
        </div>
        <div className="card-body">
          <dl className="row g-3 po-summary mb-3">
            <div className="col-6 col-md-3">
              <dt>Nomor PO</dt>
              <dd>
                <Link to={poDetailPath(po.id)} className="code-pill text-decoration-none">
                  {po.poNumber}
                </Link>
              </dd>
            </div>
            <div className="col-6 col-md-3">
              <dt>Supplier</dt>
              <dd>{po.supplierName ?? '-'}</dd>
            </div>
            <div className="col-6 col-md-3">
              <dt>Tanggal PO</dt>
              <dd>{formatDateId(po.poDate)}</dd>
            </div>
            <div className="col-6 col-md-3">
              <dt>Keterangan PO</dt>
              <dd className="text-break">{po.poRemark || '-'}</dd>
            </div>
          </dl>
          <div className="row gx-4">
            <div className="col-12 col-md-4">
              <div className="mb-3">
                <FieldLabel htmlFor="tanggalReceive" label="Tanggal penerimaan" />
                <input
                  id="tanggalReceive"
                  type="date"
                  className={`form-control ${errors.tanggalReceive ? 'is-invalid' : ''}`}
                  min={po.poDate}
                  {...register('tanggalReceive')}
                />
                {errors.tanggalReceive && (
                  <div className="invalid-feedback">{errors.tanggalReceive.message}</div>
                )}
              </div>
            </div>
            <div className="col-12 col-md-8">
              <div className="mb-3">
                <FieldLabel htmlFor="ketReceive" label="Keterangan" />
                <input
                  id="ketReceive"
                  className={`form-control ${errors.ketReceive ? 'is-invalid' : ''}`}
                  maxLength={200}
                  placeholder="Mis. nomor faktur / surat jalan supplier"
                  autoComplete="off"
                  {...register('ketReceive')}
                />
                {errors.ketReceive && <div className="invalid-feedback">{errors.ketReceive.message}</div>}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="card master-card mb-3">
        <div className="card-header master-card-header">
          <span className="fw-semibold">Barang diterima</span>
          <span className="small text-body-secondary">
            Harga jual otomatis:{' '}
            <Link to="/pengaturan/ppn_margin_harga_jual" className="text-decoration-none">
              PPN {idNumber.format(ppnPersen)}% · margin {idNumber.format(margin)}%
            </Link>
          </span>
        </div>
        {!configured && (
          <div className="alert alert-warning rounded-0 border-start-0 border-end-0 mb-0 py-2 small">
            <i className="fa-solid fa-triangle-exclamation me-1" aria-hidden />
            PPN & margin belum diatur, jadi harga jual otomatis = harga beli. Isi harga jual manual bila
            perlu.
          </div>
        )}
        <div className="table-responsive">
          <table className="table table-sm align-middle mb-0 receive-table">
            <thead>
              <tr>
                <th>Part</th>
                <th className="text-end">Dipesan</th>
                <th className="text-end" style={{ width: 96 }}>
                  Diterima
                </th>
                <th className="text-end" style={{ width: 140 }}>
                  Harga beli
                </th>
                <th className="text-end" style={{ width: 120 }}>
                  Diskon (Rp)
                </th>
                <th className="text-end" style={{ width: 150 }}>
                  Harga jual
                </th>
                <th className="text-end">Sub total</th>
              </tr>
            </thead>
            <tbody>
              {po.items.map((it, i) => {
                const row = rowsNum[i]!;
                const skipped = row.terima === 0;
                const manual = items[i]?.hargaJual ?? null;
                const auto = hargaJualPenerimaan(row.hargaSatuan, ppnPersen, margin).hargaJual;
                const efektif = manual ?? auto;
                return (
                  <tr key={it.poDetailId} className={skipped ? 'receive-row-skipped' : undefined}>
                    <td>
                      <div>
                        {it.oidPart && <span className="code-pill me-2">{it.oidPart}</span>}
                        <span className="fw-medium">{it.partName ?? '(part tidak ditemukan)'}</span>
                      </div>
                      <div className="small text-body-secondary">
                        {it.satuan ?? '-'} · stok {idNumber.format(it.stokAkhir)}
                        {skipped ? (
                          <span className="ms-1 text-warning-emphasis">· tidak datang</span>
                        ) : (
                          <span className="ms-1 text-success">
                            → {idNumber.format(it.stokAkhir + row.terima)}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="text-end">{idNumber.format(it.order)}</td>
                    <td>
                      <NumInput
                        control={control}
                        name={`items.${i}.terima`}
                        invalid={!!itemErr(i, 'terima')}
                        ariaLabel={`Qty diterima ${it.partName}`}
                        max={it.order}
                      />
                      {itemErr(i, 'terima') && (
                        <div className="invalid-feedback d-block">{itemErr(i, 'terima')}</div>
                      )}
                    </td>
                    <td>
                      <NumInput
                        control={control}
                        name={`items.${i}.hargaSatuan`}
                        invalid={!!itemErr(i, 'hargaSatuan')}
                        disabled={skipped}
                        ariaLabel={`Harga beli ${it.partName}`}
                      />
                      {itemErr(i, 'hargaSatuan') && (
                        <div className="invalid-feedback d-block">{itemErr(i, 'hargaSatuan')}</div>
                      )}
                    </td>
                    <td>
                      <NumInput
                        control={control}
                        name={`items.${i}.diskon`}
                        invalid={!!itemErr(i, 'diskon')}
                        disabled={skipped}
                        ariaLabel={`Diskon ${it.partName}`}
                      />
                      {itemErr(i, 'diskon') && (
                        <div className="invalid-feedback d-block">{itemErr(i, 'diskon')}</div>
                      )}
                    </td>
                    <td>
                      <NumInput
                        control={control}
                        name={`items.${i}.hargaJual`}
                        nullable
                        disabled={skipped}
                        placeholder={auto.toLocaleString('en-US')}
                        ariaLabel={`Harga jual ${it.partName}`}
                      />
                      <div className="small text-end mt-1">
                        {manual === null ? (
                          <span className="text-body-secondary">otomatis</span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-link btn-sm p-0 small"
                            onClick={() => setValue(`items.${i}.hargaJual`, null, { shouldDirty: true })}
                          >
                            pakai otomatis
                          </button>
                        )}
                        {!skipped && efektif < row.hargaSatuan && (
                          <div className="text-danger">di bawah harga beli</div>
                        )}
                        {!skipped && efektif !== it.hargaJualSaatIni && (
                          <div className="text-body-secondary">
                            lama {idNumber.format(it.hargaJualSaatIni)}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="text-end text-nowrap fw-medium">
                      {skipped ? '—' : formatRupiah(receiveSubTotal(row.terima, row.hargaSatuan, row.diskon))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {itemsErr && <div className="alert alert-danger rounded-0 mb-0 py-2 small">{itemsErr}</div>}
        <div className="card-body small text-body-secondary pt-2">
          Ubah qty diterima menjadi 0 bila barang tidak datang. Harga jual kosong = dihitung otomatis dari
          harga beli + PPN + margin.
        </div>
      </div>

      <div className="card master-card mb-3">
        <div className="card-header master-card-header">
          <span className="fw-semibold">Pembayaran & ringkasan</span>
        </div>
        <div className="card-body">
          <div className="row g-4">
            <div className="col-12 col-lg-6">
              <span className="form-label fw-medium d-block">Cara bayar</span>
              <div className="btn-group mb-3" role="group" aria-label="Cara bayar">
                {(['Cash', 'Credit'] as const).map((cb) => (
                  <label
                    key={cb}
                    className={`btn ${caraBayar === cb ? 'btn-primary' : 'btn-outline-primary'}`}
                  >
                    <input
                      type="radio"
                      className="btn-check"
                      value={cb}
                      {...register('caraBayar', {
                        onChange: () => setValue('uangMuka', 0, { shouldValidate: true }),
                      })}
                    />
                    <i
                      className={`fa-solid ${cb === 'Cash' ? 'fa-money-bill-wave' : 'fa-file-invoice'} me-2`}
                    />
                    {cb}
                  </label>
                ))}
              </div>
              {caraBayar === 'Credit' ? (
                <div className="mb-2" style={{ maxWidth: 280 }}>
                  <label className="form-label fw-medium" htmlFor="uangMuka">
                    Uang muka <span className="text-body-secondary fw-normal small">(opsional)</span>
                  </label>
                  <div className="input-group">
                    <span className="input-group-text">Rp</span>
                    <NumInput
                      control={control}
                      name="uangMuka"
                      invalid={!!errors.uangMuka}
                      ariaLabel="Uang muka"
                    />
                  </div>
                  {errors.uangMuka && (
                    <div className="invalid-feedback d-block">{errors.uangMuka.message}</div>
                  )}
                  <div className="form-text">
                    Sisa hutang ke supplier: <strong>{formatRupiah(sisa)}</strong>
                  </div>
                </div>
              ) : (
                <p className="small text-body-secondary mb-0">Dibayar lunas saat barang diterima.</p>
              )}
            </div>
            <div className="col-12 col-lg-6">
              <table className="table table-sm table-borderless mb-0 receive-summary">
                <tbody>
                  <tr>
                    <th>Total barang ({receivedCount} item)</th>
                    <td className="text-end">{formatRupiah(totals.total)}</td>
                  </tr>
                  <tr>
                    <th className="align-middle">
                      <label htmlFor="biayaLain" className="mb-0">
                        Biaya lain-lain
                      </label>
                    </th>
                    <td style={{ width: 180 }}>
                      <NumInput
                        control={control}
                        name="biayaLain"
                        invalid={!!errors.biayaLain}
                        ariaLabel="Biaya lain-lain"
                      />
                    </td>
                  </tr>
                  <tr>
                    <th className="align-middle">
                      PPN (Rp)
                      {ppnPersen > 0 && (
                        <button
                          type="button"
                          className="btn btn-link btn-sm py-0 ms-1"
                          onClick={() =>
                            setValue('ppn', roundRupiah((totals.total * ppnPersen) / 100), {
                              shouldDirty: true,
                            })
                          }
                        >
                          isi {idNumber.format(ppnPersen)}%
                        </button>
                      )}
                    </th>
                    <td>
                      <NumInput control={control} name="ppn" invalid={!!errors.ppn} ariaLabel="PPN rupiah" />
                    </td>
                  </tr>
                  <tr className="receive-summary-total">
                    <th>Total net</th>
                    <td className="text-end">{formatRupiah(totals.totalNet)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <div className="card-footer master-card-footer">
          <Link to={RECEIVE_PATHS.list} className="btn btn-outline-secondary">
            Batal
          </Link>
          <button type="submit" className="btn btn-primary" disabled={save.isPending || receivedCount === 0}>
            {save.isPending ? (
              <>
                <span className="spinner-border spinner-border-sm me-2" aria-hidden />
                Menyimpan…
              </>
            ) : (
              <>
                <i className="fa-solid fa-check me-2" aria-hidden />
                Simpan Penerimaan
              </>
            )}
          </button>
        </div>
      </div>
    </form>
  );
}
