// src/modules/departments/dto.mts

import { z } from "zod";

const nameField = z.string().trim().min(2).max(150);

const codeField = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .refine((v) => /^[A-Z0-9_]{2,32}$/.test(v), {
    message: "Code must be 2-32 uppercase alphanumeric/underscore characters",
  });

export const CreateDepartmentDto = z.object({
  name: nameField,
  code: codeField,
});
export type CreateDepartmentDtoType = z.infer<typeof CreateDepartmentDto>;

export const UpdateDepartmentDto = z
  .object({
    name: nameField.optional(),
    code: codeField.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: "At least one field must be provided",
  });
export type UpdateDepartmentDtoType = z.infer<typeof UpdateDepartmentDto>;

export const DepartmentListQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().optional(),
  isActive: z.coerce.boolean().optional(),
});
export type DepartmentListQueryDtoType = z.infer<typeof DepartmentListQueryDto>;

export const IdParamDto = z.object({ id: z.string().cuid("Invalid ID") });
export type IdParamDtoType = z.infer<typeof IdParamDto>;
