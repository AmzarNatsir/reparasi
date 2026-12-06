#!/bin/bash
# Dijalankan sekali saat volume db-data masih kosong (di-source oleh entrypoint image mysql).
#  - db_reparasi_test : skema saja (seed/schema.sql)
#  - db_reparasi_dev  : dump data asli (seed/db_reparasi.sql) jika ada,
#                       jika tidak: data contoh (seed/dbreparation.sql), jika tidak: skema saja.
set -eo pipefail

_seed_mysql() {
  mysql --protocol=socket -uroot -p"${MYSQL_ROOT_PASSWORD}" "$@"
}

echo "[seed] schema.sql -> db_reparasi_test"
_seed_mysql db_reparasi_test < /seed/schema.sql

dev_src=/seed/schema.sql
for candidate in /seed/db_reparasi.sql /seed/dbreparation.sql; do
  if [ -f "$candidate" ]; then
    dev_src="$candidate"
    break
  fi
done

echo "[seed] $(basename "$dev_src") -> db_reparasi_dev"
_seed_mysql db_reparasi_dev < "$dev_src"
echo "[seed] selesai"
