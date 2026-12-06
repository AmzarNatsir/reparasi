import { eq } from 'drizzle-orm';
import type { MySqlColumn } from 'drizzle-orm/mysql-core';
import type {
  Brand,
  BrandInput,
  CcUnit,
  CcUnitInput,
  Color,
  ColorInput,
  Jenis,
  JenisInput,
  Model,
  ModelInput,
  Rak,
  RakInput,
  Satuan,
  SatuanInput,
  Type,
  TypeInput,
} from '@reparasi/shared';
import { db } from '../../db/client';
import {
  tbComBrand,
  tbComCcunit,
  tbComColor,
  tbComJenis,
  tbComModel,
  tbComSatuan,
  tbComType,
  tbMsRak,
} from '../../db/schema';
import { canonicalIdSql, canonicalLabelSql, type CodeTarget } from '../../lib/codeRef';
import { AppError } from '../../lib/errors';
import { defineMaster, resolveCodeReference } from '../../lib/master';
import { usedBy } from '../../lib/usage';
import { unitNameOfTypeRow } from './unit';

// Port CommonController (aplikasi lama). Perbedaan yang disengaja dicatat di PRD §8.3:
//  B6  kode = nomor terbesar + 1 dengan lock + cek unik setelah insert (bukan record terakhir + 1)
//  B14 hapus = user_del + crud='D'; CC Unit tidak lagi dihapus permanen
// Data lama dengan kode dobel diabaikan (keputusan 24-11-2026); kode baru selalu unik.

const num = (v: unknown) => (v == null ? null : Number(v));

export const BRAND_TARGET: CodeTarget = {
  table: tbComBrand,
  code: tbComBrand.oidBrand,
  label: tbComBrand.brandName,
};
export const MODEL_TARGET: CodeTarget = {
  table: tbComModel,
  code: tbComModel.oidModel,
  label: tbComModel.modelName,
};

const softDelete = (t: { crud: MySqlColumn; userDel: MySqlColumn }) => ({ crud: t.crud, userDel: t.userDel });

function resolveBrand(brandId: number) {
  return resolveCodeReference({
    field: 'brandId',
    label: 'Brand',
    id: brandId,
    target: BRAND_TARGET,
    idColumn: tbComBrand.id,
    softDelete: softDelete(tbComBrand),
  });
}

function resolveModel(modelId: number) {
  return resolveCodeReference({
    field: 'modelId',
    label: 'Model',
    id: modelId,
    target: MODEL_TARGET,
    idColumn: tbComModel.id,
    softDelete: softDelete(tbComModel),
  });
}

// --- Brand ---------------------------------------------------------------------------------
export const brandMaster = defineMaster<Brand, BrandInput>({
  label: 'Brand',
  table: tbComBrand,
  id: tbComBrand.id,
  audit: 'full',
  softDelete: softDelete(tbComBrand),
  code: { kind: 'brand', field: 'oidBrand', column: tbComBrand.oidBrand },
  select: {
    id: tbComBrand.id,
    oidBrand: tbComBrand.oidBrand,
    brandName: tbComBrand.brandName,
    createdAt: tbComBrand.createdAt,
    updatedAt: tbComBrand.updatedAt,
  },
  search: [tbComBrand.brandName],
  nameOf: (r) => r.brandName,
  usage: [
    usedBy('model', 'tb_com_model', 'oid_brand', tbComBrand.oidBrand, 'master'),
    usedBy('type', 'tb_com_type', 'oid_brand', tbComBrand.oidBrand, 'master'),
    usedBy('kendaraan', 'tb_ms_vehicle', 'oid_brand', tbComBrand.oidBrand, 'master'),
    usedBy('part', 'tb_ms_parts', 'id_brand', tbComBrand.id, 'deletedAt'),
  ],
  toValues: async (i) => ({ brandName: i.brandName }),
  options: { label: tbComBrand.brandName },
});

