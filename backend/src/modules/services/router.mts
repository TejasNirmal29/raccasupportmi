// src/modules/catalog/routes.mts
// ─────────────────────────────────────────────────────────────────────────────
// Routes for: ProductCategory, IssueType, JobType, CustomerCategory
// All routes require authentication. Write operations require SUPER_ADMIN.
// Read / options routes are open to both SUPER_ADMIN and TECHNICIAN.
// ─────────────────────────────────────────────────────────────────────────────
import { Router } from "express";
import { AppModule } from "@prisma/client.ts";
import authMiddleware, {
  requireRole,
  requireSystemAdmin,
  requireModulePermission,
} from "@/middlewares/authMiddleware.mts";
import { validate } from "@/lib/validator.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import {
  productCategoryController,
  issueTypeController,
  jobTypeController,
  customerCategoryController,
  customerTypeController,
} from "./controller.mts";
import {
  // ProductCategory
  CreateProductCategoryDto,
  UpdateProductCategoryDto,
  ProductCategoryListQueryDto,
  // IssueType
  CreateIssueTypeDto,
  UpdateIssueTypeDto,
  IssueTypeListQueryDto,
  IssueTypeOptionQueryDto,
  // JobType
  CreateJobTypeDto,
  UpdateJobTypeDto,
  JobTypeListQueryDto,
  // CustomerCategory
  CreateCustomerCategoryDto,
  UpdateCustomerCategoryDto,
  CustomerCategoryListQueryDto,
  // Shared
  IdParamDto,

  // CustomerType
  CreateCustomerTypeDto,
  UpdateCustomerTypeDto,
  CustomerTypeListQueryDto,
} from "./dto.mts";

// ══════════════════════════════════════════════════════════════════════════════
// PRODUCT CATEGORY ROUTER  →  mounted at /api/product-categories
// ══════════════════════════════════════════════════════════════════════════════
export const productCategoryRouter = Router();
productCategoryRouter.use(authMiddleware);

// ── Read (SUPER_ADMIN + TECHNICIAN) ──────────────────────────────────────────

// GET /options — lightweight dropdown (no pagination)
productCategoryRouter.get(
  "/options",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  asyncHandler(productCategoryController.getOptions),
);

// GET / — paginated list with optional search
productCategoryRouter.get(
  "/",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(ProductCategoryListQueryDto, "query"),
  asyncHandler(productCategoryController.getAll),
);

// GET /:id — single record detail
productCategoryRouter.get(
  "/:id",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(IdParamDto, "params"),
  asyncHandler(productCategoryController.getById),
);

// ── Write (SUPER_ADMIN only) ──────────────────────────────────────────────────

// POST / — create
productCategoryRouter.post(
  "/",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.SETTINGS, "create"),
  validate(CreateProductCategoryDto),
  asyncHandler(productCategoryController.create),
);

// PATCH /:id — partial update (name, sortOrder)
productCategoryRouter.patch(
  "/:id",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.SETTINGS, "edit"),
  validate(IdParamDto, "params"),
  validate(UpdateProductCategoryDto),
  asyncHandler(productCategoryController.update),
);

// DELETE /:id — hard delete (blocked if tickets/warranties exist)
productCategoryRouter.delete(
  "/:id",
  requireSystemAdmin,
  validate(IdParamDto, "params"),
  asyncHandler(productCategoryController.delete),
);

// ══════════════════════════════════════════════════════════════════════════════
// ISSUE TYPE ROUTER  →  mounted at /api/issue-types
// ══════════════════════════════════════════════════════════════════════════════
export const issueTypeRouter = Router();
issueTypeRouter.use(authMiddleware);

// ── Read (SUPER_ADMIN + TECHNICIAN) ──────────────────────────────────────────

// GET /options?productCategoryId=xxx — dropdown scoped to a product category
issueTypeRouter.get(
  "/options",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(IssueTypeOptionQueryDto, "query"),
  asyncHandler(issueTypeController.getOptions),
);

// GET / — paginated list with optional search + productCategoryId filter
issueTypeRouter.get(
  "/",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(IssueTypeListQueryDto, "query"),
  asyncHandler(issueTypeController.getAll),
);

// GET /:id — single record detail
issueTypeRouter.get(
  "/:id",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(IdParamDto, "params"),
  asyncHandler(issueTypeController.getById),
);

// ── Write (SUPER_ADMIN only) ──────────────────────────────────────────────────

// POST / — create (productCategoryId required in body)
issueTypeRouter.post(
  "/",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.SETTINGS, "create"),
  validate(CreateIssueTypeDto),
  asyncHandler(issueTypeController.create),
);

// PATCH /:id — partial update (name, description, sortOrder)
// Note: productCategoryId cannot be changed after creation
issueTypeRouter.patch(
  "/:id",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.SETTINGS, "edit"),
  validate(IdParamDto, "params"),
  validate(UpdateIssueTypeDto),
  asyncHandler(issueTypeController.update),
);

// DELETE /:id — hard delete (blocked if tickets exist)
issueTypeRouter.delete(
  "/:id",
  requireSystemAdmin,
  validate(IdParamDto, "params"),
  asyncHandler(issueTypeController.delete),
);

