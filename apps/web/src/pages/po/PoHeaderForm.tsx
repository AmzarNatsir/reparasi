import { useState } from 'react';
import { useForm, type FieldValues, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { poHeaderInputSchema, type PoDetail } from '@reparasi/shared';
import { api, ApiError } from '../../lib/api';
import { applyFieldErrors } from '../../lib/notify';
import { todayWita } from '../../lib/date';
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard';
import { FieldLabel, SelectField, TextareaField, type FieldDef } from '../common/MasterFields';

// Form header PO (FR-PO-01), dipakai halaman "Buat PO" dan "Ubah header" di halaman item.

const supplierField: Extract<FieldDef, { kind: 'select' }> = {
  kind: 'select',
  name: 'supplierId',
  label: 'Supplier',
  options: '/api/supplier/options',
};
const remarkField: Extract<FieldDef, { kind: 'textarea' }> = {
  kind: 'textarea',
  name: 'poRemark',
  label: 'Keterangan',
  maxLength: 200,
  rows: 3,
  placeholder: 'Mis. stok oli bulan Desember',
};

export function PoHeaderForm({
  po,
  submitLabel,
  onSaved,
  onCancel,
  cancelLabel = 'Batal',
}: {
  /** Ada = ubah header PO ini; tidak ada = buat PO baru. */
  po?: PoDetail;
  submitLabel: string;
  onSaved: (po: PoDetail) => void;
  onCancel: () => void;
  cancelLabel?: string;
}) {
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors, isDirty },
  } = useForm<FieldValues>({
    resolver: zodResolver(poHeaderInputSchema as never) as Resolver<FieldValues>,
    defaultValues: po
      ? {
          poDate: po.poDate,
          poDeliveryDate: po.poDeliveryDate ?? '',
          supplierId: po.supplierId,
          poRemark: po.poRemark ?? '',
        }
      : { poDate: todayWita(), poDeliveryDate: todayWita(), supplierId: '', poRemark: '' },
  });
  const allowLeave = useUnsavedChangesGuard(isDirty);

  const save = useMutation({
    mutationFn: (values: FieldValues) =>
      po ? api.put<PoDetail>(`/api/po/${po.id}`, values) : api.post<PoDetail>('/api/po', values),
    onSuccess: (saved) => {
      allowLeave();
      onSaved(saved);
    },
    onError: (err) => {
      if (applyFieldErrors(err, setError)) return;
      setFormError(err instanceof ApiError ? err.message : 'Tidak dapat terhubung ke server');
    },
  });

  const err = (name: string) => errors[name]?.message as string | undefined;

  return (
    <form
      onSubmit={handleSubmit((v) => {
        setFormError(null);
        save.mutate(v);
      })}
      noValidate
    >
      <div className="card-body">
        {formError && (
          <div className="alert alert-danger d-flex align-items-center gap-2 py-2" role="alert">
            <i className="fa-solid fa-circle-exclamation" aria-hidden />
            {formError}
          </div>
        )}
        <div className="row gx-4">
          <div className="col-12">
            <SelectField
              field={supplierField}
              control={control}
              error={err('supplierId')}
              onChanged={() => {}}
            />
          </div>
          {(['poDate', 'poDeliveryDate'] as const).map((name) => (
            <div key={name} className="col-12 col-md-6">
              <div className="mb-4">
                <FieldLabel htmlFor={name} label={name === 'poDate' ? 'Tanggal PO' : 'Tanggal kirim'} />
                <input
                  id={name}
                  type="date"
                  className={`form-control ${err(name) ? 'is-invalid' : ''}`}
                  aria-invalid={err(name) ? true : undefined}
                  {...register(name)}
                />
                {err(name) && <div className="invalid-feedback">{err(name)}</div>}
                {name === 'poDeliveryDate' && (
                  <div className="form-text">Perkiraan barang dikirim supplier.</div>
                )}
              </div>
            </div>
          ))}
          <div className="col-12">
            <TextareaField
              field={remarkField}
              register={register}
              control={control}
              error={err('poRemark')}
            />
          </div>
        </div>
        <p className="small text-body-secondary mb-0">
          <span className="text-danger">*</span> wajib diisi
        </p>
      </div>
      <div className="card-footer master-card-footer">
        <button type="button" className="btn btn-outline-secondary" onClick={onCancel}>
          {cancelLabel}
        </button>
        <button type="submit" className="btn btn-primary" disabled={save.isPending || (po && !isDirty)}>
          {save.isPending ? (
            <>
              <span className="spinner-border spinner-border-sm me-2" aria-hidden />
              Menyimpan…
            </>
          ) : (
            <>
              <i className="fa-solid fa-floppy-disk me-2" aria-hidden />
              {submitLabel}
            </>
          )}
        </button>
      </div>
    </form>
  );
}
