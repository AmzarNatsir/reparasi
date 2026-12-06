import { env } from '../env';
import { createIdCipher } from './idCipher';

/** Cipher ID dengan kunci aplikasi lama, untuk link terenkripsi (mis. /pemesanan/tambahItem/{token}). */
export const idCipher = createIdCipher(env.ID_CIPHER_SECRET, env.ID_CIPHER_IV);

/** Terima ID angka biasa ATAU token terenkripsi aplikasi lama; null bila tidak valid. */
export function resolveIdRef(ref: string): number | null {
  if (/^\d{1,15}$/.test(ref)) {
    const id = Number(ref);
    return id > 0 ? id : null;
  }
  return idCipher.decryptId(ref);
}
