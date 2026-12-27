// src/modules/purchase-orders/router.mts

import { Router } from "express";
import { AppModule } from "@prisma/client.ts";
import controller from "./controller.mts";
import authMiddleware, {
  requireRole,
  requireSystemAdmin,
  requireModulePermission,
  requireAnyModulePermission,
} from "@/middlewares/authMiddleware.mts";
import { validate } from "@/lib/validator.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import {
  CreateFromQuotationDto,
  CreatePurchaseOrderDto,
  CreateVendorDto,
  IdParamDto,
  PurchaseOrderListQueryDto,
  PurchaseOrderTransitionDto,
  ReceivePurchaseOrderDto,
  UpdatePurchaseOrderDto,
  UpdatePurchaseOrderTermsSettingsDto,
  UpdateVendorDto,
  VendorIdParamDto,
  VendorListQueryDto,
} from "./dto.mts";
import { spreadsheetUploadMiddleware } from "@/middlewares/upload.mts";

const router = Router();
router.use(authMiddleware);
router.use(requireRole("SUPER_ADMIN", "TECHNICIAN"));

// ── Purchase Order Terms Settings (registered before /:id) ─────────────────
router.get(
  "/terms-settings",
  requireAnyModulePermission([
    [AppModule.PURCHASE_ORDERS, "view"],
    [AppModule.PURCHASE_ORDERS, "create"],
    [AppModule.PURCHASE_ORDERS, "edit"],
  ]),
  asyncHandler(controller.getTermsSettings),
);

router.patch(
  "/terms-settings",
  requireModulePermission(AppModule.PURCHASE_ORDERS, "edit"),
  validate(UpdatePurchaseOrderTermsSettingsDto),
  asyncHandler(controller.updateTermsSettings),
);

// ── Vendors — registered before /:id to avoid path collisions ──────────────
router.get(
  "/vendors",
  requireAnyModulePermission([
    [AppModule.VENDORS, "view"],
    [AppModule.PURCHASE_ORDERS, "create"],
    [AppModule.PURCHASE_ORDERS, "edit"],
    [AppModule.PURCHASE_ENQUIRY, "create"],
    [AppModule.PURCHASE_ENQUIRY, "edit"],
  ]),
  validate(VendorListQueryDto, "query"),
  asyncHandler(controller.listVendors),
);

router.get(
  "/vendors/template",
  requireModulePermission(AppModule.VENDORS, "create"),
  asyncHandler(controller.downloadVendorTemplate),
);

router.post(
  "/vendors/upload",
  requireModulePermission(AppModule.VENDORS, "create"),
  spreadsheetUploadMiddleware(),
  asyncHandler(controller.uploadVendorsSheet),
);

router.post(
  "/vendors",
  requireModulePermission(AppModule.VENDORS, "create"),
  validate(CreateVendorDto),
  asyncHandler(controller.createVendor),
);

router.get(
  "/vendors/:id",
  requireAnyModulePermission([
    [AppModule.VENDORS, "view"],
    [AppModule.PURCHASE_ORDERS, "create"],
    [AppModule.PURCHASE_ORDERS, "edit"],
    [AppModule.PURCHASE_ENQUIRY, "create"],
    [AppModule.PURCHASE_ENQUIRY, "edit"],
  ]),
  validate(VendorIdParamDto, "params"),
  asyncHandler(controller.getVendorById),
);

router.patch(
  "/vendors/:id",
  requireModulePermission(AppModule.VENDORS, "edit"),
  validate(VendorIdParamDto, "params"),
  validate(UpdateVendorDto),
  asyncHandler(controller.updateVendor),
);

// Soft-delete — SUPER_ADMIN + isSystemAdmin only
router.delete(
  "/vendors/:id",
  requireSystemAdmin,
  validate(VendorIdParamDto, "params"),
  asyncHandler(controller.deleteVendor),
);

// ── Create from quotation ───────────────────────────────────────────────────
router.post(
  "/from-quotation",
  requireModulePermission(AppModule.PURCHASE_ORDERS, "create"),
  validate(CreateFromQuotationDto),
  asyncHandler(controller.createFromQuotation),
);

// ── Purchase orders ─────────────────────────────────────────────────────────
router.get(
  "/",
  requireModulePermission(AppModule.PURCHASE_ORDERS, "view"),
  validate(PurchaseOrderListQueryDto, "query"),
  asyncHandler(controller.list),
);

router.post(
  "/",
  requireModulePermission(AppModule.PURCHASE_ORDERS, "create"),
  validate(CreatePurchaseOrderDto),
  asyncHandler(controller.create),
);

router.post(
  "/:id/duplicate",
  requireModulePermission(AppModule.PURCHASE_ORDERS, "create"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.duplicate),
);

router.post(
  "/:id/submit",
  requireModulePermission(AppModule.PURCHASE_ORDERS, "edit"),
  validate(IdParamDto, "params"),
  validate(PurchaseOrderTransitionDto),
  asyncHandler(controller.submit),
);

router.post(
  "/:id/approve",
  requireModulePermission(AppModule.PURCHASE_ORDERS, "approve"),
  validate(IdParamDto, "params"),
  validate(PurchaseOrderTransitionDto),
  asyncHandler(controller.approve),
);

router.post(
  "/:id/reject",
  requireModulePermission(AppModule.PURCHASE_ORDERS, "approve"),
  validate(IdParamDto, "params"),
  validate(PurchaseOrderTransitionDto),
  asyncHandler(controller.reject),
);

router.post(
  "/:id/receive",
  requireModulePermission(AppModule.PURCHASE_ORDERS, "edit"),
  validate(IdParamDto, "params"),
  validate(ReceivePurchaseOrderDto),
  asyncHandler(controller.receive),
);

router.get(
  "/:id/export/pdf",
  requireModulePermission(AppModule.PURCHASE_ORDERS, "view"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.exportPdf),
);

router.get(
  "/:id",
  requireModulePermission(AppModule.PURCHASE_ORDERS, "view"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.getById),
);

router.patch(
  "/:id",
  requireModulePermission(AppModule.PURCHASE_ORDERS, "edit"),
  validate(IdParamDto, "params"),
  validate(UpdatePurchaseOrderDto),
  asyncHandler(controller.update),
);

router.delete(
  "/:id",
  requireSystemAdmin,
  validate(IdParamDto, "params"),
  asyncHandler(controller.remove),
);

export default router;
