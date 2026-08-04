import { Request, Response } from "express";
import expenseService from "./service.mts";
import expenseExportService from "./export.service.mts";
import HttpResponse from "@/utils/response.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import type {
  CreateExpenseDtoType,
  UpdateExpenseDtoType,
  ApproveExpenseDtoType,
  ExpenseListQueryDtoType,
  MyExpenseListQueryDtoType,
  IdParamDtoType,
} from "./dto.mts";

function getParsedParams<T>(req: Request): T {
  return ((req as AuthRequest).parsedParams ?? req.parsedParams) as T;
}

function getParsedQuery<T>(req: Request): T {
  return ((req as AuthRequest).parsedQuery ?? req.parsedQuery) as T;
}

class ExpenseController {
  getApprovalAdminOptions = async (
    _req: Request,
    res: Response,
  ): Promise<void> => {
    const data = await expenseService.getApprovalAdminOptions();
    HttpResponse.ok(res, data, "Approval admins fetched successfully");
  };

  getAllExpenses = async (req: Request, res: Response): Promise<void> => {
    const data = await expenseService.getAllExpenses(
      getParsedQuery<ExpenseListQueryDtoType>(req),
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Expenses fetched successfully");
  };

  getMyExpenses = async (req: Request, res: Response): Promise<void> => {
    const data = await expenseService.getMyExpenses(
      getParsedQuery<MyExpenseListQueryDtoType>(req),
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "My expenses fetched successfully");
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    const data = await expenseService.getExpenseById(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Expense fetched successfully");
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const data = await expenseService.createExpense(
      req.body as CreateExpenseDtoType,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.created(res, data, "Expense created successfully");
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const data = await expenseService.updateExpense(
      getParsedParams<IdParamDtoType>(req).id,
      req.body as UpdateExpenseDtoType,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, data, "Expense updated successfully");
  };

  approve = async (req: Request, res: Response): Promise<void> => {
    const data = await expenseService.approveExpense(
      getParsedParams<IdParamDtoType>(req).id,
      req.body as ApproveExpenseDtoType,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, data, "Expense approval updated successfully");
  };

  delete = async (req: Request, res: Response): Promise<void> => {
    await expenseService.deleteExpense(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, null, "Expense deleted successfully");
  };

  exportExpensesExcel = async (req: Request, res: Response): Promise<void> => {
    const expenses = await expenseService.exportAllExpenses(
      getParsedQuery<ExpenseListQueryDtoType>(req) as any,
      (req as AuthRequest).user,
    );
    const buffer = await expenseExportService.exportToExcel(expenses);

    const timestamp = new Date().toISOString().split("T")[0];
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="Expenses_${timestamp}.xlsx"`,
    );
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader("Content-Length", buffer.length);
    res.send(buffer);
  };

  exportExpensesCsv = async (req: Request, res: Response): Promise<void> => {
    const expenses = await expenseService.exportAllExpenses(
      getParsedQuery<ExpenseListQueryDtoType>(req) as any,
      (req as AuthRequest).user,
    );
    const csv = expenseExportService.exportToCsv(expenses);

    const timestamp = new Date().toISOString().split("T")[0];
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="expenses_${timestamp}.csv"`,
    );
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Length", csv.length);
    res.send(csv);
  };

  exportExpensesPdf = async (req: Request, res: Response): Promise<void> => {
    const expenses = await expenseService.exportAllExpenses(
      getParsedQuery<ExpenseListQueryDtoType>(req) as any,
      (req as AuthRequest).user,
    );
    const buffer = await expenseExportService.exportToPdf(expenses);

    const timestamp = new Date().toISOString().split("T")[0];
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="Expenses_${timestamp}.pdf"`,
    );
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Length", buffer.length);
    res.send(buffer);
  };
}

export default new ExpenseController();
