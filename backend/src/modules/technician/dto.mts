import { z } from "zod";

const nameField = z.string().min(2).max(100).trim();
const phoneField = z
  .string()
  .regex(/^[6-9]\d{9}$/, "Invalid Indian mobile number");
const emailField = z.string().email("Invalid email").toLowerCase().trim();
const panField = z
  .string()
  .toUpperCase()
  .regex(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/, "Invalid PAN number");

export const CreateTechnicianDto = z.object({
  fullName: nameField,
  phone: phoneField,
  email: emailField,
  city: z.string().min(2).max(100).trim(),
  password: z.string().min(8, "Password must be at least 8 characters").max(72),
  panNumber: panField
    .optional()
    .nullable()
    .transform((v) => v ?? undefined),
  address: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => v ?? undefined),
});
export type CreateTechnicianDtoType = z.infer<typeof CreateTechnicianDto>;

export const UpdateTechnicianDto = z
  .object({
    fullName: nameField.optional(),
    phone: phoneField.optional(),
    email: emailField.optional(),
    city: z.string().min(2).max(100).trim().optional(),
    password: z.string().min(8).max(72).optional(),
    panNumber: panField
      .optional()
      .nullable()
      .transform((v) => v ?? undefined),
    address: z
      .string()
      .trim()
      .optional()
      .nullable()
      .transform((v) => v ?? undefined),
  })
  .refine((d) => Object.values(d).some((v) => v !== undefined), {
    message: "At least one field must be provided",
  });
export type UpdateTechnicianDtoType = z.infer<typeof UpdateTechnicianDto>;

export const TechnicianListQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().optional(),
  city: z.string().trim().optional(),
  isActive: z.coerce.boolean().optional(),
});
export type TechnicianListQueryDtoType = z.infer<typeof TechnicianListQueryDto>;

export const IdParamDto = z.object({ id: z.string().cuid("Invalid ID") });
export type IdParamDtoType = z.infer<typeof IdParamDto>;
