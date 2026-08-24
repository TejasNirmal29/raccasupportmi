import {
  buildRetirementStatusUrl,
  sendRetirementAckEmail,
  sendRetirementReturnDocsEmail,
} from "./email.mts";
import { isHrReturnDocType, HR_RETURN_DOC_LABELS } from "./constants.mts";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import {
  ActorType,
  AuditAction,
  HrFormAttachmentDirection,
  HrFormKind,
  HrFormSubmissionStatus,
  Prisma,
} from "@prisma/client.ts";
import { prisma } from "@/lib/prisma.mts";
import { phoneDigitsForSearch } from "@/lib/phone.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import AuditService from "@/utils/audit.service.mts";
import technicianService from "@/modules/technician/service.mts";
import {
  resolveSafeUploadAbsolutePath,
  type UploadedHrFormDocument,
} from "@/middlewares/upload.mts";
import type {
  ApproveOnboardingDtoType,
  HrFormSubmissionListQueryDtoType,
  ReviewHrFormDtoType,
  SubmitOnboardingDtoType,
  SubmitRetirementDtoType,
} from "./dto.mts";

function newToken() {
  return randomBytes(24).toString("hex");
}

function tempPassword() {
  return `${randomBytes(9).toString("base64url")}Aa1!`;
}

function publicMeta(kind: HrFormKind) {
  if (kind === HrFormKind.ONBOARDING) {
    return {
      kind: "onboarding" as const,
      title: "Employee onboarding",
      subtitle:
        "Fill this form to join Racca Support. HR will create your login after review.",
    };
  }
  return {
    kind: "retirement" as const,
    title: "Employee retirement / exit",
    subtitle:
      "Submit your last working day and request documents from HR. After approval you can download them from your status portal (and email).",
    returnDocOptions: Object.entries(HR_RETURN_DOC_LABELS).map(
      ([value, label]) => ({ value, label }),
    ),
  };
}

async function requireActiveLink(kind: HrFormKind, token: string) {
  const link = await prisma.hrFormLink.findFirst({
    where: { kind, token, isActive: true },
  });
  if (!link) {
    throw new AppError("This form link is invalid or no longer active", 404);
  }
  return link;
}

const submissionInclude = {
  technician: {
    select: { id: true, techId: true, fullName: true, isActive: true },
  },
  reviewedBy: { select: { id: true, name: true } },
  attachments: { orderBy: { createdAt: "desc" as const } },
};

/** Backfill portal tokens for older retirement rows created before status links existed. */
async function ensureRetirementPortalTokens(id: string) {
  const row = await prisma.hrFormSubmission.findUnique({ where: { id } });
  if (!row) throw new AppError("Submission not found", 404);
  if (row.kind !== HrFormKind.RETIREMENT) return row;
  if (row.publicAccessToken && row.formLinkToken) return row;

  const data: {
    publicAccessToken?: string;
    formLinkToken?: string;
  } = {};

  if (!row.publicAccessToken) {
    data.publicAccessToken = newToken();
  }
  if (!row.formLinkToken) {
    const link =
      (await prisma.hrFormLink.findFirst({
        where: { kind: HrFormKind.RETIREMENT, isActive: true },
      })) ??
      (await prisma.hrFormLink.findFirst({
        where: { kind: HrFormKind.RETIREMENT },
      }));
    if (!link) {
      throw new AppError(
        "No retirement form link is configured. Open Form Links and generate one.",
        500,
      );
    }
    data.formLinkToken = link.token;
  }

  return prisma.hrFormSubmission.update({
    where: { id },
    data,
  });
}

class HrFormService {
  async ensureLinks() {
    const kinds = [HrFormKind.ONBOARDING, HrFormKind.RETIREMENT] as const;
    const existing = await prisma.hrFormLink.findMany();
    const byKind = new Map(existing.map((row) => [row.kind, row]));
    for (const kind of kinds) {
      if (!byKind.has(kind)) {
        try {
          const created = await prisma.hrFormLink.create({
            data: { kind, token: newToken() },
          });
          byKind.set(kind, created);
        } catch (err) {
          if (
            err instanceof Prisma.PrismaClientKnownRequestError &&
            err.code === "P2002"
          ) {
            const raced = await prisma.hrFormLink.findUnique({
              where: { kind },
            });
            if (raced) {
              byKind.set(kind, raced);
              continue;
            }
          }
          throw err;
        }
      }
    }
    return kinds.map((kind) => byKind.get(kind)!);
  }

