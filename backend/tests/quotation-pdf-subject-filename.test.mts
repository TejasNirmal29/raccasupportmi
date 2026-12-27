import assert from "node:assert/strict";
import { validateHeaderValue } from "node:http";
import { describe, it } from "node:test";
import { ActorType } from "@prisma/client.ts";
import nodemailer from "nodemailer";
import {
  attachmentContentDisposition,
  buildQuotationSubjectPdfFilename,
} from "../src/lib/export-filename.mts";
import { quotationPdfDocumentTitle } from "../src/modules/quotations/pdf/document-type.mts";

process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/test";

const { prisma } = await import("../src/lib/prisma.mts");
const { default: quotationEmailService } = await import(
  "../src/modules/quotations/email.service.mts"
);
const { default: quotationExportService } = await import(
  "../src/modules/quotations/export.service.mts"
);
const { default: quotationRepository } = await import(
  "../src/modules/quotations/repository.mts"
);
const { default: quotationSettingsService } = await import(
  "../src/modules/quotations/settings.service.mts"
);
const { default: AuditService } = await import(
  "../src/utils/audit.service.mts"
);

describe("quotation PDF subject filename", () => {
  it("encodes Unicode subjects in Content-Disposition with a valid ASCII fallback", () => {
    const filename = buildQuotationSubjectPdfFilename(
      "ग्राहक प्रस्ताव",
      "fallback.pdf",
    );
    const disposition = attachmentContentDisposition(filename);

    assert.match(disposition, /^attachment; filename="[\x20-\x7E]+"; filename\*=UTF-8''/);
    assert.match(disposition, /filename\*=UTF-8''%E0%A4%/);
    assert.doesNotThrow(() =>
      validateHeaderValue("Content-Disposition", disposition),
    );
  });

  it("uses distinct - Quotation.pdf and - Proforma Invoice.pdf suffixes for saved subject", () => {
    const subject = "Annual Maintenance Contract 2026";
    const quotationFilename = buildQuotationSubjectPdfFilename(
      subject,
      "Acme Quote 23-12-2026 - Quotation.pdf",
      "QUOTATION",
    );
    const proformaFilename = buildQuotationSubjectPdfFilename(
      subject,
      "Acme Quote 23-12-2026 - Proforma Invoice.pdf",
      "PROFORMA_INVOICE",
    );

    assert.equal(
      quotationFilename,
      "Annual Maintenance Contract 2026 - Quotation.pdf",
    );
    assert.equal(
      proformaFilename,
      "Annual Maintenance Contract 2026 - Proforma Invoice.pdf",
    );
    assert.equal(quotationPdfDocumentTitle("QUOTATION"), "QUOTATION");
    assert.equal(
      quotationPdfDocumentTitle("PROFORMA_INVOICE"),
      "PROFORMA INVOICE",
    );
  });

  it("uses - Quotation.pdf for emailed quotation PDF attachments and falls back when subject is empty", () => {
    const emailFallback = "Acme Quote 23-12-2026.pdf";
    assert.equal(
      buildQuotationSubjectPdfFilename(
        "Annual Maintenance Contract 2026",
        emailFallback,
        "QUOTATION",
      ),
      "Annual Maintenance Contract 2026 - Quotation.pdf",
    );
    assert.equal(
      buildQuotationSubjectPdfFilename("", emailFallback, "QUOTATION"),
      emailFallback,
    );
  });

  it("sanitizes unsafe filename characters, control chars, and whitespace while preserving readable Unicode", () => {
    assert.equal(
      buildQuotationSubjectPdfFilename(
        '  Server/Rack: "AMC" *2026*\t\n<Phase 1>?|  ',
        "fallback.pdf",
        "PROFORMA_INVOICE",
      ),
      "ServerRack AMC 2026 Phase 1 - Proforma Invoice.pdf",
    );
    assert.equal(
      buildQuotationSubjectPdfFilename(
        "Café ₹50,000 — AMC\u0000\u001F...",
        "fallback.pdf",
        "QUOTATION",
      ),
      "Café ₹50,000 — AMC - Quotation.pdf",
    );
    assert.equal(
      buildQuotationSubjectPdfFilename(
        "Existing Name.PDF",
        "fallback.pdf",
        "QUOTATION",
      ),
      "Existing Name - Quotation.pdf",
    );
  });

  it("falls back to the existing safe filename when subject is empty, blank, or only unsafe characters", () => {
    const downloadFallback = "Acme Quote 23-12-2026 - Proforma Invoice.pdf";
    const previewFallback = "Quotation Preview.pdf";

    for (const blank of [null, undefined, "", "   \t\n  ", "///***::..."]) {
      assert.equal(
        buildQuotationSubjectPdfFilename(blank, downloadFallback),
        downloadFallback,
      );
      assert.equal(
        buildQuotationSubjectPdfFilename(blank, previewFallback),
        previewFallback,
      );
    }
  });
});

