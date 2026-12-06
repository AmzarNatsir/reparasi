import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useForm, type FieldValues, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import type { ZodType } from 'zod';
import type { MasterUsage } from '@reparasi/shared';
import { describeUsage, formatDateTimeId } from '@reparasi/shared';
import { api, ApiError } from '../../lib/api';
import { applyFieldErrors, confirmDelete, notify } from '../../lib/notify';
import { Breadcrumb } from '../../components/Breadcrumb';
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard';
import { ServerDataTable } from '../../components/ServerDataTable';

// ---------------------------------------------------------------------------------------------
// Konfigurasi satu master. Satu set halaman generik untuk semua master (FR-COM-01..07), dengan
// URL sama seperti aplikasi lama: /common/x, /common/xCreate, /common/xEdit/:id, /common/xShow/:id.
// ---------------------------------------------------------------------------------------------

import {
  ImageField,
  InfoField,
  MoneyField,
  NumberField,
  SelectField,
  SwitchField,
  TextareaField,
  TextField,
  type FieldDef,
  type ImageChoice,
} from './MasterFields';
export type { FieldDef };

import type { MasterPaths } from './masterPaths';

/** "/customer/edit/:id" + 5 -> "/customer/edit/5" */
export const pathOf = (pattern: string, id: number) => pattern.replace(':id', String(id));

export interface MasterRow {
  id: number;
  createdAt: string | null;
  updatedAt: string | null;
  /** Pemakaian oleh data lain (dari API). Data yang dipakai tidak bisa dihapus. */
  usage: MasterUsage;
}

/** Alasan data tidak bisa dihapus, atau null jika boleh. */
function deleteBlockReason<T extends MasterRow>(config: MasterPageConfig<T>, row: T): string | null {
  if (row.usage.total > 0) return `Masih dipakai oleh ${describeUsage(row.usage)}`;
  return config.cannotDelete?.(row) ?? null;
}

/** Badge jumlah pemakaian di daftar; detailnya di tooltip. */
function UsageBadge({ usage }: { usage: MasterUsage }) {
  if (usage.total === 0) return <span className="text-body-secondary small">Belum dipakai</span>;
  return (
    <span className="badge usage-badge" title={`Dipakai oleh ${describeUsage(usage)}`}>
      <i className="fa-solid fa-link me-1" aria-hidden />
      {usage.total.toLocaleString('id-ID')}
      <span className="visually-hidden"> data: {describeUsage(usage)}</span>
    </span>
  );
}

export interface MasterPageConfig<T extends MasterRow = MasterRow> {
  key: string;
  title: string;
  /** Ikon Font Awesome, mis. "fa-solid fa-tag". */
  icon: string;
  /** /api/common/brand */
  api: string;
  /** URL halaman (sama dengan aplikasi lama). `edit` dan `show` memakai placeholder `:id`. */
  paths: MasterPaths;
  /** Grup menu di breadcrumb (default "Data Master"). */
  section?: string;
  /** Prefix kode (mis. "BR-") bila kode dibuat otomatis. */
  codePrefix?: string;
  codeOf?: (row: T) => string;
  nameOf: (row: T) => string;
  columns: { header: string; cell: (row: T) => ReactNode }[];
  fields: FieldDef[];
  schema: ZodType<FieldValues>;
  defaults: Record<string, unknown>;
  toForm: (row: T) => Record<string, unknown>;
  details: { label: string; value: (row: T) => ReactNode }[];
  searchPlaceholder: string;
  /** Alasan tombol hapus dinonaktifkan (mis. rak masih dipakai). */
  cannotDelete?: (row: T) => string | null;
  /** Tombol tambahan di header halaman detail (mis. "Kartu Stok"). */
  showActions?: (row: T) => ReactNode;
  /** Konten tambahan di halaman detail, di bawah kartu informasi (mis. gambar). */
  showExtra?: (row: T) => ReactNode;
}

const keys = {
  all: (k: string) => ['master', k] as const,
  list: (k: string) => ['master', k, 'list'] as const,
  detail: (k: string, id: number) => ['master', k, 'detail', id] as const,
  options: (endpoint: string, param?: string) => ['master-options', endpoint, param ?? ''] as const,
};

function useRowId(): number | null {
  const { id } = useParams();
  const n = Number(id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function useMasterRow<T extends MasterRow>(config: MasterPageConfig<T>, id: number | null) {
  return useQuery({
    queryKey: keys.detail(config.key, id ?? 0),
    queryFn: () => api.get<T>(`${config.api}/${id}`),
    enabled: id !== null,
  });
}

function useInvalidateMaster(config: { key: string }) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: keys.all(config.key) }),
      queryClient.invalidateQueries({ queryKey: ['master-options'] }),
    ]);
}

