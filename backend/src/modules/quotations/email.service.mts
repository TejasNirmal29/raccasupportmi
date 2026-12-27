import { AuditAction, ActorType } from "@prisma/client.ts";
import nodemailer from "nodemailer";
import { AppError } from "@/middlewares/error.middleware.mts";
import AuditService, {
  auditPerformerFields,
} from "@/utils/audit.service.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import quotationRepository, { mapQuotation, quotationInclude } from "./repository.mts";
import quotationExportService from "./export.service.mts";
import quotationSettingsService from "./settings.service.mts";
import {
  buildExportFilename,
  buildExportContext,
  buildQuotationSubjectPdfFilename,
} from "./letter-common.mts";
import type { IQuotation } from "./interface.mts";
import { prisma } from "@/lib/prisma.mts";

function getTransporter() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

class QuotationEmailService {
  async sendQuotationEmail(
    id: string,
    to: string,
    actor: JWTPayload,
    actorType: ActorType,
    subject?: string | null,
    message?: string | null,
    ip?: string,
  ): Promise<IQuotation> {
    // Route POST /quotations/:id/send-email is commented out in router.mts until UI ships.
    // Keep this service for that future wiring.
    if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
      throw new AppError("Email service is not configured", 503);
    }

    const quotation = await quotationRepository.findById(id);
    if (!quotation) throw new AppError("Quotation not found", 404);
    if (
      actor.role === "TECHNICIAN" &&
      quotation.createdByTechId !== actor.id
    ) {
      throw new AppError("Quotation not found", 404);
    }

    const settings = await quotationSettingsService.getOrCreate();
    const context = buildExportContext(quotation, settings);
    const pdfBuffer = await quotationExportService.exportToPdf(context);

    const customerName =
      quotation.customer?.companyName ||
      quotation.billingCompanyName ||
      "Customer";
    const emailSubject =
      subject?.trim() ||
      `Quotation ${quotation.quoteNo} from ${context.letter.companyName}`;
    const htmlBody =
      message?.trim() ||
      `<p>Dear ${customerName},</p>
<p>Please find attached quotation <strong>${quotation.quoteNo}</strong>.</p>
<p>${context.letter.introText}</p>
<p>Regards,<br/>${context.letter.companyName}</p>`;

    const fallbackFilename = buildExportFilename(
      customerName,
      quotation.issueDate,
      "pdf",
    );
    const filename = buildQuotationSubjectPdfFilename(
      quotation.notes,
      fallbackFilename,
      "QUOTATION",
    );

    await getTransporter().sendMail({
      from: `"Racca CRM" <${process.env.SMTP_USER}>`,
      to,
      subject: emailSubject,
      html: htmlBody,
      attachments: [
        {
          filename,
          content: pdfBuffer,
          contentType: "application/pdf",
        },
      ],
    });

    const updated = await prisma.quotation.update({
      where: { id },
      data: {
        sentAt: new Date(),
        emailSentTo: to,
      },
      include: quotationInclude,
    });

    await AuditService.log({
      action: AuditAction.QUOTATION_SENT,
      actorType,
      ...auditPerformerFields(actor, actorType),
      actorName: actor.name,
      entityType: "Quotation",
      entityId: id,
      detail: { quoteNo: quotation.quoteNo, to },
      ipAddress: ip,
    });

    return mapQuotation(updated);
  }
}

export default new QuotationEmailService();
