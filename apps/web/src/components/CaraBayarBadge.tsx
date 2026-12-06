/** Badge cara bayar (Cash hijau, Credit kuning), dipakai penerimaan dan service. */
export function CaraBayarBadge({ value }: { value: string }) {
  const cash = value === 'Cash';
  return (
    <span className={`badge po-status-badge ${cash ? 'text-bg-success' : 'text-bg-warning'}`}>
      <i className={`fa-solid ${cash ? 'fa-money-bill-wave' : 'fa-file-invoice'} me-1`} aria-hidden />
      {value}
    </span>
  );
}
