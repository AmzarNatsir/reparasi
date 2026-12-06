import { useEffect, useState } from 'react';
import { partImageUrl } from '@reparasi/shared';

/** Gambar part di halaman detail; klik untuk melihat ukuran penuh (FR-PRT-04). */
export function PartImageCard({ gambar, name }: { gambar: string | null; name: string }) {
  const [open, setOpen] = useState(false);
  const url = partImageUrl(gambar);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="card master-card mt-3">
      <div className="card-header master-card-header">
        <span className="fw-semibold">Gambar</span>
      </div>
      <div className="card-body">
        {url ? (
          <button
            type="button"
            className="part-image-thumb"
            onClick={() => setOpen(true)}
            title="Lihat ukuran penuh"
          >
            <img src={url} alt={`Gambar ${name}`} />
            <span className="part-image-zoom" aria-hidden>
              <i className="fa-solid fa-magnifying-glass-plus" />
            </span>
          </button>
        ) : (
          <p className="text-body-secondary small mb-0">
            <i className="fa-regular fa-image me-1" aria-hidden />
            Belum ada gambar. Tambahkan lewat tombol Ubah.
          </p>
        )}
      </div>
      {open && url && (
        <div
          className="lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`Gambar ${name}`}
          onClick={() => setOpen(false)}
        >
          <img src={url} alt={`Gambar ${name}`} onClick={(e) => e.stopPropagation()} />
          <button
            type="button"
            className="btn-close btn-close-white lightbox-close"
            aria-label="Tutup"
            onClick={() => setOpen(false)}
          />
        </div>
      )}
    </div>
  );
}

/** Gambar kecil di daftar part. */
export function PartThumb({ gambar }: { gambar: string | null }) {
  const url = partImageUrl(gambar);
  // Tanpa gambar: tidak menampilkan apa pun, supaya kolom nama tidak menyempit.
  return url ? <img src={url} alt="" className="part-thumb" loading="lazy" /> : null;
}
