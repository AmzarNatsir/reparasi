import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Controller, useWatch, type Control, type FieldValues, type UseFormRegister } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';
import Select from 'react-select';
import { NumericFormat } from 'react-number-format';
import type { MasterOption } from '@reparasi/shared';
import { api } from '../../lib/api';

// Jenis field untuk form master generik.

interface FieldBase {
  name: string;
  label: string;
  /** Teks bantuan di bawah field. */
  help?: string;
  /** Default true. Field opsional tidak diberi tanda *. */
  required?: boolean;
  /** Lebar di layar md ke atas: 12 (penuh, default), 6 (setengah), atau 4 (sepertiga). */
  col?: 4 | 6 | 12;
  /**
   * Mode ubah: kembalikan alasan bila field dikunci (field ditampilkan nonaktif dengan alasannya),
   * mis. stok awal terkunci karena part sudah punya mutasi.
   */
  lockedWhen?: (row: never) => string | null;
}

export type FieldDef =
  | (FieldBase & {
      kind: 'text';
      maxLength: number;
      placeholder?: string;
      inputMode?: 'text' | 'email' | 'tel';
      /** Tampilkan huruf besar (mis. plat nomor; server juga menormalisasi). */
      uppercase?: boolean;
    })
  | (FieldBase & {
      kind: 'select';
      /** Endpoint opsi (mis. /api/common/brand/options) atau daftar opsi tetap (mis. tahun). */
      options: string | MasterOption[];
      /** Opsi bergantung pada field lain (mis. model per brand): ?param=<nilai field>. */
      dependsOn?: { field: string; param: string };
    })
  | (FieldBase & { kind: 'money'; placeholder?: string })
  | (FieldBase & { kind: 'switch'; onLabel: string; offLabel: string })
  | (FieldBase & { kind: 'number'; suffix?: string; placeholder?: string })
  | (FieldBase & { kind: 'textarea'; maxLength: number; rows?: number; placeholder?: string })
  /** Gambar: diunggah terpisah SETELAH data tersimpan (endpoint `${api}/:id/gambar`). */
  | (FieldBase & { kind: 'image'; urlOf: (row: never) => string | null; maxBytes: number })
  /** Hanya tampilan (tidak dikirim), mis. stok saat ini. */
  | (FieldBase & { kind: 'info'; render: (row: never | null) => ReactNode });

export const optionKeys = (endpoint: string, param?: string) =>
  ['master-options', endpoint, param ?? ''] as const;

export function FieldLabel({
  htmlFor,
  label,
  required = true,
}: {
  htmlFor: string;
  label: string;
  required?: boolean;
}) {
  return (
    <label className="form-label fw-medium" htmlFor={htmlFor}>
      {label}{' '}
      {required ? (
        <>
          <span className="text-danger" aria-hidden>
            *
          </span>
          <span className="visually-hidden">(wajib)</span>
        </>
      ) : (
        <span className="text-body-secondary fw-normal small">(opsional)</span>
      )}
    </label>
  );
}

export function TextField({
  field,
  register,
  control,
  error,
  autoFocus,
}: {
  field: Extract<FieldDef, { kind: 'text' }>;
  register: UseFormRegister<FieldValues>;
  control: Control<FieldValues>;
  error?: string;
  autoFocus?: boolean;
}) {
  const value = useWatch({ control, name: field.name }) as unknown;
  const length = typeof value === 'string' ? value.length : 0;
  const helpId = `${field.name}-help`;
  return (
    <div className="mb-4">
      <FieldLabel htmlFor={field.name} label={field.label} required={field.required} />
      <input
        id={field.name}
        type={field.inputMode === 'email' ? 'email' : field.inputMode === 'tel' ? 'tel' : 'text'}
        inputMode={field.inputMode}
        className={`form-control ${field.uppercase ? 'text-uppercase' : ''} ${error ? 'is-invalid' : ''}`}
        maxLength={field.maxLength}
        placeholder={field.placeholder}
        autoFocus={autoFocus}
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={helpId}
        {...register(field.name)}
      />
      {error && <div className="invalid-feedback">{error}</div>}
      <div id={helpId} className="form-text d-flex gap-2">
        <span className="me-auto">{field.help}</span>
        <span className={length >= field.maxLength ? 'text-warning-emphasis' : ''}>
          {length}/{field.maxLength}
        </span>
      </div>
    </div>
  );
}

