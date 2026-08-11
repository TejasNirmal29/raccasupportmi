import { z } from "zod";

export const LoginDto = z.object({
  email: z.email("Invalid email").toLowerCase().trim(),
  password: z.string().min(6, "Password too short"),
});
export type LoginDtoType = z.infer<typeof LoginDto>;

/** GPS fix from the device at clock-in / clock-out. */
export const ClockLocationDto = z.object({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  accuracy: z.coerce.number().min(0).max(50_000).optional().nullable(),
});
export type ClockLocationDtoType = z.infer<typeof ClockLocationDto>;

/** Express Clock In — credentials + current GPS location (required). */
export const ClockInDto = LoginDto.extend({
  location: ClockLocationDto,
});
export type ClockInDtoType = z.infer<typeof ClockInDto>;

/** Clock Out — GPS location required. */
export const ClockOutDto = z.object({
  location: ClockLocationDto,
});
export type ClockOutDtoType = z.infer<typeof ClockOutDto>;

export const ForgotPasswordDto = z.object({
  email: z.string().email("Invalid email").toLowerCase().trim(),
});
export type ForgotPasswordDtoType = z.infer<typeof ForgotPasswordDto>;

export const ResetPasswordDto = z.object({
  token: z.string().min(1, "Token required"),
  password: z
    .string()
    .min(8)
    .max(72)
    .regex(/[A-Z]/, "Must contain uppercase")
    .regex(/[a-z]/, "Must contain lowercase")
    .regex(/[0-9]/, "Must contain digit")
    .regex(/[^A-Za-z0-9]/, "Must contain special character"),
});
export type ResetPasswordDtoType = z.infer<typeof ResetPasswordDto>;

export const ChangePasswordDto = z.object({
  currentPassword: z.string().min(6),
  password: z
    .string()
    .min(8)
    .max(72)
    .regex(/[A-Z]/)
    .regex(/[a-z]/)
    .regex(/[0-9]/)
    .regex(/[^A-Za-z0-9]/),
});
export type ChangePasswordDtoType = z.infer<typeof ChangePasswordDto>;

export const MfaVerifyDto = z.object({
  mfaToken: z.string().min(1, "MFA token required"),
  code: z
    .string()
    .trim()
    .min(6)
    .max(16)
    .regex(/^[A-Za-z0-9\s-]+$/, "Invalid code"),
  /** Required when completing a clock_in MFA challenge. */
  location: ClockLocationDto.optional(),
});
export type MfaVerifyDtoType = z.infer<typeof MfaVerifyDto>;

export const MfaConfirmSetupDto = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit authenticator code"),
});
export type MfaConfirmSetupDtoType = z.infer<typeof MfaConfirmSetupDto>;

export const MfaDisableDto = z.object({
  currentPassword: z.string().min(6),
  code: z
    .string()
    .trim()
    .min(6)
    .max(16),
});
export type MfaDisableDtoType = z.infer<typeof MfaDisableDto>;

export const MfaRegenerateBackupDto = z.object({
  currentPassword: z.string().min(6),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit authenticator code"),
});
export type MfaRegenerateBackupDtoType = z.infer<
  typeof MfaRegenerateBackupDto
>;

export const MfaAdminResetDto = z.object({
  actorType: z.enum(["USER", "TECHNICIAN"]),
  actorId: z.string().cuid("Invalid ID"),
});
export type MfaAdminResetDtoType = z.infer<typeof MfaAdminResetDto>;
