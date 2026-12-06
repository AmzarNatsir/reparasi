/**
 * Waktu sekarang dalam format MySQL `YYYY-MM-DD HH:mm:ss`, zona WITA.
 * Pengganti `date("Y-m-d H:s:i")` lama yang menukar menit dan detik (PRD B2).
 */
export function nowWita(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Makassar',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:${get('second')}`;
}

/**
 * Rentang bulan berjalan dalam WITA: start inklusif, end eksklusif (YYYY-MM-DD).
 * Dipakai sebagai `kolom >= start AND kolom < end` agar index tanggal tetap terpakai.
 */
export function monthRangeWita(date: Date = new Date()) {
  const [y, m] = nowWita(date).slice(0, 7).split('-').map(Number) as [number, number];
  const pad = (n: number) => String(n).padStart(2, '0');
  const next = m === 12 ? { y: y + 1, m: 1 } : { y, m: m + 1 };
  return {
    year: y,
    month: m,
    start: `${y}-${pad(m)}-01`,
    end: `${next.y}-${pad(next.m)}-01`,
  };
}
