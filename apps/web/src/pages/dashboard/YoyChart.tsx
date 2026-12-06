import { useState } from 'react';
import {
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';
import { MONTHS_SHORT_ID, formatDateId, formatRupiah, percentChange, type YoyData } from '@reparasi/shared';

// Grafik year-on-year (bentuk "emphasis"): tahun berjalan = warna merek, garis tegas + titik;
// tahun lalu = abu netral, garis putus-putus (pembeda kedua selain warna). Satu sumbu per grafik:
// pembelian dan penjualan digambar di dua grafik terpisah, bukan dual-axis.
// Bulan yang sedang berjalan belum lengkap: digambar sebagai segmen putus-putus warna merek dengan titik
// berongga, supaya tidak terbaca sebagai "anjlok".

const CURRENT = 'var(--chart-current)';
const PREVIOUS = 'var(--chart-previous)';
const SURFACE = '#ffffff';

/** 1.250.000 -> "1,3 jt"; 950.000 -> "950 rb". Untuk sumbu & label ringkas. */
export function compactRupiah(v: number): string {
  const abs = Math.abs(v);
  const fmt = (n: number) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(n);
  if (abs >= 1e9) return `${fmt(v / 1e9)} M`;
  if (abs >= 1e6) return `${fmt(v / 1e6)} jt`;
  if (abs >= 1e3) return `${fmt(v / 1e3)} rb`;
  return fmt(v);
}

/** Tick sumbu "bulat" (kelipatan 1/2/2,5/5 × 10^n) dari 0 s.d. >= max, 4 interval. */
function niceTicks(max: number): number[] {
  if (max <= 0) return [0, 1];
  const rough = max / 4;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= rough) ?? 10 * pow;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}

export function ChangeBadge({ now, before }: { now: number; before: number }) {
  const pct = percentChange(now, before);
  if (pct === null) return <span className="yoy-change yoy-change-flat">belum ada pembanding</span>;
  const up = pct >= 0;
  return (
    <span className={`yoy-change ${up ? 'yoy-change-up' : 'yoy-change-down'}`}>
      <i className={`fa-solid ${up ? 'fa-arrow-trend-up' : 'fa-arrow-trend-down'} me-1`} aria-hidden />
      {up ? '+' : ''}
      {new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(pct)}%
      <span className="visually-hidden">{up ? ' naik' : ' turun'} dibanding tahun lalu</span>
    </span>
  );
}

interface Row {
  label: string;
  month: number;
  /** Nilai tahun berjalan (null di bulan yang belum ada / bulan berjalan). */
  current: number | null;
  /** Segmen bulan berjalan: bulan lengkap terakhir + bulan berjalan. */
  partial: number | null;
  value: number | null;
  previous: number;
  isPartial: boolean;
}

function TooltipBox({
  active,
  payload,
  year,
  through,
}: TooltipContentProps<number, string> & { year: number; through: string }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]!.payload as Row;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-title">
        {MONTHS_SHORT_ID[row.month - 1]}
        {row.isPartial && (
          <span className="fw-normal text-body-secondary"> · berjalan s.d. {formatDateId(through)}</span>
        )}
      </div>
      <div className="chart-tooltip-row">
        <span className="chart-key chart-key-current" aria-hidden />
        <span className="me-3">{year}</span>
        <strong className="ms-auto">{row.value === null ? 'belum berjalan' : formatRupiah(row.value)}</strong>
      </div>
      <div className="chart-tooltip-row">
        <span className="chart-key chart-key-previous" aria-hidden />
        <span className="me-3">{year - 1}</span>
        <strong className="ms-auto">{formatRupiah(row.previous)}</strong>
      </div>
      {row.value !== null && !row.isPartial && (
        <div className="chart-tooltip-foot">
          <ChangeBadge now={row.value} before={row.previous} />
        </div>
      )}
      {row.isPartial && (
        <div className="chart-tooltip-foot small text-body-secondary">bulan belum lengkap</div>
      )}
    </div>
  );
}

