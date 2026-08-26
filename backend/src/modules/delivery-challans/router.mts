import { Router } from "express";
import { AppModule } from "@prisma/client.ts";
import controller from "./controller.mts";
import authMiddleware, {
  requireRole,
  requireSystemAdmin,
  requireModulePermission,
} from "@/middlewares/authMiddleware.mts";
import { validate } from "@/lib/validator.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import {
  AddDcInventorySerialsDto,
  CreateDeliveryChallanDto,
  DeliveryChallanListQueryDto,
  IdParamDto,
  NextDcNoQueryDto,
  UpdateDeliveryChallanDto,
  UpdateDeliveryChallanSettingsDto,
} from "./dto.mts";
import {
  settingsImageUploadMiddleware,
  signatoryUploadMiddleware,
} from "./signatory-upload.mts";

const router = Router();
router.use(authMiddleware);
router.use(requireRole("SUPER_ADMIN", "TECHNICIAN"));

router.get(
  "/",
  requireModulePermission(AppModule.DELIVERY_CHALLANS, "view"),
  validate(DeliveryChallanListQueryDto, "query"),
  asyncHandler(controller.list),
);

router.get(
  "/next-dc-no",
  requireModulePermission(AppModule.DELIVERY_CHALLANS, "create"),
  validate(NextDcNoQueryDto, "query"),
  asyncHandler(controller.nextDcNo),
);

router.get(
  "/settings",
  requireModulePermission(AppModule.DELIVERY_CHALLANS, "view"),
  asyncHandler(controller.getSettings),
);

router.patch(
  "/settings",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.DELIVERY_CHALLANS, "edit"),
  validate(UpdateDeliveryChallanSettingsDto),
  asyncHandler(controller.updateSettings),
);

router.get(
  "/settings/:slot",
  requireModulePermission(AppModule.DELIVERY_CHALLANS, "view"),
  asyncHandler(controller.getSettingsImage),
);

router.post(
  "/settings/letterhead",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.DELIVERY_CHALLANS, "edit"),
  settingsImageUploadMiddleware("letterhead"),
  asyncHandler(controller.uploadSettingsLetterhead),
);

router.delete(
  "/settings/letterhead",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.DELIVERY_CHALLANS, "edit"),
  asyncHandler(controller.removeSettingsLetterhead),
);

router.post(
  "/settings/signatory",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.DELIVERY_CHALLANS, "edit"),
  settingsImageUploadMiddleware("signatory"),
  asyncHandler(controller.uploadSettingsSignatory),
);

router.delete(
  "/settings/signatory",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.DELIVERY_CHALLANS, "edit"),
  asyncHandler(controller.removeSettingsSignatory),
);

router.post(
  "/inventory-serials",
  requireModulePermission(AppModule.DELIVERY_CHALLANS, "create"),
  requireModulePermission(AppModule.INVENTORY, "create"),
  validate(AddDcInventorySerialsDto),
  asyncHandler(controller.addInventorySerials),
);

router.post(
  "/",
  requireModulePermission(AppModule.DELIVERY_CHALLANS, "create"),
  validate(CreateDeliveryChallanDto),
  asyncHandler(controller.create),
);

router.post(
  "/:id/dispatch",
  requireModulePermission(AppModule.DELIVERY_CHALLANS, "approve"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.dispatch),
);

router.post(
  "/:id/cancel",
  requireModulePermission(AppModule.DELIVERY_CHALLANS, "edit"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.cancel),
);

router.post(
  "/:id/signatory",
  requireModulePermission(AppModule.DELIVERY_CHALLANS, "edit"),
  validate(IdParamDto, "params"),
  signatoryUploadMiddleware(),
  asyncHandler(controller.uploadSignatory),
);

router.delete(
  "/:id/signatory",
  requireModulePermission(AppModule.DELIVERY_CHALLANS, "edit"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.removeSignatory),
);

router.get(
  "/:id/signatory",
  requireModulePermission(AppModule.DELIVERY_CHALLANS, "view"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.getSignatory),
);

router.get(
  "/:id/export/pdf",
  requireModulePermission(AppModule.DELIVERY_CHALLANS, "view"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.exportPdf),
);

router.get(
  "/:id",
  requireModulePermission(AppModule.DELIVERY_CHALLANS, "view"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.getById),
);

router.patch(
  "/:id",
  requireModulePermission(AppModule.DELIVERY_CHALLANS, "edit"),
  validate(IdParamDto, "params"),
  validate(UpdateDeliveryChallanDto),
  asyncHandler(controller.update),
);

router.delete(
  "/:id",
  requireSystemAdmin,
  validate(IdParamDto, "params"),
  asyncHandler(controller.remove),
);

export default router;