// --- Model (FR-COM-05: wajib memilih Brand) ------------------------------------------------
export const modelMaster = defineMaster<Model, ModelInput>({
  label: 'Model',
  table: tbComModel,
  id: tbComModel.id,
  audit: 'full',
  softDelete: softDelete(tbComModel),
  code: { kind: 'model', field: 'oidModel', column: tbComModel.oidModel },
  select: {
    id: tbComModel.id,
    oidModel: tbComModel.oidModel,
    modelName: tbComModel.modelName,
    oidBrand: tbComModel.oidBrand,
    brandId: canonicalIdSql(BRAND_TARGET, tbComModel.oidBrand),
    brandName: canonicalLabelSql(BRAND_TARGET, tbComModel.oidBrand),
    createdAt: tbComModel.createdAt,
    updatedAt: tbComModel.updatedAt,
  },
  search: [tbComModel.modelName],
  nameOf: (r) => r.modelName,
  usage: [
    usedBy('type', 'tb_com_type', 'oid_model', tbComModel.oidModel, 'master'),
    usedBy('kendaraan', 'tb_ms_vehicle', 'oid_model', tbComModel.oidModel, 'master'),
  ],
  toValues: async (i) => {
    const brand = await resolveBrand(i.brandId);
    return { oidBrand: brand.code, modelName: i.modelName };
  },
  map: (r) => ({ ...r, brandId: num(r.brandId) }) as Model,
  options: {
    label: tbComModel.modelName,
    // Pengganti getJsonModel: model per brand (?brandId=).
    filter: async (q) => {
      const brandId = Number(q.brandId);
      if (!Number.isInteger(brandId) || brandId <= 0) return undefined;
      const [b] = await db
        .select({ code: tbComBrand.oidBrand })
        .from(tbComBrand)
        .where(eq(tbComBrand.id, brandId))
        .limit(1);
      return eq(tbComModel.oidBrand, b?.code ?? '__none__');
    },
  },
});

// --- Type (FR-COM-05: wajib Brand + Model; Model harus milik Brand) -----------------------
export const typeMaster = defineMaster<Type, TypeInput>({
  label: 'Type',
  table: tbComType,
  id: tbComType.id,
  audit: 'full',
  softDelete: softDelete(tbComType),
  code: { kind: 'type', field: 'oidType', column: tbComType.oidType },
  select: {
    id: tbComType.id,
    oidType: tbComType.oidType,
    typeName: tbComType.typeName,
    oidBrand: tbComType.oidBrand,
    oidModel: tbComType.oidModel,
    brandId: canonicalIdSql(BRAND_TARGET, tbComType.oidBrand),
    brandName: canonicalLabelSql(BRAND_TARGET, tbComType.oidBrand),
    modelId: canonicalIdSql(MODEL_TARGET, tbComType.oidModel),
    modelName: canonicalLabelSql(MODEL_TARGET, tbComType.oidModel),
    createdAt: tbComType.createdAt,
    updatedAt: tbComType.updatedAt,
  },
  search: [tbComType.typeName],
  nameOf: (r) => r.typeName,
  usage: [usedBy('kendaraan', 'tb_ms_vehicle', 'oid_type', tbComType.oidType, 'master')],
  toValues: async (i) => {
    const brand = await resolveBrand(i.brandId);
    const model = await resolveModel(i.modelId);
    const [m] = await db
      .select({ oidBrand: tbComModel.oidBrand })
      .from(tbComModel)
      .where(eq(tbComModel.id, i.modelId))
      .limit(1);
    if (m?.oidBrand !== brand.code) {
      throw new AppError(422, 'Data yang dikirim tidak valid', {
        modelId: [`Model "${model.label}" bukan milik brand "${brand.label}"`],
      });
    }
    return { oidBrand: brand.code, oidModel: model.code, typeName: i.typeName };
  },
  map: (r) =>
    ({
      ...r,
      brandId: num(r.brandId),
      modelId: num(r.modelId),
    }) as Type,
  options: {
    // Label "Brand Model Type" supaya pilihan type di form kendaraan mudah dikenali.
    label: unitNameOfTypeRow,
  },
});

// --- CC Unit -------------------------------------------------------------------------------
export const ccUnitMaster = defineMaster<CcUnit, CcUnitInput>({
  label: 'CC Unit',
  table: tbComCcunit,
  id: tbComCcunit.id,
  audit: 'full',
  softDelete: softDelete(tbComCcunit),
  code: { kind: 'ccunit', field: 'oidCcunit', column: tbComCcunit.oidCcunit },
  select: {
    id: tbComCcunit.id,
    oidCcunit: tbComCcunit.oidCcunit,
    ccUnit: tbComCcunit.ccUnit,
    createdAt: tbComCcunit.createdAt,
    updatedAt: tbComCcunit.updatedAt,
  },
  search: [tbComCcunit.ccUnit],
  nameOf: (r) => r.ccUnit,
  // Tidak ada tabel yang merujuk CC Unit (di aplikasi lama pun tidak dipakai), jadi selalu bisa dihapus.
  usage: [],
  toValues: async (i) => ({ ccUnit: i.ccUnit }),
  options: {
    label: tbComCcunit.ccUnit,
  },
});

