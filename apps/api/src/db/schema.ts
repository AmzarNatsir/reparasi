// Dihasilkan oleh `drizzle-kit pull` dari db_reparasi_dev (24-11-2026). Skema dimiliki database lama:
// jangan dipakai untuk push/migrate. Sunting manual hanya untuk tipe/relasi.
/* eslint-disable */
import { mysqlTable, mysqlSchema, AnyMySqlColumn, primaryKey, varchar, mediumtext, int, unique, bigint, text, longtext, timestamp, index, tinyint, foreignKey, double, date } from "drizzle-orm/mysql-core"
import { sql } from "drizzle-orm"

export const cache = mysqlTable("cache", {
	key: varchar({ length: 255 }).notNull(),
	value: mediumtext().notNull(),
	expiration: int().notNull(),
},
(table) => [
	primaryKey({ columns: [table.key], name: "cache_key"}),
]);

export const cacheLocks = mysqlTable("cache_locks", {
	key: varchar({ length: 255 }).notNull(),
	owner: varchar({ length: 255 }).notNull(),
	expiration: int().notNull(),
},
(table) => [
	primaryKey({ columns: [table.key], name: "cache_locks_key"}),
]);

export const failedJobs = mysqlTable("failed_jobs", {
	id: bigint({ mode: "number", unsigned: true }).autoincrement().notNull(),
	uuid: varchar({ length: 255 }).notNull(),
	connection: text().notNull(),
	queue: text().notNull(),
	payload: longtext().notNull(),
	exception: longtext().notNull(),
	failedAt: timestamp("failed_at", { mode: 'string' }).defaultNow().notNull(),
},
(table) => [
	primaryKey({ columns: [table.id], name: "failed_jobs_id"}),
	unique("failed_jobs_uuid_unique").on(table.uuid),
]);

export const jobBatches = mysqlTable("job_batches", {
	id: varchar({ length: 255 }).notNull(),
	name: varchar({ length: 255 }).notNull(),
	totalJobs: int("total_jobs").notNull(),
	pendingJobs: int("pending_jobs").notNull(),
	failedJobs: int("failed_jobs").notNull(),
	failedJobIds: longtext("failed_job_ids").notNull(),
	options: mediumtext(),
	cancelledAt: int("cancelled_at"),
	createdAt: int("created_at").notNull(),
	finishedAt: int("finished_at"),
},
(table) => [
	primaryKey({ columns: [table.id], name: "job_batches_id"}),
]);

export const jobs = mysqlTable("jobs", {
	id: bigint({ mode: "number", unsigned: true }).autoincrement().notNull(),
	queue: varchar({ length: 255 }).notNull(),
	payload: longtext().notNull(),
	attempts: tinyint({ unsigned: true }).notNull(),
	reservedAt: int("reserved_at", { unsigned: true }),
	availableAt: int("available_at", { unsigned: true }).notNull(),
	createdAt: int("created_at", { unsigned: true }).notNull(),
},
(table) => [
	index("jobs_queue_index").on(table.queue),
	primaryKey({ columns: [table.id], name: "jobs_id"}),
]);

export const migrations = mysqlTable("migrations", {
	id: int({ unsigned: true }).autoincrement().notNull(),
	migration: varchar({ length: 255 }).notNull(),
	batch: int().notNull(),
},
(table) => [
	primaryKey({ columns: [table.id], name: "migrations_id"}),
]);

export const modelHasPermissions = mysqlTable("model_has_permissions", {
	permissionId: bigint("permission_id", { mode: "number", unsigned: true }).notNull().references(() => permissions.id, { onDelete: "cascade" } ),
	modelType: varchar("model_type", { length: 255 }).notNull(),
	modelId: bigint("model_id", { mode: "number", unsigned: true }).notNull(),
},
(table) => [
	index("model_has_permissions_model_id_model_type_index").on(table.modelId, table.modelType),
	primaryKey({ columns: [table.permissionId, table.modelId, table.modelType], name: "model_has_permissions_permission_id_model_id_model_type"}),
]);

export const modelHasRoles = mysqlTable("model_has_roles", {
	roleId: bigint("role_id", { mode: "number", unsigned: true }).notNull().references(() => roles.id, { onDelete: "cascade" } ),
	modelType: varchar("model_type", { length: 255 }).notNull(),
	modelId: bigint("model_id", { mode: "number", unsigned: true }).notNull(),
},
(table) => [
	index("model_has_roles_model_id_model_type_index").on(table.modelId, table.modelType),
	primaryKey({ columns: [table.roleId, table.modelId, table.modelType], name: "model_has_roles_role_id_model_id_model_type"}),
]);

