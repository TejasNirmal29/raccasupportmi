import { z } from "zod";

const nameField = z.string().min(2).max(100).trim();
const emailField = z.string().email("Invalid email").toLowerCase().trim();
const phoneField = z
  .string()
  .regex(/^[6-9]\d{9}$/, "Invalid Indian phone number");
const passwordField = z
  .string()
  .min(8)
  .max(72)
  .regex(/[A-Z]/, "Must contain uppercase")
  .regex(/[a-z]/, "Must contain lowercase")
  .regex(/[0-9]/, "Must contain digit")
  .regex(/[^A-Za-z0-9]/, "Must contain special character");

export const CreateAdminDto = z
  .object({
    name: nameField,
    email: emailField,
    phone: phoneField,
    password: passwordField,
    superAdminLevel: z.enum(["LEVEL_1", "LEVEL_2", "LEVEL_3"]),
    isSystemAdmin: z.boolean().optional().default(false),
    quotationCanCreate: z.boolean().optional().default(true),
    quotationCanEdit: z.boolean().optional().default(true),
    quotationCanApprove: z.boolean().optional().default(false),
    quotationCanExport: z.boolean().optional().default(true),
    quotationCanDelete: z.boolean().optional().default(false),
    quotationViewOnly: z.boolean().optional().default(false),
    branchIds: z.array(z.string().min(1)).min(1).optional(),
    primaryBranchId: z.string().min(1).optional(),
    canViewAllBranches: z.boolean().optional().default(false),
    departmentId: z.string().cuid("Invalid department ID").optional().nullable(),
    orgRoleId: z.string().cuid("Invalid org role ID").optional().nullable(),
  })
  .superRefine((d, ctx) => {
    const viewAll = Boolean(d.isSystemAdmin || d.canViewAllBranches);
    if (!viewAll && (!d.branchIds || d.branchIds.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["branchIds"],
        message:
          "Assign at least one branch, or enable view-all / system admin",
      });
    }
  });
export type CreateAdminDtoType = z.infer<typeof CreateAdminDto>;

export const UpdateAdminDto = z
  .object({
    name: nameField.optional(),
    email: emailField.optional(),
    phone: phoneField.optional(),
    // Accept YYYY-MM-DD (preferred) and full ISO datetime (backward compatible)
    dob: z.union([z.iso.date(), z.iso.datetime()]).optional(),
    designation: z
      .string()
      .trim()
      .max(120)
      .optional()
      .nullable()
      .transform((v) => (v === "" ? null : v)),
    superAdminLevel: z.enum(["LEVEL_1", "LEVEL_2", "LEVEL_3"]).optional(),
    isSystemAdmin: z.boolean().optional(),
    quotationCanCreate: z.boolean().optional(),
    quotationCanEdit: z.boolean().optional(),
    quotationCanApprove: z.boolean().optional(),
    quotationCanExport: z.boolean().optional(),
    quotationCanDelete: z.boolean().optional(),
    quotationViewOnly: z.boolean().optional(),
    branchIds: z.array(z.string().min(1)).min(1).optional(),
    primaryBranchId: z.string().min(1).optional(),
    canViewAllBranches: z.boolean().optional(),
    departmentId: z.string().cuid("Invalid department ID").optional().nullable(),
    orgRoleId: z.string().cuid("Invalid org role ID").optional().nullable(),
  })
  .refine(
    (d) =>
      d.name !== undefined ||
      d.email !== undefined ||
      d.phone !== undefined ||
      d.dob !== undefined ||
      d.designation !== undefined ||
      d.superAdminLevel !== undefined ||
      d.isSystemAdmin !== undefined ||
      d.quotationCanCreate !== undefined ||
      d.quotationCanEdit !== undefined ||
      d.quotationCanApprove !== undefined ||
      d.quotationCanExport !== undefined ||
      d.quotationCanDelete !== undefined ||
      d.quotationViewOnly !== undefined ||
      d.branchIds !== undefined ||
      d.primaryBranchId !== undefined ||
      d.canViewAllBranches !== undefined ||
      d.departmentId !== undefined ||
      d.orgRoleId !== undefined,
    { message: "At least one field required" },
  );
export type UpdateAdminDtoType = z.infer<typeof UpdateAdminDto>;

export const AdminListQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().optional(),
  isActive: z.coerce.boolean().optional(),
});
export type AdminListQueryDtoType = z.infer<typeof AdminListQueryDto>;

export const IdParamDto = z.object({ id: z.string().cuid("Invalid ID") });
export type IdParamDtoType = z.infer<typeof IdParamDto>;