  async getPublicForm(kind: HrFormKind, token: string) {
    await requireActiveLink(kind, token);
    return publicMeta(kind);
  }

  async regenerateLink(kind: HrFormKind, actor: JWTPayload) {
    await this.ensureLinks();
    const updated = await prisma.hrFormLink.update({
      where: { kind },
      data: { token: newToken(), isActive: true },
    });
    void AuditService.log({
      action: AuditAction.TECHNICIAN_UPDATED,
      entityType: "HrFormLink",
      entityId: updated.id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { kind, action: "regenerate" },
    }).catch(console.error);
    return updated;
  }

  async setLinkActive(kind: HrFormKind, isActive: boolean, actor: JWTPayload) {
    await this.ensureLinks();
    const updated = await prisma.hrFormLink.update({
      where: { kind },
      data: { isActive },
    });
    void AuditService.log({
      action: AuditAction.TECHNICIAN_UPDATED,
      entityType: "HrFormLink",
      entityId: updated.id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { kind, isActive },
    }).catch(console.error);
    return updated;
  }

  async submitOnboarding(dto: SubmitOnboardingDtoType) {
    await requireActiveLink(HrFormKind.ONBOARDING, dto.token);

    const existingTech = await prisma.technician.findFirst({
      where: { OR: [{ email: dto.email }, { phone: dto.phone }] },
      select: { id: true },
    });
    if (existingTech) {
      throw new AppError(
        "This request could not be submitted. Contact HR if you already applied.",
        409,
      );
    }

    const pending = await prisma.hrFormSubmission.findFirst({
      where: {
        kind: HrFormKind.ONBOARDING,
        status: HrFormSubmissionStatus.PENDING,
        OR: [{ email: dto.email }, { phone: dto.phone }],
      },
      select: { id: true },
    });
    if (pending) {
      throw new AppError(
        "This request could not be submitted. Contact HR if you already applied.",
        409,
      );
    }

    return prisma.hrFormSubmission.create({
      data: {
        kind: HrFormKind.ONBOARDING,
        fullName: dto.fullName,
        email: dto.email,
        phone: dto.phone,
        city: dto.city,
        panNumber: dto.panNumber,
        address: dto.address,
        joinDate: dto.joinDate,
        dob: dto.dob,
      },
    });
  }

  async submitRetirement(dto: SubmitRetirementDtoType) {
    const link = await requireActiveLink(HrFormKind.RETIREMENT, dto.token);

    const techId = dto.techId.trim().toUpperCase();
    const tech = await prisma.technician.findFirst({
      where: {
        techId: { equals: techId, mode: "insensitive" },
        phone: dto.phone,
      },
    });
    if (!tech) {
      throw new AppError(
        "We could not match these details. Check your Employee ID and phone.",
        404,
      );
    }
    if (!tech.isActive) {
      throw new AppError(
        "This request could not be submitted. Contact HR if you already applied.",
        409,
      );
    }

    const pending = await prisma.hrFormSubmission.findFirst({
      where: {
        kind: HrFormKind.RETIREMENT,
        status: HrFormSubmissionStatus.PENDING,
        technicianId: tech.id,
      },
      select: { id: true },
    });
    if (pending) {
      throw new AppError(
        "This request could not be submitted. Contact HR if you already applied.",
        409,
      );
    }

    const publicAccessToken = newToken();
    const created = await prisma.hrFormSubmission.create({
      data: {
        kind: HrFormKind.RETIREMENT,
        technicianId: tech.id,
        techId: tech.techId,
        fullName: tech.fullName,
        email: tech.email,
        phone: tech.phone,
        city: tech.city,
        lastWorkingDate: dto.lastWorkingDate,
        reason: dto.reason,
        remarks: dto.remarks,
        formLinkToken: link.token,
        publicAccessToken,
        requestedReturnDocs: dto.requestedReturnDocs,
        returnDocsNote: dto.returnDocsNote,
      },
    });

    const statusUrl = buildRetirementStatusUrl(link.token, publicAccessToken);
    let emailSent = false;
    if (tech.email) {
      try {
        await sendRetirementAckEmail({
          to: tech.email,
          fullName: tech.fullName,
          statusUrl,
        });
        emailSent = true;
      } catch (err) {
        console.error("Retirement ack email failed", err);
      }
    }

    return {
      id: created.id,
      publicAccessToken,
      statusUrl,
      emailSent,
    };
  }

