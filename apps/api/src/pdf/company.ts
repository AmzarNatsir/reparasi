import fs from 'node:fs';
import path from 'node:path';

/** Kop dokumen cetak (sama dengan template Blade lama: po/print, service/print). */
export const COMPANY = {
  name: 'PATTALLASSANG VARIASI',
  address: 'JL. H.M YASIN LIMPO NO.46 SAMATA - GOWA',
} as const;

/**
 * Logo kop (apps/api/assets/logo.jpg, 1280×427). Dibaca sekali; null bila file tidak ada,
 * sehingga PDF tetap bisa dicetak dengan kop teks saja.
 * cwd = apps/api saat dev/test, = /app (root repo) di image produksi.
 */
export const COMPANY_LOGO: Buffer | null = (() => {
  for (const p of [path.resolve('assets/logo.jpg'), path.resolve('apps/api/assets/logo.jpg')]) {
    if (fs.existsSync(p)) return fs.readFileSync(p);
  }
  return null;
})();
