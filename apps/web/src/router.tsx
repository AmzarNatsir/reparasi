import type { ComponentType } from 'react';
import { createBrowserRouter, isRouteErrorResponse, useRouteError, type RouteObject } from 'react-router';
import { AppLayout } from './layouts/AppLayout';
import { guestOnlyLoader, requireAuthLoader } from './lib/auth';
import { ALL_MENU_PATHS } from './menu';
import { ComingSoonPage, NotFoundPage } from './pages/ComingSoon';
import { MASTER_KEYS, MASTER_PATHS } from './pages/common/masterPaths';
import { PO_PATHS } from './pages/po/poPaths';
import { RECEIVE_PATHS } from './pages/receive/receivePaths';
import { SERVICE_PATHS } from './pages/service/servicePaths';

function RouteError() {
  const error = useRouteError();
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : 'Terjadi kesalahan';
  return (
    <div className="p-4">
      <h1 className="h5">Terjadi kesalahan</h1>
      <p className="text-danger">{message}</p>
      <a href="/home">Kembali ke beranda</a>
    </div>
  );
}

function PageLoading() {
  return (
    <div className="d-flex justify-content-center align-items-center py-5 text-body-secondary">
      <span className="spinner-border spinner-border-sm me-2" aria-hidden />
      Memuat…
    </div>
  );
}

/** Halaman dimuat per chunk (NFR-02). */
const page = <K extends string>(loader: () => Promise<Record<K, ComponentType>>, name: K) => ({
  lazy: async () => ({ Component: (await loader())[name] }),
});

/** Halaman master (daftar, tambah, ubah, lihat) untuk setiap entri MASTER_PATHS; URL = aplikasi lama. */
function masterRoutes(): RouteObject[] {
  const load = () => Promise.all([import('./pages/common/MasterPages'), import('./pages/common/masters')]);
  return MASTER_KEYS.flatMap((key): RouteObject[] => {
    const p = MASTER_PATHS[key];
    return [
      {
        path: p.list,
        lazy: async () => {
          const [{ MasterListPage }, { MASTERS }] = await load();
          return { Component: () => <MasterListPage key={key} config={MASTERS[key]} /> };
        },
      },
      {
        path: p.create,
        lazy: async () => {
          const [{ MasterFormPage }, { MASTERS }] = await load();
          return { Component: () => <MasterFormPage key={key} config={MASTERS[key]} mode="create" /> };
        },
      },
      {
        path: p.edit,
        lazy: async () => {
          const [{ MasterFormPage }, { MASTERS }] = await load();
          return { Component: () => <MasterFormPage key={key} config={MASTERS[key]} mode="edit" /> };
        },
      },
      {
        path: p.show,
        lazy: async () => {
          const [{ MasterShowPage }, { MASTERS }] = await load();
          return { Component: () => <MasterShowPage key={key} config={MASTERS[key]} /> };
        },
      },
    ];
  });
}

/** Path menu yang sudah punya halaman sendiri (sisanya -> "Segera hadir"). */
const IMPLEMENTED = new Set<string>([
  '/home',
  '/dashboard',
  '/pengaturan/ppn_margin_harga_jual',
  '/manajemen_stok/kartu_stok',
  PO_PATHS.list,
  PO_PATHS.create,
  RECEIVE_PATHS.list,
  RECEIVE_PATHS.create,
  SERVICE_PATHS.list,
  SERVICE_PATHS.create,
  ...MASTER_KEYS.flatMap((k) => [MASTER_PATHS[k].list, MASTER_PATHS[k].create]),
]);

// URL mengikuti aplikasi lama (PRD §7). Path lama yang belum dipindahkan -> "Segera hadir".
export const router = createBrowserRouter([
  {
    path: '/',
    loader: guestOnlyLoader,
    errorElement: <RouteError />,
    HydrateFallback: PageLoading,
    ...page(() => import('./pages/auth/Login'), 'LoginPage'),
  },
  {
    loader: requireAuthLoader,
    element: <AppLayout />,
    errorElement: <RouteError />,
    HydrateFallback: PageLoading,
    children: [
      { path: '/home', ...page(() => import('./pages/home/Home'), 'HomePage') },
      { path: '/dashboard', ...page(() => import('./pages/dashboard/Dashboard'), 'DashboardPage') },
      ...masterRoutes(),
      {
        path: '/manajemen_stok/kartu_stok',
        ...page(() => import('./pages/parts/KartuStok'), 'KartuStokPage'),
      },
      { path: '/pemesanan', ...page(() => import('./pages/po/PoPages'), 'PoIndexRedirect') },
      { path: PO_PATHS.list, ...page(() => import('./pages/po/PoList'), 'PoListPage') },
      { path: PO_PATHS.create, ...page(() => import('./pages/po/PoPages'), 'PoCreatePage') },
      { path: PO_PATHS.items, ...page(() => import('./pages/po/PoItems'), 'PoItemsPage') },
      { path: PO_PATHS.editItem, ...page(() => import('./pages/po/PoPages'), 'PoEditItemRedirect') },
      { path: PO_PATHS.detail, ...page(() => import('./pages/po/PoPages'), 'PoDetailPage') },
      { path: '/penerimaan', ...page(() => import('./pages/receive/ReceivePages'), 'ReceiveIndexRedirect') },
      { path: RECEIVE_PATHS.list, ...page(() => import('./pages/receive/ReceivePages'), 'ReceiveListPage') },
      {
        path: RECEIVE_PATHS.create,
        ...page(() => import('./pages/receive/ReceiveCreate'), 'ReceiveCreatePage'),
      },
      {
        path: RECEIVE_PATHS.detail,
        ...page(() => import('./pages/receive/ReceivePages'), 'ReceiveDetailPage'),
      },
      { path: '/service', ...page(() => import('./pages/service/ServicePages'), 'ServiceIndexRedirect') },
      { path: SERVICE_PATHS.list, ...page(() => import('./pages/service/ServicePages'), 'ServiceListPage') },
      {
        path: SERVICE_PATHS.create,
        ...page(() => import('./pages/service/ServiceCreate'), 'ServiceCreatePage'),
      },
      {
        path: SERVICE_PATHS.detail,
        ...page(() => import('./pages/service/ServicePages'), 'ServiceDetailPage'),
      },
      {
        path: '/pengaturan/ppn_margin_harga_jual',
        ...page(() => import('./pages/pengaturan/PpnMargin'), 'PpnMarginPage'),
      },
      ...ALL_MENU_PATHS.filter((p) => !IMPLEMENTED.has(p)).map((path) => ({
        path,
        element: <ComingSoonPage />,
      })),
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
