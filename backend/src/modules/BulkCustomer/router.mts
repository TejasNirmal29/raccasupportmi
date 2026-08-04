// src/modules/customer/bulk/router.mts
import { Router } from "express";
import { AppModule } from "@prisma/client.ts";
import { validate } from "@/lib/validator.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import authMiddleware, {
  requireRole,
  requireModulePermission,
} from "@/middlewares/authMiddleware.mts";
import bulkCustomerController from "./controller.mts";
import { BulkCreateCustomerDto } from "./dto.mts";

const router = Router();

router.post(
  "/",
  authMiddleware,
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.CUSTOMERS, "create"),
  validate(BulkCreateCustomerDto),
  asyncHandler(bulkCustomerController.bulkCreate),
);

export default router;
