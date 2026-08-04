import { Request, Response } from "express";
import authService from "./service.mts";
import HttpResponse from "@/utils/response.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import type {
  LoginDtoType,
  ForgotPasswordDtoType,
  ResetPasswordDtoType,
  ChangePasswordDtoType,
} from "./dto.mts";

class AuthController {
  loginAsSuperAdmin = async (req: Request, res: Response) => {
    const result = await authService.loginAsSuperAdmin(
      req.body as LoginDtoType,
      req.ip,
    );
    HttpResponse.ok(res, result, "Login successful");
  };

  loginAsTechnician = async (req: Request, res: Response) => {
    const result = await authService.loginAsTechnician(
      req.body as LoginDtoType,
      req.ip,
    );
    HttpResponse.ok(res, result, "Login successful");
  };

  clockInTechnician = async (req: Request, res: Response) => {
    const dto = req.body as LoginDtoType;
    const ip = req.ip;
    const result = await authService.clockInTechnician(dto, ip);
    HttpResponse.ok(res, result, "Clock-in successful");
  };

  clockOutTechnician = async (req: Request, res: Response) => {
    const result = await authService.clockOutTechnician(
      (req as AuthRequest).user.id,
      (req as AuthRequest).user,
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
}

export default new AuthController();
