import toast from 'react-hot-toast';
import { ApiError } from './api';

export const notify = {
  success: (message: string) => toast.success(message),
  error: (err: unknown) => toast.error(err instanceof Error ? err.message : 'Terjadi kesalahan, coba lagi.'),
};

/** Dialog konfirmasi hapus (pengganti SweetAlert v1 lama). */
export async function confirmDelete(label: string): Promise<boolean> {
  // Dimuat saat pertama dipakai supaya tidak membebani bundle awal.
  const { default: Swal } = await import('sweetalert2');
  const result = await Swal.fire({
    title: 'Hapus data?',
    text: `${label} akan dihapus.`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: 'Ya, hapus',
    cancelButtonText: 'Batal',
    confirmButtonColor: '#dc3545',
    cancelButtonColor: '#6c757d',
    reverseButtons: true,
    focusCancel: true,
  });
  return result.isConfirmed;
}

/** Pasang pesan error 422 dari API ke field react-hook-form. Mengembalikan true jika ada yang dipasang. */
export function applyFieldErrors(
  err: unknown,
  setError: (name: never, error: { type: string; message: string }) => void,
): boolean {
  if (!(err instanceof ApiError) || err.status !== 422) return false;
  const entries = Object.entries(err.errors);
  for (const [field, messages] of entries) {
    setError(field as never, { type: 'server', message: messages[0] ?? 'Tidak valid' });
  }
  return entries.length > 0;
}