export function YoyChart({
  data,
  measure,
  title,
  icon,
}: {
  data: YoyData;
  measure: 'pembelian' | 'penjualan';
  title: string;
  icon: string;
}) {
  const [showTable, setShowTable] = useState(false);
  const prevKey = measure === 'pembelian' ? 'pembelianLalu' : 'penjualanLalu';
  const partial = data.partialMonth;
  // Bulan lengkap terakhir (0 = belum ada, mis. Januari berjalan).
  const lastComplete = partial ? partial - 1 : data.throughMonth;

  const rows: Row[] = data.months.map((m) => {
    const value = m[measure];
    const isPartial = m.month === partial;
    return {
      label: MONTHS_SHORT_ID[m.month - 1]!,
      month: m.month,
      value,
      previous: m[prevKey],
      isPartial,
      current: m.month <= lastComplete ? value : null,
      partial: partial && (m.month === partial || m.month === partial - 1) ? value : null,
    };
  });
  const ticks = niceTicks(Math.max(...rows.map((r) => Math.max(r.value ?? 0, r.previous))));
  const ytdNow = data.ytd[measure];
  const ytdPrev = data.ytd[prevKey];
  const through = data.ytdThrough;
  const prevThroughLabel = formatDateId(`${data.year - 1}${through.slice(4)}`);

  return (
    <div className="card master-card h-100">
      <div className="card-header master-card-header flex-wrap gap-2">
        <span className="fw-semibold">
          <i className={`${icon} me-2 text-body-secondary`} aria-hidden />
          {title}
        </span>
        <div className="d-flex align-items-center gap-3 small" aria-label="Legenda">
          <span className="d-inline-flex align-items-center gap-1">
            <span className="chart-key chart-key-current" aria-hidden /> {data.year}
          </span>
          <span className="d-inline-flex align-items-center gap-1 text-body-secondary">
            <span className="chart-key chart-key-previous" aria-hidden /> {data.year - 1}
          </span>
        </div>
      </div>
      <div className="card-body">
        <div className="d-flex flex-wrap align-items-baseline gap-2 mb-1">
          <span className="yoy-hero">{formatRupiah(ytdNow)}</span>
          <ChangeBadge now={ytdNow} before={ytdPrev} />
        </div>
        <div className="small text-body-secondary mb-3">
          1 Jan – {formatDateId(through)} · periode sama {data.year - 1} (s.d. {prevThroughLabel}):{' '}
          {formatRupiah(ytdPrev)}
        </div>

        {showTable ? (
          <div className="table-responsive">
            <table className="table table-sm mb-0 small">
              <thead>
                <tr>
                  <th>Bulan</th>
                  <th className="text-end">{data.year}</th>
                  <th className="text-end">{data.year - 1}</th>
                  <th className="text-end">Perubahan</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.month}>
                    <td>
                      {r.label}
                      {r.isPartial && <span className="text-body-secondary"> (berjalan)</span>}
                    </td>
                    <td className="text-end">{r.value === null ? '-' : formatRupiah(r.value)}</td>
                    <td className="text-end">{formatRupiah(r.previous)}</td>
                    <td className="text-end">
                      {r.value === null || r.isPartial ? (
                        '-'
                      ) : (
                        <ChangeBadge now={r.value} before={r.previous} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div
            style={{ height: 260 }}
            role="img"
            aria-label={`${title} ${data.year} dibanding ${data.year - 1}`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rows} margin={{ top: 20, right: 24, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={{ stroke: 'var(--chart-grid)' }}
                  tick={{ fill: 'var(--chart-axis)', fontSize: 12 }}
                />
                <YAxis
                  width={56}
                  tickLine={false}
                  axisLine={false}
                  ticks={ticks}
                  domain={[0, ticks[ticks.length - 1]!]}
                  tickFormatter={compactRupiah}
                  tick={{ fill: 'var(--chart-axis)', fontSize: 12 }}
                />
                <Tooltip
                  cursor={{ stroke: 'var(--chart-axis)', strokeDasharray: '3 3' }}
                  content={(p) => (
                    <TooltipBox
                      {...(p as TooltipContentProps<number, string>)}
                      year={data.year}
                      through={through}
                    />
                  )}
                />
                <Line
                  type="monotone"
                  dataKey="previous"
                  stroke={PREVIOUS}
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={false}
                  activeDot={{ r: 4, stroke: SURFACE, strokeWidth: 2 }}
                  isAnimationActive={false}
                />
                {partial && (
                  <Line
                    type="linear"
                    dataKey="partial"
                    stroke={CURRENT}
                    strokeWidth={2}
                    strokeDasharray="2 4"
                    strokeOpacity={0.8}
                    dot={(props: { cx?: number; cy?: number; index?: number }) =>
                      props.index === partial - 1 ? (
                        <circle
                          key="partial-dot"
                          cx={props.cx}
                          cy={props.cy}
                          r={4}
                          fill={SURFACE}
                          stroke={CURRENT}
                          strokeWidth={2}
                        />
                      ) : (
                        <g key={`p${props.index}`} />
                      )
                    }
                    activeDot={false}
                    isAnimationActive={false}
                  />
                )}
                <Line
                  type="monotone"
                  dataKey="current"
                  stroke={CURRENT}
                  strokeWidth={2}
                  dot={{ r: 4, fill: CURRENT, stroke: SURFACE, strokeWidth: 2 }}
                  activeDot={{ r: 6, stroke: SURFACE, strokeWidth: 2 }}
                  connectNulls={false}
                  isAnimationActive={false}
                >
                  {/* Label langsung hanya di bulan lengkap terakhir, bukan di setiap titik. */}
                  <LabelList
                    dataKey="current"
                    content={({ x, y, index, value }) =>
                      index === lastComplete - 1 && value != null ? (
                        <text
                          x={Number(x)}
                          y={Number(y) - 12}
                          textAnchor="middle"
                          fontSize={12}
                          fontWeight={600}
                          fill="var(--app-ink)"
                        >
                          {compactRupiah(Number(value))}
                        </text>
                      ) : null
                    }
                  />
                </Line>
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
        <div className="d-flex align-items-center mt-1 small">
          {partial && !showTable && (
            <span className="text-body-secondary d-inline-flex align-items-center gap-1">
              <svg width="18" height="8" aria-hidden>
                <line x1="0" y1="4" x2="12" y2="4" stroke={CURRENT} strokeWidth="2" strokeDasharray="2 3" />
                <circle cx="14" cy="4" r="3" fill={SURFACE} stroke={CURRENT} strokeWidth="1.5" />
              </svg>
              {MONTHS_SHORT_ID[partial - 1]} masih berjalan
            </span>
          )}
          <button
            type="button"
            className="btn btn-link btn-sm p-0 ms-auto"
            onClick={() => setShowTable((v) => !v)}
          >
            <i className={`fa-solid ${showTable ? 'fa-chart-line' : 'fa-table'} me-1`} aria-hidden />
            {showTable ? 'Lihat grafik' : 'Lihat tabel'}
          </button>
        </div>
      </div>
    </div>
  );
}
