// src/modules/branches/dto.mts

import { z } from "zod";

const nameField = z.string().trim().min(2).max(150);

const codeField = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .refine((v) => /^[A-Z0-9]{2,12}$/.test(v), {
    message: "Code must be 2-12 uppercase alphanumeric characters",
  });

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v === "" ? null : v));

const gstinField = optionalText(15)
  .transform((value) => value?.toUpperCase() ?? null)
  .refine(
    (value) => value == null || /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/.test(value),
    { message: "Enter a valid 15-character GSTIN" },
  );

export const CreateBranchDto = z.object({
  name: nameField,
  code: codeField,
  city: optionalText(100),
  state: optionalText(100),
  pincode: optionalText(12),
  gstin: gstinField,
  address: optionalText(500),
  phone: optionalText(30),
  isDefault: z.boolean().optional().default(false),
});
export type CreateBranchDtoType = z.infer<typeof CreateBranchDto>;

export const UpdateBranchDto = z
  .object({
    name: nameField.optional(),
    code: codeField.optional(),
    city: optionalText(100),
    state: optionalText(100),
    pincode: optionalText(12),
    gstin: gstinField,
    address: optionalText(500),
    phone: optionalText(30),
    isDefault: z.boolean().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: "At least one field must be provided",
  });
export type UpdateBranchDtoType = z.infer<typeof UpdateBranchDto>;

export const BranchListQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().optional(),
  isActive: z.coerce.boolean().optional(),
});
export type BranchListQueryDtoType = z.infer<typeof BranchListQueryDto>;

// Accept cuid() ids and the migration-seeded Main branch (`branch_main_default`).
export const IdParamDto = z.object({
  id: z.string().trim().min(1, "Invalid ID").max(64, "Invalid ID"),
});
export type IdParamDtoType = z.infer<typeof IdParamDto>;

export const UserIdParamDto = z.object({
  userId: z.string().cuid("Invalid user ID"),
});
export type UserIdParamDtoType = z.infer<typeof UserIdParamDto>;

export const TechnicianIdParamDto = z.object({
  technicianId: z.string().cuid("Invalid technician ID"),
});
export type TechnicianIdParamDtoType = z.infer<typeof TechnicianIdParamDto>;

export const UpdateUserBranchesDto = z.object({
  branchIds: z
    .array(z.string().min(1, "Invalid branch ID"))
    .min(1, "At least one branch is required")
    .max(50),
  primaryBranchId: z.string().min(1, "Invalid branch ID").optional().nullable(),
});
export type UpdateUserBranchesDtoType = z.infer<typeof UpdateUserBranchesDto>;

export const UpdateTechnicianBranchesDto = UpdateUserBranchesDto;
export type UpdateTechnicianBranchesDtoType = z.infer<
  typeof UpdateTechnicianBranchesDto
>;