const optionLabel = (o: MasterOption) => (o.code ? `${o.code} · ${o.label}` : o.label);

/**
 * Dropdown yang bisa dicari (react-select). DIKONTROL lewat Controller: opsi dimuat async,
 * jadi nilai form (mode ubah) tetap terpilih setelah opsi tiba.
 */
export function SelectField({
  field,
  control,
  error,
  parentLabel,
  onChanged,
}: {
  field: Extract<FieldDef, { kind: 'select' }>;
  control: Control<FieldValues>;
  error?: string;
  parentLabel?: string;
  /** Dipanggil saat pengguna mengganti pilihan (untuk mengosongkan field turunan). */
  onChanged: () => void;
}) {
  const dependValue = useWatch({ control, name: field.dependsOn?.field ?? '__none__' }) as unknown;
  const param = field.dependsOn ? String(dependValue ?? '') : undefined;
  const waiting = field.dependsOn !== undefined && !param;
  const endpoint = typeof field.options === 'string' ? field.options : null;
  const remote = useQuery({
    queryKey: optionKeys(endpoint ?? '', param),
    queryFn: () =>
      api.get<MasterOption[]>(endpoint!, field.dependsOn ? { [field.dependsOn.param]: param } : undefined),
    enabled: endpoint !== null && !waiting,
  });
  const options = endpoint === null ? (field.options as MasterOption[]) : (remote.data ?? []);
  const loading = endpoint !== null && !waiting && remote.isPending;
  const empty = !waiting && !loading && options.length === 0;
  const helpId = `${field.name}-help`;

  let placeholder = `Cari ${field.label.toLowerCase()}…`;
  if (waiting) placeholder = `Pilih ${parentLabel ?? 'data sebelumnya'} terlebih dahulu`;
  else if (loading) placeholder = 'Memuat pilihan…';
  else if (empty) placeholder = `Belum ada ${field.label.toLowerCase()}`;

  return (
    <div className="mb-4">
      <FieldLabel htmlFor={field.name} label={field.label} required={field.required} />
      <Controller
        name={field.name}
        control={control}
        render={({ field: c }) => (
          <Select<MasterOption, false>
            inputId={field.name}
            instanceId={field.name}
            name={c.name}
            ref={c.ref}
            className={`rs-field ${error ? 'is-invalid' : ''}`}
            classNamePrefix="rs"
            options={options}
            value={options.find((o) => String(o.id) === String(c.value)) ?? null}
            getOptionValue={(o) => String(o.id)}
            getOptionLabel={optionLabel}
            onChange={(o) => {
              c.onChange(o ? o.id : '');
              onChanged();
            }}
            onBlur={c.onBlur}
            isDisabled={waiting || loading || empty}
            isLoading={loading}
            isClearable={!field.dependsOn}
            placeholder={placeholder}
            noOptionsMessage={() => 'Tidak ada yang cocok'}
            aria-invalid={error ? true : undefined}
            aria-describedby={helpId}
          />
        )}
      />
      {error && <div className="invalid-feedback">{error}</div>}
      <div id={helpId} className="form-text">
        {remote.isError ? (
          <span className="text-danger">{remote.error.message}</span>
        ) : empty && parentLabel ? (
          `${parentLabel} ini belum punya ${field.label.toLowerCase()}.`
        ) : (
          field.help
        )}
      </div>
    </div>
  );
}

