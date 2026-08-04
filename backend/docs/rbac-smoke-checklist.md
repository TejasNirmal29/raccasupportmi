# Role smoke checklist (manual / UAT)

Run after `npm run seed:org-chart`, then **Reset to chart** on system roles if they already existed.

## Org chart alignment

### Module groups
| Group | Modules |
|-------|---------|
| Service Team | Tickets, Warranty |
| Sales & Procurement | Quotes, Customer POs, Purchase Enquiry, Vendor POs |
| Logistics | Inventory, Expenses |
| HR / Accounts / Finance | Attendance, Leave |
| Profile (All) | Reminders |
| General Set-Up | Branches, Customers, Vendors, Technicians, Departments, Roles, Categories |
| Company Overview | Performance |
| Audit | Audit logs |

### Admin department defaults
| Role | Modules |
|------|---------|
| Service | Tickets, Warranty, Inventory, Expenses, Reminders |
| Sales | Quotes, Customer PO upload, Expenses, Reminders |
| Procurement | Vendor enquiry, Vendor POs, Expenses, Reminders |
| Logistics | Inventory, Expenses, Reminders |
| HR / Finance | Attendance, Leave, Expenses, Inventory (view), Vendor POs (view), Reminders |
| Site Supervisor / Branch Head | General Set-Up + Performance + Audit |
| Dept Head | General Set-Up + Performance (**no** Audit) |
| Super Admin | All modules; **delete = System Admin flag only** |

### Technician mirrors
Same functions as *(Field)* roles; clamped to `TECH_ALLOWED_MODULES` and **self-scoped** for tickets/expenses/quotes.
Inventory is **opt-in** via role (e.g. Logistics Field, Service Field view, leadership). Branch vs company scope via membership / `canViewAllBranches`. Set-Up stays admin-only.

## Isolation model

- App-layer only (middleware + Prisma filters). **No Postgres RLS.**

## Defaults (no org role)

| Actor | Expected |
|-------|----------|
| Super Admin without role | Full admin portal (no delete unless System Admin) |
| Technician without role | Full `TECH_ALLOWED` portal (self-scoped) |
| Inactive assigned role | Empty grants |

## Technician inventory + branch / company scope

- Inventory is **opt-in** for technicians via org role (`TECH_LOGISTICS`, `TECH_SERVICE` view, leadership field roles).
- No org role → inventory **not** granted by default.
- Branch records: assign **Technician branches**.
- Company-wide: **System Admin only** can enable **Can view all branches** on the technician (same privilege gate as admins).
- Deletes remain System Admin only.
- Assign & override for technicians lists portal modules (Tickets, Quotes, Expenses, Leave, Inventory, …). Warranty/Attendance/Customers may exist on chart roles for future API use but are not technician UI modules yet.

## Deploy prerequisites

1. `prisma migrate deploy` before new API traffic (prod workflow: DB+backup → migrate → full stack).
2. `npm run seed:org-chart` (or `prisma db seed`) after migrate so role matrix exists.
3. Pre-check duplicate active SKUs / serials / vendor codes before the soft-delete unique migration.

| Department code | Default admin role |
|-----------------|--------------------|
| SERVICE | SERVICE |
| SALES | SALES |
| PROCUREMENT | PROCUREMENT |
| LOGISTICS | LOGISTICS |
| HR_ACCOUNTS_FINANCE | HR_FINANCE |

**Blocks:** team roles require the matching department. Leadership roles (Site Supervisor, Branch Head, Dept Head, Super Admin) are always allowed. Assignments UI disables mismatched team roles.


1. Sales role cannot open Vendor POs or Customers set-up
2. Procurement cannot open Quotes / Customer POs
3. Dept Head cannot open Audit; Branch Head can
4. Service tech sees tickets/expenses; inventory only if role grants it (own / branch scope)
5. Delete actions only for System Admin
6. Concurrent serial sale / PO receive must not double-apply stock
