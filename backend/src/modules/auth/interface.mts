import type { Role, SuperAdminLevel } from "@prisma/client.ts";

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
  isActive: boolean;
  tokenVersion: number;
  createdAt: Date;
  updatedAt: Date;
  passwordHash: string;
}

export interface IAdminAuthUser extends Omit<
  IAuthUserWithPassword,
  "passwordHash"
> {}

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
}

export interface TechnicianClockLogResult {
  id: string;
  clockIn: Date;
  date: Date;
}

export interface LoginResult {
  token: string;
  user: IAdminAuthUser;
  greeting: string;
}

export interface TechnicianLoginResult {
  token: string;
  user: {
    id: string;
    techId: string;
    name: string;
    role: string;
    quotationCanCreate: boolean;
    quotationCanEdit: boolean;
    quotationCanExport: boolean;
  };
  clockLog?: TechnicianClockLogResult; // optional, set only by clock-in API
  clockedIn: boolean;
}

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
