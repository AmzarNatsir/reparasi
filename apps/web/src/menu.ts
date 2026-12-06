// Sidebar FR-AUTH-05. URL sama dengan aplikasi lama (route:list appReparation), supaya bookmark tetap berlaku.
export interface MenuLink {
  label: string;
  to: string;
}
export interface MenuGroup {
  label: string;
  icon: string;
  to?: string;
  children?: MenuLink[];
}

export const MENU: MenuGroup[] = [
  { label: 'Home', icon: 'fa-house', to: '/home' },
  { label: 'Dashboard', icon: 'fa-chart-line', to: '/dashboard' },
  {
    label: 'Data Master',
    icon: 'fa-layer-group',
    children: [
      { label: 'Brand', to: '/common/brand' },
      { label: 'Model', to: '/common/model' },
      { label: 'Type', to: '/common/type' },
      { label: 'CC Unit', to: '/common/ccunit' },
      { label: 'Color', to: '/common/color' },
      { label: 'Jenis', to: '/common/jenis' },
      { label: 'Satuan', to: '/common/satuan' },
      { label: 'Rak', to: '/common/rak' },
    ],
  },
  {
    label: 'Pengaturan',
    icon: 'fa-gear',
    children: [{ label: 'PPN & Margin Pricing', to: '/pengaturan/ppn_margin_harga_jual' }],
  },
  {
    label: 'Manajemen Pekerjaan',
    icon: 'fa-screwdriver-wrench',
    children: [
      { label: 'Kategori Pekerjaan', to: '/manajemen_pekerjaan/kategori_pekerjaan' },
      { label: 'Pekerjaan & Jasa', to: '/manajemen_pekerjaan/pekerjaan' },
    ],
  },
  {
    label: 'Manajemen Stok',
    icon: 'fa-boxes-stacked',
    children: [
      { label: 'Stok Baru', to: '/manajemen_stok/create' },
      { label: 'Daftar Stok', to: '/manajemen_stok' },
      { label: 'Kartu Stok', to: '/manajemen_stok/kartu_stok' },
    ],
  },
  { label: 'Customer', icon: 'fa-users', to: '/customer' },
  { label: 'Supplier', icon: 'fa-truck', to: '/supplier' },
  { label: 'Vehicle', icon: 'fa-car', to: '/vehicle' },
  {
    label: 'Pemesanan',
    icon: 'fa-cart-shopping',
    children: [
      { label: 'Baru', to: '/pemesanan/baru' },
      { label: 'Daftar', to: '/pemesanan/daftar' },
    ],
  },
  {
    label: 'Penerimaan',
    icon: 'fa-dolly',
    children: [
      { label: 'Baru', to: '/penerimaan/baru' },
      { label: 'Daftar', to: '/penerimaan/daftar' },
    ],
  },
  {
    label: 'Service',
    icon: 'fa-wrench',
    children: [
      { label: 'Baru', to: '/service/baru' },
      { label: 'Daftar', to: '/service/daftar' },
    ],
  },
];

/** Semua URL menu yang belum diimplementasikan diarahkan ke halaman "segera hadir". */
export const ALL_MENU_PATHS = MENU.flatMap((g) => (g.to ? [g.to] : (g.children ?? []).map((c) => c.to)));
