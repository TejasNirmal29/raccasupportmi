// src/utils/audit.service.mts
import { AuditAction, Prisma } from "@prisma/client.ts";
import { prisma } from "@/lib/prisma.mts";

// ─── Input ────────────────────────────────────────────────────────────────────

export interface AuditLogInput {
  action:        AuditAction;
  entityType:    string;
  entityId:      string;
  performedById: string;
  detail?:       Record<string, unknown>;
  ipAddress?:    string;
  ticketId?:     string;
}

// ─── Serialization ────────────────────────────────────────────────────────────
// JSON.stringify silently drops undefined values and converts Dates to strings.
// Using a replacer to convert Dates explicitly and drop undefined keeps the
// stored JSON predictable and queryable.

function toJsonObject(
  value: Record<string, unknown> | undefined,
): Prisma.InputJsonObject {
  if (!value) return {};
  const replacer = (_key: string, v: unknown) => {
    if (v === undefined) return null;               // undefined → null (explicit)
    if (v instanceof Date) return v.toISOString();  // Date → ISO string
    return v;
  };
  return JSON.parse(JSON.stringify(value, replacer)) as Prisma.InputJsonObject;
}

// ─── Error serialization ──────────────────────────────────────────────────────
// JSON.stringify(new Error("x")) produces "{}" — the message and stack are
// non-enumerable properties. This helper captures them explicitly.

function serializeError(err: unknown): string {
  if (err instanceof Error) {
    return JSON.stringify({
      message: err.message,
      name:    err.name,
      stack:   err.stack,
    });
  }
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

// ─── Service ──────────────────────────────────────────────────────────────────

class AuditService {
  static async log(input: AuditLogInput): Promise<void> {
    try {
      await prisma.auditLog.create({
        data: {
          action:        input.action,
          entityType:    input.entityType,
          entityId:      input.entityId,
          performedById: input.performedById,
          detail:        toJsonObject(input.detail),
          ipAddress:     input.ipAddress ?? null,
          ticketId:      input.ticketId  ?? null,
        },
      });
    } catch (err) {
      // Write directly to stderr — never throw, never crash the caller.
      // Use process.stderr.write (not console.error) to avoid any logger
      // middleware intercepting and potentially re-throwing.
      process.stderr.write(
        `[AuditService] Failed to write audit log: ${JSON.stringify({
          action:   input.action,
          entityId: input.entityId,
          error:    serializeError(err),
        })}\n`,
      );
    }
  }
}

export default AuditService;
