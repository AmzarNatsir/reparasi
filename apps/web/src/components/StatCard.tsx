import type { ReactNode } from 'react';

type Tone = 'primary' | 'success' | 'info' | 'warning';

/** Kartu statistik ala KaiAdmin `card-stats` (ikon bulat + label + angka). */
export function StatCard({
  icon,
  tone,
  label,
  value,
  loading,
}: {
  icon: string;
  tone: Tone;
  label: ReactNode;
  value: ReactNode;
  loading?: boolean;
}) {
  return (
    <div className="card stat-card h-100">
      <div className="card-body d-flex align-items-center gap-3">
        <div className={`stat-icon stat-icon-${tone}`} aria-hidden>
          <i className={icon} />
        </div>
        <div className="min-w-0">
          <p className="stat-label mb-1">{label}</p>
          {loading ? (
            <div className="placeholder-glow">
              <span className="placeholder col-8 rounded" style={{ height: '1.5rem', display: 'block' }} />
            </div>
          ) : (
            <p className="stat-value mb-0 text-truncate">{value}</p>
          )}
        </div>
      </div>
    </div>
  );
}
