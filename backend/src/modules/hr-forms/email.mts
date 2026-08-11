import MailerService from "@/lib/nodeMailerService.mts";
import {
  HR_RETURN_DOC_LABELS,
  type HrReturnDocType,
} from "./constants.mts";

function frontendBaseUrl(): string {
  const reset = process.env.FRONTEND_RESET_PASSWORD_URL?.trim();
  if (reset) {
    try {
      return new URL(reset).origin;
    } catch {
      /* fall through */
    }
  }
  return (process.env.CORS_ORIGIN ?? "http://localhost:5173").replace(/\/$/, "");
}

export function buildRetirementStatusUrl(
  formLinkToken: string,
  accessToken: string,
): string {
  return `${frontendBaseUrl()}/forms/retirement/${formLinkToken}/status/${accessToken}`;
}

async function sendHtmlMail(input: {
  to: string;
  subject: string;
  html: string;
  attachments?: { filename: string; path: string; contentType?: string }[];
}): Promise<void> {
  const transporter = await MailerService.createTransporter();
  await transporter.sendMail({
    from: `"Racca CRM" <${process.env.SMTP_USER}>`,
    to: input.to,
    subject: input.subject,
    html: input.html,
    attachments: input.attachments,
  });
}

function simpleLayout(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;color:#1a1a2e;line-height:1.5">
  <div style="max-width:560px;margin:24px auto;padding:24px;border:1px solid #dce6f0;border-radius:12px">
    <h2 style="margin:0 0 12px;color:#004a99">${title}</h2>
    ${bodyHtml}
    <p style="margin-top:24px;font-size:12px;color:#5a6a7e">Racca Support · HR</p>
  </div></body></html>`;
}

export async function sendRetirementAckEmail(input: {
  to: string;
  fullName: string;
  statusUrl: string;
}): Promise<void> {
  const html = simpleLayout(
    "Exit request received",
    `<p>Hi ${input.fullName},</p>
     <p>We received your retirement / exit form. HR will review it and close portal access when approved.</p>
     <p>Track your request and download HR documents when ready:</p>
     <p><a href="${input.statusUrl}" style="color:#004a99">${input.statusUrl}</a></p>
     <p>Please keep this link for your records.</p>`,
  );
  await sendHtmlMail({
    to: input.to,
    subject: "Exit form received — Racca Support",
    html,
  });
}

export async function sendRetirementReturnDocsEmail(input: {
  to: string;
  fullName: string;
  statusUrl: string;
  attachments: {
    fileName: string;
    filePath: string;
    mimeType?: string | null;
    fileSize?: number | null;
    docType: string;
  }[];
}): Promise<{ emailedAttachments: boolean }> {
  // Link-only mail — attaching multi-MB PDFs over SMTP made upload wait ~2 minutes.
  // Files stay on the status portal for download.
  const list = input.attachments
    .map((a) => {
      const label =
        HR_RETURN_DOC_LABELS[a.docType as HrReturnDocType] || a.docType;
      return `<li>${label}: ${a.fileName}</li>`;
    })
    .join("");

  const html = simpleLayout(
    "Your exit documents are ready",
    `<p>Hi ${input.fullName},</p>
     <p>HR has uploaded your exit documents. Open your status portal to download them:</p>
     <ul>${list}</ul>
     <p><a href="${input.statusUrl}" style="display:inline-block;padding:10px 16px;background:#004a99;color:#fff;text-decoration:none;border-radius:8px">Open status portal</a></p>
     <p style="font-size:12px;word-break:break-all">${input.statusUrl}</p>`,
  );

  await sendHtmlMail({
    to: input.to,
    subject: "Your exit documents are ready — Racca Support",
    html,
  });

  return { emailedAttachments: false };
}