describe("quotationEmailService.sendQuotationEmail attachment naming", () => {
  it("passes QUOTATION for PDF attachment filename, preserves fallback, and preserves email subject", async (t) => {
    const prevSmtpHost = process.env.SMTP_HOST;
    const prevSmtpUser = process.env.SMTP_USER;
    process.env.SMTP_HOST = "smtp.example.test";
    process.env.SMTP_USER = "crm@example.test";
    t.after(() => {
      if (prevSmtpHost === undefined) delete process.env.SMTP_HOST;
      else process.env.SMTP_HOST = prevSmtpHost;
      if (prevSmtpUser === undefined) delete process.env.SMTP_USER;
      else process.env.SMTP_USER = prevSmtpUser;
    });

    const sentPayloads: Array<{
      subject?: string;
      attachments?: Array<{ filename?: string; contentType?: string }>;
    }> = [];

    t.mock.method(nodemailer, "createTransport", () => ({
      sendMail: async (mailOptions: {
        subject?: string;
        attachments?: Array<{ filename?: string; contentType?: string }>;
      }) => {
        sentPayloads.push(mailOptions);
        return { messageId: "mock-id" };
      },
    }));

    const baseQuotation = {
      id: "q-1",
      quoteNo: "QUO-2026-001",
      issueDate: new Date("2026-12-23T00:00:00.000Z"),
      notes: "Annual Maintenance Contract 2026",
      billingCompanyName: "Acme Corp",
      customer: { companyName: "Acme Corp" },
      createdByTechId: null,
      items: [],
      terms: null,
      validUntil: null,
      status: "DRAFT",
      currency: "INR",
      subTotal: 0,
      taxTotal: 0,
      discountTotal: 0,
      grandTotal: 0,
      createdAt: new Date("2026-12-23T00:00:00.000Z"),
      updatedAt: new Date("2026-12-23T00:00:00.000Z"),
    };

    let currentNotes: string | null = "Annual Maintenance Contract 2026";
    t.mock.method(quotationRepository, "findById", async () => ({
      ...baseQuotation,
      notes: currentNotes,
    }));
    t.mock.method(quotationSettingsService, "getOrCreate", async () => ({
      companyName: "Racca Infotech",
      introText: "Please review.",
    }));
    t.mock.method(quotationExportService, "exportToPdf", async () =>
      Buffer.from("%PDF-1.4"),
    );
    const prevPrismaUpdate = prisma.quotation.update;
    prisma.quotation.update = (async () => ({
      ...baseQuotation,
      notes: currentNotes,
    })) as unknown as typeof prisma.quotation.update;
    t.after(() => {
      prisma.quotation.update = prevPrismaUpdate;
    });
    const prevAuditLog = AuditService.log;
    AuditService.log = (async () => undefined) as typeof AuditService.log;
    t.after(() => {
      AuditService.log = prevAuditLog;
    });

    const actor = {
      id: "user-1",
      role: "ADMIN",
      name: "Admin User",
      email: "admin@example.test",
    } as never;

    await quotationEmailService.sendQuotationEmail(
      "q-1",
      "client@example.test",
      actor,
      ActorType.USER,
      "Custom Email Subject",
    );

    currentNotes = "   ";
    await quotationEmailService.sendQuotationEmail(
      "q-1",
      "client@example.test",
      actor,
      ActorType.USER,
      undefined,
    );

    assert.equal(sentPayloads.length, 2);
    assert.equal(sentPayloads[0]?.subject, "Custom Email Subject");
    assert.equal(
      sentPayloads[0]?.attachments?.[0]?.filename,
      "Annual Maintenance Contract 2026 - Quotation.pdf",
    );
    assert.equal(
      sentPayloads[1]?.subject,
      "Quotation QUO-2026-001 from Racca Infotech",
    );
    assert.equal(
      sentPayloads[1]?.attachments?.[0]?.filename,
      "Acme Corp Quote 23-12-2026.pdf",
    );
  });
});
