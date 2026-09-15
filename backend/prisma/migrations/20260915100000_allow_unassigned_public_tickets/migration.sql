-- Public customer requests are triaged by helpdesk before a branch and technician are assigned.
ALTER TABLE "tickets" ALTER COLUMN "branchId" DROP NOT NULL;
