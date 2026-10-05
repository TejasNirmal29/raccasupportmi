import { Request, Response } from "express";
import authService from "./service.mts";
import mfaService from "./mfa.service.mts";
import HttpResponse from "@/utils/response.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import type {
  LoginDtoType,
  ClockInDtoType,
  ClockOutDtoType,
  ForgotPasswordDtoType,
  ResetPasswordDtoType,
  ChangePasswordDtoType,
  MfaVerifyDtoType,
  MfaConfirmSetupDtoType,
  MfaDisableDtoType,
  MfaRegenerateBackupDtoType,
  MfaAdminResetDtoType,
} from "./dto.mts";

class AuthController {
  loginAsSuperAdmin = async (req: Request, res: Response) => {
    const result = await authService.loginAsSuperAdmin(
      req.body as LoginDtoType,
      req.ip,
    );
    const msg =
      "mfaRequired" in result && result.mfaRequired
        ? "MFA verification required"
        : "Login successful";
    HttpResponse.ok(res, result, msg);
  };

  loginAsTechnician = async (req: Request, res: Response) => {
    const result = await authService.loginAsTechnician(
      req.body as LoginDtoType,
      req.ip,
    );
    const msg =
      "mfaRequired" in result && result.mfaRequired
        ? "MFA verification required"
        : "Login successful";
    HttpResponse.ok(res, result, msg);
  };

  clockInTechnician = async (req: Request, res: Response) => {
    const dto = req.body as ClockInDtoType;
    const ip = req.ip;
    const result = await authService.clockInTechnician(dto, ip);
    const msg =
      "mfaRequired" in result && result.mfaRequired
        ? "MFA verification required"
        : "Clock-in successful";
    HttpResponse.ok(res, result, msg);
  };

  verifyMfa = async (req: Request, res: Response) => {
    const result = await authService.verifyMfaChallenge(
      req.body as MfaVerifyDtoType,
      req.ip,
    );
    HttpResponse.ok(res, result, "Login successful");
  };

  mfaStatus = async (req: Request, res: Response) => {
    const data = await mfaService.getStatus((req as AuthRequest).user);
    HttpResponse.ok(res, data, "MFA status");
  };

  mfaSetupStart = async (req: Request, res: Response) => {
    const data = await mfaService.startSetup((req as AuthRequest).user);
    HttpResponse.ok(res, data, "Scan the QR code with your authenticator app");
  };

  mfaSetupConfirm = async (req: Request, res: Response) => {
    const data = await mfaService.confirmSetup(
      req.body as MfaConfirmSetupDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, data.message);
  };

  mfaDisable = async (req: Request, res: Response) => {
    const data = await mfaService.disable(
      req.body as MfaDisableDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, data.message);
  };

  mfaRegenerateBackup = async (req: Request, res: Response) => {
    const data = await mfaService.regenerateBackupCodes(
      req.body as MfaRegenerateBackupDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(
      res,
      data,
      "New backup codes generated. Store them safely — shown only once.",
    );
  };

  mfaAdminReset = async (req: Request, res: Response) => {
    const data = await mfaService.adminReset(
      req.body as MfaAdminResetDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, data.message);
  };

  clockOutTechnician = async (req: Request, res: Response) => {
    const result = await authService.clockOutTechnician(
      (req as AuthRequest).user.id,
      (req as AuthRequest).user,
      req.body as ClockOutDtoType,
      req.ip,
    );
    HttpResponse.ok(res, result, "Clocked out successfully");
  };

  forgotPassword = async (req: Request, res: Response) => {
    const result = await authService.forgotPassword(
      req.body as ForgotPasswordDtoType,
    );
    HttpResponse.ok(res, null, result.message);
  };

  resetPassword = async (req: Request, res: Response) => {
    const result = await authService.resetPassword(
      req.body as ResetPasswordDtoType,
    );
    HttpResponse.ok(res, null, result.message);
  };

  changePassword = async (req: Request, res: Response) => {
    const result = await authService.changePassword(
      req.body as ChangePasswordDtoType,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, null, result.message);
  };

  logout = async (req: Request, res: Response) => {
    const result = await authService.logout((req as AuthRequest).user);
    HttpResponse.ok(res, null, result.message);
  };

  logoutAll = async (req: Request, res: Response) => {
    const result = await authService.logoutAll((req as AuthRequest).user);
    HttpResponse.ok(res, null, result.message);
  };

  getAdminPermissions = async (req: Request, res: Response) => {
    const data = await authService.getAdminPermissions(
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Permissions fetched");
  };

  getMyPermissions = async (req: Request, res: Response) => {
    const data = await authService.getMyPermissions(
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Permissions fetched");
  };
}

export default new AuthController();