/** Input rupiah dengan pemisah ribuan koma (BR-02); nilai form berupa angka. */
export function MoneyField({
  field,
  control,
  error,
}: {
  field: Extract<FieldDef, { kind: 'money' }>;
  control: Control<FieldValues>;
  error?: string;
}) {
  const helpId = `${field.name}-help`;
  return (
    <div className="mb-4">
      <FieldLabel htmlFor={field.name} label={field.label} required={field.required} />
      <div className={`input-group ${error ? 'has-validation' : ''}`}>
        <span className="input-group-text">Rp</span>
        <Controller
          name={field.name}
          control={control}
          render={({ field: c }) => (
            <NumericFormat
              id={field.name}
              name={c.name}
              getInputRef={c.ref}
              className={`form-control text-end ${error ? 'is-invalid' : ''}`}
              thousandSeparator=","
              decimalScale={0}
              allowNegative={false}
              inputMode="numeric"
              placeholder={field.placeholder}
              value={(c.value as number | string | null | undefined) ?? ''}
              onValueChange={(v) => c.onChange(v.floatValue ?? '')}
              onBlur={c.onBlur}
              aria-invalid={error ? true : undefined}
              aria-describedby={helpId}
            />
          )}
        />
        {error && <div className="invalid-feedback">{error}</div>}
      </div>
      <div id={helpId} className="form-text">
        {field.help}
      </div>
    </div>
  );
}

/** Status aktif/nonaktif (nilai form boolean). */
export function SwitchField({
  field,
  control,
}: {
  field: Extract<FieldDef, { kind: 'switch' }>;
  control: Control<FieldValues>;
}) {
  return (
    <div className="mb-4">
      <span className="form-label fw-medium d-block">{field.label}</span>
      <Controller
        name={field.name}
        control={control}
        render={({ field: c }) => (
          <div className="form-check form-switch">
            <input
              id={field.name}
              className="form-check-input"
              type="checkbox"
              role="switch"
              ref={c.ref}
              checked={Boolean(c.value)}
              onChange={(e) => c.onChange(e.target.checked)}
              onBlur={c.onBlur}
            />
            <label className="form-check-label" htmlFor={field.name}>
              {c.value ? field.onLabel : field.offLabel}
            </label>
          </div>
        )}
      />
      {field.help && <div className="form-text">{field.help}</div>}
    </div>
  );
}

/** Bilangan bulat (mis. stok) dengan satuan opsional; bisa dikunci di mode ubah. */
export function NumberField({
  field,
  control,
  error,
  lockedReason,
}: {
  field: Extract<FieldDef, { kind: 'number' }>;
  control: Control<FieldValues>;
  error?: string;
  lockedReason?: string | null;
}) {
  const helpId = `${field.name}-help`;
  return (
    <div className="mb-4">
      <FieldLabel htmlFor={field.name} label={field.label} required={field.required} />
      <div className={`input-group ${error ? 'has-validation' : ''}`}>
        <Controller
          name={field.name}
          control={control}
          render={({ field: c }) => (
            <NumericFormat
              id={field.name}
              name={c.name}
              getInputRef={c.ref}
              className={`form-control text-end ${error ? 'is-invalid' : ''}`}
              thousandSeparator=","
              decimalScale={0}
              allowNegative={false}
              inputMode="numeric"
              placeholder={field.placeholder}
              disabled={Boolean(lockedReason)}
              value={(c.value as number | string | null | undefined) ?? ''}
              onValueChange={(v) => c.onChange(v.floatValue ?? '')}
              onBlur={c.onBlur}
              aria-invalid={error ? true : undefined}
              aria-describedby={helpId}
            />
          )}
        />
        {field.suffix && <span className="input-group-text">{field.suffix}</span>}
        {error && <div className="invalid-feedback">{error}</div>}
      </div>
      <div id={helpId} className="form-text">
        {lockedReason ? (
          <span className="text-body-secondary">
            <i className="fa-solid fa-lock me-1" aria-hidden />
            {lockedReason}
          </span>
        ) : (
          field.help
        )}
      </div>
    </div>
  );
}

