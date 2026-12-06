import { Link } from 'react-router';

export interface Crumb {
  label: string;
  to?: string;
}

/** Breadcrumb ringkas di atas judul halaman. Item terakhir = halaman aktif. */
export function Breadcrumb({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="breadcrumb">
      <ol className="breadcrumb app-breadcrumb mb-1">
        <li className="breadcrumb-item">
          <Link to="/home" aria-label="Home">
            <i className="fa-solid fa-house" aria-hidden />
          </Link>
        </li>
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <li
              key={`${c.label}-${i}`}
              className={`breadcrumb-item ${last ? 'active' : ''}`}
              aria-current={last ? 'page' : undefined}
            >
              {c.to && !last ? <Link to={c.to}>{c.label}</Link> : c.label}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
