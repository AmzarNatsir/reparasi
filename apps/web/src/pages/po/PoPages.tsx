import { useEffect } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { formatDateTimeId } from '@reparasi/shared';
import { api } from '../../lib/api';
import { notify } from '../../lib/notify';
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
import { PO_PATHS, poItemsPath, poPrintUrl } from './poPaths';
import { receiveCreateForPo } from '../receive/receivePaths';

/** /pemesanan/baru — header PO (FR-PO-01). Setelah simpan langsung ke halaman tambah item (FR-PO-02). */
export function PoCreatePage() {
  const navigate = useNavigate();
  const applyPo = useApplyPo();
  return (
    <div className="master-page">
      <PoHeader crumb="Baru" title="Buat Purchase Order" meta="Isi informasi PO, lalu tambahkan item." />
      <div className="card master-card">
        <div className="card-header master-card-header">
          <span className="fw-semibold">Informasi PO</span>
          <span className="small text-body-secondary">
            Nomor <span className="code-pill code-pill-muted">PO-xxx</span> dibuat otomatis
          </span>
        </div>
        <PoHeaderForm
          submitLabel="Simpan & Tambah Item"
          onCancel={() => navigate(PO_PATHS.list)}
          onSaved={async (po) => {
            notify.success(`${po.poNumber} dibuat. Silakan tambahkan item.`);
            await applyPo(po);
            navigate(poItemsPath(po.ref));
          }}
        />
      </div>
    </div>
  );
}

/** /pemesanan/detail/:id — detail PO (pengganti modal detail lama), termasuk PO yang sudah diterima. */
export function PoDetailPage() {
  const { id } = useParams();
  const po = usePo(id);
  if (!id || po.isError)
    return <PoNotFound message={po.error?.message ?? 'Purchase order tidak ditemukan.'} />;
  const d = po.data;
  return (
    <div className="settings-page">
      <PoHeader
        crumb="Detail"
        title={
          d ? (
            <>
              {d.poNumber} <PoStatusBadge status={d.status} />
            </>
          ) : (
            'Purchase Order'
          )
        }
        meta={
          d &&
          [d.createdBy && `Dibuat oleh ${d.createdBy}`, d.createdAt && formatDateTimeId(d.createdAt)]
            .filter(Boolean)
            .join(' · ')
        }
        actions={
          d && (
            <>
              <Link to={PO_PATHS.list} className="btn btn-outline-secondary btn-sm">
                <i className="fa-solid fa-arrow-left me-1" aria-hidden /> Daftar
              </Link>
              <a
                className="btn btn-outline-secondary btn-sm"
                href={poPrintUrl(d.id)}
                target="_blank"
                rel="noopener"
              >
                <i className="fa-solid fa-print me-1" aria-hidden /> Cetak
              </a>
              {d.editable && (
                <Link to={poItemsPath(d.ref)} className="btn btn-outline-primary btn-sm">
                  <i className="fa fa-edit me-1" aria-hidden /> Ubah item
                </Link>
              )}
              {d.editable && d.items.length > 0 && (
                <Link to={receiveCreateForPo(d.id)} className="btn btn-primary btn-sm">
                  <i className="fa-solid fa-dolly me-1" aria-hidden /> Terima Barang
                </Link>
              )}
            </>
          )
        }
      />
      {!d ? (
        <PoLoading />
      ) : (
        <>
          {!d.editable && (
            <div className="alert alert-success d-flex gap-2 align-items-center py-2" role="status">
              <i className="fa-solid fa-lock" aria-hidden />
              PO sudah diterima sehingga tidak bisa diubah lagi.
            </div>
          )}
          <PoSummary po={d} />
          <div className="card master-card">
            <div className="card-header master-card-header">
              <span className="fw-semibold">Daftar item</span>
              <span className="small text-body-secondary">{d.items.length} item</span>
            </div>
            <PoItemsTable items={d.items} total={d.poTotal} />
          </div>
        </>
      )}
    </div>
  );
}

/** /pemesanan/editItem/:itemId (URL lama) -> halaman item PO dengan item tersebut terbuka untuk diubah. */
export function PoEditItemRedirect() {
  const { itemId } = useParams();
  const navigate = useNavigate();
  const target = useQuery({
    queryKey: ['po', 'item-owner', itemId],
    queryFn: () => api.get<{ poId: number; ref: string }>(`/api/po/items/${itemId}`),
    enabled: !!itemId && /^\d+$/.test(itemId),
  });
  useEffect(() => {
    if (target.data) navigate(`${poItemsPath(target.data.ref)}?edit=${itemId}`, { replace: true });
  }, [target.data, itemId, navigate]);
  if (!itemId || !/^\d+$/.test(itemId) || target.isError) {
    return <PoNotFound message={target.error?.message ?? 'Item PO tidak ditemukan.'} />;
  }
  return <PoLoading />;
}

/** /pemesanan -> daftar. */
export function PoIndexRedirect() {
  return <Navigate to={PO_PATHS.list} replace />;
}
