-- Init created a UNIQUE INDEX (not a table CONSTRAINT) named
-- clock_logs_technicianId_date_key. The prior multi-visit migration only
-- dropped a constraint with that name, so the unique index remained and
-- blocked a second clock_logs row for the same technician + date.

DROP INDEX IF EXISTS "clock_logs_technicianId_date_key";
