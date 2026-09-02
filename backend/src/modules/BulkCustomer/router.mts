import { Router } from "express";
import { AppModule } from "@prisma/client.ts";
import { validate } from "@/lib/validator.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import authMiddleware, {
  requireRole,
  requireModulePermission,
} from "@/middlewares/authMiddleware.mts";
import { spreadsheetUploadMiddleware } from "@/middlewares/upload.mts";
import bulkCustomerController from "./controller.mts";
import { BulkCreateCustomerDto } from "./dto.mts";

const router = Router();

router.use(authMiddleware);
router.use(requireRole("SUPER_ADMIN", "TECHNICIAN"));
router.use(requireModulePermission(AppModule.CUSTOMERS, "create"));

router.get(
  "/template",
  asyncHandler(bulkCustomerController.downloadTemplate),
);

router.post(
  "/upload",
  spreadsheetUploadMiddleware(),
  asyncHandler(bulkCustomerController.uploadSheet),
);

router.post(
  "/",
  validate(BulkCreateCustomerDto),
  asyncHandler(bulkCustomerController.bulkCreate),
);

export default router;
