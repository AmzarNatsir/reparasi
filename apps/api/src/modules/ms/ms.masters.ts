import { and, eq, ne, sql } from 'drizzle-orm';
import type { MySqlColumn } from 'drizzle-orm/mysql-core';
import type {
  Customer,
  CustomerInput,
  Supplier,
  SupplierInput,
  Vehicle,
  VehicleInput,
} from '@reparasi/shared';
import { db } from '../../db/client';
import { tbComColor, tbComJenis, tbComType, tbMsCustomer, tbMsSupplier, tbMsVehicle } from '../../db/schema';
import { canonicalIdSql, canonicalLabelSql, type CodeTarget } from '../../lib/codeRef';
import { AppError } from '../../lib/errors';
import { defineMaster, resolveCodeReference } from '../../lib/master';
import { masterActive } from '../../lib/softDelete';
import { usedBy } from '../../lib/usage';
import { unitNameByTypeCode } from '../common/unit';

// Port CustomerController, SupplierController, VehicleController.
// Perbedaan yang disengaja (PRD §6.4–6.5):
//  - email & telepon opsional (data lama 92–98% berisi "-"); disimpan "-" bila kosong, dikirim ke klien null.
//  - hapus = soft delete (lama: hapus permanen) dan ditolak bila masih dipakai.
//  - plat nomor dinormalisasi dan tidak boleh sama dengan kendaraan aktif lain (data lama yang dobel diabaikan).

const dash = (v: string | undefined) => v ?? '-';
const nullIfDash = (v: unknown) =>
  v == null || String(v).trim() === '' || String(v).trim() === '-' ? null : String(v);
const num = (v: unknown) => (v == null ? null : Number(v));

const softDelete = (t: { crud: MySqlColumn; userDel: MySqlColumn }) => ({ crud: t.crud, userDel: t.userDel });

// --- Customer ------------------------------------------------------------------------------
export const CUSTOMER_TARGET: CodeTarget = {
  table: tbMsCustomer,
  code: tbMsCustomer.oidCustomer,
  label: tbMsCustomer.customerName,
};

export const customerMaster = defineMaster<Customer, CustomerInput>({
  label: 'Customer',
  table: tbMsCustomer,
  id: tbMsCustomer.id,
  audit: 'full',
  softDelete: { crud: tbMsCustomer.crud, userDel: tbMsCustomer.userDel },
  code: { kind: 'customer', field: 'oidCustomer', column: tbMsCustomer.oidCustomer },
  select: {
    id: tbMsCustomer.id,
    oidCustomer: tbMsCustomer.oidCustomer,
    customerName: tbMsCustomer.customerName,
    customerAddress: tbMsCustomer.customerAddress,
    customerEmail: tbMsCustomer.customerEmail,
    customerPhone: tbMsCustomer.customerPhone,
    createdAt: tbMsCustomer.createdAt,
    updatedAt: tbMsCustomer.updatedAt,
  },
  search: [tbMsCustomer.customerName, tbMsCustomer.oidCustomer, tbMsCustomer.customerPhone],
  nameOf: (r) => r.customerName,
  usage: [usedBy('kendaraan', 'tb_ms_vehicle', 'oid_customer', tbMsCustomer.oidCustomer, 'master')],
  toValues: async (i) => ({
    customerName: i.customerName,
    customerAddress: i.customerAddress,
    customerEmail: dash(i.customerEmail),
    customerPhone: dash(i.customerPhone),
  }),
  map: (r) =>
    ({
      ...r,
      customerEmail: nullIfDash(r.customerEmail),
      customerPhone: nullIfDash(r.customerPhone),
    }) as Customer,
  options: { label: tbMsCustomer.customerName },
});

// --- Supplier ------------------------------------------------------------------------------
export const supplierMaster = defineMaster<Supplier, SupplierInput>({
  label: 'Supplier',
  table: tbMsSupplier,
  id: tbMsSupplier.id,
  audit: 'full',
  softDelete: { crud: tbMsSupplier.crud, userDel: tbMsSupplier.userDel },
  code: { kind: 'supplier', field: 'oidSupplier', column: tbMsSupplier.oidSupplier },
  select: {
    id: tbMsSupplier.id,
    oidSupplier: tbMsSupplier.oidSupplier,
    supplierName: tbMsSupplier.supplierName,
    supplierAddress: tbMsSupplier.supplierAddress,
    supplierEmail: tbMsSupplier.supplierEmail,
    supplierPhone: tbMsSupplier.supplierPhone,
    createdAt: tbMsSupplier.createdAt,
    updatedAt: tbMsSupplier.updatedAt,
  },
  search: [tbMsSupplier.supplierName, tbMsSupplier.oidSupplier, tbMsSupplier.supplierPhone],
  nameOf: (r) => r.supplierName,
  // Aplikasi lama juga menolak hapus supplier yang sudah dipakai PO.
  usage: [usedBy('PO', 'tb_purchase_order', 'id_supplier', tbMsSupplier.id, 'deletedAt')],
  toValues: async (i) => ({
    supplierName: i.supplierName,
    supplierAddress: i.supplierAddress,
    supplierEmail: dash(i.supplierEmail),
    supplierPhone: dash(i.supplierPhone),
  }),
  map: (r) =>
    ({
      ...r,
      supplierEmail: nullIfDash(r.supplierEmail),
      supplierPhone: nullIfDash(r.supplierPhone),
    }) as Supplier,
  options: { label: tbMsSupplier.supplierName },
});

