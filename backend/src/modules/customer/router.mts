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
} from "./dto.mts";

const router = Router();
router.use(authMiddleware);

router.get(
  "/search",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireAnyModulePermission([
    [AppModule.CUSTOMERS, "view"],
    [AppModule.TICKETS, "create"],
    [AppModule.QUOTATIONS, "create"],
    [AppModule.WARRANTY, "create"],
    [AppModule.INVENTORY, "edit"],
  ]),
  validate(CustomerSearchQueryDto, "query"),
  asyncHandler(customerController.search),
);

router.get(
  "/search-lite",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireAnyModulePermission([
    [AppModule.CUSTOMERS, "view"],
    [AppModule.TICKETS, "create"],
    [AppModule.QUOTATIONS, "create"],
    [AppModule.WARRANTY, "create"],
    [AppModule.INVENTORY, "edit"],
  ]),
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

router.get(
  "/",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.CUSTOMERS, "view"),
  validate(CustomerListQueryDto, "query"),
  asyncHandler(customerController.getAllCustomers),
);

router.get(
  "/:id",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.CUSTOMERS, "view"),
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

export default router;
