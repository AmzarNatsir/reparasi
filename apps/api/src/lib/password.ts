import bcrypt from 'bcryptjs';

// Laravel menyimpan bcrypt dengan prefix $2y$; algoritmanya identik dengan $2b$ (TECH-STACK §6.1).
const LARAVEL_PREFIX = '$2y$';
const NODE_PREFIX = '$2b$';
const COST = 12;

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  if (!hash) return false;
  const normalized = hash.startsWith(LARAVEL_PREFIX) ? NODE_PREFIX + hash.slice(4) : hash;
  try {
    return await bcrypt.compare(plain, normalized);
  } catch {
    return false;
  }
}

/** Hash baru ditulis dengan prefix $2y$ agar tetap bisa dipakai login di aplikasi lama. */
export async function hashPassword(plain: string): Promise<string> {
  const hash = await bcrypt.hash(plain, COST);
  return hash.startsWith(NODE_PREFIX) ? LARAVEL_PREFIX + hash.slice(4) : hash;
}

let dummyHash: Promise<string> | undefined;

/**
 * Jalankan bcrypt terhadap hash dummy saat email tidak terdaftar, supaya waktu respons
 * tidak membocorkan email mana yang ada.
 */
export async function burnPasswordCheck(plain: string): Promise<false> {
  dummyHash ??= bcrypt.hash('dummy-password-for-timing', COST);
  await bcrypt.compare(plain, await dummyHash);
  return false;
}
