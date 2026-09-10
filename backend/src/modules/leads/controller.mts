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

function getParsedParams<T>(req: Request): T {
  return ((req as AuthRequest).parsedParams ?? req.parsedParams) as T;
}

function getParsedQuery<T>(req: Request): T {
  return ((req as AuthRequest).parsedQuery ?? req.parsedQuery) as T;
}

function getParsedBody<T>(req: Request): T {
  // validate() writes body onto req.body (no parsedBody)
  return req.body as T;
}

class LeadController {
  private id(req: Request): string {
    return getParsedParams<IdParamDtoType>(req).id;
  }

  getPublic = async (req: Request, res: Response) => {
    const { campaign, platform } =
      getParsedParams<PublicLeadParamsDtoType>(req);
    const data = await leadService.getPublicForm(campaign, platform);
    HttpResponse.ok(res, data, "Lead form available");
  };

  submitPublic = async (req: Request, res: Response) => {
    const { campaign, platform } =
      getParsedParams<PublicLeadParamsDtoType>(req);
    const body = getParsedBody<PublicSubmitLeadDtoType>(req);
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
      (getParsedQuery<LeadListQueryDtoType>(req) ??
        {}) as LeadListQueryDtoType,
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
      getParsedBody<CreateLeadDtoType>(req),
      (req as AuthRequest).user,
    );
    HttpResponse.created(res, data, "Lead created");
  };

  update = async (req: Request, res: Response) => {
    const data = await leadService.update(
      this.id(req),
      getParsedBody<UpdateLeadDtoType>(req),
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Lead updated");
  };

  assign = async (req: Request, res: Response) => {
    const data = await leadService.assign(
      this.id(req),
      getParsedBody<AssignLeadDtoType>(req),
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
      (getParsedQuery<CampaignListQueryDtoType>(req) ??
        {}) as CampaignListQueryDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Campaigns fetched");
  };

  createCampaign = async (req: Request, res: Response) => {
    const data = await leadService.createCampaign(
      getParsedBody<CreateCampaignDtoType>(req),
      (req as AuthRequest).user,
    );
    HttpResponse.created(res, data, "Campaign created");
  };

  updateCampaign = async (req: Request, res: Response) => {
    const data = await leadService.updateCampaign(
      this.id(req),
      getParsedBody<UpdateCampaignDtoType>(req),
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Campaign updated");
  };
}

export default new LeadController();
