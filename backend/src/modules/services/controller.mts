// src/modules/product-category/controller.mts
import { Request, Response } from "express";
import productCategoryService from "./service.mts";
import HttpResponse from "@/utils/response.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import type {
  CreateProductCategoryDtoType,
  UpdateProductCategoryDtoType,
  ProductCategoryListQueryDtoType,
  IdParamDtoType,
} from "./dto.mts";

function getParsedParams<T>(req: Request): T {
  return ((req as AuthRequest).parsedParams ??
    req.parsedParams) as unknown as T;
}
function getParsedQuery<T>(req: Request): T {
  return ((req as AuthRequest).parsedQuery ?? req.parsedQuery) as unknown as T;
}
function getParsedBody<T>(req: Request): T {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (((req as any).parsedBody as T | undefined) ?? req.body) as T;
}

class ProductCategoryController {
  getAllCategories = async (req: Request, res: Response): Promise<void> => {
    const result = await productCategoryService.getAllCategories(
      getParsedQuery<ProductCategoryListQueryDtoType>(req),
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, result, "Product categories fetched successfully");
  };

  getCategoryOptions = async (_req: Request, res: Response): Promise<void> => {
    const options = await productCategoryService.getCategoryOptions();
    HttpResponse.ok(
      res,
      options,
      "Product category options fetched successfully",
    );
  };

  getCategoryById = async (req: Request, res: Response): Promise<void> => {
    const category = await productCategoryService.getCategoryById(
      getParsedParams<IdParamDtoType>(req).id,
    );
    HttpResponse.ok(res, category, "Product category fetched successfully");
  };

  createCategory = async (req: Request, res: Response): Promise<void> => {
    const category = await productCategoryService.createCategory(
      getParsedBody<CreateProductCategoryDtoType>(req),
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.created(
      res,
      category,
      "Product category created successfully",
    );
  };

  updateCategory = async (req: Request, res: Response): Promise<void> => {
    const category = await productCategoryService.updateCategory(
      getParsedParams<IdParamDtoType>(req).id,
      getParsedBody<UpdateProductCategoryDtoType>(req),
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, category, "Product category updated successfully");
  };

  deleteCategory = async (req: Request, res: Response): Promise<void> => {
    await productCategoryService.deleteCategory(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, null, "Product category deleted successfully");
  };
}

export default new ProductCategoryController();