export const passwordResetTokens = mysqlTable("password_reset_tokens", {
	email: varchar({ length: 255 }).notNull(),
	token: varchar({ length: 255 }).notNull(),
	createdAt: timestamp("created_at", { mode: 'string' }),
},
(table) => [
	primaryKey({ columns: [table.email], name: "password_reset_tokens_email"}),
]);

export const permissions = mysqlTable("permissions", {
	id: bigint({ mode: "number", unsigned: true }).autoincrement().notNull(),
	name: varchar({ length: 255 }).notNull(),
	guardName: varchar("guard_name", { length: 255 }).notNull(),
	createdAt: timestamp("created_at", { mode: 'string' }),
	updatedAt: timestamp("updated_at", { mode: 'string' }),
},
(table) => [
	primaryKey({ columns: [table.id], name: "permissions_id"}),
	unique("permissions_name_guard_name_unique").on(table.name, table.guardName),
]);

export const roleHasPermissions = mysqlTable("role_has_permissions", {
	permissionId: bigint("permission_id", { mode: "number", unsigned: true }).notNull().references(() => permissions.id, { onDelete: "cascade" } ),
	roleId: bigint("role_id", { mode: "number", unsigned: true }).notNull().references(() => roles.id, { onDelete: "cascade" } ),
},
(table) => [
	primaryKey({ columns: [table.permissionId, table.roleId], name: "role_has_permissions_permission_id_role_id"}),
]);

export const roles = mysqlTable("roles", {
	id: bigint({ mode: "number", unsigned: true }).autoincrement().notNull(),
	name: varchar({ length: 255 }).notNull(),
	guardName: varchar("guard_name", { length: 255 }).notNull(),
	createdAt: timestamp("created_at", { mode: 'string' }),
	updatedAt: timestamp("updated_at", { mode: 'string' }),
},
(table) => [
	primaryKey({ columns: [table.id], name: "roles_id"}),
	unique("roles_name_guard_name_unique").on(table.name, table.guardName),
]);

export const sessions = mysqlTable("sessions", {
	id: varchar({ length: 255 }).notNull(),
	userId: bigint("user_id", { mode: "number", unsigned: true }),
	ipAddress: varchar("ip_address", { length: 45 }),
	userAgent: text("user_agent"),
	payload: longtext().notNull(),
	lastActivity: int("last_activity").notNull(),
},
(table) => [
	index("sessions_last_activity_index").on(table.lastActivity),
	index("sessions_user_id_index").on(table.userId),
	primaryKey({ columns: [table.id], name: "sessions_id"}),
]);

export const setPpnMarginHargaJual = mysqlTable("set_ppn_margin_harga_jual", {
	id: int({ unsigned: true }).autoincrement().notNull(),
	ppn: double(),
	margin: double(),
	createdAt: timestamp("created_at", { mode: 'string' }),
	updatedAt: timestamp("updated_at", { mode: 'string' }),
},
(table) => [
	primaryKey({ columns: [table.id], name: "set_ppn_margin_harga_jual_id"}),
]);

export const tbComBrand = mysqlTable("tb_com_brand", {
	id: bigint({ mode: "number", unsigned: true }).autoincrement().notNull(),
	oidBrand: varchar("oid_brand", { length: 10 }).notNull(),
	brandName: varchar("brand_name", { length: 20 }).notNull(),
	crud: varchar({ length: 1 }).notNull(),
	userAt: int("user_at").notNull(),
	userUp: int("user_up"),
	userDel: int("user_del"),
	createdAt: timestamp("created_at", { mode: 'string' }),
	updatedAt: timestamp("updated_at", { mode: 'string' }),
},
(table) => [
	primaryKey({ columns: [table.id], name: "tb_com_brand_id"}),
]);

export const tbComCcunit = mysqlTable("tb_com_ccunit", {
	id: bigint({ mode: "number", unsigned: true }).autoincrement().notNull(),
	oidCcunit: varchar("oid_ccunit", { length: 10 }).notNull(),
	ccUnit: varchar("cc_unit", { length: 20 }).notNull(),
	crud: varchar({ length: 1 }).notNull(),
	userAt: int("user_at").notNull(),
	userUp: int("user_up"),
	userDel: int("user_del"),
	createdAt: timestamp("created_at", { mode: 'string' }),
	updatedAt: timestamp("updated_at", { mode: 'string' }),
},
(table) => [
	primaryKey({ columns: [table.id], name: "tb_com_ccunit_id"}),
]);