// --- Vehicle -------------------------------------------------------------------------------
const TYPE_TARGET: CodeTarget = { table: tbComType, code: tbComType.oidType, label: tbComType.typeName };
const JENIS_TARGET: CodeTarget = { table: tbComJenis, code: tbComJenis.oidJenis, label: tbComJenis.jenis };
const COLOR_TARGET: CodeTarget = { table: tbComColor, code: tbComColor.oidColor, label: tbComColor.colorIdn };

const customerName = canonicalLabelSql(CUSTOMER_TARGET, tbMsVehicle.oidCustomer);
const unitName = unitNameByTypeCode(tbMsVehicle.oidType);

/** Kendaraan aktif lain dengan plat yang sama (abaikan spasi & huruf besar/kecil). */
async function findPlatDuplicate(plat: string, exceptId?: number) {
  const normalized = plat.replace(/\s+/g, '').toUpperCase();
  const [row] = await db
    .select({ oid: tbMsVehicle.oidVehicle, customer: customerName })
    .from(tbMsVehicle)
    .where(
      and(
        masterActive({ crud: tbMsVehicle.crud, userDel: tbMsVehicle.userDel }),
        sql`REPLACE(UPPER(${tbMsVehicle.platNumber}), ' ', '') = ${normalized}`,
        exceptId ? ne(tbMsVehicle.id, exceptId) : undefined,
      ),
    )
    .limit(1);
  return row ?? null;
}

export const vehicleMaster = defineMaster<Vehicle, VehicleInput>({
  label: 'Kendaraan',
  table: tbMsVehicle,
  id: tbMsVehicle.id,
  audit: 'full',
  softDelete: { crud: tbMsVehicle.crud, userDel: tbMsVehicle.userDel },
  code: { kind: 'vehicle', field: 'oidVehicle', column: tbMsVehicle.oidVehicle },
  select: {
    id: tbMsVehicle.id,
    oidVehicle: tbMsVehicle.oidVehicle,
    platNumber: tbMsVehicle.platNumber,
    year: tbMsVehicle.year,
    oidType: tbMsVehicle.oidType,
    oidBrand: tbMsVehicle.oidBrand,
    oidModel: tbMsVehicle.oidModel,
    oidJenis: tbMsVehicle.oidJenis,
    oidColor: tbMsVehicle.oidColor,
    oidCustomer: tbMsVehicle.oidCustomer,
    typeId: canonicalIdSql(TYPE_TARGET, tbMsVehicle.oidType),
    unitName,
    jenisId: canonicalIdSql(JENIS_TARGET, tbMsVehicle.oidJenis),
    jenis: canonicalLabelSql(JENIS_TARGET, tbMsVehicle.oidJenis),
    colorId: canonicalIdSql(COLOR_TARGET, tbMsVehicle.oidColor),
    colorName: canonicalLabelSql(COLOR_TARGET, tbMsVehicle.oidColor),
    customerId: canonicalIdSql(CUSTOMER_TARGET, tbMsVehicle.oidCustomer),
    customerName,
    createdAt: tbMsVehicle.createdAt,
    updatedAt: tbMsVehicle.updatedAt,
  },
  // Lama hanya plat nomor; sekarang juga nama customer & unit.
  search: [tbMsVehicle.platNumber, tbMsVehicle.oidVehicle, customerName, unitName],
  nameOf: (r) => r.platNumber,
  usage: [usedBy('service', 'tb_service', 'unit_id', tbMsVehicle.id, 'all')],
  toValues: async (i, { id }) => {
    const dup = await findPlatDuplicate(i.platNumber, id);
    if (dup) {
      throw new AppError(422, 'Data yang dikirim tidak valid', {
        platNumber: [
          `Plat nomor ${i.platNumber} sudah terdaftar (${dup.oid}${dup.customer ? `, milik ${dup.customer}` : ''})`,
        ],
      });
    }
    const type = await resolveCodeReference({
      field: 'typeId',
      label: 'Type unit',
      id: i.typeId,
      target: TYPE_TARGET,
      idColumn: tbComType.id,
      softDelete: softDelete(tbComType),
    });
    // Brand & model kendaraan mengikuti type (sama dengan aplikasi lama).
    const [t] = await db
      .select({ oidBrand: tbComType.oidBrand, oidModel: tbComType.oidModel })
      .from(tbComType)
      .where(eq(tbComType.id, i.typeId))
      .limit(1);
    const [jenis, color, customer] = await Promise.all([
      resolveCodeReference({
        field: 'jenisId',
        label: 'Jenis',
        id: i.jenisId,
        target: JENIS_TARGET,
        idColumn: tbComJenis.id,
        softDelete: softDelete(tbComJenis),
      }),
      resolveCodeReference({
        field: 'colorId',
        label: 'Warna',
        id: i.colorId,
        target: COLOR_TARGET,
        idColumn: tbComColor.id,
        softDelete: softDelete(tbComColor),
      }),
      resolveCodeReference({
        field: 'customerId',
        label: 'Customer',
        id: i.customerId,
        target: CUSTOMER_TARGET,
        idColumn: tbMsCustomer.id,
        softDelete: softDelete(tbMsCustomer),
      }),
    ]);
    return {
      platNumber: i.platNumber,
      oidType: type.code,
      oidBrand: t?.oidBrand ?? '',
      oidModel: t?.oidModel ?? '',
      oidJenis: jenis.code,
      oidColor: color.code,
      oidCustomer: customer.code,
      year: String(i.year),
    };
  },
  map: (r) =>
    ({
      ...r,
      typeId: num(r.typeId),
      jenisId: num(r.jenisId),
      colorId: num(r.colorId),
      customerId: num(r.customerId),
    }) as Vehicle,
  options: { label: tbMsVehicle.platNumber },
});
