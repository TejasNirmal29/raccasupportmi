import { getCustomerCategoryOptions } from "./customerCategoryOptions.mts";
// src/modules/product-category/routes.mts
import { Router } from "express";
import productCategoryController from "./controller.mts";
import authMiddleware, { requireRole } from "@/middlewares/authMiddleware.mts";
import { validate } from "@/lib/validator.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import {
  CreateProductCategoryDto,
  UpdateProductCategoryDto,
  ProductCategoryListQueryDto,
  IdParamDto,
} from "./dto.mts";

const router = Router();
router.use(authMiddleware);

// ─── SUPER_ADMIN + TECHNICIAN (read-only) ─────────────────────────────────────

// Lightweight dropdown — any authenticated user
router.get(
  "/options",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  asyncHandler(productCategoryController.getCategoryOptions),
);

router.get(
  "/",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(ProductCategoryListQueryDto, "query"),
  asyncHandler(productCategoryController.getAllCategories),
);
router.get(
  "/customer-category-options",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  asyncHandler(getCustomerCategoryOptions),
);
router.get(
  "/:id",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(IdParamDto, "params"),
  asyncHandler(productCategoryController.getCategoryById),
);

// ─── SUPER_ADMIN only ─────────────────────────────────────────────────────────

router.post(
  "/",
  requireRole("SUPER_ADMIN"),
  validate(CreateProductCategoryDto),
  asyncHandler(productCategoryController.createCategory),
);

router.patch(
  "/:id",
  requireRole("SUPER_ADMIN"),
  validate(IdParamDto, "params"),
  validate(UpdateProductCategoryDto),
  asyncHandler(productCategoryController.updateCategory),
);

router.delete(
  "/:id",
  requireRole("SUPER_ADMIN"),
  validate(IdParamDto, "params"),
  asyncHandler(productCategoryController.deleteCategory),
);

export default router;