/** Hapus dengan konfirmasi; dipakai di daftar dan detail. */
function useDeleteMaster<T extends MasterRow>(config: MasterPageConfig<T>, onDeleted?: () => void) {
  const invalidate = useInvalidateMaster(config);
  const mutation = useMutation({
    mutationFn: (id: number) => api.delete<{ message: string }>(`${config.api}/${id}`),
    onSuccess: async (res) => {
      notify.success(res.message);
      await invalidate();
      onDeleted?.();
    },
    onError: notify.error,
  });
  const ask = async (row: T) => {
    if (await confirmDelete(`${config.title} "${config.nameOf(row)}"`)) mutation.mutate(row.id);
  };
  return { ask, isPending: mutation.isPending };
}

// --- Bagian bersama -----------------------------------------------------------------------------
type HeaderConfig = Pick<MasterPageConfig, 'title' | 'paths' | 'icon' | 'section'>;
function MasterHeader({
  config,
  title,
  crumb,
  actions,
  meta,
}: {
  config: HeaderConfig;
  title: ReactNode;
  crumb?: string;
  actions?: ReactNode;
  meta?: ReactNode;
}) {
  return (
    <div className="master-header">
      <Breadcrumb
        items={[
          { label: config.section ?? 'Data Master' },
          { label: config.title, to: crumb ? config.paths.list : undefined },
          ...(crumb ? [{ label: crumb }] : []),
        ]}
      />
      <div className="d-flex flex-wrap align-items-center gap-3">
        <div className="master-icon" aria-hidden>
          <i className={config.icon} />
        </div>
        <div className="me-auto min-w-0">
          <h1 className="h4 mb-0 text-truncate">{title}</h1>
          {meta && <div className="text-body-secondary small">{meta}</div>}
        </div>
        {actions && <div className="d-flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

function CodePill({ code, muted }: { code: string; muted?: boolean }) {
  return <span className={`code-pill ${muted ? 'code-pill-muted' : ''}`}>{code}</span>;
}

/** Tampilan saat data tidak ditemukan / gagal dimuat. */
function NotFoundCard({ config, message }: { config: HeaderConfig; message: string }) {
  return (
    <div className="master-page">
      <MasterHeader config={config} title={config.title} crumb="Tidak ditemukan" />
      <div className="card master-card">
        <div className="card-body text-center py-5">
          <i className="fa-regular fa-folder-open fa-2x text-body-tertiary mb-3" aria-hidden />
          <p className="mb-3">{message}</p>
          <Link to={config.paths.list} className="btn btn-outline-secondary">
            <i className="fa-solid fa-arrow-left me-1" aria-hidden /> Kembali ke daftar {config.title}
          </Link>
        </div>
      </div>
    </div>
  );
}

function SkeletonLines({ rows }: { rows: number }) {
  return (
    <div className="placeholder-glow" aria-busy="true" aria-label="Memuat data">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="mb-4">
          <span className="placeholder col-3 mb-2 rounded" />
          <span className="placeholder col-12 rounded" style={{ height: '2.35rem', display: 'block' }} />
        </div>
      ))}
    </div>
  );
}

// --- Daftar -----------------------------------------------------------------------------------
export function MasterListPage<T extends MasterRow>({ config }: { config: MasterPageConfig<T> }) {
  const remove = useDeleteMaster(config);

  const columns = useMemo<ColumnDef<T, unknown>[]>(
    () => [
      ...config.columns.map((c, i): ColumnDef<T, unknown> => ({
        id: `c${i}`,
        header: c.header,
        cell: ({ row }) => c.cell(row.original),
      })),
      {
        id: 'dipakai',
        header: 'Dipakai',
        cell: ({ row }) => <UsageBadge usage={row.original.usage} />,
      },
      {
        id: 'aksi',
        header: () => <span className="visually-hidden">Aksi</span>,
        cell: ({ row }) => {
          const r = row.original;
          const blocked = deleteBlockReason(config, r);
          return (
            <div className="d-flex gap-1 justify-content-end">
              <Link
                className="btn btn-success btn-sm"
                to={`${pathOf(config.paths.show, r.id)}`}
                title="Lihat"
              >
                <i className="fa fa-eye" aria-hidden />
                <span className="visually-hidden">Lihat</span>
              </Link>
              <Link className="btn btn-primary btn-sm" to={`${pathOf(config.paths.edit, r.id)}`} title="Ubah">
                <i className="fa fa-edit" aria-hidden />
                <span className="visually-hidden">Ubah</span>
              </Link>
              {/* Pembungkus: tombol disabled tidak menerima hover, jadi tooltip alasan dipasang di span. */}
              <span className="d-inline-block" title={blocked ? `Tidak bisa dihapus: ${blocked}` : 'Hapus'}>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={remove.isPending || blocked !== null}
                  aria-label={blocked ? `Hapus (tidak bisa: ${blocked})` : 'Hapus'}
                  onClick={() => remove.ask(r)}
                >
                  <i className="fa fa-times" aria-hidden />
                </button>
              </span>
            </div>
          );
        },
      },
    ],
    [config, remove],
  );

  return (
    <>
      <MasterHeader
        config={config}
        title={config.title}
        actions={
          <Link to={config.paths.create} className="btn btn-primary btn-sm">
            <i className="fa fa-plus me-1" aria-hidden /> Tambah {config.title}
          </Link>
        }
      />
      <ServerDataTable
        queryKey={keys.list(config.key)}
        endpoint={config.api}
        columns={columns}
        searchPlaceholder={config.searchPlaceholder}
      />
    </>
  );
}

