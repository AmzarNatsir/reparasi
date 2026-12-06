import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PO_STATUS, formatDateId, formatRupiah, type PoDetail, type PoItem } from '@reparasi/shared';
import { api } from '../../lib/api';
import { Breadcrumb } from '../../components/Breadcrumb';
import { PO_PATHS } from './poPaths';

// Bagian bersama halaman pemesanan (daftar, tambah item, detail).

const idNumber = new Intl.NumberFormat('id-ID');
export const qtyText = (n: number) => idNumber.format(n);

export const poKeys = {
  all: ['po'] as const,
  list: ['po', 'list'] as const,
  detail: (ref: string) => ['po', 'detail', ref] as const,
};

export function usePo(ref: string | undefined) {
  return useQuery({
    queryKey: poKeys.detail(ref ?? ''),
    queryFn: () => api.get<PoDetail>(`/api/po/${encodeURIComponent(ref!)}`),
    enabled: !!ref,
  });
}

/** Setelah perubahan: perbarui cache detail (id angka & token) lalu tandai daftar basi. */
export function useApplyPo() {
  const queryClient = useQueryClient();
  return (po: PoDetail | null) => {
    if (po) {
      queryClient.setQueryData(poKeys.detail(po.ref), po);
      queryClient.setQueryData(poKeys.detail(String(po.id)), po);
    }
    return queryClient.invalidateQueries({ queryKey: poKeys.list });
  };
}

export function PoStatusBadge({ status }: { status: string }) {
  const open = status === PO_STATUS.open;
  return (
    <span className={`badge po-status-badge ${open ? 'text-bg-primary' : 'text-bg-success'}`}>
      <i className={`fa-solid ${open ? 'fa-hourglass-half' : 'fa-check'} me-1`} aria-hidden />
      {status}
    </span>
  );
}

export function PoHeader({
  crumb,
  title,
  meta,
  actions,
}: {
  crumb?: string;
  title: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="master-header">
      <Breadcrumb
        items={[
          { label: 'Pemesanan' },
          { label: 'Purchase Order', to: crumb ? PO_PATHS.list : undefined },
          ...(crumb ? [{ label: crumb }] : []),
        ]}
      />
      <div className="d-flex flex-wrap align-items-center gap-3">
        <div className="master-icon" aria-hidden>
          <i className="fa-solid fa-cart-shopping" />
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

export function PoNotFound({ message }: { message: string }) {
  return (
    <div className="settings-page">
      <PoHeader crumb="Tidak ditemukan" title="Purchase Order" />
      <div className="card master-card">
        <div className="card-body text-center py-5">
          <i className="fa-regular fa-folder-open fa-2x text-body-tertiary mb-3" aria-hidden />
          <p className="mb-3">{message}</p>
          <Link to={PO_PATHS.list} className="btn btn-outline-secondary">
            <i className="fa-solid fa-arrow-left me-1" aria-hidden /> Kembali ke daftar PO
          </Link>
        </div>
      </div>
    </div>
  );
}

export function PoLoading() {
  return (
    <div className="placeholder-glow" aria-busy="true" aria-label="Memuat data">
      <span className="placeholder col-12 rounded mb-3" style={{ height: '8rem', display: 'block' }} />
      <span className="placeholder col-12 rounded" style={{ height: '14rem', display: 'block' }} />
    </div>
  );
}

/** Ringkasan header PO: supplier, tanggal, keterangan. */
export function PoSummary({ po, action }: { po: PoDetail; action?: ReactNode }) {
  const contact = [po.supplier.address, po.supplier.phone, po.supplier.email].filter((v) => v && v !== '-');
  return (
    <div className="card master-card mb-3">
      <div className="card-header master-card-header">
        <span className="fw-semibold">Informasi PO</span>
        {action}
      </div>
      <div className="card-body">
        <dl className="row g-3 mb-0 po-summary">
          <div className="col-12 col-md-5">
            <dt>Supplier</dt>
            <dd>
              {po.supplier.oidSupplier && <span className="code-pill me-2">{po.supplier.oidSupplier}</span>}
              {po.supplier.name ?? '-'}
              {contact.length > 0 && <div className="small text-body-secondary">{contact.join(' · ')}</div>}
            </dd>
          </div>
          <div className="col-6 col-md-2">
            <dt>Tanggal PO</dt>
            <dd>{formatDateId(po.poDate)}</dd>
          </div>
          <div className="col-6 col-md-2">
            <dt>Tanggal kirim</dt>
            <dd>{po.poDeliveryDate ? formatDateId(po.poDeliveryDate) : '-'}</dd>
          </div>
          <div className="col-12 col-md-3">
            <dt>Keterangan</dt>
            <dd className="text-break">{po.poRemark || '-'}</dd>
          </div>
          {po.receive && (
            <div className="col-12">
              <dt>Penerimaan</dt>
              <dd>
                <span className="code-pill me-2">{po.receive.nomor}</span>
                diterima {formatDateId(po.receive.tanggal)}
              </dd>
            </div>
          )}
        </dl>
      </div>
    </div>
  );
}

/** Tabel item PO. `actions` (opsional) menambah kolom aksi per baris. */
export function PoItemsTable({
  items,
  total,
  actions,
  highlightId,
}: {
  items: PoItem[];
  total: number;
  actions?: (item: PoItem) => ReactNode;
  highlightId?: number | null;
}) {
  const cols = actions ? 8 : 7;
  return (
    <div className="table-responsive">
      <table className="table table-sm table-hover align-middle mb-0 po-items-table">
        <thead>
          <tr>
            <th style={{ width: 48 }}>No</th>
            <th>Part</th>
            <th className="text-end">Qty</th>
            <th className="d-none d-sm-table-cell">Satuan</th>
            <th className="text-end d-none d-sm-table-cell">Harga satuan</th>
            <th className="text-end">Sub total</th>
            {actions && (
              <th className="text-end">
                <span className="visually-hidden">Aksi</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {items.length === 0 ? (
            <tr>
              <td colSpan={cols} className="text-center text-body-secondary py-4">
                Belum ada item.
              </td>
            </tr>
          ) : (
            items.map((it, i) => (
              <tr key={it.id} className={highlightId === it.id ? 'table-warning' : undefined}>
                <td>{i + 1}</td>
                <td>
                  {it.oidPart && <span className="code-pill me-2">{it.oidPart}</span>}
                  {it.partName ?? <span className="text-body-secondary">(part tidak ditemukan)</span>}
                  <div className="small text-body-secondary d-sm-none">
                    {it.satuan ?? ''} × {formatRupiah(it.hargaSatuan)}
                  </div>
                </td>
                <td className="text-end">{qtyText(it.qty)}</td>
                <td className="d-none d-sm-table-cell">{it.satuan ?? '-'}</td>
                <td className="text-end text-nowrap d-none d-sm-table-cell">
                  {formatRupiah(it.hargaSatuan)}
                </td>
                <td className="text-end text-nowrap">{formatRupiah(it.subTotal)}</td>
                {actions && <td className="text-end text-nowrap">{actions(it)}</td>}
              </tr>
            ))
          )}
        </tbody>
        <tfoot>
          <tr>
            <th colSpan={3} className="text-end d-sm-none">
              Total
            </th>
            <th colSpan={5} className="text-end d-none d-sm-table-cell">
              Total
            </th>
            <th className="text-end text-nowrap fs-6">{formatRupiah(total)}</th>
            {actions && <th />}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
