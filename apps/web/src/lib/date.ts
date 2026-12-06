/** Tanggal hari ini (WITA) dalam format YYYY-MM-DD, untuk nilai awal input tanggal. */
export function todayWita(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar' }).format(new Date());
}
