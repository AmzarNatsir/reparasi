# Rencana Tech Stack dan Base Tech — Reparasi (React + Node)

|                     |                                                                                                                                                                              |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Dokumen**         | Rencana Tech Stack dan fondasi kode (base tech)                                                                                                                              |
| **Versi**           | 2.1 (Draft). Lingkungan Docker sudah berjalan (§2, §10)                                                                                                                      |
| **Tanggal**         | 24 November 2026                                                                                                                                                             |
| **Acuan**           | [PRD.md](PRD.md) v1.2                                                                                                                                                        |
| **Keputusan dasar** | Tanpa Laravel/PHP. Frontend **React SPA**, backend **API Node.js (Fastify)**, semuanya dalam **satu monorepo TypeScript**. Database `db_reparasi` (MySQL) dipakai apa adanya |

---

## 1. Ringkasan Arsitektur

```
                     ┌──────────────── monorepo (pnpm workspaces) ────────────────┐
                     │                                                            │
Browser ── HTTPS ──► │  apps/api  (Fastify)                                       │
                     │   ├─ /api/*        JSON API (auth, master, PO, service…)   │ ──► MySQL db_reparasi
                     │   ├─ /api/*/print  PDF (@react-pdf/renderer)               │     (skema lama, tanpa perubahan)
                     │   ├─ /api/*/export Excel (exceljs)                         │
                     │   ├─ /storage/*    gambar part                             │
                     │   └─ /*            file statis hasil build apps/web        │
                     │                                                            │
                     │  apps/web  (React 19 + Vite, SPA)                          │
                     │  packages/shared   pricing, money, schema zod, tipe API    │
                     └────────────────────────────────────────────────────────────┘
```

**Prinsip:**

1. **Satu origin di produksi.** Fastify melayani API sekaligus file statis SPA, jadi cookie session aman dengan `SameSite` dan tidak perlu CORS.
2. **Logika bisnis ditulis sekali.** Perhitungan harga, PPN, dan total (BR-03, BR-08, BR-09, BR-16, BR-17) ada di `packages/shared`. Browser memakainya untuk tampilan, server memakainya untuk menghitung ulang (BR-12). Masalah "PHP dan JS harus sama" (BR-15) hilang karena kodenya memang sama.
3. **Validasi ditulis sekali.** Schema `zod` di `shared` dipakai form React (react-hook-form) dan validasi request di Fastify.
4. **Database lama adalah sumber kebenaran skema.** Skema Drizzle dibuat dengan _introspection_ dari database, bukan sebaliknya. Tabel lama tidak pernah diubah oleh tool.
5. **Kode PHP lama menjadi spesifikasi.** Controller dan trait di `appReparation` dipakai sebagai acuan saat port. Setiap port disertai test.

## 2. Prasyarat Lingkungan: Docker

Semua runtime berjalan di **Docker**, jadi Node.js, pnpm, dan MySQL tidak perlu dipasang di Windows. Cara menjalankannya ada di [README.md](../README.md).

| Tool           | Di host                           | Di container                                    | Catatan                                                                                                                                |
| -------------- | --------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Docker Desktop | 26.1 + Compose 2.27 (terpasang)   | –                                               | Compose ≥ 2.22 diperlukan untuk `docker compose watch`                                                                                 |
| Node.js        | tidak perlu (host: 22)            | `node:24-alpine`                                |                                                                                                                                        |
| pnpm           | tidak perlu                       | 10.12.1 via corepack (`packageManager`)         | pnpm 10 memblokir script install, jadi `esbuild` di-whitelist di `pnpm-workspace.yaml`                                                 |
| MySQL          | Laragon 5.7 (hanya aplikasi lama) | `mysql:8.4` (dapat diganti lewat `MYSQL_IMAGE`) | Dump sumber `dbreparation.sql` dibuat dari **MySQL 8.0.20**, jadi image 8.x dipakai. Samakan dengan produksi bila sudah diketahui (T2) |
| Git            | belum                             | –                                               | `git init` di M0                                                                                                                       |
| PHP            | 8.2                               | –                                               | Hanya untuk aplikasi lama sebagai pembanding                                                                                           |

**Versi yang terkunci di lockfile** (hasil resolve, 24-11-2026):