export const tbComColor = mysqlTable("tb_com_color", {
	id: bigint({ mode: "number", unsigned: true }).autoincrement().notNull(),
	oidColor: varchar("oid_color", { length: 10 }).notNull(),
	colorIdn: varchar("color_idn", { length: 30 }).notNull(),
	colorEng: varchar("color_eng", { length: 30 }).notNull(),
	crud: varchar({ length: 1 }).notNull(),
	userAt: int("user_at").notNull(),
	userUp: int("user_up"),
	userDel: int("user_del"),
	createdAt: timestamp("created_at", { mode: 'string' }),
	updatedAt: timestamp("updated_at", { mode: 'string' }),
},
(table) => [
	primaryKey({ columns: [table.id], name: "tb_com_color_id"}),
]);

export const tbComJenis = mysqlTable("tb_com_jenis", {
	id: bigint({ mode: "number", unsigned: true }).autoincrement().notNull(),
	oidJenis: varchar("oid_jenis", { length: 10 }).notNull(),
	jenis: varchar({ length: 30 }).notNull(),
	crud: varchar({ length: 1 }).notNull(),
	userAt: int("user_at").notNull(),
	userUp: int("user_up"),
	userDel: int("user_del"),
	createdAt: timestamp("created_at", { mode: 'string' }),
	updatedAt: timestamp("updated_at", { mode: 'string' }),
},
(table) => [
	primaryKey({ columns: [table.id], name: "tb_com_jenis_id"}),
]);

export const tbComModel = mysqlTable("tb_com_model", {
	id: bigint({ mode: "number", unsigned: true }).autoincrement().notNull(),
	oidModel: varchar("oid_model", { length: 10 }).notNull(),
	oidBrand: varchar("oid_brand", { length: 10 }).notNull(),
	modelName: varchar("model_name", { length: 30 }).notNull(),
	crud: varchar({ length: 1 }).notNull(),
	userAt: int("user_at").notNull(),
	userUp: int("user_up"),
	userDel: int("user_del"),
	createdAt: timestamp("created_at", { mode: 'string' }),
	updatedAt: timestamp("updated_at", { mode: 'string' }),
},
(table) => [
	primaryKey({ columns: [table.id], name: "tb_com_model_id"}),
]);

export const tbComSatuan = mysqlTable("tb_com_satuan", {
	id: bigint({ mode: "number", unsigned: true }).autoincrement().notNull(),
	oidSatuan: varchar("oid_satuan", { length: 10 }).notNull(),
	satuan: varchar({ length: 30 }).notNull(),
	crud: varchar({ length: 1 }).notNull(),
	userAt: int("user_at").notNull(),
	userUp: int("user_up"),
	userDel: int("user_del"),
	createdAt: timestamp("created_at", { mode: 'string' }),
	updatedAt: timestamp("updated_at", { mode: 'string' }),
},
(table) => [
	primaryKey({ columns: [table.id], name: "tb_com_satuan_id"}),
]);

export const tbComType = mysqlTable("tb_com_type", {
	id: bigint({ mode: "number", unsigned: true }).autoincrement().notNull(),
	oidType: varchar("oid_type", { length: 10 }).notNull(),
	typeName: varchar("type_name", { length: 50 }).notNull(),
	oidBrand: varchar("oid_brand", { length: 10 }).notNull(),
	oidModel: varchar("oid_model", { length: 10 }).notNull(),
	crud: varchar({ length: 1 }).notNull(),
	userAt: int("user_at").notNull(),
	userUp: int("user_up"),
	userDel: int("user_del"),
	createdAt: timestamp("created_at", { mode: 'string' }),
	updatedAt: timestamp("updated_at", { mode: 'string' }),
},
(table) => [
	primaryKey({ columns: [table.id], name: "tb_com_type_id"}),
]);

