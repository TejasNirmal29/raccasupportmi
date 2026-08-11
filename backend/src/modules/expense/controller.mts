import { Request, Response } from "express";
import expenseService from "./service.mts";
import expenseExportService from "./export.service.mts";
import HttpResponse from "@/utils/response.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import type { UploadedExpenseDocument } from "@/middlewares/upload.mts";
import type {
  CreateExpenseDtoType,
  UpdateExpenseDtoType,
  ExpenseListQueryDtoType,
  MyExpenseListQueryDtoType,
  IdParamDtoType,
  CreateExpenseCommentDtoType,
  SubmitExpenseDtoType,
  AssigneeSearchQueryDtoType,
  AcceptExpenseDtoType,
  ForwardExpenseDtoType,
  RejectReviewExpenseDtoType,
  FinalApproveExpenseDtoType,
  PaymentCloseExpenseDtoType,
  AssignPaymentExpenseDtoType,
  SendToSaExpenseDtoType,
  CancelCloseExpenseDtoType,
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

  searchAssignees = async (req: Request, res: Response): Promise<void> => {
    const data = await expenseService.searchAssignees(
      getParsedQuery<AssigneeSearchQueryDtoType>(req),
    );
    HttpResponse.ok(res, data, "Assignees fetched successfully");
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

  submit = async (req: Request, res: Response): Promise<void> => {
    const data = await expenseService.submitExpense(
      getParsedParams<IdParamDtoType>(req).id,
      req.body as SubmitExpenseDtoType,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, data, "Expense submitted successfully");
  };

  cancel = async (req: Request, res: Response): Promise<void> => {
    const data = await expenseService.cancelExpense(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, data, "Expense cancelled successfully");
  };

  accept = async (req: Request, res: Response): Promise<void> => {
    const data = await expenseService.acceptExpense(
      getParsedParams<IdParamDtoType>(req).id,
      req.body as AcceptExpenseDtoType,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, data, "Expense accepted");
  };

  forward = async (req: Request, res: Response): Promise<void> => {
    const data = await expenseService.forwardExpense(
      getParsedParams<IdParamDtoType>(req).id,
      req.body as ForwardExpenseDtoType,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, data, "Expense forwarded");
  };

  rejectReview = async (req: Request, res: Response): Promise<void> => {
    const data = await expenseService.rejectReviewExpense(
      getParsedParams<IdParamDtoType>(req).id,
      req.body as RejectReviewExpenseDtoType,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, data, "Expense rejected");
  };

  finalApprove = async (req: Request, res: Response): Promise<void> => {
    const data = await expenseService.finalApproveExpense(
      getParsedParams<IdParamDtoType>(req).id,
      req.body as FinalApproveExpenseDtoType,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, data, "Expense final-approved");
  };

  paymentClose = async (req: Request, res: Response): Promise<void> => {
    const data = await expenseService.paymentCloseExpense(
      getParsedParams<IdParamDtoType>(req).id,
      req.body as PaymentCloseExpenseDtoType,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, data, "Expense paid and closed");
  };

  assignPayment = async (req: Request, res: Response): Promise<void> => {
    const data = await expenseService.assignPaymentExpense(
      getParsedParams<IdParamDtoType>(req).id,
      req.body as AssignPaymentExpenseDtoType,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, data, "Payment assignee updated");
  };

  sendToSa = async (req: Request, res: Response): Promise<void> => {
    const data = await expenseService.sendToSaExpense(
      getParsedParams<IdParamDtoType>(req).id,
      req.body as SendToSaExpenseDtoType,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, data, "Expense sent to System Admin");
  };

  cancelClose = async (req: Request, res: Response): Promise<void> => {
    const data = await expenseService.cancelCloseExpense(
      getParsedParams<IdParamDtoType>(req).id,
      req.body as CancelCloseExpenseDtoType,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, data, "Expense closed");
  };

  delete = async (req: Request, res: Response): Promise<void> => {
    await expenseService.deleteExpense(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, null, "Expense deleted successfully");
  };

  getComments = async (req: Request, res: Response): Promise<void> => {
    const data = await expenseService.listComments(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Comments fetched");
  };

  addComment = async (req: Request, res: Response): Promise<void> => {
    const data = await expenseService.addComment(
      getParsedParams<IdParamDtoType>(req).id,
      req.body as CreateExpenseCommentDtoType,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.created(res, data, "Comment added");
  };

  getAttachments = async (req: Request, res: Response): Promise<void> => {
    const data = await expenseService.listAttachments(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Attachments fetched");
  };

  addAttachments = async (req: Request, res: Response): Promise<void> => {
    const docs =
      (
        req as Request & {
          uploadedExpenseDocs?: UploadedExpenseDocument[];
        }
      ).uploadedExpenseDocs ?? [];
    const commentId =
      typeof req.body?.commentId === "string" ? req.body.commentId : undefined;
    const data = await expenseService.addAttachments(
      getParsedParams<IdParamDtoType>(req).id,
      docs,
      (req as AuthRequest).user,
      { commentId },
      req.ip,
    );
    HttpResponse.created(res, data, "Attachments uploaded");
  };

  getHistory = async (req: Request, res: Response): Promise<void> => {
    const data = await expenseService.listHistory(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "History fetched");
  };

  exportExpensesExcel = async (req: Request, res: Response): Promise<void> => {
    const expenses = await expenseService.exportAllExpenses(
      getParsedQuery<ExpenseListQueryDtoType>(req) as never,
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
