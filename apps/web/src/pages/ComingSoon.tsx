import { useLocation } from 'react-router';
import { PageHeader } from '../components/PageHeader';

export function ComingSoonPage() {
  const { pathname } = useLocation();
  return (
    <>
      <PageHeader title="Segera hadir" />
      <div className="card">
        <div className="card-body text-body-secondary">
          Halaman <code>{pathname}</code> belum dipindahkan ke aplikasi baru. Lihat milestone di PRD §10.
        </div>
      </div>
    </>
  );
}

export function NotFoundPage() {
  return (
    <>
      <PageHeader title="Halaman tidak ditemukan" />
      <p className="text-body-secondary">Alamat yang Anda buka tidak tersedia.</p>
    </>
  );
}
