# Pattallassang Reparasi

Sistem bengkel (service, stok, pembelian), ditulis ulang dari Laravel ke **React SPA + API Node (Fastify)** dalam monorepo TypeScript. Semuanya dijalankan dengan **Docker**.

- Kebutuhan produk: [docs/PRD.md](docs/PRD.md)
- Tech stack dan arsitektur: [docs/TECH-STACK.md](docs/TECH-STACK.md)

> ⚠️ **Jangan pernah mengarahkan aplikasi development atau tool database ke `db_reparasi` (data asli).**
> API menolak start jika `DB_NAME=db_reparasi` di luar `NODE_ENV=production`.

## Prasyarat

- Docker Desktop (Compose v2.22+).
- Node.js **tidak** perlu dipasang di Windows, karena semua perintah jalan di dalam container.

## Menjalankan (development)

```bash
cp .env.example .env          # sekali saja; sesuaikan bila perlu
docker compose watch          # build + jalankan db, api, web dengan hot-reload
```

| Layanan    | URL                                             | Isi                                   |
| ---------- | ----------------------------------------------- | ------------------------------------- |
| Web (Vite) | http://localhost:5173                           | SPA React. `/api` di-proxy ke API     |
| API        | http://localhost:3000/api/health                | Fastify                               |
| MySQL      | `localhost:3307` (user `reparasi` / `reparasi`) | `db_reparasi_dev`, `db_reparasi_test` |

`docker compose watch` menyinkronkan perubahan di `apps/*/src` dan `packages/shared/src` ke container (sekitar 1 detik). Perubahan `package.json` memicu rebuild image.

### Perintah yang sering dipakai

Service `tools` menjalankan perintah sekali jalan di atas source host (bind mount). `node_modules` tetap dari image.

```bash
docker compose run --rm tools pnpm check       # format + lint + typecheck + semua test (wajib lulus sebelum commit)
docker compose run --rm tools pnpm test        # test saja (API memakai db_reparasi_test)
docker compose run --rm tools pnpm lint
docker compose run --rm tools pnpm format      # rapikan format
docker compose logs -f api                     # log API
docker compose down                            # hentikan (data DB tetap ada)
docker compose down -v                         # hentikan + HAPUS volume DB (seed ulang saat start)
```

Menambah dependensi: ubah `package.json`, lalu perbarui lockfile dan rebuild image:

```bash
docker compose run --rm --no-deps tools pnpm install --lockfile-only
docker compose build
```

Introspeksi ulang skema database (hanya ke `db_reparasi_dev`, ada guard-nya):

```bash
docker compose run --rm -w /app/apps/api tools pnpm db:pull
```

### Perubahan skema (`apps/api/db/migrations/NNNN_*.sql`)

File SQL baru dijalankan dengan `db:apply`, yang mencatat file yang sudah dijalankan di tabel `app_schema_migrations` (nama + checksum). File yang sudah dijalankan tidak boleh diubah; buat file baru.

```bash
docker compose run --rm -w /app/apps/api tools pnpm db:apply --dry-run   # lihat yang akan dijalankan
docker compose run --rm -w /app/apps/api tools pnpm db:apply             # jalankan ke db_reparasi_dev
```

Setelah menambah migrasi, perbarui juga skema test (`docker/mysql/seed/schema.sql`) dari `db_reparasi_dev` dengan `mysqldump --no-data`.

**Produksi:** backup dulu (`mysqldump db_reparasi`), lalu jalankan dengan `NODE_ENV=production` dan flag `--confirm-production`. Tanpa keduanya, `db:apply` menolak menulis ke `db_reparasi`.

| Migrasi                       | Isi                                          | Dev           | Produksi      |
| ----------------------------- | -------------------------------------------- | ------------- | ------------- |
| `0001_widen_code_columns.sql` | Kolom kode master `oid_*` → varchar(10) (D9) | ✅ 25-11-2026 | Saat cut-over |

## Akun untuk login

Aplikasi memakai tabel `users` yang sudah ada, dengan password yang sama seperti di aplikasi lama.

## Data database dev

Container MySQL diisi otomatis **sekali**, saat volume masih kosong, oleh `docker/mysql/init/`:

| Database           | Sumber                                                                                                                               |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `db_reparasi_test` | `docker/mysql/seed/schema.sql`: skema saja, di-commit                                                                                |
| `db_reparasi_dev`  | Prioritas: `seed/db_reparasi.sql` (dump data asli), lalu `seed/dbreparation.sql` (data contoh dari aplikasi lama), lalu `schema.sql` |

Memakai data asli dari MySQL Laragon (hanya dibaca, tidak diubah):

```powershell
.\scripts\dump-from-laragon.ps1          # menanyakan password root MySQL
docker compose down -v; docker compose watch
```

File dump berisi data pelanggan dan **di-.gitignore**. Jangan di-commit.

## Produksi

Satu container berisi API dan hasil build SPA, dengan database di luar container:

```bash
# isi PROD_DB_HOST, PROD_DB_USER, PROD_DB_PASSWORD, PROD_DB_NAME di .env
docker compose -f compose.prod.yaml up -d --build
```

Aplikasi berjalan di port `3000` (`APP_PORT`). Folder `storage/` (gambar part, log) di-mount dari host.

## Struktur

```
apps/api         Fastify API (src/server.ts, modules/*, db/*)
apps/web         React SPA (Vite)
packages/shared  Kode bersama web dan api (money, pricing, schema)
docker/mysql     init script + seed database dev/test
docs/            PRD dan tech stack
```
