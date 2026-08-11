// src/utils/generateEntityNo.mts

import { Prisma } from "@prisma/client.ts";

function todayPrefix(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}${mm}${dd}`;
}

// Distinct advisory lock keys (must not collide with ticket lock 1001).
const QUOTATION_COUNTER_LOCK = 2001;
const PURCHASE_ORDER_COUNTER_LOCK = 2003;
const VENDOR_COUNTER_LOCK = 2004;
const ENQUIRY_COUNTER_LOCK = 2005;
const EXPENSE_COUNTER_LOCK = 2006;

// ── Ticket number ─────────────────────────────────────────────────────────────

export async function generateTicketNo(
  tx: Prisma.TransactionClient,
): Promise<string> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(1001)`;

  const today = todayPrefix(); // e.g. "20250416"

  const result = await tx.$queryRaw<[{ next_val: bigint }]>`
    SELECT COALESCE(MAX(
      CAST(REGEXP_REPLACE("ticketNo", '^TKT-\\d{8}-(\\d+)$', '\\1') AS BIGINT)
    ), 0) + 1 AS next_val
    FROM tickets
    WHERE "ticketNo" ~ ${`^TKT-${today}-\\d+$`}
  `;

  const seq = Number(result[0].next_val);
  return `TKT-${today}-${String(seq).padStart(3, "0")}`;
}

/** Next IdCounter value under a transaction-scoped advisory lock. */
async function nextIdCounter(
  tx: Prisma.TransactionClient,
  prefix: string,
  lockKey: number,
): Promise<number> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${lockKey})`;
  const counter = await tx.idCounter.upsert({
    where: { prefix },
    update: { lastValue: { increment: 1 } },
    create: { prefix, lastValue: 1 },
  });
  return counter.lastValue;
}

export async function generateQuoteNo(
  tx: Prisma.TransactionClient,
): Promise<string> {
  const n = await nextIdCounter(tx, "QUO", QUOTATION_COUNTER_LOCK);
  return `QUO-${String(n).padStart(4, "0")}`;
}

export async function generatePurchaseOrderNo(
  tx: Prisma.TransactionClient,
): Promise<string> {
  const n = await nextIdCounter(tx, "PO", PURCHASE_ORDER_COUNTER_LOCK);
  return `PO-${String(n).padStart(4, "0")}`;
}

export async function generateVendorCode(
  tx: Prisma.TransactionClient,
): Promise<string> {
  const n = await nextIdCounter(tx, "VEN", VENDOR_COUNTER_LOCK);
  return `VEN-${String(n).padStart(4, "0")}`;
}

export async function generateEnquiryNo(
  tx: Prisma.TransactionClient,
): Promise<string> {
  const n = await nextIdCounter(tx, "ENQ", ENQUIRY_COUNTER_LOCK);
  return `ENQ-${String(n).padStart(4, "0")}`;
}

export async function generateExpenseNo(
  tx: Prisma.TransactionClient,
): Promise<string> {
  const n = await nextIdCounter(tx, "EXP", EXPENSE_COUNTER_LOCK);
  return `EXP-${String(n).padStart(5, "0")}`;
}
