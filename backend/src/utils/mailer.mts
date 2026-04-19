import nodemailer, { type Transporter } from "nodemailer";

let _transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (_transporter) return _transporter;

  _transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  return _transporter;
}

// ─── Base send ────────────────────────────────────────────────────────────────
async function sendMail(
  to: string | string[],
  subject: string,
  html: string,
): Promise<void> {
  await getTransporter().sendMail({
    from:  "IGI Support",
    to: Array.isArray(to) ? to.join(", ") : to,
    subject,
    html,
  });
}

// ─── Shared layout wrapper ────────────────────────────────────────────────────
function layout(title: string, body: string): string {
  return `
  <div style="font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background:#f4f6f8;padding:24px;color:#222;">
    <div style="max-width:600px;margin:0 auto;background:#fff;border-radius:10px;box-shadow:0 2px 8px rgba(0,0,0,0.07);overflow:hidden;">
      <div style="background:#1a3c6e;padding:20px 24px;text-align:center;">
        <span style="font-weight:700;font-size:22px;color:#fff;letter-spacing:1px;">IGI</span>
        <p style="margin:6px 0 0;color:#a8c4e0;font-size:13px;">Ticket Management System</p>
      </div>
      <div style="padding:28px 24px 36px;">
        <h2 style="color:#1a3c6e;margin-top:0;">${title}</h2>
        ${body}
      </div>
      <div style="background:#f0f2f5;padding:14px 24px;text-align:center;font-size:12px;color:#888;">
        This is an automated message — please do not reply directly.<br/>
        &copy; ${new Date().getFullYear()} IGI. All rights reserved.
      </div>
    </div>
  </div>`;
}

// ─── Ticket info box (reused in every template) ───────────────────────────────
function ticketBox(fields: Record<string, string>): string {
  const rows = Object.entries(fields)
    .map(
      ([k, v]) =>
        `<tr><td style="padding:6px 12px;font-weight:600;color:#555;width:140px;">${k}</td><td style="padding:6px 12px;color:#222;">${v}</td></tr>`,
    )
    .join("");
  return `<table style="width:100%;border-collapse:collapse;background:#f8fafc;border-radius:8px;margin:20px 0;font-size:14px;">${rows}</table>`;
}

// ─── Mail types ───────────────────────────────────────────────────────────────

export interface TicketCreatedPayload {
  ticketNo: string;
  issueBrief: string;
  priority: string;
  branchName: string;
  serviceName: string;
  createdBy: string;
  pocName: string;
  pocEmail: string;
  pocPhone: string;
}

export interface VendorAssignedPayload {
  ticketNo: string;
  issueBrief: string;
  branchName: string;
  serviceName: string;
  vendorName: string;
}

export interface TicketClosedPayload {
  ticketNo: string;
  issueBrief: string;
  branchName: string;
  rating: number;
  ratingReason?: string;
  closedBy: string;
}

export interface EscalationPayload {
  ticketNo: string;
  issueBrief: string;
  branchName: string;
  priority: string;
  hoursElapsed: number;
  level: string; // LEVEL_1 | LEVEL_2 | LEVEL_3
}

// ─── MailService ──────────────────────────────────────────────────────────────

class MailService {
  // ── On ticket creation ────────────────────────────────────────────────────
  // Recipients: ticket POC + branch manager email (passed in from service)
  async sendTicketCreated(
    recipients: string[],
    payload: TicketCreatedPayload,
  ): Promise<void> {
    const body = `
      <p style="font-size:15px;line-height:1.7;">
        A new service ticket has been raised. Details are below.
      </p>
      ${ticketBox({
        "Ticket No": payload.ticketNo,
        Issue: payload.issueBrief,
        Service: payload.serviceName,
        Branch: payload.branchName,
        Priority: payload.priority,
        "Raised by": payload.createdBy,
        "POC Name": payload.pocName,
        "POC Email": payload.pocEmail,
        "POC Phone": payload.pocPhone,
      })}
      <p style="font-size:14px;color:#555;">
        You will receive further updates when a vendor is assigned or the status changes.
      </p>`;

    await sendMail(
      recipients,
      `New Ticket Raised — ${payload.ticketNo}`,
      layout("New Ticket Raised", body),
    );
  }

