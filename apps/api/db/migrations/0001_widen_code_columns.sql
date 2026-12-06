-- 0001: perlebar kolom kode master dari varchar(6) ke varchar(10)  (PRD B15)
--
-- STATUS: disetujui 25-11-2026 (D9). Dijalankan dengan `pnpm --filter @reparasi/api db:apply`;
--         di produksi saat cut-over, setelah backup (lihat README).
--
-- Alasan: kode berformat XX-999 maksimal 6 karakter. Sisa nomor per 24-11-2026:
--   customer CS-855 -> tinggal 144 kode, part PR-627 -> tinggal 372 kode.
-- Setelah penuh, aplikasi baru MENOLAK menyimpan (409) supaya tidak ada kode terpotong/dobel.
-- varchar(10) = prefix 3 + 7 digit.
--
-- Kolom rujukan (yang menyimpan kode master lain) ikut diperlebar, misalnya tb_ms_vehicle.oid_customer.
-- Aman untuk data yang ada: hanya menambah panjang, isi tidak berubah. Di MySQL 8 perubahan ini in-place
-- (tanpa rebuild tabel) karena panjang byte tetap < 256.
-- Aplikasi lama tetap bisa membaca; generatornya memang sudah rusak setelah nomor 999 (PRD B6).
--
-- numbering.ts sudah memakai maxLength 10 untuk semua kode master.

ALTER TABLE tb_com_brand   MODIFY oid_brand    VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL;
ALTER TABLE tb_com_model   MODIFY oid_model    VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
                           MODIFY oid_brand    VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL;
ALTER TABLE tb_com_type    MODIFY oid_type     VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
                           MODIFY oid_brand    VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
                           MODIFY oid_model    VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL;
ALTER TABLE tb_com_ccunit  MODIFY oid_ccunit   VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL;
ALTER TABLE tb_com_color   MODIFY oid_color    VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL;
ALTER TABLE tb_com_jenis   MODIFY oid_jenis    VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL;
ALTER TABLE tb_com_satuan  MODIFY oid_satuan   VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL;
ALTER TABLE tb_ms_customer MODIFY oid_customer VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL;
ALTER TABLE tb_ms_supplier MODIFY oid_supplier VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL;
ALTER TABLE tb_ms_parts    MODIFY oid_part     VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL;
ALTER TABLE tb_ms_vehicle  MODIFY oid_vehicle  VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
                           MODIFY oid_brand    VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
                           MODIFY oid_model    VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
                           MODIFY oid_type     VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
                           MODIFY oid_jenis    VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
                           MODIFY oid_color    VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
                           MODIFY oid_customer VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL;
