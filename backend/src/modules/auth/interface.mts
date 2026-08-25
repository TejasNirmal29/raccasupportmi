import type { Role, SuperAdminLevel } from "@prisma/client.ts";
import type { ModuleGrant } from "@/lib/module-permissions.mts";
import type { AppModule } from "@prisma/client.ts";

export interface IAuthUserWithPassword {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  superAdminLevel: SuperAdminLevel | null;
  isSystemAdmin: boolean;
  designation?: string | null;
  quotationCanCreate?: boolean;
  quotationCanEdit?: boolean;
  quotationCanApprove?: boolean;
  quotationCanExport?: boolean;
  quotationCanDelete?: boolean;
  quotationViewOnly?: boolean;
  departmentId?: string | null;
  orgRoleId?: string | null;
  isActive: boolean;
  tokenVersion: number;
  createdAt: Date;
  updatedAt: Date;
  passwordHash: string;
  mfaEnabled?: boolean;
  totpSecretEncrypted?: string | null;
  mfaPendingSecretEncrypted?: string | null;
  mfaBackupCodesJson?: string | null;
  mfaEnabledAt?: Date | null;
}

export interface IAdminAuthUser extends Omit<
  IAuthUserWithPassword,
  "passwordHash"
> {
  modulePermissions?: Array<{ module: AppModule } & ModuleGrant>;
  mfaEnrollmentRequired?: boolean;
}

export interface ITechnicianAuthUserWithPassword {
  id: string;
  techId: string;
  fullName: string;
  email: string;
  phone: string;
  city: string;
  address: string | null;
  panNumber: string | null;
  role: Role;
  isActive: boolean;
  joinDate: Date;
  createdAt: Date;
  updatedAt: Date;
  tokenVersion: number;
  passwordHash: string;
  quotationCanCreate?: boolean;
  quotationCanEdit?: boolean;
  quotationCanExport?: boolean;
  mfaEnabled?: boolean;
  totpSecretEncrypted?: string | null;
  mfaPendingSecretEncrypted?: string | null;
  mfaBackupCodesJson?: string | null;
  mfaEnabledAt?: Date | null;
}

export interface TechnicianClockLogResult {
  id: string;
  clockIn: Date;
  date: Date;
  /** True when a new open clock log was created for today (IST). */
  created?: boolean;
}

export interface LoginResult {
  token: string;
  user: IAdminAuthUser;
  greeting: string;
  /** True when org MFA is required and this actor has not enrolled yet. */
  mfaEnrollmentRequired?: boolean;
}

export interface TechnicianLoginResult {
  token: string;
  user: {
    id: string;
    techId: string;
    name: string;
    email: string;
    phone: string;
    role: string;
    orgRoleId?: string | null;
    selfScoped?: boolean;
    modulePermissions?: Array<{ module: AppModule } & ModuleGrant>;
    quotationCanCreate: boolean;
    quotationCanEdit: boolean;
    quotationCanExport: boolean;
    mfaEnrollmentRequired?: boolean;
  };
  clockLog?: TechnicianClockLogResult; // optional, set only by clock-in API
  clockedIn: boolean;
  /** True when org MFA is required and this actor has not enrolled yet. */
  mfaEnrollmentRequired?: boolean;
}

/** Returned when password is valid but TOTP is still required. */
export interface MfaRequiredResult {
  mfaRequired: true;
  mfaToken: string;
  actorType: "USER" | "TECHNICIAN";
  intent: "login" | "clock_in";
}

export type AdminLoginResponse = LoginResult | MfaRequiredResult;
export type TechnicianLoginResponse =
  | TechnicianLoginResult
  | MfaRequiredResult;

export interface ForgotPasswordResult {
  message: string;
}
export interface ResetPasswordResult {
  message: string;
}
export interface ChangePasswordResult {
  message: string;
}
export interface ClockOutResult {
  clockOut: Date;
  hoursWorked: number;
}
