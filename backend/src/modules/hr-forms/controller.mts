import type { Request, Response } from "express";
import path from "node:path";
import hrFormService from "./service.mts";
import HttpResponse from "@/utils/response.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import type { UploadedHrFormDocument } from "@/middlewares/upload.mts";
import {
  slugToKind,
  type ApproveOnboardingDtoType,
  type AttachmentParamDtoType,
  type HrFormKindSlugDtoType,
  type HrFormSubmissionListQueryDtoType,
  type IdParamDtoType,
  type PublicHrFormQueryDtoType,
  type RetirementDownloadQueryDtoType,
  type RetirementStatusQueryDtoType,
  type ReviewHrFormDtoType,
  type SubmitOnboardingDtoType,
  type SubmitRetirementDtoType,
  type UpdateHrFormLinkDtoType,
  type UploadReturnDocsDtoType,
} from "./dto.mts";

function getParsedParams<T>(req: Request): T {
  return ((req as AuthRequest).parsedParams ?? req.parsedParams) as T;
}

function getParsedQuery<T>(req: Request): T {
  return ((req as AuthRequest).parsedQuery ?? req.parsedQuery) as T;
}

function sendFileDownload(
  res: Response,
  file: { absolutePath: string; fileName: string; mimeType: string },
) {
  res.setHeader("Content-Type", file.mimeType);
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${encodeURIComponent(file.fileName)}"`,
  );
  res.sendFile(path.resolve(file.absolutePath));
}

class HrFormController {
  getPublic = async (req: Request, res: Response) => {
    const { kind } = getParsedParams<HrFormKindSlugDtoType>(req);
    const { token } = getParsedQuery<PublicHrFormQueryDtoType>(req);
    const data = await hrFormService.getPublicForm(slugToKind(kind), token);
    HttpResponse.ok(res, data, "Form available");
  };

  submitOnboarding = async (req: Request, res: Response) => {
    await hrFormService.submitOnboarding(req.body as SubmitOnboardingDtoType);
    HttpResponse.created(
      res,
      { received: true },
      "Onboarding form submitted. HR will review it shortly.",
    );
  };

  submitRetirement = async (req: Request, res: Response) => {
    const data = await hrFormService.submitRetirement(
      req.body as SubmitRetirementDtoType,
    );
    HttpResponse.created(
      res,
      data,
      data.emailSent
        ? "Exit form submitted. Check your email for the status link."
        : "Exit form submitted. Save your status link to track documents.",
    );
  };

  getRetirementStatus = async (req: Request, res: Response) => {
    const { token, accessToken } =
      getParsedQuery<RetirementStatusQueryDtoType>(req);
    const data = await hrFormService.getRetirementStatus(token, accessToken);
    HttpResponse.ok(res, data, "Status fetched");
  };

  downloadReturnDocPublic = async (req: Request, res: Response) => {
    const q = getParsedQuery<RetirementDownloadQueryDtoType>(req);
    const file = await hrFormService.downloadReturnAttachmentPublic(
      q.token,
      q.accessToken,
      q.attachmentId,
    );
    sendFileDownload(res, file);
  };

  getLinks = async (_req: Request, res: Response) => {
    const data = await hrFormService.ensureLinks();
    HttpResponse.ok(res, data, "Form links fetched");
  };

  regenerateLink = async (req: Request, res: Response) => {
    const { kind } = getParsedParams<HrFormKindSlugDtoType>(req);
    const data = await hrFormService.regenerateLink(
      slugToKind(kind),
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Form link regenerated");
  };

  updateLink = async (req: Request, res: Response) => {
    const { kind } = getParsedParams<HrFormKindSlugDtoType>(req);
    const body = req.body as UpdateHrFormLinkDtoType;
    const data = await hrFormService.setLinkActive(
      slugToKind(kind),
      body.isActive,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Form link updated");
  };

  listSubmissions = async (req: Request, res: Response) => {
    const data = await hrFormService.listSubmissions(
      getParsedQuery<HrFormSubmissionListQueryDtoType>(req),
    );
    HttpResponse.ok(res, data, "Submissions fetched");
  };

  approveOnboarding = async (req: Request, res: Response) => {
    const { id } = getParsedParams<IdParamDtoType>(req);
    const data = await hrFormService.approveOnboarding(
      id,
      req.body as ApproveOnboardingDtoType,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, data, "Employee created from onboarding form");
  };

  approveRetirement = async (req: Request, res: Response) => {
    const { id } = getParsedParams<IdParamDtoType>(req);
    const data = await hrFormService.approveRetirement(
      id,
      (req.body ?? {}) as ReviewHrFormDtoType,
      (req as AuthRequest).user,
      req.ip,
    );
    HttpResponse.ok(res, data, "Employee marked inactive");
  };

  reject = async (req: Request, res: Response) => {
    const { id } = getParsedParams<IdParamDtoType>(req);
    const data = await hrFormService.reject(
      id,
      (req.body ?? {}) as ReviewHrFormDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Submission rejected");
  };

  uploadReturnDocuments = async (req: Request, res: Response) => {
    const { id } = getParsedParams<IdParamDtoType>(req);
    const body = req.body as UploadReturnDocsDtoType;
    const docs =
      (
        req as Request & {
          uploadedHrFormDocs?: UploadedHrFormDocument[];
        }
      ).uploadedHrFormDocs ?? [];
    const data = await hrFormService.uploadReturnDocuments(
      id,
      body.docTypes,
      docs,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(
      res,
      data,
      data.emailQueued
        ? "Return documents uploaded. Employee email is being sent."
        : "Return documents uploaded",
    );
  };

  resendReturnDocsEmail = async (req: Request, res: Response) => {
    const { id } = getParsedParams<IdParamDtoType>(req);
    const data = await hrFormService.resendReturnDocsEmail(id);
    HttpResponse.ok(res, data, "Email sent");
  };

  downloadReturnDocAdmin = async (req: Request, res: Response) => {
    const { id, attachmentId } = getParsedParams<AttachmentParamDtoType>(req);
    const file = await hrFormService.downloadReturnAttachmentAdmin(
      id,
      attachmentId,
    );
    sendFileDownload(res, file);
  };
}

export default new HrFormController();
