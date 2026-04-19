import { z } from "zod";

export const LoginDto = z.object({
  email: z.email("Invalid email").toLowerCase().trim(),
  password: z.string().min(6, "Password too short"),
});
export type LoginDtoType = z.infer<typeof LoginDto>;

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
