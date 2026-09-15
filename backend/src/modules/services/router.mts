// src/modules/catalog/routes.mts
// ─────────────────────────────────────────────────────────────────────────────
// Routes for: ProductCategory, CustomerCategory, CustomerType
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
import { formRateLimiter } from "@/middlewares/rate-limit.middleware.mts";
import {
  productCategoryController,
  customerCategoryController,
  customerTypeController,
} from "./controller.mts";
import {
  // ProductCategory
  CreateProductCategoryDto,
  UpdateProductCategoryDto,
  ProductCategoryListQueryDto,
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

// Public customer ticket form: product category names and IDs are required to
// create a ticket, but expose no customer or internal catalog data.
productCategoryRouter.get(
  "/public-options",
  formRateLimiter,
  asyncHandler(productCategoryController.getOptions),
);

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
