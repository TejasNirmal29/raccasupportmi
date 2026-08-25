// src/modules/inventory/router.mts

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
import { spreadsheetUploadMiddleware } from "@/middlewares/upload.mts";
import {
  AddInventorySerialsDto,
  CreateInventoryItemDto,
  IdParamDto,
  InventoryItemGetQueryDto,
  InventoryItemListQueryDto,
  InventorySerialListQueryDto,
  InventorySerialLookupQueryDto,
  InventorySerialSearchQueryDto,
  InventoryProductSearchQueryDto,
  SerialIdParamDto,
  StockAddDto,
  StockAdjustDto,
  StockOutDto,
  UpdateInventoryItemDto,
  UpdateInventorySerialDto,
} from "./dto.mts";

const router = Router();
router.use(authMiddleware);
router.use(requireRole("SUPER_ADMIN", "TECHNICIAN"));

const dcSerialAccess = requireAnyModulePermission([
  [AppModule.INVENTORY, "view"],
  [AppModule.DELIVERY_CHALLANS, "view"],
  [AppModule.DELIVERY_CHALLANS, "create"],
  [AppModule.DELIVERY_CHALLANS, "edit"],
]);

router.get(
  "/lookup",
  dcSerialAccess,
  validate(InventorySerialLookupQueryDto, "query"),
  asyncHandler(controller.lookupBySerial),
);

router.get(
  "/serials/search",
  dcSerialAccess,
  validate(InventorySerialSearchQueryDto, "query"),
  asyncHandler(controller.searchSerials),
);

router.post(
  "/stock/out",
  requireModulePermission(AppModule.INVENTORY, "edit"),
  validate(StockOutDto),
  asyncHandler(controller.stockOut),
);

// NOTE: path must not be bare "/search" — Express 5 can treat that segment
// oddly vs "/:id". Keep this above "/:id".
router.get(
  "/products/search",
  requireAnyModulePermission([
    [AppModule.INVENTORY, "view"],
    [AppModule.QUOTATIONS, "create"],
    [AppModule.QUOTATIONS, "edit"],
    [AppModule.WARRANTY, "create"],
    [AppModule.WARRANTY, "edit"],
    [AppModule.DELIVERY_CHALLANS, "create"],
    [AppModule.DELIVERY_CHALLANS, "edit"],
    [AppModule.PURCHASE_ORDERS, "create"],
    [AppModule.PURCHASE_ORDERS, "edit"],
    [AppModule.PURCHASE_ENQUIRY, "create"],
    [AppModule.PURCHASE_ENQUIRY, "edit"],
  ]),
  validate(InventoryProductSearchQueryDto, "query"),
  asyncHandler(controller.searchProducts),
);

router.get(
  "/products/template",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.INVENTORY, "create"),
  asyncHandler(controller.downloadProductTemplate),
);

router.post(
  "/products/upload",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.INVENTORY, "create"),
  spreadsheetUploadMiddleware(),
  asyncHandler(controller.uploadProductsSheet),
);

router.get(
  "/",
  requireModulePermission(AppModule.INVENTORY, "view"),
  validate(InventoryItemListQueryDto, "query"),
  asyncHandler(controller.getAll),
);

router.post(
  "/",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.INVENTORY, "create"),
  validate(CreateInventoryItemDto),
  asyncHandler(controller.create),
);

router.get(
  "/:id/serials",
  requireModulePermission(AppModule.INVENTORY, "view"),
  validate(IdParamDto, "params"),
  validate(InventorySerialListQueryDto, "query"),
  asyncHandler(controller.listSerials),
);

router.post(
  "/:id/serials",
  requireModulePermission(AppModule.INVENTORY, "edit"),
  validate(IdParamDto, "params"),
  validate(AddInventorySerialsDto),
  asyncHandler(controller.addSerials),
);

router.patch(
  "/:id/serials/:serialId",
  requireModulePermission(AppModule.INVENTORY, "edit"),
  validate(SerialIdParamDto, "params"),
  validate(UpdateInventorySerialDto),
  asyncHandler(controller.updateSerial),
);

router.delete(
  "/:id/serials/:serialId",
  requireModulePermission(AppModule.INVENTORY, "edit"),
  validate(SerialIdParamDto, "params"),
  asyncHandler(controller.deleteSerial),
);

router.post(
  "/:id/stock/add",
  requireModulePermission(AppModule.INVENTORY, "edit"),
  validate(IdParamDto, "params"),
  validate(StockAddDto),
  asyncHandler(controller.addStock),
);

router.post(
  "/:id/stock/out",
  requireModulePermission(AppModule.INVENTORY, "edit"),
  validate(IdParamDto, "params"),
  validate(StockOutDto),
  asyncHandler(controller.stockOutForItem),
);

router.post(
  "/:id/stock/subtract",
  requireModulePermission(AppModule.INVENTORY, "edit"),
  validate(IdParamDto, "params"),
  validate(StockAdjustDto),
  asyncHandler(controller.subtractStock),
);

router.get(
  "/:id",
  requireModulePermission(AppModule.INVENTORY, "view"),
  validate(IdParamDto, "params"),
  validate(InventoryItemGetQueryDto, "query"),
  asyncHandler(controller.getById),
);

router.patch(
  "/:id",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.INVENTORY, "edit"),
  validate(IdParamDto, "params"),
  validate(UpdateInventoryItemDto),
  asyncHandler(controller.update),
);

router.delete(
  "/:id",
  requireRole("SUPER_ADMIN"),
  requireSystemAdmin,
  validate(IdParamDto, "params"),
  asyncHandler(controller.delete),
);

export default router;
