import { Link } from 'react-router';
import { formatDateId } from '@reparasi/shared';
import { useMe } from '../../lib/auth';
import { todayWita } from '../../lib/date';
import logoWhite from '../../assets/logo-white.png';

/** Salam sesuai jam WITA. */
function greeting(): string {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Makassar', hour: '2-digit', hourCycle: 'h23' }).format(
      new Date(),
    ),
  );
  if (hour < 11) return 'Selamat pagi';
  if (hour < 15) return 'Selamat siang';
  if (hour < 18) return 'Selamat sore';
  return 'Selamat malam';
}

const DAY_ID = new Intl.DateTimeFormat('id-ID', { weekday: 'long', timeZone: 'Asia/Makassar' });

const SHORTCUTS = [
  { to: '/service/baru', icon: 'fa-wrench', label: 'Service baru', desc: 'Catat jasa & parts' },
  { to: '/penerimaan/baru', icon: 'fa-dolly', label: 'Terima barang', desc: 'Barang datang dari PO' },
  { to: '/pemesanan/baru', icon: 'fa-cart-shopping', label: 'Buat PO', desc: 'Pesan barang ke supplier' },
  {
    to: '/manajemen_stok/kartu_stok',
    icon: 'fa-clipboard-list',
    label: 'Kartu stok',
    desc: 'Riwayat keluar-masuk',
  },
  { to: '/vehicle/create', icon: 'fa-car', label: 'Kendaraan baru', desc: 'Daftarkan unit pelanggan' },
  { to: '/dashboard', icon: 'fa-chart-line', label: 'Dashboard', desc: 'Grafik & ringkasan' },
] as const;

/** /home — halaman sambutan setelah login, dengan nama user dan pintasan pekerjaan sehari-hari. */
export function HomePage() {
  const me = useMe();
  const name = me.data?.name ?? '';
  const today = todayWita();

  return (
    <div className="home-page">
      <section className="home-hero">
        <img src={logoWhite} alt="" className="home-hero-logo" aria-hidden width={200} height={48} />
        <p className="home-hero-date mb-1">
          {DAY_ID.format(new Date())}, {formatDateId(today)}
        </p>
        <h1 className="home-hero-title">
          {greeting()}, <span className="text-nowrap">{name || '…'}</span>
        </h1>
        <p className="home-hero-text mb-0">
          Selamat datang di sistem bengkel Pattallassang Variasi. Semoga pekerjaan hari ini lancar.
        </p>
      </section>

      <h2 className="dash-section-title">Mulai dari sini</h2>
      <div className="row g-3">
        {SHORTCUTS.map((s) => (
          <div key={s.to} className="col-12 col-sm-6 col-xl-4">
            <Link to={s.to} className="card master-card home-shortcut h-100 text-decoration-none">
              <div className="card-body d-flex align-items-center gap-3">
                <div className="master-icon" aria-hidden>
                  <i className={`fa-solid ${s.icon}`} />
                </div>
                <div className="min-w-0">
                  <div className="fw-semibold text-body">{s.label}</div>
                  <div className="small text-body-secondary">{s.desc}</div>
                </div>
                <i className="fa-solid fa-chevron-right ms-auto text-body-tertiary" aria-hidden />
              </div>
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}