export const tbMsCustomer = mysqlTable("tb_ms_customer", {
	id: bigint({ mode: "number", unsigned: true }).autoincrement().notNull(),
	oidCustomer: varchar("oid_customer", { length: 10 }).notNull(),
	customerName: varchar("customer_name", { length: 100 }).notNull(),
	customerAddress: varchar("customer_address", { length: 100 }).notNull(),
	customerEmail: varchar("customer_email", { length: 100 }).notNull(),
	customerPhone: varchar("customer_phone", { length: 100 }).notNull(),
	crud: varchar({ length: 1 }).notNull(),
	userAt: int("user_at").notNull(),
	userUp: int("user_up"),
	userDel: int("user_del"),
	createdAt: timestamp("created_at", { mode: 'string' }),
	updatedAt: timestamp("updated_at", { mode: 'string' }),
},
(table) => [
	primaryKey({ columns: [table.id], name: "tb_ms_customer_id"}),
]);

export const tbMsParts = mysqlTable("tb_ms_parts", {
	id: bigint({ mode: "number", unsigned: true }).autoincrement().notNull(),
	oidPart: varchar("oid_part", { length: 10 }).notNull(),
	partName: varchar("part_name", { length: 200 }).notNull(),
	idSatuan: int("id_satuan").notNull(),
	idJenis: int("id_jenis").notNull(),
	idBrand: int("id_brand").notNull(),
	stokAwal: int("stok_awal"),
	stokAkhir: int("stok_akhir"),
	hargaBeli: double("harga_beli"),
	hargaJual: double("harga_jual"),
	crud: varchar({ length: 1 }).notNull(),
	userAt: int("user_at").notNull(),
	userUp: int("user_up"),
	userDel: int("user_del"),
	createdAt: timestamp("created_at", { mode: 'string' }),
	updatedAt: timestamp("updated_at", { mode: 'string' }),
	deletedAt: timestamp("deleted_at", { mode: 'string' }),
	deskripsi: text(),
	gambar: varchar({ length: 100 }),
	idRak: int("id_rak"),
},
(table) => [
	primaryKey({ columns: [table.id], name: "tb_ms_parts_id"}),
]);

export const tbMsRak = mysqlTable("tb_ms_rak", {
	id: int({ unsigned: true }).autoincrement().notNull(),
	namaRak: varchar("nama_rak", { length: 50 }).notNull(),
	createdAt: timestamp("created_at", { mode: 'string' }),
	updatedAt: timestamp("updated_at", { mode: 'string' }),
},
(table) => [
	primaryKey({ columns: [table.id], name: "tb_ms_rak_id"}),
]);

export const tbMsSupplier = mysqlTable("tb_ms_supplier", {
	id: bigint({ mode: "number", unsigned: true }).autoincrement().notNull(),
	oidSupplier: varchar("oid_supplier", { length: 10 }).notNull(),
	supplierName: varchar("supplier_name", { length: 100 }).notNull(),
	supplierAddress: varchar("supplier_address", { length: 100 }).notNull(),
	supplierEmail: varchar("supplier_email", { length: 100 }).notNull(),
	supplierPhone: varchar("supplier_phone", { length: 100 }).notNull(),
	crud: varchar({ length: 1 }).notNull(),
	userAt: int("user_at").notNull(),
	userUp: int("user_up"),
	userDel: int("user_del"),
	createdAt: timestamp("created_at", { mode: 'string' }),
	updatedAt: timestamp("updated_at", { mode: 'string' }),
},
(table) => [
	primaryKey({ columns: [table.id], name: "tb_ms_supplier_id"}),
]);

export const tbMsVehicle = mysqlTable("tb_ms_vehicle", {
	id: bigint({ mode: "number", unsigned: true }).autoincrement().notNull(),
	oidVehicle: varchar("oid_vehicle", { length: 10 }).notNull(),
	platNumber: varchar("plat_number", { length: 50 }).notNull(),
	oidBrand: varchar("oid_brand", { length: 10 }).notNull(),
	oidModel: varchar("oid_model", { length: 10 }).notNull(),
	oidType: varchar("oid_type", { length: 10 }).notNull(),
	oidJenis: varchar("oid_jenis", { length: 10 }).notNull(),
	oidColor: varchar("oid_color", { length: 10 }).notNull(),
	oidCustomer: varchar("oid_customer", { length: 10 }).notNull(),
	year: varchar({ length: 4 }).notNull(),
	crud: varchar({ length: 1 }).notNull(),
	userAt: int("user_at").notNull(),
	userUp: int("user_up"),
	userDel: int("user_del"),
	createdAt: timestamp("created_at", { mode: 'string' }),
	updatedAt: timestamp("updated_at", { mode: 'string' }),
},
(table) => [
	primaryKey({ columns: [table.id], name: "tb_ms_vehicle_id"}),
]);

