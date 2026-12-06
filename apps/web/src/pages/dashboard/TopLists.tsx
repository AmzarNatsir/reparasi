import { Link } from 'react-router';
import { formatRupiah, type TopItems } from '@reparasi/shared';

// Peringkat (bentuk: bar horizontal satu warna, besaran). Nilai ditulis sebagai teks di samping bar,
// jadi identitas & angka tidak bergantung pada warna.

const idNumber = new Intl.NumberFormat('id-ID');

function Bar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.max(2, (value / max) * 100) : 0;
  return (
    <div className="rank-bar" aria-hidden>
      <div className="rank-bar-fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

function Empty({ text, onShowYear }: { text: string; onShowYear?: () => void }) {
  return (
    <div className="text-center text-body-secondary small py-4">
      <i className="fa-regular fa-folder-open d-block fs-4 mb-2 text-body-tertiary" aria-hidden />
      {text}
      {onShowYear && (
        <div className="mt-2">
          <button type="button" className="btn btn-outline-primary btn-sm" onClick={onShowYear}>
            Lihat tahun ini
          </button>
        </div>
      )}
    </div>
  );
}

export function TopPekerjaan({ data, onShowYear }: { data: TopItems['pekerjaan']; onShowYear?: () => void }) {
  const max = Math.max(0, ...data.map((d) => d.jumlah));
  if (data.length === 0)
    return <Empty text="Belum ada pekerjaan pada periode ini." onShowYear={onShowYear} />;
  return (
    <ol className="rank-list">
      {data.map((d, i) => (
        <li key={d.id} className="rank-item">
          <span className="rank-no">{i + 1}</span>
          <div className="rank-body">
            <div className="d-flex gap-2 align-items-baseline">
              <span className="rank-name text-truncate">{d.nama ?? `Pekerjaan #${d.id}`}</span>
              <span className="ms-auto rank-value">{idNumber.format(d.jumlah)}×</span>
            </div>
            <Bar value={d.jumlah} max={max} />
            <div className="small text-body-secondary d-flex gap-2">
              <span className="text-truncate">{d.kategori ?? '-'}</span>
              <span className="ms-auto text-nowrap">{formatRupiah(d.total)}</span>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function TopParts({ data, onShowYear }: { data: TopItems['parts']; onShowYear?: () => void }) {
  const max = Math.max(0, ...data.map((d) => d.qty));
  if (data.length === 0)
    return <Empty text="Belum ada part terpakai pada periode ini." onShowYear={onShowYear} />;
  return (
    <ol className="rank-list">
      {data.map((d, i) => (
        <li key={d.id} className="rank-item">
          <span className="rank-no">{i + 1}</span>
          <div className="rank-body">
            <div className="d-flex gap-2 align-items-baseline">
              <Link
                to={`/manajemen_stok/kartu_stok?part=${d.id}`}
                className="rank-name text-truncate text-reset text-decoration-none"
                title="Lihat kartu stok"
              >
                {d.oidPart && <span className="code-pill me-2">{d.oidPart}</span>}
                {d.nama ?? `Part #${d.id}`}
              </Link>
              <span className="ms-auto rank-value text-nowrap">
                {idNumber.format(d.qty)} {d.satuan ?? ''}
              </span>
            </div>
            <Bar value={d.qty} max={max} />
            <div className="small text-body-secondary d-flex gap-2">
              <span>{idNumber.format(d.transaksi)} service</span>
              <span className="ms-auto text-nowrap">{formatRupiah(d.total)}</span>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}
