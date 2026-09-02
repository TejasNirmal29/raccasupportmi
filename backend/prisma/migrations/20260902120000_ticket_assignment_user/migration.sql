-- Allow TicketAssignment to target either a technician or a Super Admin user.
ALTER TABLE "ticket_assignments" ALTER COLUMN "technicianId" DROP NOT NULL;

ALTER TABLE "ticket_assignments" ADD COLUMN "userId" TEXT;

CREATE INDEX "ticket_assignments_userId_idx" ON "ticket_assignments"("userId");

CREATE UNIQUE INDEX "ticket_assignments_ticketId_userId_key" ON "ticket_assignments"("ticketId", "userId");

ALTER TABLE "ticket_assignments" ADD CONSTRAINT "ticket_assignments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ticket_assignments" ADD CONSTRAINT "ticket_assignments_assignee_xor_chk" CHECK (
  ("technicianId" IS NOT NULL AND "userId" IS NULL)
  OR ("technicianId" IS NULL AND "userId" IS NOT NULL)
);
