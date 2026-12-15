// src/modules/customer/router.mts
import { Router } from "express";
import { AppModule } from "@prisma/client.ts";
import customerController from "./controller.mts";
import authMiddleware, {
  requireRole,
  requireSystemAdmin,
  requireModulePermission,
  requireAnyModulePermission,
} from "@/middlewares/authMiddleware.mts";
import { validate } from "@/lib/validator.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import {
  gstUploadMiddleware,
  uploadRateLimiter,
} from "@/middlewares/upload.mts";
import {
  CreateCustomerDto,
  UpdateCustomerDto,
  CustomerListQueryDto,
  IdParamDto,
  CustomerSearchQueryDto,
  PublicSlugParamDto,
} from "./dto.mts";
import { formRateLimiter } from "@/middlewares/rate-limit.middleware.mts";

const router = Router();

// ── Public status link (no auth — protected by the unguessable slug + rate limit)
// Must be declared BEFORE `router.use(authMiddleware)` so it stays unauthenticated.
router.get(
  "/public/:slug/status",
  formRateLimiter,
  validate(PublicSlugParamDto, "params"),
  asyncHandler(customerController.getPublicStatus),
);


router.use(authMiddleware);

export const CUSTOMER_SEARCH_QUALIFYING_PERMISSIONS: Array<
  [AppModule, "view" | "create" | "edit"]
> = [
  [AppModule.CUSTOMERS, "view"],
  [AppModule.TICKETS, "create"],
  [AppModule.QUOTATIONS, "create"],
  [AppModule.WARRANTY, "create"],
  [AppModule.INVENTORY, "edit"],
  [AppModule.CUSTOMER_POS, "create"],
  [AppModule.CUSTOMER_POS, "edit"],
];

router.get(
  "/search",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireAnyModulePermission(CUSTOMER_SEARCH_QUALIFYING_PERMISSIONS),
  validate(CustomerSearchQueryDto, "query"),
  asyncHandler(customerController.search),
);

router.get(
  "/search-lite",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireAnyModulePermission(CUSTOMER_SEARCH_QUALIFYING_PERMISSIONS),
  validate(CustomerSearchQueryDto, "query"),
  asyncHandler(customerController.searchLite),
);

router.get(
  "/options",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.CUSTOMERS, "view"),
  asyncHandler(customerController.getCustomerOptions),
);

router.get(
  "/export/excel",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.CUSTOMERS, "view"),
  validate(CustomerListQueryDto, "query"),
  asyncHandler(customerController.exportCustomersExcel),
);

router.get(
  "/export/csv",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.CUSTOMERS, "view"),
  validate(CustomerListQueryDto, "query"),
  asyncHandler(customerController.exportCustomersCsv),
);

router.get(
  "/export/pdf",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.CUSTOMERS, "view"),
  validate(CustomerListQueryDto, "query"),
  asyncHandler(customerController.exportCustomersPdf),
);

export const CUSTOMER_DIRECTORY_READ_QUALIFYING_PERMISSIONS: Array<
  [AppModule, "view" | "create" | "edit"]
> = [
  [AppModule.CUSTOMERS, "view"],
  [AppModule.CUSTOMER_POS, "view"],
];

router.get(
  "/",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireAnyModulePermission(CUSTOMER_DIRECTORY_READ_QUALIFYING_PERMISSIONS),
  validate(CustomerListQueryDto, "query"),
  asyncHandler(customerController.getAllCustomers),
);

export const CUSTOMER_DETAIL_READ_QUALIFYING_PERMISSIONS: Array<
  [AppModule, "view" | "create" | "edit"]
> = [
  [AppModule.CUSTOMERS, "view"],
  [AppModule.CUSTOMERS, "edit"],
  [AppModule.CUSTOMER_POS, "view"],
];

router.get(
  "/:id",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireAnyModulePermission(CUSTOMER_DETAIL_READ_QUALIFYING_PERMISSIONS),
  validate(IdParamDto, "params"),
  asyncHandler(customerController.getCustomerById),
);

router.post(
  "/",
  uploadRateLimiter,
  gstUploadMiddleware(),
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.CUSTOMERS, "create"),
  validate(CreateCustomerDto),
  asyncHandler(customerController.createCustomer),
);

router.patch(
  "/:id",
  uploadRateLimiter,
  gstUploadMiddleware(),
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.CUSTOMERS, "edit"),
  validate(IdParamDto, "params"),
  validate(UpdateCustomerDto),
  asyncHandler(customerController.updateCustomer),
);

router.delete(
  "/:id",
  requireRole("SUPER_ADMIN"),
  requireSystemAdmin,
  validate(IdParamDto, "params"),
  asyncHandler(customerController.deleteCustomer),
);

// ── Public status link (admin) ──────────────────────────────────────────────
router.get(
  "/:id/public-slug",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.CUSTOMERS, "view"),
  validate(IdParamDto, "params"),
  asyncHandler(customerController.getPublicSlug),
);

router.post(
  "/:id/public-slug/regenerate",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.CUSTOMERS, "edit"),
  validate(IdParamDto, "params"),
  asyncHandler(customerController.regeneratePublicSlug),
);

export default router;