export function TextareaField({
  field,
  register,
  control,
  error,
}: {
  field: Extract<FieldDef, { kind: 'textarea' }>;
  register: UseFormRegister<FieldValues>;
  control: Control<FieldValues>;
  error?: string;
}) {
  const value = useWatch({ control, name: field.name }) as unknown;
  const length = typeof value === 'string' ? value.length : 0;
  const helpId = `${field.name}-help`;
  return (
    <div className="mb-4">
      <FieldLabel htmlFor={field.name} label={field.label} required={field.required} />
      <textarea
        id={field.name}
        rows={field.rows ?? 3}
        className={`form-control ${error ? 'is-invalid' : ''}`}
        maxLength={field.maxLength}
        placeholder={field.placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={helpId}
        {...register(field.name)}
      />
      {error && <div className="invalid-feedback">{error}</div>}
      <div id={helpId} className="form-text d-flex gap-2">
        <span className="me-auto">{field.help}</span>
        <span>
          {length}/{field.maxLength}
        </span>
      </div>
    </div>
  );
}

/** Pilihan gambar (pratinjau + validasi di browser). Nilai disimpan di state halaman, bukan di form. */
export interface ImageChoice {
  /** File baru yang akan diunggah setelah simpan. */
  file: File | null;
  /** Mode ubah: hapus gambar yang sekarang. */
  remove: boolean;
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

export function ImageField({
  field,
  currentUrl,
  value,
  onChange,
  error,
}: {
  field: Extract<FieldDef, { kind: 'image' }>;
  currentUrl: string | null;
  value: ImageChoice;
  onChange: (v: ImageChoice) => void;
  error?: string;
}) {
  const [localError, setLocalError] = useState<string | null>(null);

  // URL pratinjau dibuat dari file terpilih dan dilepas lagi saat file berganti / komponen hilang.
  const preview = useMemo(() => (value.file ? URL.createObjectURL(value.file) : null), [value.file]);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  const shown = preview ?? (value.remove ? null : currentUrl);
  const maxMb = Math.round(field.maxBytes / 1024 / 1024);

  return (
    <div className="mb-4">
      <FieldLabel htmlFor={field.name} label={field.label} required={false} />
      <div className="d-flex flex-wrap gap-3 align-items-start">
        <div className="image-preview" aria-live="polite">
          {shown ? (
            <img src={shown} alt={`Pratinjau ${field.label.toLowerCase()}`} />
          ) : (
            <i className="fa-regular fa-image fa-2x text-body-tertiary" aria-hidden />
          )}
        </div>
        <div className="flex-grow-1 min-w-0">
          <input
            id={field.name}
            type="file"
            accept={IMAGE_TYPES.join(',')}
            className={`form-control ${error || localError ? 'is-invalid' : ''}`}
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              setLocalError(null);
              if (file && !IMAGE_TYPES.includes(file.type)) {
                setLocalError('File harus berupa gambar JPG, PNG, WEBP, atau GIF');
                e.target.value = '';
                return;
              }
              if (file && file.size > field.maxBytes) {
                setLocalError(`Ukuran gambar maksimal ${maxMb} MB`);
                e.target.value = '';
                return;
              }
              onChange({ file, remove: false });
            }}
          />
          {(error || localError) && <div className="invalid-feedback">{error ?? localError}</div>}
          <div className="form-text">
            JPG, PNG, WEBP, atau GIF, maksimal {maxMb} MB. {field.help}
          </div>
          {currentUrl && !value.file && (
            <div className="form-check mt-2">
              <input
                id={`${field.name}-remove`}
                type="checkbox"
                className="form-check-input"
                checked={value.remove}
                onChange={(e) => onChange({ file: null, remove: e.target.checked })}
              />
              <label className="form-check-label small" htmlFor={`${field.name}-remove`}>
                Hapus gambar saat ini
              </label>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function InfoField({ field, row }: { field: Extract<FieldDef, { kind: 'info' }>; row: unknown }) {
  return (
    <div className="mb-4">
      <span className="form-label fw-medium d-block">{field.label}</span>
      <div className="form-control-plaintext py-1">{field.render((row ?? null) as never)}</div>
      {field.help && <div className="form-text mt-0">{field.help}</div>}
    </div>
  );
}