export const tbPurchaseOrder = mysqlTable("tb_purchase_order", {
	id: bigint({ mode: "number", unsigned: true }).autoincrement().notNull(),
	poNumber: varchar("po_number", { length: 30 }).notNull(),
	// you can use { mode: 'date' }, if you want to have Date as type for this column
	poDate: date("po_date", { mode: 'string' }).notNull(),
	// you can use { mode: 'date' }, if you want to have Date as type for this column
	poDeliveryOrder: date("po_delivery_order", { mode: 'string' }),
	idSupplier: int("id_supplier").notNull(),
	poRemark: varchar("po_remark", { length: 200 }),
	poTotal: double("po_total"),
	status: varchar({ length: 20 }),
	userAt: int("user_at").notNull(),
	userUp: int("user_up"),
	userDel: int("user_del"),
	createdAt: timestamp("created_at", { mode: 'string' }),
	updatedAt: timestamp("updated_at", { mode: 'string' }),
	deletedAt: timestamp("deleted_at", { mode: 'string' }),
},
(table) => [
	primaryKey({ columns: [table.id], name: "tb_purchase_order_id"}),
]);

export const tbPurchaseOrderDetail = mysqlTable("tb_purchase_order_detail", {
	id: bigint({ mode: "number", unsigned: true }).autoincrement().notNull(),
	idHead: int("id_head").notNull(),
	idPart: int("id_part").notNull(),
	qty: int().notNull(),
	hargaSatuan: double("harga_satuan").notNull(),
	subTotal: double("sub_total").notNull(),
	status: int(),
	createdAt: timestamp("created_at", { mode: 'string' }),
	updatedAt: timestamp("updated_at", { mode: 'string' }),
},
(table) => [
	primaryKey({ columns: [table.id], name: "tb_purchase_order_detail_id"}),
]);

export const tbReceive = mysqlTable("tb_receive", {
	id: bigint({ mode: "number", unsigned: true }).autoincrement().notNull(),
	nomorReceive: varchar("nomor_receive", { length: 30 }).notNull(),
	// you can use { mode: 'date' }, if you want to have Date as type for this column
	tanggalReceive: date("tanggal_receive", { mode: 'string' }).notNull(),
	ketReceive: varchar("ket_receive", { length: 200 }),
	poReff: int("po_reff").notNull(),
	caraBayar: varchar("cara_bayar", { length: 10 }).notNull(),
	uangMuka: double("uang_muka"),
	biayaLain: double("biaya_lain"),
	ppn: double(),
	total: double(),
	totalNet: double("total_net"),
	status: varchar({ length: 20 }),
	userAt: int("user_at").notNull(),
	userUp: int("user_up"),
	userDel: int("user_del"),
	createdAt: timestamp("created_at", { mode: 'string' }),
	updatedAt: timestamp("updated_at", { mode: 'string' }),
	deletedAt: timestamp("deleted_at", { mode: 'string' }),
},
(table) => [
	primaryKey({ columns: [table.id], name: "tb_receive_id"}),
]);

export const tbReceiveDetail = mysqlTable("tb_receive_detail", {
	id: bigint({ mode: "number", unsigned: true }).autoincrement().notNull(),
	idHead: int("id_head").notNull(),
	idPart: int("id_part").notNull(),
	terima: int().notNull(),
	order: int().notNull(),
	hargaSatuan: double("harga_satuan").notNull(),
	diskon: double().notNull(),
	subTotal: double("sub_total").notNull(),
	createdAt: timestamp("created_at", { mode: 'string' }),
	updatedAt: timestamp("updated_at", { mode: 'string' }),
},
(table) => [
	primaryKey({ columns: [table.id], name: "tb_receive_detail_id"}),
]);

