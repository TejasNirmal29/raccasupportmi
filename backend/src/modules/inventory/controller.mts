// src/modules/inventory/controller.mts

import { Request, Response } from "express";
import inventoryService from "./service.mts";
import HttpResponse from "@/utils/response.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import type {
  AddInventorySerialsDtoType,
  CreateInventoryItemDtoType,
  IdParamDtoType,
  InventoryItemGetQueryDtoType,
  InventoryItemListQueryDtoType,
  InventorySerialListQueryDtoType,
  InventorySerialLookupQueryDtoType,
  InventorySerialSearchQueryDtoType,
  SerialIdParamDtoType,
  StockAddDtoType,
  StockAdjustDtoType,
  StockOutDtoType,
  UpdateInventoryItemDtoType,
  UpdateInventorySerialDtoType,
} from "./dto.mts";

function getParsedParams<T>(req: Request): T {
  return ((req as AuthRequest).parsedParams ?? req.parsedParams) as T;
}

function getParsedQuery<T>(req: Request): T {
  return ((req as AuthRequest).parsedQuery ?? req.parsedQuery) as T;
}

class InventoryController {
  getAll = async (req: Request, res: Response): Promise<void> => {
    const data = await inventoryService.getAll(
      getParsedQuery<InventoryItemListQueryDtoType>(req),
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Inventory items fetched successfully");
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    const { branchId } = getParsedQuery<InventoryItemGetQueryDtoType>(req);
    const item = await inventoryService.getById(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
      branchId,
    );
    HttpResponse.ok(res, item, "Inventory item fetched successfully");
  };

  lookupBySerial = async (req: Request, res: Response): Promise<void> => {
    const item = await inventoryService.lookupBySerial(
      getParsedQuery<InventorySerialLookupQueryDtoType>(req),
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, item, "Inventory item found for serial number");
  };

  searchSerials = async (req: Request, res: Response): Promise<void> => {
    const serials = await inventoryService.searchSerials(
      getParsedQuery<InventorySerialSearchQueryDtoType>(req),
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, serials, "Serial numbers fetched successfully");
  };

  listSerials = async (req: Request, res: Response): Promise<void> => {
    const { branchId } = getParsedQuery<InventorySerialListQueryDtoType>(req);
    const serials = await inventoryService.listSerials(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
      branchId,
    );
    HttpResponse.ok(res, serials, "Serial numbers fetched successfully");
  };

  addSerials = async (req: Request, res: Response): Promise<void> => {
    const result = await inventoryService.addSerials(
      getParsedParams<IdParamDtoType>(req).id,
      req.body as AddInventorySerialsDtoType,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.created(res, result, "Serial numbers added successfully");
  };

  updateSerial = async (req: Request, res: Response): Promise<void> => {
    const { id, serialId } = getParsedParams<SerialIdParamDtoType>(req);
    const result = await inventoryService.updateSerial(
      id,
      serialId,
      req.body as UpdateInventorySerialDtoType,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, result, "Serial number updated");
  };

  deleteSerial = async (req: Request, res: Response): Promise<void> => {
    const { id, serialId } = getParsedParams<SerialIdParamDtoType>(req);
    const result = await inventoryService.deleteSerial(
      id,
      serialId,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, result, "Serial number retired successfully");
  };

  addStock = async (req: Request, res: Response): Promise<void> => {
    const result = await inventoryService.addStock(
      getParsedParams<IdParamDtoType>(req).id,
      req.body as StockAddDtoType,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, result, "Stock added");
  };

  stockOut = async (req: Request, res: Response): Promise<void> => {
    const result = await inventoryService.stockOut(
      req.body as StockOutDtoType,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, result, "Stock out recorded");
  };

  stockOutForItem = async (req: Request, res: Response): Promise<void> => {
    const result = await inventoryService.stockOutForItem(
      getParsedParams<IdParamDtoType>(req).id,
      req.body as StockOutDtoType,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, result, "Stock out recorded");
  };

  subtractStock = async (req: Request, res: Response): Promise<void> => {
    const result = await inventoryService.subtractStock(
      getParsedParams<IdParamDtoType>(req).id,
      req.body as StockAdjustDtoType,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, result, "Stock subtracted");
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const item = await inventoryService.create(
      req.body as CreateInventoryItemDtoType,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.created(res, item, "Inventory item created successfully");
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const item = await inventoryService.update(
      getParsedParams<IdParamDtoType>(req).id,
      req.body as UpdateInventoryItemDtoType,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, item, "Inventory item updated successfully");
  };

  delete = async (req: Request, res: Response): Promise<void> => {
    await inventoryService.delete(
      getParsedParams<IdParamDtoType>(req).id,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, null, "Inventory item deleted successfully");
  };
}

export default new InventoryController();