  async getRetirementStatus(formToken: string, accessToken: string) {
    const row = await prisma.hrFormSubmission.findFirst({
      where: {
        kind: HrFormKind.RETIREMENT,
        publicAccessToken: accessToken,
        formLinkToken: formToken,
      },
      include: {
        attachments: {
          where: { direction: HrFormAttachmentDirection.HR_RETURN },
          orderBy: { createdAt: "desc" },
        },
      },
    });
    if (!row) {
      throw new AppError("Status link is invalid or expired", 404);
    }

    const returnDocs =
      row.status === HrFormSubmissionStatus.APPROVED
        ? row.attachments.map((a) => ({
            id: a.id,
            docType: a.docType,
            label:
              HR_RETURN_DOC_LABELS[
                a.docType as keyof typeof HR_RETURN_DOC_LABELS
              ] || a.docType,
            fileName: a.fileName,
            createdAt: a.createdAt,
          }))
        : [];

    return {
      id: row.id,
      status: row.status,
      fullName: row.fullName,
      techId: row.techId,
      lastWorkingDate: row.lastWorkingDate,
      reason: row.reason,
      requestedReturnDocs: row.requestedReturnDocs,
      returnDocsNote: row.returnDocsNote,
      returnDocuments: returnDocs,
      reviewedAt: row.reviewedAt,
    };
  }

  async downloadReturnAttachmentPublic(
    formToken: string,
    accessToken: string,
    attachmentId: string,
  ) {
    const row = await prisma.hrFormSubmission.findFirst({
      where: {
        kind: HrFormKind.RETIREMENT,
        publicAccessToken: accessToken,
        formLinkToken: formToken,
        status: HrFormSubmissionStatus.APPROVED,
      },
      select: { id: true },
    });
    if (!row) throw new AppError("Document not available", 404);

    const att = await prisma.hrFormAttachment.findFirst({
      where: {
        id: attachmentId,
        submissionId: row.id,
        direction: HrFormAttachmentDirection.HR_RETURN,
      },
    });
    if (!att) throw new AppError("Document not found", 404);

    const abs = resolveSafeUploadAbsolutePath(att.filePath);
    if (!abs || !fs.existsSync(abs)) throw new AppError("File missing on server", 404);

    return {
      absolutePath: abs,
      fileName: att.fileName,
      mimeType: att.mimeType ?? "application/octet-stream",
    };
  }

