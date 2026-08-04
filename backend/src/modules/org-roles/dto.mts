// src/modules/org-roles/dto.mts

import { z } from "zod";
import { AppModule, OrgRoleAudience } from "@prisma/client.ts";

const nameField = z.string().trim().min(2).max(150);

const codeField = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .refine((v) => /^[A-Z0-9_]{2,32}$/.test(v), {
    message: "Code must be 2-32 uppercase alphanumeric/underscore characters",
  });

const permissionRowSchema = z.object({
  module: z.nativeEnum(AppModule),
  canView: z.boolean().default(false),
  canCreate: z.boolean().default(false),
  canEdit: z.boolean().default(false),
  canApprove: z.boolean().default(false),
  canDelete: z.boolean().default(false),
});

const optionalBool = z.boolean().nullable().optional();

const overrideRowSchema = z.object({
  module: z.nativeEnum(AppModule),
  denyModule: z.boolean().default(false),
  canView: optionalBool,
  canCreate: optionalBool,
  canEdit: optionalBool,
  canApprove: optionalBool,
});

export const CreateOrgRoleDto = z.object({
  name: nameField,
  code: codeField,
  description: z.string().trim().max(500).optional().nullable(),
  audience: z.nativeEnum(OrgRoleAudience).default(OrgRoleAudience.ADMIN),
  permissions: z.array(permissionRowSchema).optional().default([]),
});
export type CreateOrgRoleDtoType = z.infer<typeof CreateOrgRoleDto>;

export const UpdateOrgRoleDto = z
  .object({
    name: nameField.optional(),
    code: codeField.optional(),
    description: z.string().trim().max(500).optional().nullable(),
    audience: z.nativeEnum(OrgRoleAudience).optional(),
    isActive: z.boolean().optional(),
    permissions: z.array(permissionRowSchema).optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: "At least one field must be provided",
  });
export type UpdateOrgRoleDtoType = z.infer<typeof UpdateOrgRoleDto>;

export const OrgRoleListQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().optional(),
  isActive: z.coerce.boolean().optional(),
  audience: z.nativeEnum(OrgRoleAudience).optional(),
});
export type OrgRoleListQueryDtoType = z.infer<typeof OrgRoleListQueryDto>;

export const IdParamDto = z.object({ id: z.string().cuid("Invalid ID") });
export type IdParamDtoType = z.infer<typeof IdParamDto>;

export const AssignActorRoleDto = z
  .object({
    userId: z.string().cuid().optional(),
    technicianId: z.string().cuid().optional(),
    orgRoleId: z.string().cuid().nullable(),
  })
  .refine((d) => Boolean(d.userId) !== Boolean(d.technicianId), {
    message: "Provide exactly one of userId or technicianId",
  });
export type AssignActorRoleDtoType = z.infer<typeof AssignActorRoleDto>;

export const ActorOverridesDto = z
  .object({
    userId: z.string().cuid().optional(),
    technicianId: z.string().cuid().optional(),
    overrides: z.array(overrideRowSchema),
  })
  .refine((d) => Boolean(d.userId) !== Boolean(d.technicianId), {
    message: "Provide exactly one of userId or technicianId",
  });
export type ActorOverridesDtoType = z.infer<typeof ActorOverridesDto>;

export const ActorPermQueryDto = z
  .object({
    userId: z.string().cuid().optional(),
    technicianId: z.string().cuid().optional(),
  })
  .refine((d) => Boolean(d.userId) !== Boolean(d.technicianId), {
    message: "Provide exactly one of userId or technicianId",
  });
export type ActorPermQueryDtoType = z.infer<typeof ActorPermQueryDto>;
