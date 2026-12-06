import crypto from 'node:crypto';

/**
 * Port `Converts::encrypt_decrypt` (aplikasi lama) agar link terenkripsi lama tetap valid (PRD B9).
 *
 * Perilaku PHP yang ditiru:
 *  - key = hex sha256(secret) (64 karakter); openssl memotongnya ke 32 byte pertama -> 32 karakter hex pertama.
 *  - iv  = 16 karakter pertama dari hex sha256(iv).
 *  - openssl_encrypt(options=0) sudah mengembalikan base64, lalu di-base64 lagi -> base64(base64(ciphertext)).
 */
export function createIdCipher(secret: string, iv: string) {
  const key = Buffer.from(sha256Hex(secret).slice(0, 32), 'utf8');
  const ivBuf = Buffer.from(sha256Hex(iv).slice(0, 16), 'utf8');

  return {
    encrypt(plain: string | number): string {
      const cipher = crypto.createCipheriv('aes-256-cbc', key, ivBuf);
      const inner = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]).toString('base64');
      return Buffer.from(inner, 'utf8').toString('base64');
    },

    /** Mengembalikan null jika token tidak valid (bukan melempar error). */
    decrypt(token: string): string | null {
      try {
        const inner = Buffer.from(token, 'base64').toString('utf8');
        const decipher = crypto.createDecipheriv('aes-256-cbc', key, ivBuf);
        return Buffer.concat([decipher.update(inner, 'base64'), decipher.final()]).toString('utf8');
      } catch {
        return null;
      }
    },

    /** Dekripsi token menjadi ID numerik positif, atau null. */
    decryptId(token: string): number | null {
      const plain = this.decrypt(token);
      if (plain === null || !/^\d+$/.test(plain)) return null;
      const id = Number(plain);
      return Number.isSafeInteger(id) && id > 0 ? id : null;
    },
  };
}

export type IdCipher = ReturnType<typeof createIdCipher>;

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}
