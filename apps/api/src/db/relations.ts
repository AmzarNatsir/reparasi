// Dihasilkan oleh `drizzle-kit pull`. Lihat catatan di schema.ts.
/* eslint-disable */
import { relations } from "drizzle-orm/relations";
import { permissions, modelHasPermissions, roles, modelHasRoles, roleHasPermissions, tbMsVehicle, tbService, tbMsParts, tbServiceParts, tbSetPekerjaan, tbServicePekerjaan, tbSetKategoriPekerjaan } from "./schema";

export const modelHasPermissionsRelations = relations(modelHasPermissions, ({one}) => ({
	permission: one(permissions, {
		fields: [modelHasPermissions.permissionId],
		references: [permissions.id]
	}),
}));

export const permissionsRelations = relations(permissions, ({many}) => ({
	modelHasPermissions: many(modelHasPermissions),
	roleHasPermissions: many(roleHasPermissions),
}));

export const modelHasRolesRelations = relations(modelHasRoles, ({one}) => ({
	role: one(roles, {
		fields: [modelHasRoles.roleId],
		references: [roles.id]
	}),
}));

export const rolesRelations = relations(roles, ({many}) => ({
	modelHasRoles: many(modelHasRoles),
	roleHasPermissions: many(roleHasPermissions),
}));

export const roleHasPermissionsRelations = relations(roleHasPermissions, ({one}) => ({
	permission: one(permissions, {
		fields: [roleHasPermissions.permissionId],
		references: [permissions.id]
	}),
	role: one(roles, {
		fields: [roleHasPermissions.roleId],
		references: [roles.id]
	}),
}));

export const tbServiceRelations = relations(tbService, ({one, many}) => ({
	tbMsVehicle: one(tbMsVehicle, {
		fields: [tbService.unitId],
		references: [tbMsVehicle.id]
	}),
	tbServiceParts: many(tbServiceParts),
	tbServicePekerjaans: many(tbServicePekerjaan),
}));

export const tbMsVehicleRelations = relations(tbMsVehicle, ({many}) => ({
	tbServices: many(tbService),
}));

export const tbServicePartsRelations = relations(tbServiceParts, ({one}) => ({
	tbMsPart: one(tbMsParts, {
		fields: [tbServiceParts.partId],
		references: [tbMsParts.id]
	}),
	tbService: one(tbService, {
		fields: [tbServiceParts.serviceId],
		references: [tbService.id]
	}),
}));

export const tbMsPartsRelations = relations(tbMsParts, ({many}) => ({
	tbServiceParts: many(tbServiceParts),
}));

export const tbServicePekerjaanRelations = relations(tbServicePekerjaan, ({one}) => ({
	tbSetPekerjaan: one(tbSetPekerjaan, {
		fields: [tbServicePekerjaan.pekerjaanId],
		references: [tbSetPekerjaan.id]
	}),
	tbService: one(tbService, {
		fields: [tbServicePekerjaan.serviceId],
		references: [tbService.id]
	}),
}));

export const tbSetPekerjaanRelations = relations(tbSetPekerjaan, ({one, many}) => ({
	tbServicePekerjaans: many(tbServicePekerjaan),
	tbSetKategoriPekerjaan: one(tbSetKategoriPekerjaan, {
		fields: [tbSetPekerjaan.kategoriId],
		references: [tbSetKategoriPekerjaan.id]
	}),
}));

export const tbSetKategoriPekerjaanRelations = relations(tbSetKategoriPekerjaan, ({many}) => ({
	tbSetPekerjaans: many(tbSetPekerjaan),
}));