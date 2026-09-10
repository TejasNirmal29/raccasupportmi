// src/modules/leads/controller.mts

import type { Request, Response } from "express";
import leadService from "./service.mts";
import HttpResponse from "@/utils/response.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import type {
  AssignLeadDtoType,
  CampaignListQueryDtoType,
  CreateCampaignDtoType,
  CreateLeadDtoType,
  IdParamDtoType,
  LeadListQueryDtoType,
  PublicLeadParamsDtoType,
  PublicSubmitLeadDtoType,
  UpdateCampaignDtoType,
  UpdateLeadDtoType,
} from "./dto.mts";
import { PUBLIC_PLATFORM_SLUGS, PLATFORM_LABELS, platformFromSlug } from "./platform.mts";
import { LeadPlatform } from "@prisma/client.ts";

class LeadController {
  private id(req: Request): string {
    return (req.parsedParams as IdParamDtoType).id;
  }

  getPublic = async (req: Request, res: Response) => {
    const { campaign, platform } = req.parsedParams as PublicLeadParamsDtoType;
    const data = await leadService.getPublicForm(campaign, platform);
    HttpResponse.ok(res, data, "Lead form available");
  };

  submitPublic = async (req: Request, res: Response) => {
    const { campaign, platform } = req.parsedParams as PublicLeadParamsDtoType;
    const body = (req.parsedBody ?? req.body) as PublicSubmitLeadDtoType;
    const data = await leadService.submitPublic(campaign, platform, body);
    HttpResponse.created(
      res,
      data,
      "Thank you. Your details were submitted successfully.",
    );
  };

  listPlatforms = async (_req: Request, res: Response) => {
    const data = PUBLIC_PLATFORM_SLUGS.map((slug) => {
      const platform = platformFromSlug(slug) ?? LeadPlatform.MANUAL;
      return { slug, platform, label: PLATFORM_LABELS[platform] };
    });
    HttpResponse.ok(res, data, "Platforms");
  };

  list = async (req: Request, res: Response) => {
    const data = await leadService.list(
      (req.parsedQuery ?? {}) as LeadListQueryDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Leads fetched");
  };

  getById = async (req: Request, res: Response) => {
    const data = await leadService.getById(
      this.id(req),
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Lead fetched");
  };

  create = async (req: Request, res: Response) => {
    const data = await leadService.create(
      (req.parsedBody ?? req.body) as CreateLeadDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.created(res, data, "Lead created");
  };

  update = async (req: Request, res: Response) => {
    const data = await leadService.update(
      this.id(req),
      (req.parsedBody ?? req.body) as UpdateLeadDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Lead updated");
  };

  assign = async (req: Request, res: Response) => {
    const data = await leadService.assign(
      this.id(req),
      (req.parsedBody ?? req.body) as AssignLeadDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Lead assigned");
  };

  softDelete = async (req: Request, res: Response) => {
    const data = await leadService.softDelete(
      this.id(req),
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Lead deleted");
  };

  listCampaigns = async (req: Request, res: Response) => {
    const data = await leadService.listCampaigns(
      (req.parsedQuery ?? {}) as CampaignListQueryDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Campaigns fetched");
  };

  createCampaign = async (req: Request, res: Response) => {
    const data = await leadService.createCampaign(
      (req.parsedBody ?? req.body) as CreateCampaignDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.created(res, data, "Campaign created");
  };

  updateCampaign = async (req: Request, res: Response) => {
    const data = await leadService.updateCampaign(
      this.id(req),
      (req.parsedBody ?? req.body) as UpdateCampaignDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Campaign updated");
  };
}

export default new LeadController();