  async listSubmissions(query: HrFormSubmissionListQueryDtoType) {
    const search = query.search?.trim();
    const where: Prisma.HrFormSubmissionWhereInput = {
      ...(query.kind ? { kind: query.kind } : {}),
      ...(query.status ? { status: query.status } : {}),
    };
    if (search) {
      const phoneDigits = phoneDigitsForSearch(search);
      const or: Prisma.HrFormSubmissionWhereInput[] = [
        { fullName: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { techId: { contains: search, mode: "insensitive" } },
        { city: { contains: search, mode: "insensitive" } },
      ];
      if (phoneDigits) {
        or.push({ phone: { contains: phoneDigits } });
      } else {
        or.push({ phone: { contains: search, mode: "insensitive" } });
      }
      where.OR = or;
    }
    const skip = (query.page - 1) * query.limit;
    const [total, data] = await Promise.all([
      prisma.hrFormSubmission.count({ where }),
      prisma.hrFormSubmission.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: query.limit,
        include: submissionInclude,
      }),
    ]);
    return {
      data,
      meta: {
        total,
        page: query.page,
        limit: query.limit,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  private async getPending(id: string, kind: HrFormKind) {
    const row = await prisma.hrFormSubmission.findUnique({ where: { id } });
    if (!row) throw new AppError("Submission not found", 404);
    if (row.kind !== kind) throw new AppError("Submission type mismatch", 400);
    if (row.status !== HrFormSubmissionStatus.PENDING) {
      throw new AppError("This submission has already been reviewed", 409);
    }
    return row;
  }

  async approveOnboarding(
    id: string,
    dto: ApproveOnboardingDtoType,
    actor: JWTPayload,
    ip?: string,
  ) {
    const row = await this.getPending(id, HrFormKind.ONBOARDING);
    if (!row.fullName || !row.email || !row.phone || !row.city) {
      throw new AppError("Onboarding submission is incomplete", 400);
    }

    const claimed = await prisma.hrFormSubmission.updateMany({
      where: {
        id,
        kind: HrFormKind.ONBOARDING,
        status: HrFormSubmissionStatus.PENDING,
      },
      data: {
        status: HrFormSubmissionStatus.APPROVED,
        reviewedById: actor.id,
        reviewedAt: new Date(),
        reviewNote: dto.reviewNote,
      },
    });
    if (claimed.count === 0) {
      throw new AppError("This submission has already been reviewed", 409);
    }

    const password = tempPassword();
    try {
      const tech = await technicianService.create(
        {
          fullName: row.fullName,
          email: row.email,
          phone: row.phone,
          city: row.city,
          password,
          panNumber: row.panNumber ?? undefined,
          address: row.address ?? undefined,
          joinDate: row.joinDate ?? new Date(),
          dob: row.dob ?? undefined,
          orgRoleId: dto.orgRoleId,
          branchIds: dto.branchIds,
          primaryBranchId: dto.primaryBranchId,
          canViewAllBranches: dto.canViewAllBranches ?? false,
          quotationCanCreate: false,
          quotationCanEdit: false,
          quotationCanExport: false,
        },
        actor,
        ip,
      );
      if (!tech) throw new AppError("Failed to create employee from onboarding", 500);

      const updated = await prisma.hrFormSubmission.update({
        where: { id },
        data: { technicianId: tech.id },
      });

      return {
        submission: updated,
        technician: tech,
        temporaryPassword: password,
      };
    } catch (err) {
      await prisma.hrFormSubmission
        .update({
          where: { id },
          data: {
            status: HrFormSubmissionStatus.PENDING,
            reviewedById: null,
            reviewedAt: null,
            reviewNote: null,
            technicianId: null,
          },
        })
        .catch(() => undefined);
      throw err;
    }
  }

  async approveRetirement(
    id: string,
    dto: ReviewHrFormDtoType,
    actor: JWTPayload,
    ip?: string,
  ) {
    const row = await this.getPending(id, HrFormKind.RETIREMENT);
    if (!row.technicianId) {
      throw new AppError("Retirement submission is missing the employee", 400);
    }

    const claimed = await prisma.hrFormSubmission.updateMany({
      where: {
        id,
        kind: HrFormKind.RETIREMENT,
        status: HrFormSubmissionStatus.PENDING,
      },
      data: {
        status: HrFormSubmissionStatus.APPROVED,
        reviewedById: actor.id,
        reviewedAt: new Date(),
        reviewNote: dto.reviewNote,
      },
    });
    if (claimed.count === 0) {
      throw new AppError("This submission has already been reviewed", 409);
    }

    try {
      await prisma.technician.update({
        where: { id: row.technicianId },
        data: {
          isActive: false,
          exitDate: row.lastWorkingDate ?? new Date(),
          tokenVersion: { increment: 1 },
        },
      });
    } catch (err) {
      await prisma.hrFormSubmission
        .update({
          where: { id },
          data: {
            status: HrFormSubmissionStatus.PENDING,
            reviewedById: null,
            reviewedAt: null,
            reviewNote: null,
          },
        })
        .catch(() => undefined);
      throw err;
    }

    await ensureRetirementPortalTokens(id);

    const updated = await prisma.hrFormSubmission.findUniqueOrThrow({
      where: { id },
      include: submissionInclude,
    });

    void AuditService.log({
      action: AuditAction.TECHNICIAN_UPDATED,
      entityType: "Technician",
      entityId: row.technicianId,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      ipAddress: ip,
      detail: {
        action: "retire",
        submissionId: id,
        lastWorkingDate: row.lastWorkingDate,
        reason: row.reason,
      },
    }).catch(console.error);

    return updated;
  }

  async reject(id: string, dto: ReviewHrFormDtoType, actor: JWTPayload) {
    const row = await prisma.hrFormSubmission.findUnique({ where: { id } });
    if (!row) throw new AppError("Submission not found", 404);

    const rejected = await prisma.hrFormSubmission.updateMany({
      where: { id, status: HrFormSubmissionStatus.PENDING },
      data: {
        status: HrFormSubmissionStatus.REJECTED,
        reviewedById: actor.id,
        reviewedAt: new Date(),
        reviewNote: dto.reviewNote,
      },
    });
    if (rejected.count === 0) {
      throw new AppError("This submission has already been reviewed", 409);
    }

    return prisma.hrFormSubmission.findUniqueOrThrow({
      where: { id },
      include: submissionInclude,
    });
  }

  async uploadReturnDocuments(
    id: string,
    docTypes: string[],
    files: UploadedHrFormDocument[],
    actor: JWTPayload,
  ) {
    if (!files.length) throw new AppError("No file uploaded", 400);
    if (docTypes.length !== files.length) {
      throw new AppError(
        "Each uploaded file must have a matching document type",
        400,
      );
    }
    for (const docType of docTypes) {
      if (!isHrReturnDocType(docType)) {
        throw new AppError(`Invalid return document type: ${docType}`, 400);
      }
    }

    const row = await prisma.hrFormSubmission.findUnique({ where: { id } });
    if (!row) throw new AppError("Submission not found", 404);
    if (row.kind !== HrFormKind.RETIREMENT) {
      throw new AppError("Return documents are only for retirement submissions", 400);
    }
    if (row.status !== HrFormSubmissionStatus.APPROVED) {
      throw new AppError("Approve the exit request before uploading return documents", 400);
    }

    await ensureRetirementPortalTokens(id);

    await prisma.hrFormAttachment.createMany({
      data: files.map((f, i) => ({
        submissionId: id,
        direction: HrFormAttachmentDirection.HR_RETURN,
        docType: docTypes[i]!,
        fileName: f.fileName,
        filePath: f.filePath,
        mimeType: f.mimeType ?? null,
        fileSize: f.fileSize ?? null,
        uploadedById: actor.id,
      })),
    });

    const updated = await prisma.hrFormSubmission.findUniqueOrThrow({
      where: { id },
      include: submissionInclude,
    });

    // Don't block HR on SMTP — portal link email goes out in the background.
    const emailQueued = Boolean(updated.email);
    if (emailQueued) {
      void this.sendReturnDocsEmail(updated).catch((err) =>
        console.error("Return docs email failed", err),
      );
    }

    return {
      submission: updated,
      emailQueued,
      emailSent: false,
      emailedAttachments: false,
    };
  }

  async resendReturnDocsEmail(id: string) {
    await ensureRetirementPortalTokens(id);
    const row = await prisma.hrFormSubmission.findUnique({
      where: { id },
      include: submissionInclude,
    });
    if (!row) throw new AppError("Submission not found", 404);
    if (row.kind !== HrFormKind.RETIREMENT) {
      throw new AppError("Only retirement submissions support this action", 400);
    }
    if (row.status !== HrFormSubmissionStatus.APPROVED) {
      throw new AppError("Submission is not approved", 400);
    }
    if (!row.attachments.length) {
      throw new AppError("Upload return documents before sending email", 400);
    }
    if (!row.email) {
      throw new AppError("This submission has no employee email on file", 400);
    }
    return this.sendReturnDocsEmail(row);
  }

  private async sendReturnDocsEmail(
    row: {
      email: string | null;
      fullName: string | null;
      formLinkToken: string | null;
      publicAccessToken: string | null;
      attachments: {
        fileName: string;
        filePath: string;
        mimeType: string | null;
        fileSize: number | null;
        docType: string;
      }[];
    },
  ) {
    if (!row.email) {
      return { emailSent: false, emailedAttachments: false };
    }
    if (!row.formLinkToken || !row.publicAccessToken) {
      return { emailSent: false, emailedAttachments: false };
    }

    const statusUrl = buildRetirementStatusUrl(
      row.formLinkToken,
      row.publicAccessToken,
    );

    try {
      const result = await sendRetirementReturnDocsEmail({
        to: row.email,
        fullName: row.fullName || "Employee",
        statusUrl,
        attachments: row.attachments,
      });
      return { emailSent: true, emailedAttachments: result.emailedAttachments };
    } catch (err) {
      console.error("Return docs email failed", err);
      throw new AppError(
        "Documents saved but email failed to send. Use Resend email.",
        502,
      );
    }
  }

  async downloadReturnAttachmentAdmin(id: string, attachmentId: string) {
    const att = await prisma.hrFormAttachment.findFirst({
      where: {
        id: attachmentId,
        submissionId: id,
        direction: HrFormAttachmentDirection.HR_RETURN,
      },
    });
    if (!att) throw new AppError("Document not found", 404);
    const abs = resolveSafeUploadAbsolutePath(att.filePath);
    if (!abs || !fs.existsSync(abs)) throw new AppError("File missing on server", 404);
    return {
      absolutePath: abs,
      fileName: att.fileName,
      mimeType: att.mimeType ?? "application/octet-stream",
    };
  }
}

export default new HrFormService();
