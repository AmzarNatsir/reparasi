import { useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { Controller, useForm, useWatch, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Select from 'react-select';
import { NumericFormat } from 'react-number-format';
import {
  formatRupiah,
  poItemInputSchema,
  poSubTotal,
  type MasterOption,
  type Part,
  type PoDetail,
  type PoItem,
} from '@reparasi/shared';
import { api, ApiError } from '../../lib/api';
import { applyFieldErrors, confirmDelete, notify } from '../../lib/notify';
import { FieldLabel } from '../common/MasterFields';
import { PoHeaderForm } from './PoHeaderForm';
import {
  PoHeader,
  PoItemsTable,
  PoLoading,
  PoNotFound,
  PoStatusBadge,
  PoSummary,
  useApplyPo,
  usePo,
} from './PoParts';
import { PO_PATHS, poDetailPath, poItemsPath, poPrintUrl } from './poPaths';
import { receiveCreateForPo } from '../receive/receivePaths';

/**
 * /pemesanan/tambahItem/:ref — kelola item PO yang masih berstatus Purchase Order (FR-PO-02..04).
 * `:ref` = token terenkripsi (link lama tetap bisa dibuka) atau id angka. `?edit=<itemId>` membuka item untuk diubah.
 */
export function PoItemsPage() {
  const { ref } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const po = usePo(ref);
  const applyPo = useApplyPo();
  const [editingHeader, setEditingHeader] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(Number(params.get('edit')) || null);
  const formRef = useRef<HTMLDivElement>(null);

  const removePo = useMutation({
    mutationFn: (id: number) => api.delete<{ message: string }>(`/api/po/${id}`),
    onSuccess: async (res) => {
      notify.success(res.message);
      await applyPo(null);
      navigate(PO_PATHS.list);
    },
    onError: notify.error,
  });

  const removeItem = useMutation({
    mutationFn: ({ poId, itemId }: { poId: number; itemId: number }) =>
      api.delete<PoDetail>(`/api/po/${poId}/items/${itemId}`),
    onSuccess: async (res) => {
      notify.success('Item dihapus');
      if (editingId !== null && !res.items.some((i) => i.id === editingId)) setEditingId(null);
      await applyPo(res);
    },
    onError: notify.error,
  });

  if (!ref || po.isError) {
    return <PoNotFound message={po.error?.message ?? 'Purchase order tidak ditemukan.'} />;
  }
  const d = po.data;
  if (!d) {
    return (
      <div className="settings-page">
        <PoHeader crumb="Item" title="Purchase Order" />
        <PoLoading />
      </div>
    );
  }
  // Sudah diterima: tidak bisa diubah lagi (BR-06) -> tampilkan detail.
  if (!d.editable) return <Navigate to={poDetailPath(d.id)} replace />;

  const editing = d.items.find((i) => i.id === editingId) ?? null;

  return (
    <div className="settings-page">
      <PoHeader
        crumb="Item"
        title={
          <>
            {d.poNumber} <PoStatusBadge status={d.status} />
          </>
        }
        meta="Tambahkan part yang dipesan. Total PO dihitung otomatis."
        actions={
          <>
            <a
              className="btn btn-outline-secondary btn-sm"
              href={poPrintUrl(d.id)}
              target="_blank"
              rel="noopener"
            >
              <i className="fa-solid fa-print me-1" aria-hidden /> Cetak
            </a>
            <button
              type="button"
              className="btn btn-outline-danger btn-sm"
              disabled={removePo.isPending}
              onClick={async () => {
                if (await confirmDelete(`Purchase order ${d.poNumber}`)) removePo.mutate(d.id);
              }}
            >
              <i className="fa-solid fa-trash me-1" aria-hidden /> Hapus PO
            </button>
            {d.items.length > 0 && (
              <Link to={receiveCreateForPo(d.id)} className="btn btn-outline-primary btn-sm">
                <i className="fa-solid fa-dolly me-1" aria-hidden /> Terima Barang
              </Link>
            )}
            <Link to={PO_PATHS.list} className="btn btn-primary btn-sm">
              <i className="fa-solid fa-check me-1" aria-hidden /> Selesai
            </Link>
          </>
        }
      />

      {editingHeader ? (
        <div className="card master-card mb-3">
          <div className="card-header master-card-header">
            <span className="fw-semibold">Ubah informasi PO</span>
          </div>
          <PoHeaderForm
            po={d}
            submitLabel="Simpan Perubahan"
            onCancel={() => setEditingHeader(false)}
            onSaved={async (saved) => {
              notify.success(`${saved.poNumber} diperbarui`);
              setEditingHeader(false);
              await applyPo(saved);
            }}
          />
        </div>
      ) : (
        <PoSummary
          po={d}
          action={
            <button type="button" className="btn btn-link btn-sm p-0" onClick={() => setEditingHeader(true)}>
              <i className="fa-solid fa-pen me-1" aria-hidden /> Ubah
            </button>
          }
        />
      )}

      <div className="card master-card mb-3" ref={formRef}>
        <div className="card-header master-card-header">
          <span className="fw-semibold">{editing ? 'Ubah item' : 'Tambah item'}</span>
          {editing && (
            <span className="small text-body-secondary">
              {editing.oidPart} · {editing.partName}
            </span>
          )}
        </div>
        <PoItemForm
          key={editing?.id ?? 'new'}
          po={d}
          editing={editing}
          onCancel={() => setEditingId(null)}
          onSaved={async (saved) => {
            notify.success(editing ? 'Item diperbarui' : 'Item ditambahkan');
            setEditingId(null);
            await applyPo(saved);
            // Link lama memakai id angka; setelah ada perubahan pakai URL token supaya konsisten.
            if (ref !== saved.ref) navigate(poItemsPath(saved.ref), { replace: true });
          }}
        />
      </div>

      <div className="card master-card">
        <div className="card-header master-card-header">
          <span className="fw-semibold">Daftar item</span>
          <span className="small text-body-secondary">{d.items.length} item</span>
        </div>
        <PoItemsTable
          items={d.items}
          total={d.poTotal}
          highlightId={editingId}
          actions={(it) => (
            <div className="d-inline-flex gap-1">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                title="Ubah item"
                onClick={() => {
                  setEditingId(it.id);
                  formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }}
              >
                <i className="fa fa-edit" aria-hidden />
                <span className="visually-hidden">Ubah {it.partName}</span>
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                title="Hapus item"
                disabled={removeItem.isPending}
                onClick={async () => {
                  if (await confirmDelete(`Item "${it.partName ?? it.oidPart}"`)) {
                    removeItem.mutate({ poId: d.id, itemId: it.id });
                  }
                }}
              >
                <i className="fa fa-times" aria-hidden />
                <span className="visually-hidden">Hapus {it.partName}</span>
              </button>
            </div>
          )}
        />
      </div>
    </div>
  );
}

interface ItemValues {
  partId: number | '';
  qty: number | '';
  hargaSatuan: number | '';
}

const partLabel = (o: MasterOption) => (o.code ? `${o.code} · ${o.label}` : o.label);

/** Form tambah / ubah satu item. Harga satuan otomatis dari harga beli part (FR-PO-03), boleh diubah. */
function PoItemForm({
  po,
  editing,
  onSaved,
  onCancel,
}: {
  po: PoDetail;
  editing: PoItem | null;
  onSaved: (po: PoDetail) => void;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const [loadingPrice, setLoadingPrice] = useState(false);
  const {
    handleSubmit,
    control,
    setValue,
    setError,
    setFocus,
    reset,
    formState: { errors },
  } = useForm<ItemValues>({
    resolver: zodResolver(poItemInputSchema as never) as Resolver<ItemValues>,
    defaultValues: editing
      ? { partId: editing.partId, qty: editing.qty, hargaSatuan: editing.hargaSatuan }
      : { partId: '', qty: 1, hargaSatuan: '' },
  });
  const [qty, harga] = useWatch({ control, name: ['qty', 'hargaSatuan'] });
  const subTotal = typeof qty === 'number' && typeof harga === 'number' ? poSubTotal(qty, harga) : null;

  const options = useQuery({
    queryKey: ['master-options', '/api/parts/options', ''],
    queryFn: () => api.get<MasterOption[]>('/api/parts/options'),
  });
  // Part yang sudah ada di PO tidak ditawarkan lagi (kecuali baris yang sedang diubah).
  const used = new Set(po.items.filter((i) => i.id !== editing?.id).map((i) => i.partId));
  const available = (options.data ?? []).filter((o) => !used.has(o.id));

  const save = useMutation({
    mutationFn: (v: ItemValues) =>
      editing
        ? api.put<PoDetail>(`/api/po/${po.id}/items/${editing.id}`, v)
        : api.post<PoDetail>(`/api/po/${po.id}/items`, v),
    onSuccess: (saved) => {
      if (!editing) {
        reset({ partId: '', qty: 1, hargaSatuan: '' });
        setTimeout(() => setFocus('partId'), 0);
      }
      onSaved(saved);
    },
    onError: (err) => {
      if (applyFieldErrors(err, setError)) return;
      setFormError(err instanceof ApiError ? err.message : 'Tidak dapat terhubung ke server');
    },
  });

  const pickPart = async (id: number) => {
    setLoadingPrice(true);
    try {
      const part = await queryClient.fetchQuery({
        queryKey: ['parts', 'detail', id],
        queryFn: () => api.get<Part>(`/api/parts/${id}`),
        staleTime: 30_000,
      });
      setValue('hargaSatuan', part.hargaBeli, { shouldDirty: true, shouldValidate: true });
    } catch (err) {
      notify.error(err);
    } finally {
      setLoadingPrice(false);
    }
  };

  const err = (name: keyof ItemValues) => errors[name]?.message;

  return (
    <form
      onSubmit={handleSubmit((v) => {
        setFormError(null);
        save.mutate(v);
      })}
      noValidate
    >
      <div className="card-body pb-2">
        {formError && (
          <div className="alert alert-danger d-flex align-items-center gap-2 py-2" role="alert">
            <i className="fa-solid fa-circle-exclamation" aria-hidden />
            {formError}
          </div>
        )}
        <div className="row gx-3 align-items-start">
          <div className="col-12 col-lg-5">
            <div className="mb-3">
              <FieldLabel htmlFor="partId" label="Part" />
              <Controller
                name="partId"
                control={control}
                render={({ field: c }) => (
                  <Select<MasterOption, false>
                    inputId="partId"
                    instanceId="po-part"
                    name={c.name}
                    ref={c.ref}
                    className={`rs-field ${err('partId') ? 'is-invalid' : ''}`}
                    classNamePrefix="rs"
                    options={available}
                    value={(options.data ?? []).find((o) => o.id === c.value) ?? null}
                    getOptionValue={(o) => String(o.id)}
                    getOptionLabel={partLabel}
                    onChange={(o) => {
                      c.onChange(o ? o.id : '');
                      if (o) void pickPart(o.id);
                    }}
                    onBlur={c.onBlur}
                    isLoading={options.isPending}
                    placeholder="Cari nama atau kode part…"
                    noOptionsMessage={() => 'Tidak ada part yang cocok'}
                    autoFocus={!editing}
                    aria-invalid={err('partId') ? true : undefined}
                  />
                )}
              />
              {err('partId') && <div className="invalid-feedback d-block">{err('partId')}</div>}
            </div>
          </div>
          <div className="col-5 col-sm-4 col-lg-2">
            <div className="mb-3">
              <FieldLabel htmlFor="qty" label="Qty" />
              <Controller
                name="qty"
                control={control}
                render={({ field: c }) => (
                  <NumericFormat
                    id="qty"
                    name={c.name}
                    getInputRef={c.ref}
                    className={`form-control text-end ${err('qty') ? 'is-invalid' : ''}`}
                    thousandSeparator=","
                    decimalScale={0}
                    allowNegative={false}
                    inputMode="numeric"
                    value={c.value}
                    onValueChange={(v) => c.onChange(v.floatValue ?? '')}
                    onBlur={c.onBlur}
                  />
                )}
              />
              {err('qty') && <div className="invalid-feedback d-block">{err('qty')}</div>}
            </div>
          </div>
          <div className="col-7 col-sm-8 col-lg-3">
            <div className="mb-3">
              <FieldLabel htmlFor="hargaSatuan" label="Harga satuan" />
              <div className="input-group">
                <span className="input-group-text">Rp</span>
                <Controller
                  name="hargaSatuan"
                  control={control}
                  render={({ field: c }) => (
                    <NumericFormat
                      id="hargaSatuan"
                      name={c.name}
                      getInputRef={c.ref}
                      className={`form-control text-end ${err('hargaSatuan') ? 'is-invalid' : ''}`}
                      thousandSeparator=","
                      decimalScale={0}
                      allowNegative={false}
                      inputMode="numeric"
                      placeholder={loadingPrice ? 'Memuat…' : undefined}
                      value={c.value}
                      onValueChange={(v) => c.onChange(v.floatValue ?? '')}
                      onBlur={c.onBlur}
                    />
                  )}
                />
              </div>
              {err('hargaSatuan') ? (
                <div className="invalid-feedback d-block">{err('hargaSatuan')}</div>
              ) : (
                <div className="form-text">Otomatis dari harga beli part.</div>
              )}
            </div>
          </div>
          <div className="col-12 col-lg-2">
            <div className="mb-3">
              <span className="form-label fw-medium d-block">Sub total</span>
              <div className="po-subtotal">{subTotal === null ? '-' : formatRupiah(subTotal)}</div>
            </div>
          </div>
        </div>
      </div>
      <div className="card-footer master-card-footer">
        {editing && (
          <button type="button" className="btn btn-outline-secondary" onClick={onCancel}>
            Batal
          </button>
        )}
        <button type="submit" className="btn btn-primary" disabled={save.isPending || loadingPrice}>
          {save.isPending ? (
            <>
              <span className="spinner-border spinner-border-sm me-2" aria-hidden />
              Menyimpan…
            </>
          ) : editing ? (
            <>
              <i className="fa-solid fa-floppy-disk me-2" aria-hidden />
              Simpan Item
            </>
          ) : (
            <>
              <i className="fa-solid fa-plus me-2" aria-hidden />
              Tambah ke PO
            </>
          )}
        </button>
      </div>
    </form>
  );
}
