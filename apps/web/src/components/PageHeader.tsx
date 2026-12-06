import type { ReactNode } from 'react';

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
      <div className="me-auto">
        <h1 className="h4 mb-0">{title}</h1>
        {subtitle && <p className="text-body-secondary small mb-0">{subtitle}</p>}
      </div>
      {actions}
    </div>
  );
}
