import { useEffect, useRef } from 'react';
import { useBlocker } from 'react-router';

/**
 * Konfirmasi sebelum meninggalkan form yang punya perubahan belum disimpan
 * (navigasi di dalam aplikasi lewat dialog, tutup/refresh tab lewat dialog bawaan browser).
 *
 * Kembalikan fungsi `allowLeave()`: panggil tepat sebelum navigate() setelah simpan berhasil.
 */
export function useUnsavedChangesGuard(isDirty: boolean): () => void {
  const allowed = useRef(false);

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isDirty && !allowed.current && currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    void import('sweetalert2').then(async ({ default: Swal }) => {
      const res = await Swal.fire({
        title: 'Tinggalkan halaman?',
        text: 'Perubahan yang belum disimpan akan hilang.',
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: 'Tinggalkan',
        confirmButtonColor: '#dc3545',
        cancelButtonColor: '#6c757d',
        cancelButtonText: 'Tetap di sini',
        reverseButtons: true,
        focusCancel: true,
      });
      if (res.isConfirmed) blocker.proceed();
      else blocker.reset();
    });
  }, [blocker]);

  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  return () => {
    allowed.current = true;
  };
}
