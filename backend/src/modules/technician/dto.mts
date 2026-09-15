import { z } from "zod";

/** Accepts JSON booleans and query-string strings (`"false"` must stay false). */
const booleanLike = z.preprocess((val) => {
  if (["true", true, "1", 1].includes(val as never)) return true;
  if (["false", false, "0", 0].includes(val as never)) return false;
  return val;
}, z.boolean());

const nameField = z.string().trim().min(2).max(100);

const phoneField = z
  .string()
  .trim()
  .regex(/^[6-9]\d{9}$/, "Invalid Indian mobile number");

const emailField = z.string().trim().toLowerCase().email("Invalid email");

const panField = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/, "Invalid PAN number");

const optionalString = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (v ? v : undefined));

export const CreateTechnicianDto = z.object({
  fullName: nameField,
  phone: phoneField,
  email: emailField,
  city: nameField,
  password: z.string().min(8).max(72),

  panNumber: panField
    .optional()
    .nullable()
    .transform((v) => v ?? undefined),
  address: optionalString,

  joinDate: z.coerce.date().default(() => new Date()),
  dob: z.coerce
    .date()
    .optional()
    .nullable()
    .transform((v) => v ?? undefined),
  quotationCanCreate: z.boolean().optional().default(false),
  quotationCanEdit: z.boolean().optional().default(false),
  quotationCanExport: z.boolean().optional().default(false),
  orgRoleId: z.string().cuid("Invalid org role ID").optional().nullable(),
  canViewAllBranches: z.literal(false).optional().default(false),
  branchIds: z.array(z.string().min(1)).min(1).optional(),
  primaryBranchId: z.string().min(1).optional(),
});

export type CreateTechnicianDtoType = z.infer<typeof CreateTechnicianDto>;

export const UpdateTechnicianDto = z
  .object({
    fullName: nameField.optional(),
    phone: phoneField.optional(),
    email: emailField.optional(),
    city: nameField.optional(),
    password: z.string().min(8).max(72).optional(),

    panNumber: panField.optional().nullable(),
    address: optionalString,
    joinDate: z.coerce.date().optional(),
    dob: z.coerce.date().optional().nullable(),
    quotationCanCreate: z.boolean().optional(),
    quotationCanEdit: z.boolean().optional(),
    quotationCanExport: z.boolean().optional(),
    orgRoleId: z.string().cuid("Invalid org role ID").optional().nullable(),
    canViewAllBranches: z.literal(false).optional(),
    branchIds: z.array(z.string().min(1)).min(1).optional(),
    primaryBranchId: z.string().min(1).optional(),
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
  isActive: booleanLike.optional(),
  /** When set with isActive=false: true = has exitDate, false = no exitDate */
  hasExitDate: booleanLike.optional(),
  branchId: z.string().trim().optional(),
  orgRoleId: z.string().cuid("Invalid org role ID").optional(),
});
export type TechnicianListQueryDtoType = z.infer<typeof TechnicianListQueryDto>;

export const TechnicianOptionsQueryDto = z.object({
  branchId: z.string().trim().optional(),
  q: z.string().trim().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(200),
});
export type TechnicianOptionsQueryDtoType = z.infer<
  typeof TechnicianOptionsQueryDto
>;

export const IdParamDto = z.object({ id: z.string().cuid("Invalid ID") });
export type IdParamDtoType = z.infer<typeof IdParamDto>;

export const BulkCreateTechnicianDto = z.object({
  technicians: z
    .array(CreateTechnicianDto)
    .min(1, "At least one technician required")
    .max(100, "Cannot bulk upload more than 100 technicians at once"),
});

export type BulkCreateTechnicianDtoType = z.infer<
  typeof BulkCreateTechnicianDto
>;

export const BulkSendCredentialsDto = z.object({
  entries: z
    .array(
      z.object({
        technicianId: z.string().cuid("Invalid technician ID"),
        password: z.string().min(1, "Password is required"),
      }),
    )
    .min(1, "At least one entry required")
    .max(100, "Cannot send more than 100 emails at once"),
});

export type BulkSendCredentialsDtoType = z.infer<typeof BulkSendCredentialsDto>;

// ─── Technician self-profile update (TECHNICIAN only) ──────────────────────
export const UpdateTechnicianProfileDto = z
  .object({
    fullName: nameField.optional(),
    phone: phoneField.optional(),
    email: emailField.optional(),
    city: nameField.optional(),

    panNumber: panField.optional().nullable(),
    address: optionalString,
    joinDate: z.coerce.date().optional(),
    dob: z.coerce.date().optional().nullable(),
  })
  .refine((d) => Object.values(d).some((v) => v !== undefined), {
    message: "At least one field must be provided",
  });

export type UpdateTechnicianProfileDtoType = z.infer<
  typeof UpdateTechnicianProfileDto
>;
