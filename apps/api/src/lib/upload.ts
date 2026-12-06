import fs from 'node:fs/promises';
import path from 'node:path';
import { PART_IMAGE_MAX_BYTES } from '@reparasi/shared';
import { env } from '../env';
import { AppError } from './errors';

/** Folder gambar part (absolut). Sama dengan storage/app/public/parts di aplikasi lama. */
export const PART_IMAGE_DIR = path.resolve(process.cwd(), env.UPLOAD_DIR);

/** Deteksi jenis gambar dari isi file (magic bytes), bukan dari nama file / Content-Type kiriman klien. */
export function detectImageType(buf: Buffer): { mime: string; ext: string } | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)
    return { mime: 'image/jpeg', ext: 'jpg' };
  if (
    buf.length >= 8 &&
    buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  )
    return { mime: 'image/png', ext: 'png' };
  if (buf.length >= 6 && /^GIF8[79]a$/.test(buf.subarray(0, 6).toString('latin1')))
    return { mime: 'image/gif', ext: 'gif' };
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('latin1') === 'RIFF' &&
    buf.subarray(8, 12).toString('latin1') === 'WEBP'
  )
    return { mime: 'image/webp', ext: 'webp' };
  return null;
}

/**
 * Nama file baru: "<unix detik>_<nama asli aman>.<ext>" (pola aplikasi lama `time() . '_' . nama`).
 * Nama dibersihkan dari karakter berbahaya supaya tidak bisa keluar dari folder (path traversal).
 */
export function partImageFileName(originalName: string, ext: string, now = new Date()): string {
  const base = path
    .basename(originalName, path.extname(originalName))
    .normalize('NFKD')
    .replace(/[^\w.-]+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 60);
  return `${Math.floor(now.getTime() / 1000)}_${base || 'gambar'}.${ext}`;
}

/** Simpan gambar setelah divalidasi; kembalikan nama file. */
export async function savePartImage(buf: Buffer, originalName: string): Promise<string> {
  if (buf.length === 0) throw new AppError(422, 'File gambar kosong', { gambar: ['File gambar kosong'] });
  if (buf.length > PART_IMAGE_MAX_BYTES) {
    throw new AppError(422, 'Ukuran gambar maksimal 2 MB', { gambar: ['Ukuran gambar maksimal 2 MB'] });
  }
  const type = detectImageType(buf);
  if (!type) {
    throw new AppError(422, 'File harus berupa gambar JPG, PNG, WEBP, atau GIF', {
      gambar: ['File harus berupa gambar JPG, PNG, WEBP, atau GIF'],
    });
  }
  await fs.mkdir(PART_IMAGE_DIR, { recursive: true });
  let name = partImageFileName(originalName, type.ext);
  try {
    // 'wx' = gagal bila file sudah ada, jadi tidak pernah menimpa gambar part lain.
    await fs.writeFile(path.join(PART_IMAGE_DIR, name), buf, { flag: 'wx' });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
    // Nama sama di detik yang sama: tambahkan penanda acak.
    name = name.replace(/(\.\w+)$/, `-${Math.random().toString(36).slice(2, 8)}$1`);
    await fs.writeFile(path.join(PART_IMAGE_DIR, name), buf, { flag: 'wx' });
  }
  return name;
}

/** Hapus gambar lama (diam bila sudah tidak ada). Nama dari database, tetap dibatasi ke folder gambar. */
export async function deletePartImage(name: string | null | undefined): Promise<void> {
  if (!name) return;
  const target = path.resolve(PART_IMAGE_DIR, name);
  if (path.dirname(target) !== PART_IMAGE_DIR) return;
  await fs.rm(target, { force: true });
}
