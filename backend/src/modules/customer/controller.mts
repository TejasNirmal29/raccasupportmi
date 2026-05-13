// src/modules/customer/controller.mts
import { Request, Response } from "express";
import customerService from "./service.mts";
import HttpResponse from "@/utils/response.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import type {
  CreateCustomerDtoType,
  CreateCustomerInputType,
  UpdateCustomerDtoType,
  CustomerListQueryDtoType,
  IdParamDtoType,
  CustomerSearchQueryDtoType,
} from "./dto.mts";

class CustomerController {
  // ── Helpers ───────────────────────────────────────────────────────────────

  private id(req: Request): string {
    return (
      (req.parsedParams as IdParamDtoType | undefined)?.id ??
      (req.parsedParams as unknown as IdParamDtoType).id
    );
  }

  private query(req: Request): CustomerListQueryDtoType {
    return (
      (req.parsedQuery as CustomerListQueryDtoType | undefined) ??
      (req.parsedQuery as unknown as CustomerListQueryDtoType)
    );
  }

  private body<T>(req: Request): T {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return ((req as any).parsedBody as T | undefined) ?? (req.body as T);
  }

  // ── Handlers ──────────────────────────────────────────────────────────────

  search = async (req: Request, res: Response): Promise<void> => {
    const { q, limit } = (req as any).parsedQuery as CustomerSearchQueryDtoType;
    const results = await customerService.searchCustomers(q, limit);
    HttpResponse.ok(res, results, "Customer search results");
  };

  // Technician-lite search: return only id + companyName
  searchLite = async (req: Request, res: Response): Promise<void> => {
    const { q, limit } = (req as any).parsedQuery as CustomerSearchQueryDtoType;
    const results = await customerService.searchCustomersLite(q, limit);
    HttpResponse.ok(res, results, "Customer search results (lite)");
  };

  getAllCustomers = async (req: Request, res: Response): Promise<void> => {
    const result = await customerService.getAllCustomers(this.query(req));
    HttpResponse.ok(res, result, "Customers fetched successfully");
  };

  getCustomerOptions = async (_req: Request, res: Response): Promise<void> => {
    const options = await customerService.getCustomerOptions();
    HttpResponse.ok(res, options, "Customer options fetched successfully");
  };

  getCustomerById = async (req: Request, res: Response): Promise<void> => {
    const customer = await customerService.getCustomerById(this.id(req));
    HttpResponse.ok(res, customer, "Customer fetched successfully");
  };

  createCustomer = async (req: Request, res: Response): Promise<void> => {
    const body = this.body<CreateCustomerDtoType>(req);
    const customer = await customerService.createCustomer(
      body,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.created(res, customer, "Customer created successfully");
  };

  updateCustomer = async (req: Request, res: Response): Promise<void> => {
    const customer = await customerService.updateCustomer(
      this.id(req),
      this.body<UpdateCustomerDtoType>(req),
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, customer, "Customer updated successfully");
  };

  deleteCustomer = async (req: Request, res: Response): Promise<void> => {
    await customerService.deleteCustomer(
      this.id(req),
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, null, "Customer deleted successfully");
  };
}

export default new CustomerController();