// --- Tambah / Ubah ----------------------------------------------------------------------------
interface SavedNotice {
  id: number;
  code: string | null;
  name: string;
}

export function MasterFormPage<T extends MasterRow>({
  config,
  mode,
}: {
  config: MasterPageConfig<T>;
  mode: 'create' | 'edit';
}) {
  const id = useRowId();
  const navigate = useNavigate();
  const invalidate = useInvalidateMaster(config);
  const row = useMasterRow(config, mode === 'edit' ? id : null);
  const [saved, setSaved] = useState<SavedNotice | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    setFocus,
    control,
    formState: { errors, isDirty },
  } = useForm<FieldValues>({
    // Schema generik per master; tipe input/output zod tidak bisa disimpulkan di sini.
    resolver: zodResolver(config.schema as never) as Resolver<FieldValues>,
    defaultValues: config.defaults,
  });

  useEffect(() => {
    if (row.data) reset(config.toForm(row.data));
  }, [row.data, reset, config]);

  const firstField = config.fields[0]?.name;

  /** Field yang bergantung pada field lain dikosongkan bila induknya diganti (mis. brand -> model). */
  const clearDependents = (parent: string) => {
    for (const f of config.fields) {
      if (f.kind === 'select' && f.dependsOn?.field === parent) setValue(f.name, '', { shouldDirty: true });
    }
  };

  // Gambar (bila ada field kind 'image') diunggah SETELAH data tersimpan, lewat endpoint terpisah.
  const imageField = config.fields.find((f): f is Extract<FieldDef, { kind: 'image' }> => f.kind === 'image');
  const [image, setImage] = useState<ImageChoice>({ file: null, remove: false });
  const imageDirty = image.file !== null || image.remove;

  const allowLeave = useUnsavedChangesGuard(isDirty || imageDirty);

  const save = useMutation({
    mutationFn: async (values: FieldValues) => {
      const saved =
        mode === 'create'
          ? await api.post<T>(config.api, values)
          : await api.put<T>(`${config.api}/${id}`, values);
      if (!imageField) return saved;
      try {
        if (image.file)
          return await api.upload<T>(
            `${config.api}/${saved.id}/${imageField.name}`,
            imageField.name,
            image.file,
          );
        if (image.remove) return await api.delete<T>(`${config.api}/${saved.id}/${imageField.name}`);
      } catch (err) {
        // Data sudah tersimpan; laporkan gagal unggah tanpa membatalkan simpan.
        notify.error(
          new Error(
            `Data tersimpan, tetapi gambar gagal diproses: ${err instanceof Error ? err.message : err}`,
          ),
        );
      }
      return saved;
    },
    onSuccess: async (result) => {
      await invalidate();
      setImage({ file: null, remove: false });
      if (mode === 'create') {
        // Sama seperti aplikasi lama: tetap di form tambah agar bisa input berikutnya.
        const code = config.codeOf ? config.codeOf(result) : null;
        notify.success(`${config.title}${code ? ` ${code}` : ''} berhasil disimpan`);
        setSaved({ id: result.id, code, name: config.nameOf(result) });
        reset(config.defaults);
        if (firstField) setTimeout(() => setFocus(firstField), 0);
      } else {
        notify.success(`${config.title} berhasil diperbarui`);
        allowLeave();
        navigate(`${pathOf(config.paths.show, result.id)}`);
      }
    },
    onError: (err) => {
      if (applyFieldErrors(err, setError)) return;
      setFormError(err instanceof ApiError ? err.message : 'Tidak dapat terhubung ke server');
    },
  });

  if (mode === 'edit' && (id === null || row.isError)) {
    return (
      <NotFoundCard config={config} message={row.error?.message ?? `${config.title} tidak ditemukan.`} />
    );
  }

  const loadingRow = mode === 'edit' && row.isPending;
  const err = (name: string) => errors[name]?.message as string | undefined;
  const labelOf = (name: string) => config.fields.find((f) => f.name === name)?.label;
  const editCode = mode === 'edit' && row.data && config.codeOf ? config.codeOf(row.data) : null;

  return (
    <div className="master-page">
      <MasterHeader
        config={config}
        crumb={mode === 'create' ? 'Tambah' : 'Ubah'}
        title={
          mode === 'create'
            ? `Tambah ${config.title}`
            : row.data
              ? config.nameOf(row.data)
              : `Ubah ${config.title}`
        }
        meta={
          mode === 'edit'
            ? `Ubah data ${config.title.toLowerCase()}`
            : `Data ${config.title.toLowerCase()} baru`
        }
      />

      <form
        className="card master-card"
        onSubmit={handleSubmit((v) => {
          setFormError(null);
          setSaved(null);
          save.mutate(v);
        })}
        noValidate
      >
        <div className="card-header master-card-header">
          <span className="fw-semibold">Informasi {config.title}</span>
          {config.codePrefix &&
            (mode === 'create' ? (
              <span className="small text-body-secondary">
                Kode <CodePill code={`${config.codePrefix}xxx`} muted /> dibuat otomatis
              </span>
            ) : (
              editCode && (
                <span className="small text-body-secondary">
                  Kode <CodePill code={editCode} />
                </span>
              )
            ))}
        </div>

        <div className="card-body">
          {saved && (
            <div className="alert alert-success d-flex flex-wrap align-items-center gap-2 py-2" role="status">
              <i className="fa-solid fa-circle-check" aria-hidden />
              <span className="me-auto">
                {saved.code && <CodePill code={saved.code} />} <strong>{saved.name}</strong> tersimpan.
                Silakan isi data berikutnya.
              </span>
              <Link to={`${pathOf(config.paths.show, saved.id)}`} className="alert-link small">
                Lihat detail
              </Link>
            </div>
          )}
          {formError && (
            <div className="alert alert-danger d-flex align-items-center gap-2 py-2" role="alert">
              <i className="fa-solid fa-circle-exclamation" aria-hidden />
              {formError}
            </div>
          )}

          {loadingRow ? (
            <SkeletonLines rows={config.fields.length} />
          ) : (
            <div className="row gx-4">
              {config.fields.map((f, i) => (
                <div
                  key={f.name}
                  className={f.col === 6 ? 'col-12 col-md-6' : f.col === 4 ? 'col-12 col-md-4' : 'col-12'}
                >
                  {f.kind === 'text' ? (
                    <TextField
                      field={f}
                      register={register}
                      control={control}
                      error={err(f.name)}
                      autoFocus={i === 0}
                    />
                  ) : f.kind === 'select' ? (
                    <SelectField
                      field={f}
                      control={control}
                      error={err(f.name)}
                      parentLabel={f.dependsOn ? labelOf(f.dependsOn.field) : undefined}
                      onChanged={() => clearDependents(f.name)}
                    />
                  ) : f.kind === 'money' ? (
                    <MoneyField field={f} control={control} error={err(f.name)} />
                  ) : f.kind === 'number' ? (
                    <NumberField
                      field={f}
                      control={control}
                      error={err(f.name)}
                      lockedReason={
                        mode === 'edit' && row.data && f.lockedWhen ? f.lockedWhen(row.data as never) : null
                      }
                    />
                  ) : f.kind === 'textarea' ? (
                    <TextareaField field={f} register={register} control={control} error={err(f.name)} />
                  ) : f.kind === 'image' ? (
                    <ImageField
                      field={f}
                      currentUrl={mode === 'edit' && row.data ? f.urlOf(row.data as never) : null}
                      value={image}
                      onChange={setImage}
                    />
                  ) : f.kind === 'info' ? (
                    <InfoField field={f} row={mode === 'edit' ? (row.data ?? null) : null} />
                  ) : (
                    <SwitchField field={f} control={control} />
                  )}
                </div>
              ))}
            </div>
          )}
          <p className="small text-body-secondary mb-0">
            <span className="text-danger">*</span> wajib diisi
          </p>
        </div>

        <div className="card-footer master-card-footer">
          <Link
            to={mode === 'edit' && id ? `${pathOf(config.paths.show, id)}` : config.paths.list}
            className="btn btn-outline-secondary"
          >
            Batal
          </Link>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={save.isPending || loadingRow || (mode === 'edit' && !isDirty && !imageDirty)}
          >
            {save.isPending ? (
              <>
                <span className="spinner-border spinner-border-sm me-2" aria-hidden />
                Menyimpan…
              </>
            ) : (
              <>
                <i className="fa-solid fa-floppy-disk me-2" aria-hidden />
                {mode === 'create' ? 'Simpan' : 'Simpan Perubahan'}
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

// --- Lihat ------------------------------------------------------------------------------------
export function MasterShowPage<T extends MasterRow>({ config }: { config: MasterPageConfig<T> }) {
  const id = useRowId();
  const navigate = useNavigate();
  const row = useMasterRow(config, id);
  const remove = useDeleteMaster(config, () => navigate(config.paths.list));

  if (id === null || row.isError) {
    return (
      <NotFoundCard config={config} message={row.error?.message ?? `${config.title} tidak ditemukan.`} />
    );
  }

  const r = row.data;
  const blocked = r ? deleteBlockReason(config, r) : null;
  const code = r && config.codeOf ? config.codeOf(r) : null;

  return (
    <div className="master-page">
      <MasterHeader
        config={config}
        crumb="Detail"
        title={r ? config.nameOf(r) : `Detail ${config.title}`}
        meta={code ? <CodePill code={code} /> : `Detail ${config.title.toLowerCase()}`}
        actions={
          r && (
            <>
              {config.showActions?.(r)}
              <Link to={`${pathOf(config.paths.edit, r.id)}`} className="btn btn-primary btn-sm">
                <i className="fa fa-edit me-1" aria-hidden /> Ubah
              </Link>
            </>
          )
        }
      />

      <div className="card master-card">
        <div className="card-header master-card-header">
          <span className="fw-semibold">Informasi {config.title}</span>
        </div>
        <div className="card-body">
          {!r ? (
            <SkeletonLines rows={config.details.length} />
          ) : (
            <dl className="detail-grid mb-0">
              {config.details.map((d) => (
                <div key={d.label} className="detail-item">
                  <dt>{d.label}</dt>
                  <dd>{d.value(r)}</dd>
                </div>
              ))}
              <div className="detail-item">
                <dt>Dipakai oleh</dt>
                <dd>
                  {r.usage.total === 0 ? (
                    <span className="text-body-secondary fw-normal">Belum dipakai data lain</span>
                  ) : (
                    <ul className="list-unstyled mb-0">
                      {r.usage.items.map((u) => (
                        <li key={u.label}>
                          {u.count.toLocaleString('id-ID')} {u.label}
                        </li>
                      ))}
                    </ul>
                  )}
                </dd>
              </div>
            </dl>
          )}
        </div>
        {r && (
          <div className="card-footer master-card-footer justify-content-between">
            <div className="small text-body-secondary d-flex flex-column flex-sm-row gap-sm-3">
              <span>
                <i className="fa-regular fa-calendar-plus me-1" aria-hidden />
                Dibuat {formatDateTimeId(r.createdAt)}
              </span>
              {r.updatedAt && r.updatedAt !== r.createdAt && (
                <span>
                  <i className="fa-regular fa-pen-to-square me-1" aria-hidden />
                  Diperbarui {formatDateTimeId(r.updatedAt)}
                </span>
              )}
            </div>
            <div className="d-flex gap-2">
              <Link to={config.paths.list} className="btn btn-outline-secondary btn-sm">
                Kembali
              </Link>
              <span className="d-inline-block" title={blocked ? `Tidak bisa dihapus: ${blocked}` : undefined}>
                <button
                  type="button"
                  className="btn btn-outline-danger btn-sm"
                  disabled={remove.isPending || blocked !== null}
                  onClick={() => remove.ask(r)}
                >
                  <i className="fa-solid fa-trash-can me-1" aria-hidden /> Hapus
                </button>
              </span>
            </div>
          </div>
        )}
      </div>
      {r && config.showExtra?.(r)}
      {blocked && (
        <div className="alert alert-light border d-flex gap-2 align-items-start small mt-3 mb-0" role="note">
          <i className="fa-solid fa-lock mt-1 text-body-secondary" aria-hidden />
          <span>
            <strong>Tidak bisa dihapus.</strong> {blocked}. Data master yang sudah dipakai harus tetap ada
            supaya data yang memakainya tidak kehilangan rujukan.
          </span>
        </div>
      )}
    </div>
  );
}
