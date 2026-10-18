import type { Request, Response } from "express";
import HttpResponse from "@/utils/response.mts";
import { iravyaProcurementService } from "./service.mts";
import type { ReceiveRequestDtoType, ReceiveSelectionDtoType, SaveOffersDtoType, SubscriptionSyncDtoType } from "./validation.mts";

export const iravyaProcurementController = {
  receive: async (req: Request, res: Response) => {
    const acknowledgement = await iravyaProcurementService.receiveRequest(req.body as ReceiveRequestDtoType, req);
    // Bidmi expects requestId at the top level and stores it as its RIPL reference.
    res.status(200).json(acknowledgement);
  },
  syncSubscription: async (req: Request, res: Response) => {
    const result = await iravyaProcurementService.syncSubscription(req.body as SubscriptionSyncDtoType, req);
    HttpResponse.ok(res, result, "Subscription synced");
  },
  selection: async (req: Request, res: Response) => {
    const result = await iravyaProcurementService.receiveSelection(
      req.params.riplRequestId as string,
      req.body as ReceiveSelectionDtoType,
      req,
    );
    HttpResponse.ok(res, result, "Offer selection received");
  },
  list: async (_req: Request, res: Response) => HttpResponse.ok(res, await iravyaProcurementService.list(), "Iravya Procurement requests"),
  get: async (req: Request, res: Response) => HttpResponse.ok(res, await iravyaProcurementService.get(req.params.id as string), "Iravya Procurement request"),
  downloadAttachment: async (req: Request, res: Response) => {
    const file = await iravyaProcurementService.downloadAttachment(req.params.id as string, Number(req.params.index));
    const safeFileName = file.fileName.replace(/[\r\n"\\]/g, "_");
    res.setHeader("Content-Type", file.contentType);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Disposition", `attachment; filename="${safeFileName}"`);
    res.setHeader("Cache-Control", "private, no-store");
    res.status(200).send(file.body);
  },
  saveOffers: async (req: Request, res: Response) => HttpResponse.ok(res, await iravyaProcurementService.saveOffers(req.params.id as string, req.body as SaveOffersDtoType), "Offers synced with Bidmi"),
  uploadOfferAttachment: async (req: Request, res: Response) => HttpResponse.created(res, await iravyaProcurementService.uploadOfferAttachment(req.params.id as string, req.query.tier as "L1" | "L2" | "L3", req.file!), "Offer attachment uploaded"),
  messages: async (req: Request, res: Response) => HttpResponse.ok(res, await iravyaProcurementService.listMessages(req.params.id as string), "Request messages"),
  sendMessage: async (req: Request, res: Response) => HttpResponse.created(res, await iravyaProcurementService.sendMessage(req.params.id as string, req.body.message), "Clarification sent to buyer"),
  updateStatus: async (req: Request, res: Response) => HttpResponse.ok(res, await iravyaProcurementService.updateStatus(req.params.id as string, req.body.status), "Request status sent to Bidmi"),
};
