// src/modules/attendance/controller.mts
import { Request, Response } from "express";
import attendanceService from "./service.mts";
import HttpResponse from "@/utils/response.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import type {
  EveningClockOutDtoType,
  MorningClockInDtoType,
  MyAttendanceHistoryQueryDtoType,
  VisitClockInDtoType,
} from "./dto.mts";

function getParsedQuery<T>(req: Request): T {
  return ((req as AuthRequest).parsedQuery ?? req.parsedQuery) as T;
}

class AttendanceController {
  getToday = async (req: Request, res: Response): Promise<void> => {
    const data = await attendanceService.getToday((req as AuthRequest).user);
    HttpResponse.ok(res, data, "Today's attendance fetched");
  };

  getHistory = async (req: Request, res: Response): Promise<void> => {
    const data = await attendanceService.getHistory(
      getParsedQuery<MyAttendanceHistoryQueryDtoType>(req),
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Attendance history fetched");
  };

  morningClockIn = async (req: Request, res: Response): Promise<void> => {
    const data = await attendanceService.morningClockIn(
      req.body as MorningClockInDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.created(res, data, "Morning clock-in recorded");
  };

  visitClockIn = async (req: Request, res: Response): Promise<void> => {
    const data = await attendanceService.visitClockIn(
      req.body as VisitClockInDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.created(res, data, "Visit clock-in recorded");
  };

  eveningClockOut = async (req: Request, res: Response): Promise<void> => {
    const data = await attendanceService.eveningClockOut(
      req.body as EveningClockOutDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Evening clock-out recorded");
  };
}

export default new AttendanceController();
