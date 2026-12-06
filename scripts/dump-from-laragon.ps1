# Ambil dump data asli db_reparasi dari MySQL Laragon untuk database dev di Docker.
# Hasil: docker/mysql/seed/db_reparasi.sql (di-.gitignore, berisi data pelanggan, jangan di-commit).
# Setelah itu reset volume dev:  docker compose down -v ; docker compose watch
param(
  [string]$User = 'root',
  [string]$Database = 'db_reparasi'
)

$ErrorActionPreference = 'Stop'
$out = Join-Path $PSScriptRoot '..\docker\mysql\seed\db_reparasi.sql'

# Dump hanya membaca; tidak mengubah db_reparasi. Password ditanyakan secara interaktif.
& mysqldump -u $User -p --single-transaction --no-tablespaces --skip-triggers `
  --default-character-set=utf8mb4 --result-file=$out $Database

Write-Host "Dump tersimpan di $out"
