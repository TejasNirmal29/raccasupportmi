// src/modules/customer/router.mts
import { Router } from "express";
import customerController from "./controller.mts";
import authMiddleware, { requireRole } from "@/middlewares/authMiddleware.mts";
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

// ── Utility / Search ─────────────────────────────────────────────
router.get(
  "/search",
  validate(CustomerSearchQueryDto, "query"),
  asyncHandler(customerController.search),
);

// Lightweight search for technicians (id + companyName only)
router.get(
  "/search-lite",
  validate(CustomerSearchQueryDto, "query"),
  asyncHandler(customerController.searchLite),
);

router.get("/options", asyncHandler(customerController.getCustomerOptions));

// ── Export routes ────────────────────────────────────────────────
router.get(
  "/export/excel",
  validate(CustomerListQueryDto, "query"),
  asyncHandler(customerController.exportCustomersExcel),
);

router.get(
  "/export/csv",
  validate(CustomerListQueryDto, "query"),
  asyncHandler(customerController.exportCustomersCsv),
);

router.get(
  "/export/pdf",
  validate(CustomerListQueryDto, "query"),
  asyncHandler(customerController.exportCustomersPdf),
);

// ── Read ─────────────────────────────────────────────────────────
router.get(
  "/",
  validate(CustomerListQueryDto, "query"),
  asyncHandler(customerController.getAllCustomers),
);

router.get(
  "/:id",
  validate(IdParamDto, "params"),
  asyncHandler(customerController.getCustomerById),
);

// ── Write (SUPER_ADMIN) ──────────────────────────────────────────
router.post(
  "/",
  uploadRateLimiter,
  gstUploadMiddleware(),
  requireRole("SUPER_ADMIN"),
  validate(CreateCustomerDto), // 2. zod validates full body incl. gmapLink
  asyncHandler(customerController.createCustomer),
);

router.patch(
  "/:id",
  uploadRateLimiter,
  gstUploadMiddleware(), // 1. multer (optional upload)
  requireRole("SUPER_ADMIN"),
  validate(IdParamDto, "params"),
  validate(UpdateCustomerDto), // 2. zod validates (incl. gmapLink, portalEnabled)
  asyncHandler(customerController.updateCustomer),
);

router.delete(
  "/:id",
  requireRole("SUPER_ADMIN"),
  validate(IdParamDto, "params"),
  asyncHandler(customerController.deleteCustomer),
);

export default router;
