// src/modules/customer-pos/router.mts

import { Router, type NextFunction, type Request, type Response } from "express";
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
  CreateCustomerPoDto,
  CustomerPoListQueryDto,
  DcPrefillQueryDto,
  DcSelectableQueryDto,
  IdParamDto,
  ReviseCustomerPoDto,
  UpdateCustomerPoDto,
} from "./dto.mts";
import { InventoryProductSearchQueryDto } from "@modules/inventory/dto.mts";
import {
  customerPoUploadMiddleware,
  safeUnlinkCustomerPoFile,
} from "./upload.mts";

const router = Router();
router.use(authMiddleware);
router.use(requireRole("SUPER_ADMIN", "TECHNICIAN"));

router.get(
  "/",
  requireModulePermission(AppModule.CUSTOMER_POS, "view"),
  validate(CustomerPoListQueryDto, "query"),
  asyncHandler(controller.list),
);

function cleanupUploadedCustomerPoOnError(
  err: unknown,
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  const filePath = (req as Request & { customerPoFilePath?: string })
    .customerPoFilePath;
  if (filePath) {
    safeUnlinkCustomerPoFile(filePath);
  }
  next(err);
}

router.post(
  "/",
  requireModulePermission(AppModule.CUSTOMER_POS, "create"),
  customerPoUploadMiddleware(),
  validate(CreateCustomerPoDto),
  cleanupUploadedCustomerPoOnError,
  asyncHandler(controller.create),
);

router.get(
  "/catalog-products",
  requireAnyModulePermission([
    [AppModule.CUSTOMER_POS, "create"],
    [AppModule.CUSTOMER_POS, "edit"],
  ]),
  validate(InventoryProductSearchQueryDto, "query"),
  asyncHandler(controller.searchCatalogProducts),
);

router.get(
  "/delivery-challan-selectable",
  requireModulePermission(AppModule.CUSTOMER_POS, "view"),
  requireAnyModulePermission([
    [AppModule.DELIVERY_CHALLANS, "create"],
    [AppModule.DELIVERY_CHALLANS, "edit"],
  ]),
  validate(DcSelectableQueryDto, "query"),
  asyncHandler(controller.listDeliveryChallanSelectable),
);

router.get(
  "/:id/file",
  requireModulePermission(AppModule.CUSTOMER_POS, "view"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.getFile),
);

router.get(
  "/:id/delivery-challan-prefill",
  requireModulePermission(AppModule.CUSTOMER_POS, "view"),
  requireAnyModulePermission([
    [AppModule.DELIVERY_CHALLANS, "create"],
    [AppModule.DELIVERY_CHALLANS, "edit"],
  ]),
  validate(IdParamDto, "params"),
  validate(DcPrefillQueryDto, "query"),
  asyncHandler(controller.getDeliveryChallanPrefill),
);

router.get(
  "/:id",
  requireModulePermission(AppModule.CUSTOMER_POS, "view"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.getById),
);

router.patch(
  "/:id",
  requireModulePermission(AppModule.CUSTOMER_POS, "edit"),
  validate(IdParamDto, "params"),
  customerPoUploadMiddleware(),
  validate(UpdateCustomerPoDto),
  cleanupUploadedCustomerPoOnError,
  asyncHandler(controller.update),
);

router.post(
  "/:id/revise",
  requireModulePermission(AppModule.CUSTOMER_POS, "edit"),
  validate(IdParamDto, "params"),
  validate(ReviseCustomerPoDto),
  asyncHandler(controller.revise),
);

router.delete(
  "/:id",
  requireSystemAdmin,
  validate(IdParamDto, "params"),
  asyncHandler(controller.remove),
);

export default router;