// --- Color (FR-COM-06: nama Indonesia + Inggris) ------------------------------------------
export const colorMaster = defineMaster<Color, ColorInput>({
  label: 'Color',
  table: tbComColor,
  id: tbComColor.id,
  audit: 'full',
  softDelete: softDelete(tbComColor),
  code: { kind: 'color', field: 'oidColor', column: tbComColor.oidColor },
  select: {
    id: tbComColor.id,
    oidColor: tbComColor.oidColor,
    colorIdn: tbComColor.colorIdn,
    colorEng: tbComColor.colorEng,
    createdAt: tbComColor.createdAt,
    updatedAt: tbComColor.updatedAt,
  },
  // Lama hanya mencari color_idn; sekarang kedua nama.
  search: [tbComColor.colorIdn, tbComColor.colorEng],
  nameOf: (r) => r.colorIdn,
  usage: [usedBy('kendaraan', 'tb_ms_vehicle', 'oid_color', tbComColor.oidColor, 'master')],
  toValues: async (i) => ({ colorIdn: i.colorIdn, colorEng: i.colorEng }),
  options: {
    label: tbComColor.colorIdn,
  },
});

// --- Jenis ---------------------------------------------------------------------------------
export const jenisMaster = defineMaster<Jenis, JenisInput>({
  label: 'Jenis',
  table: tbComJenis,
  id: tbComJenis.id,
  audit: 'full',
  softDelete: softDelete(tbComJenis),
  code: { kind: 'jenis', field: 'oidJenis', column: tbComJenis.oidJenis },
  select: {
    id: tbComJenis.id,
    oidJenis: tbComJenis.oidJenis,
    jenis: tbComJenis.jenis,
    createdAt: tbComJenis.createdAt,
    updatedAt: tbComJenis.updatedAt,
  },
  search: [tbComJenis.jenis],
  nameOf: (r) => r.jenis,
  usage: [
    usedBy('kendaraan', 'tb_ms_vehicle', 'oid_jenis', tbComJenis.oidJenis, 'master'),
    usedBy('part', 'tb_ms_parts', 'id_jenis', tbComJenis.id, 'deletedAt'),
  ],
  toValues: async (i) => ({ jenis: i.jenis }),
  options: {
    label: tbComJenis.jenis,
  },
});

// --- Satuan --------------------------------------------------------------------------------
export const satuanMaster = defineMaster<Satuan, SatuanInput>({
  label: 'Satuan',
  table: tbComSatuan,
  id: tbComSatuan.id,
  audit: 'full',
  softDelete: softDelete(tbComSatuan),
  code: { kind: 'satuan', field: 'oidSatuan', column: tbComSatuan.oidSatuan },
  select: {
    id: tbComSatuan.id,
    oidSatuan: tbComSatuan.oidSatuan,
    satuan: tbComSatuan.satuan,
    createdAt: tbComSatuan.createdAt,
    updatedAt: tbComSatuan.updatedAt,
  },
  search: [tbComSatuan.satuan],
  nameOf: (r) => r.satuan,
  usage: [usedBy('part', 'tb_ms_parts', 'id_satuan', tbComSatuan.id, 'deletedAt')],
  toValues: async (i) => ({ satuan: i.satuan }),
  options: {
    label: tbComSatuan.satuan,
  },
});

// --- Rak: tanpa kode & kolom audit -> hapus permanen ---------------------------------------
export const rakMaster = defineMaster<Rak, RakInput>({
  label: 'Rak',
  table: tbMsRak,
  id: tbMsRak.id,
  audit: 'timestamps',
  select: {
    id: tbMsRak.id,
    namaRak: tbMsRak.namaRak,
    createdAt: tbMsRak.createdAt,
    updatedAt: tbMsRak.updatedAt,
  },
  search: [tbMsRak.namaRak],
  nameOf: (r) => r.namaRak,
  // Rak dihapus PERMANEN, jadi part yang sudah dihapus pun ikut dihitung (sama dengan aplikasi lama)
  // supaya tidak ada part yang merujuk rak yang sudah tidak ada.
  usage: [usedBy('part', 'tb_ms_parts', 'id_rak', tbMsRak.id, 'all')],
  toValues: async (i) => ({ namaRak: i.namaRak }),
  options: { label: tbMsRak.namaRak },
});
