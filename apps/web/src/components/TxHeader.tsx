import type { ReactNode } from 'react';
import { Breadcrumb } from './Breadcrumb';

/** Header halaman transaksi (PO, penerimaan, service): breadcrumb, ikon, judul, keterangan, aksi. */
export function TxHeader({
  section,
  page,
  pageTo,
  crumb,
  icon,
  title,
  meta,
  actions,
}: {
  /** Grup menu, mis. "Pemesanan". */
  section: string;
  /** Nama halaman daftar, mis. "Purchase Order". */
  page: string;
  /** URL daftar; dipakai sebagai link bila ada `crumb`. */
  pageTo: string;
  /** Sub-halaman (mis. "Baru", "Detail"); tanpa ini halaman daftar itu sendiri. */
  crumb?: string;
  /** Kelas ikon Font Awesome, mis. "fa-solid fa-dolly". */
  icon: string;
  title: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="master-header">
      <Breadcrumb
        items={[
          { label: section },
          { label: page, to: crumb ? pageTo : undefined },
          ...(crumb ? [{ label: crumb }] : []),
        ]}
      />
      <div className="d-flex flex-wrap align-items-center gap-3">
        <div className="master-icon" aria-hidden>
          <i className={icon} />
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