export const tbService = mysqlTable("tb_service", {
	id: bigint({ mode: "number", unsigned: true }).autoincrement().notNull(),
	// you can use { mode: 'date' }, if you want to have Date as type for this column
	tglService: date("tgl_service", { mode: 'string' }).notNull(),
	noService: varchar("no_service", { length: 50 }).notNull(),
	unitId: bigint("unit_id", { mode: "number", unsigned: true }).notNull().references(() => tbMsVehicle.id),
	deskripsi: text().notNull(),
	caraBayar: varchar("cara_bayar", { length: 20 }).notNull(),
	totalPekerjaan: double("total_pekerjaan").notNull(),
	totalParts: double("total_parts").notNull(),
	totalPekerjaaParts: double("total_pekerjaa_parts").notNull(),
	diskon: double(),
	ppnPersen: int("ppn_persen"),
	ppnRupiah: double("ppn_rupiah"),
	totalNet: double("total_net").notNull(),
	userAt: int("user_at").notNull(),
	userUp: int("user_up"),
	userDel: int("user_del"),
	createdAt: timestamp("created_at", { mode: 'string' }),
	updatedAt: timestamp("updated_at", { mode: 'string' }),
},
(table) => [
	primaryKey({ columns: [table.id], name: "tb_service_id"}),
]);

export const tbServiceParts = mysqlTable("tb_service_parts", {
	id: bigint({ mode: "number", unsigned: true }).autoincrement().notNull(),
	serviceId: bigint("service_id", { mode: "number", unsigned: true }).notNull().references(() => tbService.id),
	partId: bigint("part_id", { mode: "number", unsigned: true }).notNull().references(() => tbMsParts.id),
	jumlah: int().notNull(),
	harga: double().notNull(),
	subTotal: double("sub_total").notNull(),
	createdAt: timestamp("created_at", { mode: 'string' }),
	updatedAt: timestamp("updated_at", { mode: 'string' }),
},
(table) => [
	primaryKey({ columns: [table.id], name: "tb_service_parts_id"}),
]);

export const tbServicePekerjaan = mysqlTable("tb_service_pekerjaan", {
	id: bigint({ mode: "number", unsigned: true }).autoincrement().notNull(),
	serviceId: bigint("service_id", { mode: "number", unsigned: true }).notNull().references(() => tbService.id),
	pekerjaanId: bigint("pekerjaan_id", { mode: "number", unsigned: true }).notNull().references(() => tbSetPekerjaan.id),
	biaya: double().notNull(),
	createdAt: timestamp("created_at", { mode: 'string' }),
	updatedAt: timestamp("updated_at", { mode: 'string' }),
},
(table) => [
	primaryKey({ columns: [table.id], name: "tb_service_pekerjaan_id"}),
]);

export const tbSetKategoriPekerjaan = mysqlTable("tb_set_kategori_pekerjaan", {
	id: bigint({ mode: "number", unsigned: true }).autoincrement().notNull(),
	kategoriPekerjaan: varchar("kategori_pekerjaan", { length: 100 }).notNull(),
	userAt: int("user_at").notNull(),
	userUp: int("user_up"),
	userDel: int("user_del"),
	createdAt: timestamp("created_at", { mode: 'string' }),
	updatedAt: timestamp("updated_at", { mode: 'string' }),
},
(table) => [
	primaryKey({ columns: [table.id], name: "tb_set_kategori_pekerjaan_id"}),
]);

export const tbSetPekerjaan = mysqlTable("tb_set_pekerjaan", {
	id: bigint({ mode: "number", unsigned: true }).autoincrement().notNull(),
	kategoriId: bigint("kategori_id", { mode: "number", unsigned: true }).notNull().references(() => tbSetKategoriPekerjaan.id),
	namaPekerjaan: varchar("nama_pekerjaan", { length: 200 }).notNull(),
	biaya: double().notNull(),
	aktif: tinyint().default(1).notNull(),
	userAt: int("user_at").notNull(),
	userUp: int("user_up"),
	userDel: int("user_del"),
	createdAt: timestamp("created_at", { mode: 'string' }),
	updatedAt: timestamp("updated_at", { mode: 'string' }),
},
(table) => [
	primaryKey({ columns: [table.id], name: "tb_set_pekerjaan_id"}),
]);

export const users = mysqlTable("users", {
	id: bigint({ mode: "number", unsigned: true }).autoincrement().notNull(),
	name: varchar({ length: 255 }).notNull(),
	email: varchar({ length: 255 }).notNull(),
	emailVerifiedAt: timestamp("email_verified_at", { mode: 'string' }),
	password: varchar({ length: 255 }).notNull(),
	rememberToken: varchar("remember_token", { length: 100 }),
	createdAt: timestamp("created_at", { mode: 'string' }),
	updatedAt: timestamp("updated_at", { mode: 'string' }),
},
(table) => [
	primaryKey({ columns: [table.id], name: "users_id"}),
	unique("users_email_unique").on(table.email),
]);