| Paket                | Versi   |
| -------------------- | ------- |
| fastify              | 5.12.8  |
| @fastify/static      | 8.3.0   |
| mysql2               | 3.24.6  |
| zod                  | 4.6.7   |
| tsx                  | 4.23.15 |
| tsup                 | 8.5.1   |
| react                | 19.3.1  |
| vite                 | 7.3.8   |
| @vitejs/plugin-react | 5.2.0   |
| vitest               | 3.2.7   |
| typescript           | 5.9.3   |

### 2.1 Layanan Docker

| File                            | Isi                                                                                                                                                                                                 |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Dockerfile`                    | Multi-stage: `base` (Node 24 + pnpm + TZ WITA), `deps`, `dev`, `build`, `prod` (runtime ±222 MB, user `node`, healthcheck)                                                                          |
| `compose.yaml` (dev)            | `db` (MySQL, port host 3307), `api` (tsx watch, :3000), `web` (Vite, :5173, proxy ke `api`). Hot-reload lewat `develop.watch` (sync), bukan bind mount, supaya file watching tetap andal di Windows |
| `compose.prod.yaml`             | Satu service `app` (target `prod`). DB eksternal lewat `PROD_DB_*`                                                                                                                                  |
| `docker/mysql/init/`            | Membuat `db_reparasi_dev` dan `db_reparasi_test`, memberi grant user `reparasi` **hanya** ke dua database itu, lalu memuat seed                                                                     |
| `docker/mysql/seed/`            | `schema.sql` (skema saja, 36 tabel, di-commit). `dbreparation.sql` atau `db_reparasi.sql` (berisi data, di-.gitignore)                                                                              |
| `scripts/dump-from-laragon.ps1` | Dump data asli dari Laragon (hanya baca) ke folder seed                                                                                                                                             |

**Sudah diverifikasi berjalan:**

- `docker compose up`: db sehat, seed termuat, dan `/api/health` membaca `db_reparasi_dev` (MySQL 8.4.13) langsung dan lewat proxy Vite.
- `docker compose watch`: perubahan source terbaca di API sekitar 1 detik.
- Typecheck tiga paket dan 13 unit test `money.ts` lulus.
- Guard `DB_NAME=db_reparasi` menolak start.
- `db_reparasi_test` berisi 36 tabel tanpa data, dan user aplikasi tidak bisa melihat database lain.
- Image `prod` melayani SPA, fallback route SPA (`/pemesanan`), dan API (404 JSON) di satu port.

## 3. Stack Backend (`apps/api`)

| Kebutuhan         | Pilihan                                           | Alasan dan catatan                                                                                                                                                                |
| ----------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Runtime           | Node.js 24 LTS                                    |                                                                                                                                                                                   |
| Framework HTTP    | **Fastify 5**                                     | Cepat, dukungan TypeScript dan schema bawaan, logger `pino` bawaan, ekosistem plugin resmi                                                                                        |
| Validasi dan tipe | **zod 4** + `fastify-type-provider-zod`           | Schema dari `packages/shared`. Tipe request dan response diturunkan otomatis                                                                                                      |
| Akses database    | **Drizzle ORM** + driver `mysql2`                 | Gaya penulisannya dekat dengan SQL, jadi query lama mudah diport. Mendukung `db.transaction()` dan `.for('update')` (BR-13, BR-18, BR-19). Skema dibuat dengan `drizzle-kit pull` |
| Session dan auth  | `@fastify/cookie` + **`@fastify/secure-session`** | Cookie terenkripsi (`httpOnly`, `secure`, `sameSite=lax`) yang hanya berisi `userId` dan `issuedAt`. Tidak butuh tabel baru. Masa berlaku 8 jam                                   |
| Password          | `bcryptjs`                                        | Kompatibel dengan hash Laravel di tabel `users`, lihat §6.1                                                                                                                       |
| CSRF              | `@fastify/csrf-protection`                        | Token diambil SPA lewat `GET /api/auth/csrf` dan dikirim di header `x-csrf-token` untuk semua mutasi (NFR-03)                                                                     |
| Hak akses         | Modul sendiri, `rbac.ts`                          | Membaca tabel Spatie yang sudah ada (`roles`, `permissions`, `model_has_roles`, dengan `model_type = 'App\Models\User'`). Dipakai di M6 (D4)                                      |
| Upload gambar     | `@fastify/multipart` + `@fastify/static`          | Simpan ke `storage/parts/`. Batas 2 MB, hanya gambar (NFR-03). File lama dari `storage/app/public/parts` disalin                                                                  |
| PDF               | **`@react-pdf/renderer`**                         | Template nota service dan PO ditulis sebagai komponen React (TSX) di server, ukuran A4 (FR-PO-06, FR-SRV-07). Cadangan: Puppeteer, jika layout HTML lama harus sama persis        |
| Excel             | **`exceljs`**                                     | Export daftar service per rentang tanggal (FR-SRV-08)                                                                                                                             |
| Rate limit login  | `@fastify/rate-limit`                             | Misalnya 5 percobaan per menit per IP dan email                                                                                                                                   |
| Keamanan header   | `@fastify/helmet`                                 |                                                                                                                                                                                   |
| Logging           | `pino` (bawaan Fastify) + `pino-pretty` (dev)     | Log transaksi gagal berisi user, route, dan payload ringkas (NFR-07). File log dirotasi di produksi                                                                               |
| Konfigurasi       | `zod` untuk memvalidasi `process.env`             | Aplikasi gagal start jika `.env` tidak lengkap                                                                                                                                    |
| Dev runner        | `tsx watch`                                       | Build produksi memakai `tsup`                                                                                                                                                     |

### 3.1 Struktur Lapisan API

```
apps/api/src/
├─ server.ts              # buat instance Fastify, daftarkan plugin & modul
├─ env.ts                 # schema zod untuk .env
├─ db/
│  ├─ client.ts           # pool mysql2 + drizzle
│  ├─ schema.ts           # hasil drizzle-kit pull (disunting manual: relasi, tipe)
│  └─ relations.ts
├─ plugins/               # session, csrf, auth-guard, error-handler, static, multipart
├─ lib/
│  ├─ numbering.ts        # port GenerateOid + perbaikan B6 (SELECT … FOR UPDATE)
│  ├─ idCipher.ts         # port Converts::encrypt_decrypt (kompatibel link lama, B9)
│  ├─ softDelete.ts       # helper filter per tabel (deleted_at / crud / aktif)
│  ├─ audit.ts            # isi user_at / user_up / user_del (BR-11)
│  ├─ listQuery.ts        # pagination + pencarian + sort seragam
│  └─ settings.ts         # port GetData (PPN & margin, default 0 – BR-10)
├─ modules/               # satu folder per modul PRD
│  ├─ auth/  home/  common/  customer/  supplier/  vehicle/  pekerjaan/
│  ├─ parts/  po/  penerimaan/  service/  pengaturan/
│  │   └─ <modul>.routes.ts · <modul>.service.ts · <modul>.repo.ts · <modul>.test.ts
├─ pdf/                   # PoDocument.tsx, ServiceNota.tsx
└─ export/                # serviceExport.ts
```

Aturannya:

- `routes` hanya berisi validasi (zod) dan pemanggilan service.
- `service` berisi logika bisnis dan transaksi DB.
- `repo` berisi query Drizzle.
- Tidak boleh ada query di `routes`.

## 4. Stack Frontend (`apps/web`)

| Kebutuhan               | Pilihan                                                  | Catatan                                                                                                 |
| ----------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| UI                      | **React 19** + TypeScript `strict`                       |                                                                                                         |
| Build                   | **Vite** (versi stabil terbaru) + `@vitejs/plugin-react` | Proxy `/api` dan `/storage` ke Fastify saat dev. Code splitting per halaman                             |
| Routing                 | **React Router v7** (mode data, `createBrowserRouter`)   | URL lama dipertahankan (PRD §7). Route dilindungi lewat loader `requireAuth`                            |
| Data server             | **TanStack Query v5**                                    | Cache, refetch, dan invalidasi setelah mutasi. Wrapper `useApiQuery` dan `useApiMutation`               |
| HTTP                    | Wrapper `fetch` sendiri (`lib/api.ts`)                   | Menambahkan CSRF, `credentials: 'include'`, dan mengubah error 401/422/500 menjadi objek yang konsisten |
| Form                    | **react-hook-form** + `@hookform/resolvers/zod`          | Memakai schema dari `shared`. Pesan error 422 dari server dipetakan ke field                            |
| CSS dan komponen        | **Bootstrap 5.3** + `react-bootstrap` + `sass`           | Tampilan mirip KaiAdmin (D2-a). Hanya SCSS-nya yang diport                                              |
| Ikon                    | `@fortawesome/fontawesome-free`                          | Sama dengan aplikasi lama                                                                               |
| Tabel                   | `@tanstack/react-table` v8                               | `manualPagination`, data dari `listQuery` di server                                                     |
| Select dan autocomplete | `react-select` (Async)                                   | Part, unit, pekerjaan, PO                                                                               |
| Input uang              | `react-number-format`                                    | Pemisah ribuan koma (BR-02). Nilai di state berupa `number`                                             |
| Konfirmasi              | `sweetalert2` + `sweetalert2-react-content`              |                                                                                                         |
| Notifikasi              | `react-hot-toast`                                        |                                                                                                         |
| Lightbox                | `yet-another-react-lightbox`                             | Pratinjau gambar part (FR-PRT-04)                                                                       |
| Tanggal                 | `dayjs` + locale `id`                                    | Tampilan `DD-MM-YYYY`, payload `YYYY-MM-DD`                                                             |

Tidak dipakai di base: Redux/Zustand (state server cukup ditangani TanStack Query, state lain per halaman), Next.js/SSR (aplikasi internal tanpa kebutuhan SEO), dan library UI berat lain.

```
apps/web/src/
├─ main.tsx  router.tsx  queryClient.ts
├─ lib/        api.ts, auth.ts (useMe, requireAuth), date.ts
├─ hooks/      useServerTable, useConfirm, useFlash
├─ layouts/    AppLayout.tsx (sidebar, header), AuthLayout.tsx
├─ components/ ServerDataTable, MoneyInput, AsyncSelect, ConfirmDelete, Modal,
│              PageHeader, FormField, StatusBadge, ErrorBoundary
├─ pages/      sesuai PRD §7 (auth, home, common, customer, …, service)
└─ styles/     app.scss (bootstrap + port KaiAdmin)
```

## 5. Paket Bersama (`packages/shared`)

| File           | Isi                                                                                                                                                                                        |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `money.ts`     | `parseMoney("1,500,000") → 1500000`, `formatRupiah(1500000) → "Rp 1.500.000"`, `round` rupiah (BR-17)                                                                                      |
| `pricing.ts`   | `hargaJualPenerimaan(harga, ppn%, margin%)` (BR-03 + perbaikan B4), `subTotalReceive`, `totalNetReceive` (BR-09), `ringkasanService({jasa, parts, diskon, ppnAktif, ppn%})` (BR-08, BR-16) |
| `schemas/*.ts` | Schema zod per form dan request: `poHeader`, `poItem`, `penerimaan`, `service`, `part`, master, `login`, `listQuery`                                                                       |
| `types/api.ts` | `ListResponse<T>`, `ApiError`, DTO per modul                                                                                                                                               |
| `constants.ts` | Status PO (`Purchase Order`, `Receive`), cara bayar, prefix kode                                                                                                                           |
| `__tests__/`   | Golden test cases `pricing-cases.json` (BR-15)                                                                                                                                             |

Paket ini **tidak boleh** mengimpor apa pun dari `apps/*`, Node API, atau DOM. Isinya hanya TypeScript murni.

## 6. Kompatibilitas dengan Data dan Aplikasi Lama

Aplikasi lama tetap berjalan sampai cut-over (PRD §10). Karena itu, apa pun yang ditulis aplikasi baru harus tetap terbaca oleh aplikasi lama, dan sebaliknya.

### 6.1 Password (tabel `users`)

- Laravel menyimpan bcrypt dengan prefix `$2y$`. Algoritmanya sama dengan `$2b$`.
- Saat verifikasi: `bcrypt.compare(pw, hash.replace(/^\$2y\$/, '$2b$'))`.
- Saat menyimpan password baru: hash dengan cost 12, lalu ganti prefix `$2b$` menjadi `$2y$` supaya login di aplikasi lama tetap berfungsi.
- Kolom `remember_token` tidak dipakai.

### 6.2 ID terenkripsi di URL (B9)

`Converts::encrypt_decrypt` diport ke `idCipher.ts` dengan Node `crypto`:

- AES-256-CBC.
- Key = 32 karakter **pertama** dari hex `sha256(secret)`. PHP `openssl` memotong key ke 32 byte, jadi perilaku ini harus ditiru.
- IV = 16 karakter pertama dari hex `sha256(iv)`.
- Output = `base64(base64(ciphertext))`, karena PHP melakukan base64 dua kali.

Secret dan IV dipindah ke `.env`. Kompatibilitas dibuktikan dengan **test vector** yang dihasilkan dari PHP lama: minimal 5 pasang ID dan teks terenkripsi.

### 6.3 Skema database

- `drizzle-kit pull` dijalankan ke `db_reparasi_dev` untuk menghasilkan `schema.ts`. File ini lalu disunting manual (relasi, tipe kolom uang).
- **Dilarang** menjalankan `drizzle-kit push` atau `migrate` ke `db_reparasi`. Pasang guard di `drizzle.config.ts` yang menolak jika nama database = `db_reparasi`.
- Tabel `migrations` milik Laravel dibiarkan apa adanya.
- Tabel baru (kalau ada yang disetujui) dibuat sebagai file SQL di `apps/api/db/migrations/NNNN_*.sql`, ditinjau manual, dan dijalankan dengan skrip `pnpm db:apply`.
- Kolom `DECIMAL` dikembalikan `mysql2` sebagai string. Pakai opsi `decimalNumbers: true` atau `mapWith(Number)` di Drizzle supaya konsisten berupa `number`, sesuai BR-17 (rupiah penuh, aman untuk `number`).
- `timezone: '+08:00'` di pool `mysql2` (WITA), sama dengan `TZ=Asia/Makassar` di proses Node.

### 6.4 Soft delete dan audit

Tabel soft delete di PRD §5.4 diterapkan lewat `softDelete.ts`. `audit.ts` mengisi `user_at`, `user_up`, `user_del` dan timestamp `created_at`/`updated_at`, karena Eloquent tidak lagi mengisinya otomatis. Format waktunya harus `YYYY-MM-DD HH:mm:ss` (perbaikan B2).

### 6.5 URL lama

SPA memakai path yang sama dengan aplikasi lama. Endpoint file (print PDF, export Excel) pindah ke `/api/...`, sedangkan URL lamanya (`/pemesanan/print/:id`, `/service/print/:id`, `/service/servicExport/:awal/:akhir`) dipasang sebagai **redirect 302** di Fastify supaya bookmark tetap berfungsi.

## 7. Kontrak API

| Aspek           | Aturan                                                                                                                                                                                       |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prefix          | `/api`. Resource memakai kata benda jamak: `/api/po`, `/api/po/:id/items`, `/api/penerimaan`, `/api/service`, `/api/parts`, `/api/common/brand`                                              |
| Method          | `GET` baca, `POST` buat, `PUT` ubah, `DELETE` hapus. Tidak ada mutasi lewat GET (B8)                                                                                                         |
| Daftar          | `GET /api/po?page=1&pageSize=25&search=&sort=po_date:desc&tglAwal=&tglAkhir=`                                                                                                                |
| Respons daftar  | `{ "data": [...], "meta": { "page": 1, "pageSize": 25, "total": 120, "filtered": 12 } }`                                                                                                     |
| Respons tunggal | Objek resource langsung, tanpa pembungkus                                                                                                                                                    |
| Uang            | `number` dalam rupiah penuh. Format tampilan dibuat di frontend                                                                                                                              |
| Tanggal         | `date`: `"YYYY-MM-DD"`. `datetime`: ISO 8601 dengan offset `+08:00`                                                                                                                          |
| Error           | `{ "message": "…", "errors": { "field": ["pesan"] } }` dengan status 401, 403, 404, 409 (konflik, misalnya PO sudah diterima), 422 (validasi atau stok kurang), atau 500 (tanpa stack trace) |
| Auth            | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `GET /api/auth/csrf`                                                                                                    |

Format DataTables (`draw/start/length`) di PRD §7.1 **tidak dipakai lagi**, karena semua query ditulis ulang.

## 8. Kualitas dan Testing

| Area          | Tool                                                                | Cakupan minimum                                                                                                                                                                            |
| ------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Unit (shared) | **Vitest**                                                          | `money.ts`, `pricing.ts` (golden cases), schema zod                                                                                                                                        |
| Integrasi API | Vitest + `fastify.inject()` ke `db_reparasi_test`                   | Login (hash `$2y$`), `idCipher` test vector, numbering (paralel + > 999), penerimaan (stok, harga, PO diterima dua kali → 409), service (stok, agregasi part, stok kurang → 422), PO total |
| Komponen web  | Vitest + Testing Library + `jsdom`                                  | `MoneyInput`, `ServerDataTable`, ringkasan service                                                                                                                                         |
| E2E (P1)      | Playwright                                                          | Skenario UAT 3–6 (PRD §11)                                                                                                                                                                 |
| Lint          | ESLint 9 (flat) + `typescript-eslint` + `eslint-plugin-react-hooks` | Seluruh workspace                                                                                                                                                                          |
| Format        | Prettier                                                            |                                                                                                                                                                                            |
| Tipe          | `tsc --noEmit` per paket (TypeScript project references)            |                                                                                                                                                                                            |
| Git hook      | `lefthook` (atau husky + lint-staged)                               | Lint dan format pada file yang di-stage                                                                                                                                                    |

**Database test:** `db_reparasi_test` dibuat dari `docker/mysql/seed/schema.sql`, yaitu skema saja yang diekstrak dari `dbreparation.sql`. Data test diisi lewat factory sederhana di `apps/api/test/factories.ts`. Setiap test dibungkus transaksi yang di-rollback, atau tabel di-truncate per file test.

## 9. Struktur Monorepo dan Skrip

```
reparasi/
├─ apps/
│  ├─ api/     package.json · tsconfig.json · drizzle.config.ts · src/ · test/ · db/migrations/
│  └─ web/     package.json · tsconfig.json · vite.config.ts · index.html · src/
├─ packages/
│  └─ shared/  package.json · tsconfig.json · src/
├─ storage/    parts/  logs/           # di-.gitignore
├─ docs/       PRD.md · TECH-STACK.md
├─ pnpm-workspace.yaml · package.json · tsconfig.base.json
├─ eslint.config.js · .prettierrc · .editorconfig · .nvmrc · lefthook.yml
└─ .env.example
```

| Skrip (root)                                   | Isi                                                                                |
| ---------------------------------------------- | ---------------------------------------------------------------------------------- |
| `pnpm dev`                                     | API (`tsx watch`, :3000) dan web (Vite, :5173, proxy ke :3000), dijalankan paralel |
| `pnpm build`                                   | `shared`, lalu `web` (ke `apps/web/dist`), lalu `api` (ke `apps/api/dist`)         |
| `pnpm start`                                   | `node apps/api/dist/server.js`, yang juga melayani `apps/web/dist`                 |
| `pnpm test`                                    | Vitest di semua paket                                                              |
| `pnpm lint` / `pnpm typecheck` / `pnpm format` |                                                                                    |
| `pnpm db:pull`                                 | `drizzle-kit pull` ke `db_reparasi_dev` (dengan guard)                             |
| `pnpm db:apply`                                | Menjalankan SQL di `db/migrations` yang belum tercatat (dengan guard)              |
| `pnpm check:integrity`                         | Skrip cek integritas data (PRD §5.4)                                               |

### 9.1 `.env.example`

```dotenv
NODE_ENV=development
PORT=3000
APP_URL=http://localhost:5173
TZ=Asia/Makassar

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=db_reparasi_dev          # JANGAN db_reparasi saat development
DB_NAME_TEST=db_reparasi_test

SESSION_SECRET=                  # minimal 32 byte acak (secure-session)
SESSION_TTL_HOURS=8

ID_CIPHER_SECRET=                # nilai lama dari Converts.php, agar link lama valid (B9)
ID_CIPHER_IV=

UPLOAD_DIR=./storage/parts
UPLOAD_MAX_MB=2
LOG_LEVEL=info
```

## 10. Deploy (Docker)

- **Satu container** dari `Dockerfile` target `prod` (`compose.prod.yaml`). Container ini melayani API dan SPA di port 3000, dengan `restart: unless-stopped`.
- Server produksi cukup punya Docker Engine. Tidak perlu memasang Node.js di server, sehingga pertanyaan T1 menjadi "apakah server bisa menjalankan Docker".
- Database `db_reparasi` tetap di luar container (MySQL yang sudah ada), diakses lewat `PROD_DB_HOST`. Jika MySQL ada di host yang sama, pakai `host.docker.internal`.
- Reverse proxy Nginx, Caddy, atau IIS di depannya untuk HTTPS.
- Image dibangun di mesin build atau CI, lalu di-push ke registry, atau dibangun langsung di server dengan `--build`.
- Backup `mysqldump` `db_reparasi` wajib dilakukan sebelum cut-over.
- Folder `storage/parts` disalin dari `appReparation/storage/app/public/parts`.

## 11. Langkah Membangun Base Tech (M0, ±5 hari)

Status per 24-11-2026: ✅ selesai, ⏳ belum.

### Hari 1 — Lingkungan dan monorepo ✅

1. ✅ Docker: `Dockerfile`, `compose.yaml` (db, api, web, tools), `compose.prod.yaml`, init dan seed MySQL (§2.1).
2. ✅ Workspace: pnpm workspaces, `tsconfig.base.json` (strict), `git init`, ESLint 10 (flat, react-hooks hanya untuk web), Prettier, `.editorconfig`. ⏳ Git hook (lefthook) belum.
3. ✅ `db_reparasi_dev` berisi dump data asli (MySQL 8.0.45: 1.980 service, 1.161 part, 839 customer). `db_reparasi_test` berisi skema saja.

### Hari 2 — API inti dan database ✅

1. ✅ Fastify + plugin: helmet, cookie, secure-session, csrf, rate-limit (login), static, dan error handler (zod → 422, AppError, 500 tanpa detail). ⏳ Multipart menyusul bersama modul Parts (M4).
2. ✅ `drizzle-kit pull` menghasilkan 36 tabel di `src/db/schema.ts` dan `relations.ts`. Output migration dibuang supaya tidak bisa terjalankan.
3. ✅ `env.ts` (zod, guard `db_reparasi`), `db/client.ts` (session `time_zone +08:00`, `dateStrings`, `decimalNumbers`).

### Hari 3 — Kompatibilitas ✅

1. ✅ Auth: csrf, login, logout, me, dan guard. Diuji dengan hash `$2y$` asli dari PHP `password_hash`. Hash baru ditulis `$2y$`.
2. ✅ `idCipher.ts`: test vector dari replika PHP (sudah dibuktikan identik dengan trait asli). Kunci asli di `.env` juga dicek menghasilkan token yang sama dengan PHP.
3. ✅ `numbering.ts` (max+1, `FOR UPDATE`, batas panjang kolom), `audit.ts`, `softDelete.ts` (B14), `time.ts` (B2), `listQuery.ts`, beserta test-nya. ⏳ `settings.ts` menyusul bersama modul Pengaturan.

### Hari 4 — Web inti ✅

1. ✅ Vite, React Router 7 (loader `requireAuth`/`guestOnly`), TanStack Query (401 global → login), `lib/api.ts` (CSRF dengan retry), dan `AppLayout` dengan sidebar FR-AUTH-05 (URL lama, off-canvas di mobile).
2. ✅ Halaman Login, Dashboard (kerangka), toaster, `RouteError`, dan halaman "Segera hadir" untuk semua menu yang belum dipindah.
3. ✅ `packages/shared`: `money.ts`, schema zod (`login`, `brand`, `listQuery`), dan tipe API. ⏳ `pricing.ts` dan `pricing-cases.json` (M2).

### Hari 5 — Modul contoh dari ujung ke ujung ✅ (sebagian)

1. ✅ **Brand**: API daftar, detail, tambah, ubah, hapus (12 test integrasi, termasuk 6 penyimpanan paralel tanpa kode dobel), lalu UI `ServerDataTable`, form react-hook-form + zod (error 422 dipasang per field), halaman lihat, dan dialog konfirmasi hapus. URL `/common/brand`, `/common/brandCreate`, `/common/brandEdit/:id`, dan `/common/brandShow/:id` sama dengan aplikasi lama.
2. ⏳ `pnpm check:integrity`. Temuan manual sudah dicatat di PRD (B6, B14, B15).
3. ✅ README: setup Docker, service `tools`, dan larangan menulis ke `db_reparasi`.

### 11.1 Definisi Selesai Base Tech

- [x] Stack dev berjalan di Docker, dan login lewat proxy Vite berhasil (diuji dengan user sementara di `db_reparasi_dev`).
- [x] Modul Brand penuh: daftar dengan pagination dan pencarian, tambah (kode `BR-xxx` melanjutkan nomor terbesar: `BR-030`), ubah, hapus (DELETE + CSRF).
- [x] Test vector `idCipher` lulus, dan kunci asli menghasilkan token yang sama dengan PHP.
- [x] Hash password baru berprefix `$2y$` (format Laravel). ⏳ Belum dicoba login manual di aplikasi lama.
- [x] `pnpm build` berhasil, dan image `prod` melayani SPA dan API di satu port.
- [x] `pnpm check` (format, lint, typecheck, 51 test) lulus.
- [x] Guard `db_reparasi` terbukti menolak.
- [ ] Laporan integritas data (skrip). ⏳
- [x] Code splitting per halaman: chunk per halaman lewat `lazy` React Router, chunk `vendor` terpisah, SweetAlert2 dimuat saat dipakai. Kode aplikasi awal 28 kB, vendor 566 kB (173 kB gzip).

## 12. Dampak ke Jadwal PRD

Backend ditulis ulang, bukan dipakai ulang, jadi estimasinya naik:

| Fase                        | PRD v1.1 (Laravel) | Rencana ini           |
| --------------------------- | ------------------ | --------------------- |
| M0 Fondasi                  | 3 hari             | **5 hari**            |
| M1 Auth dan Layout          | 2                  | 2                     |
| M2 Komponen Umum            | 3                  | 4                     |
| M3 Master Data (API + UI)   | 4                  | **6**                 |
| M4 Stok                     | 2                  | 3                     |
| M5 Transaksi                | 9–10               | **11–12**             |
| M6 Pengaturan dan Hak Akses | 1–3                | 2–4                   |
| M7 QA dan Rilis             | 3                  | 4                     |
| **Total**                   | ±28–31 hari        | **±37–40 hari kerja** |

Sebagian kenaikan ini tertutup oleh `packages/shared`, karena perhitungan dan validasi tidak perlu ditulis dua kali.

## 13. Risiko Teknis

| ID  | Risiko                                                                                                            | Mitigasi                                                                                                     |
| --- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| R1  | Port logika PHP ke TypeScript berbeda perilaku secara halus (pembulatan, string kosong vs null, `+=` pada string) | Kode lama menjadi acuan. Feature test dibandingkan dengan hasil aplikasi lama untuk input yang sama (UAT #2) |
| R2  | `idCipher` tidak kompatibel, sehingga link lama rusak                                                             | Test vector dari PHP di hari 3. Jika gagal, sediakan endpoint redirect dari ID lama                          |
| R3  | Hash password tidak kompatibel                                                                                    | Diuji dengan akun asli di hari 3 (§6.1)                                                                      |
| R4  | `drizzle-kit pull` salah membaca tipe di MySQL 5.7 (misalnya `tinyint(1)`, `double`, `enum`)                      | Sunting `schema.ts` manual. Uji baca dan tulis setiap tabel di hari 2                                        |
| R5  | Tool ORM tidak sengaja mengubah `db_reparasi`                                                                     | Guard nama database di config dan skrip. User MySQL untuk dev tidak punya akses ke `db_reparasi`             |
| R6  | Layout PDF `@react-pdf` berbeda dari nota lama                                                                    | Bandingkan dengan PDF lama di M5. Cadangannya Puppeteer dengan HTML hasil port Blade                         |
| R7  | Hosting hanya mendukung PHP (shared hosting, tanpa Docker)                                                        | **Pastikan server bisa menjalankan Docker.** Jika tidak, butuh VPS                                           |
| R8  | Ada library React yang belum mendukung React 19                                                                   | Diverifikasi saat instalasi (hari 4). Semua library punya alternatif                                         |

## 14. Keputusan yang Dibutuhkan

| ID  | Pertanyaan                                                                                                 | Rekomendasi                                                                                |
| --- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| T1  | Server produksi bisa menjalankan Docker (VPS Linux atau Windows Server dengan Docker)?                     | **Wajib dijawab sebelum rilis.** Pengembangan sudah bisa jalan tanpa jawaban ini           |
| T2  | Versi MySQL di produksi?                                                                                   | Perlu diketahui untuk test (R4)                                                            |
| T3  | PDF: `@react-pdf/renderer` atau Puppeteer?                                                                 | `@react-pdf` (lebih ringan). Puppeteer hanya jika nota harus sama persis dengan versi lama |
| T4  | Session: cookie terenkripsi (tanpa tabel) atau session di DB (bisa dicabut dari server, butuh tabel baru)? | Cookie terenkripsi untuk rilis pertama                                                     |