// ══════════════════════════════════════════════════════════════════════════════
// JOB TYPE ROUTER  →  mounted at /api/job-types
// ══════════════════════════════════════════════════════════════════════════════
export const jobTypeRouter = Router();
jobTypeRouter.use(authMiddleware);

// ── Read (SUPER_ADMIN + TECHNICIAN) ──────────────────────────────────────────

// GET /options — lightweight dropdown (mandatory on ticket form)
jobTypeRouter.get(
  "/options",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  asyncHandler(jobTypeController.getOptions),
);

// GET / — paginated list with optional search
jobTypeRouter.get(
  "/",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(JobTypeListQueryDto, "query"),
  asyncHandler(jobTypeController.getAll),
);

// GET /:id — single record detail
jobTypeRouter.get(
  "/:id",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(IdParamDto, "params"),
  asyncHandler(jobTypeController.getById),
);

// ── Write (SUPER_ADMIN only) ──────────────────────────────────────────────────

// POST / — create
jobTypeRouter.post(
  "/",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.SETTINGS, "create"),
  validate(CreateJobTypeDto),
  asyncHandler(jobTypeController.create),
);

// PATCH /:id — partial update (name, sortOrder)
jobTypeRouter.patch(
  "/:id",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.SETTINGS, "edit"),
  validate(IdParamDto, "params"),
  validate(UpdateJobTypeDto),
  asyncHandler(jobTypeController.update),
);

// DELETE /:id — hard delete (blocked if tickets exist; jobTypeId is mandatory on tickets)
jobTypeRouter.delete(
  "/:id",
  requireSystemAdmin,
  validate(IdParamDto, "params"),
  asyncHandler(jobTypeController.delete),
);

// ══════════════════════════════════════════════════════════════════════════════
// CUSTOMER CATEGORY ROUTER  →  mounted at /api/customer-categories
// ══════════════════════════════════════════════════════════════════════════════
export const customerCategoryRouter = Router();
customerCategoryRouter.use(authMiddleware);

// ── Read (SUPER_ADMIN + TECHNICIAN) ──────────────────────────────────────────

// GET /options — dropdown: returns { id, name, prefix } for customer form auto-fill
customerCategoryRouter.get(
  "/options",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  asyncHandler(customerCategoryController.getOptions),
);

// GET / — paginated list with optional search
customerCategoryRouter.get(
  "/",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(CustomerCategoryListQueryDto, "query"),
  asyncHandler(customerCategoryController.getAll),
);

// GET /:id — single record detail
customerCategoryRouter.get(
  "/:id",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(IdParamDto, "params"),
  asyncHandler(customerCategoryController.getById),
);

// ── Write (SUPER_ADMIN only) ──────────────────────────────────────────────────

// POST / — create (prefix auto-uppercased in DTO)
customerCategoryRouter.post(
  "/",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.SETTINGS, "create"),
  validate(CreateCustomerCategoryDto),
  asyncHandler(customerCategoryController.create),
);

// PATCH /:id — partial update (name, prefix, isDefault)
customerCategoryRouter.patch(
  "/:id",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.SETTINGS, "edit"),
  validate(IdParamDto, "params"),
  validate(UpdateCustomerCategoryDto),
  asyncHandler(customerCategoryController.update),
);

// DELETE /:id — hard delete (blocked if customers are linked)
customerCategoryRouter.delete(
  "/:id",
  requireSystemAdmin,
  validate(IdParamDto, "params"),
  asyncHandler(customerCategoryController.delete),
);

export const customerTypeRouter = Router();
customerTypeRouter.use(authMiddleware);

// ── Read (SUPER_ADMIN + TECHNICIAN) ──────────────────────────────────────────

// GET /options — dropdown: returns { id, name } for customer form auto-fill
customerTypeRouter.get(
  "/options",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  asyncHandler(customerTypeController.getOptions),
);

// GET / — paginated list with optional search
customerTypeRouter.get(
  "/",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(CustomerTypeListQueryDto, "query"),
  asyncHandler(customerTypeController.getAll),
);

// GET /:id — single record detail
customerTypeRouter.get(
  "/:id",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(IdParamDto, "params"),
  asyncHandler(customerTypeController.getById),
);

// ── Write (SUPER_ADMIN only) ──────────────────────────────────────────────────
// POST / — create
customerTypeRouter.post(
  "/",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.SETTINGS, "create"),
  validate(CreateCustomerTypeDto),
  asyncHandler(customerTypeController.create),
);
// PATCH /:id — partial update (name)
customerTypeRouter.patch(
  "/:id",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.SETTINGS, "edit"),
  validate(IdParamDto, "params"),
  validate(UpdateCustomerTypeDto),
  asyncHandler(customerTypeController.update),
);
// DELETE /:id — hard delete (blocked if customers are linked)
customerTypeRouter.delete(
  "/:id",
  requireSystemAdmin,
  validate(IdParamDto, "params"),
  asyncHandler(customerTypeController.delete),
);
