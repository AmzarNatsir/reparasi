-- Dijalankan sekali saat volume db-data masih kosong.
CREATE DATABASE IF NOT EXISTS db_reparasi_dev  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS db_reparasi_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- User aplikasi hanya punya akses ke database dev & test (PRD §5.4).
GRANT ALL PRIVILEGES ON db_reparasi_dev.*  TO 'reparasi'@'%';
GRANT ALL PRIVILEGES ON db_reparasi_test.* TO 'reparasi'@'%';
FLUSH PRIVILEGES;