  // ── On vendor assignment ──────────────────────────────────────────────────
  // Recipients: ticket POC + vendor primary email + vendor secondary email
  async sendVendorAssigned(
    recipients: string[],
    payload: VendorAssignedPayload,
  ): Promise<void> {
    const body = `
      <p style="font-size:15px;line-height:1.7;">
        A vendor has been assigned to your ticket. They will be in touch shortly.
      </p>
      ${ticketBox({
        "Ticket No": payload.ticketNo,
        Issue: payload.issueBrief,
        Branch: payload.branchName,
        Service: payload.serviceName,
        Vendor: payload.vendorName,
      })}`;

    await sendMail(
      recipients,
      `Vendor Assigned — ${payload.ticketNo}`,
      layout("Vendor Assigned to Your Ticket", body),
    );
  }

  // ── On ticket close ───────────────────────────────────────────────────────
  // Recipients: ticket POC + all Super Admins
  async sendTicketClosed(
    recipients: string[],
    payload: TicketClosedPayload,
  ): Promise<void> {
    const ratingColor =
      payload.rating >= 4
        ? "#2e7d32"
        : payload.rating === 3
          ? "#e65100"
          : "#c62828";
    const stars = "★".repeat(payload.rating) + "☆".repeat(5 - payload.rating);

    const body = `
      <p style="font-size:15px;line-height:1.7;">
        The following ticket has been closed.
      </p>
      ${ticketBox({
        "Ticket No": payload.ticketNo,
        Issue: payload.issueBrief,
        Branch: payload.branchName,
        "Closed by": payload.closedBy,
        Rating: `<span style="color:${ratingColor};font-size:18px;">${stars}</span> (${payload.rating}/5)`,
        ...(payload.ratingReason ? { Reason: payload.ratingReason } : {}),
      })}`;

    await sendMail(
      recipients,
      `Ticket Closed — ${payload.ticketNo}`,
      layout("Ticket Closed", body),
    );
  }

  // ── Escalation reminder (12h / 24h / 48h) ────────────────────────────────
  // Recipients: Super Admin(s) at the matching level
  async sendEscalation(
    recipients: string[],
    payload: EscalationPayload,
  ): Promise<void> {
    const urgencyColor =
      payload.hoursElapsed >= 48
        ? "#c62828"
        : payload.hoursElapsed >= 24
          ? "#e65100"
          : "#f57c00";

    const body = `
      <div style="background:${urgencyColor};color:#fff;padding:12px 16px;border-radius:6px;margin-bottom:20px;font-size:15px;font-weight:600;">
        ⚠ Escalation Alert — Ticket unresolved for ${payload.hoursElapsed} hours
      </div>
      <p style="font-size:15px;line-height:1.7;">
        The following ticket has not been closed within the expected timeframe
        and has been escalated to <strong>${payload.level.replace("_", " ")}</strong>.
      </p>
      ${ticketBox({
        "Ticket No": payload.ticketNo,
        Issue: payload.issueBrief,
        Branch: payload.branchName,
        Priority: payload.priority,
        "Hours elapsed": `${payload.hoursElapsed}h`,
        "Escalation level": payload.level.replace("_", " "),
      })}
      <p style="font-size:14px;color:#555;">
        Please review this ticket and take appropriate action immediately.
      </p>`;

    await sendMail(
      recipients,
      `⚠ Escalation — ${payload.ticketNo} (${payload.hoursElapsed}h unresolved)`,
      layout("Ticket Escalation Alert", body),
    );
  }
}

export default new MailService();
