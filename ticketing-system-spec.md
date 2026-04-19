# Ticketing System — Full Specification

## 1. Roles & Access

| Actor        | Model                           | Notes                          |
| ------------ | ------------------------------- | ------------------------------ |
| Super Admin  | `User` (role = SUPER_ADMIN)     | Manages everything             |
| System Admin | `User` (is_system_admin = true) | Super Admin with delete rights |
| Technician   | `Technician` (separate model)   | Field staff — separate login   |

---

## 2. Human-Readable ID Strategy

IDs are generated via the `IdCounter` table inside a DB transaction.

| Entity     | Format                            | Example             | Counter Prefix      |
| ---------- | --------------------------------- | ------------------- | ------------------- |
| Customer   | `{CATEGORY_PREFIX}-{3-digit seq}` | `IT-001`, `MFG-042` | per category prefix |
| Ticket     | `TKT-{4-digit seq}`               | `TKT-0001`          | `TKT`               |
| Technician | `TECH-{3-digit seq}`              | `TECH-007`          | `TECH`              |

**ID Generation Logic (pseudo-code):**

```ts
async function nextId(prefix: string, pad: number): Promise<string> {
  return db.$transaction(async (tx) => {
    const counter = await tx.idCounter.upsert({
      where: { prefix },
      update: { lastValue: { increment: 1 } },
      create: { prefix, lastValue: 1 },
    });
    return `${prefix}-${String(counter.lastValue).padStart(pad, "0")}`;
  });
}

// Usage:
// Ticket:     nextId("TKT",  4)  → "TKT-0001"
// Technician: nextId("TECH", 3)  → "TECH-001"
// Customer (category prefix "IT"): nextId("IT", 3) → "IT-001"
```

---

## 3. Authentication

### POST /api/auth/admin/login

Login for Super Admin users.

**Request:**

```json
{ "email": "admin@example.com", "password": "secret" }
```

**Response:**

```json
{
  "token": "<jwt>",
  "user": {
    "id": "...",
    "name": "...",
    "role": "SUPER_ADMIN",
    "isSystemAdmin": true,
    "superAdminLevel": "LEVEL_1"
  }
}
```

**Logic:**

- Find user by email (hard delete: only existing users)
- Verify bcrypt password
- Increment tokenVersion (invalidates old sessions)
- Return JWT with `{ sub, role, isSystemAdmin, superAdminLevel, tokenVersion, type: "admin" }`

---

### POST /api/auth/technician/login

Login for Technicians. Also performs clock-in.

**Request:**

```json
{ "email": "tech@example.com", "password": "secret" }
```

**Response:**

```json
{
  "token": "<jwt>",
  "user": {
    "id": "...",
    "techId": "TECH-001",
    "name": "...",
    "role": "TECHNICIAN"
  },
  "clockedIn": true,
  "clockLog": {
    "id": "...",
    "clockIn": "2024-01-15T09:00:00Z",
    "date": "2024-01-15"
  }
}
```

**Logic:**

- Find technician by email (hard delete: only existing technicians)
- Verify bcrypt password
- Upsert ClockLog for today's date (create if no entry, skip if already exists)
- Return JWT with `{ sub, type: "technician" }`

---

### POST /api/auth/technician/clock-out

Technician clocks out at end of day.

**Auth:** Technician JWT

**Response:**

```json
{ "clockOut": "2024-01-15T18:30:00Z", "hoursWorked": 9.5 }
```

**Logic:**

- Find today's ClockLog for this technician where clockOut IS NULL
- Set clockOut = now()
- Create AuditLog: CLOCK_OUT

---

### POST /api/auth/logout

Invalidates the current JWT by incrementing tokenVersion.

**Auth:** Admin or Technician JWT

---

## 4. Customer Management

### POST /api/customers

Create a new customer.

**Auth:** Super Admin

**Request:**

```json
{
  "companyName": "Tata Consultancy Services",
  "categoryId": "cuid-of-it-category",
  "pocName": "Ravi Kumar",
  "pocPhone": "9876543210",
  "pocEmail": "ravi@tcs.com",
  "city": "Mumbai",
  "address": "TCS House, Raveline St",
  "gstNumber": "27AABCT1332L1ZV",
  "gstImageUrl": "https://cdn.example.com/gst/tcs.jpg",
  "secondaryContacts": [
    { "name": "Priya Nair", "phone": "9123456789", "email": "priya@tcs.com" }
  ]
}
```

**Response:** `201` with created customer including generated `customerId`

**Logic:**

- Generate `customerId` using category prefix via `nextId(category.prefix, 3)`
- Create Customer + nested SecondaryContacts in a transaction
- AuditLog: CUSTOMER_CREATED

---

### GET /api/customers

List all customers with pagination and search.

**Auth:** Super Admin

**Query params:** `page`, `limit`, `search` (company name / phone), `categoryId`, `isActive`

**Response:**

```json
{
  "data": [
    {
      "id": "...",
      "customerId": "IT-001",
      "companyName": "TCS",
      "pocName": "Ravi Kumar",
      "pocPhone": "9876543210",
      "pocEmail": "ravi@tcs.com",
      "city": "Mumbai",
      "category": { "name": "IT", "prefix": "IT" },
      "totalTickets": 12,
      "isActive": true
    }
  ],
  "total": 45,
  "page": 1,
  "limit": 20
}
```

---

### GET /api/customers/:id

Get single customer with all details.

**Auth:** Super Admin

**Response:** Full customer object including secondaryContacts, category, and ticket summary counts by status.

---

### PUT /api/customers/:id

Update customer. Secondary contacts are editable.

**Auth:** Super Admin

**Logic:**

- Cannot change `customerId` or `categoryId`
- Secondary contacts: patch by id (add new, update existing, delete missing)
- AuditLog: CUSTOMER_UPDATED

---

### DELETE /api/customers/:id

Hard-delete a customer.

**Auth:** isSystemAdmin = true only

**Guards:**

- Cannot delete if customer has open/pending tickets
- Hard delete the customer record
- AuditLog: CUSTOMER_DELETED

---

## 5. Customer Categories

### GET /api/customer-categories

List all categories.

**Auth:** Super Admin

### POST /api/customer-categories

Create a new category. System admin only.

**Request:** `{ "name": "Healthcare", "prefix": "HLT" }`

**Guards:** prefix must be 2–4 uppercase letters, unique.

### DELETE /api/customer-categories/:id

**Auth:** isSystemAdmin = true. Cannot delete if any customers belong to this category.

---

## 6. Technician Management

### POST /api/technicians

Create a new technician.

**Auth:** Super Admin

**Request:**

```json
{
  "fullName": "Arjun Sharma",
  "phone": "9988776655",
  "email": "arjun@service.com",
  "city": "Delhi",
  "panNumber": "ABCPS1234D",
  "address": "Block 5, Rohini",
  "password": "plaintext"
}
```

**Logic:**

- Generate `techId` via `nextId("TECH", 3)`
- Hash password with bcrypt
- AuditLog: TECHNICIAN_CREATED

---

### GET /api/technicians

List all technicians.

**Auth:** Super Admin

**Query params:** `page`, `limit`, `search` (name / phone), `isActive`, `city`

**Response columns:** techId, fullName, phone, email, city, panNumber, joinDate, isActive

---

### GET /api/technicians/:id

Get technician detail including assigned ticket counts, recent clock logs.

### PUT /api/technicians/:id

Update technician fields. Password update requires `newPassword` field.
**Auth:** Super Admin. AuditLog: TECHNICIAN_UPDATED

### DELETE /api/technicians/:id

Soft-delete. **Auth:** isSystemAdmin = true.
**Guard:** Cannot delete if technician has PENDING or PARTIAL_DONE tickets.
AuditLog: TECHNICIAN_DELETED

---

### GET /api/technicians/:id/performance

Performance report for a technician.

**Auth:** Super Admin

**Query params:** `from`, `to` (date range)

**Response:**

```json
{
  "technicianId": "TECH-001",
  "fullName": "Arjun Sharma",
  "period": { "from": "2024-01-01", "to": "2024-01-31" },
  "totalAssigned": 25,
  "totalClosed": 22,
  "pending": 3,
  "avgResolutionHours": 8.5,
  "byPriority": { "LOW": 5, "NORMAL": 10, "HIGH": 6, "URGENT": 1 },
  "totalClockHours": 176.5
}
```

---

## 7. Service Catalog (Product Types)

### GET /api/services

List all service catalog entries.

**Auth:** Super Admin or Technician (for dropdowns)

**Default entries (isSystem = true, cannot delete):**

- Laptop, Desktop Workstation, Workstation, Network Switches, Server, Firewall, Storage, Other

### POST /api/services

Create a custom entry.
**Auth:** Super Admin
**Request:** `{ "name": "CCTV Camera" }`

### DELETE /api/services/:id

**Auth:** isSystemAdmin = true. **Guard:** Cannot delete isSystem = true entries.

---

## 8. Ticket Management

### POST /api/tickets

Create a new ticket.

**Auth:** Super Admin

**Request:**

```json
{
  "customerId": "cuid...",
  "serviceCatalogId": "cuid...",
  "otherService": null,
  "priority": "HIGH",
  "issueBrief": "Laptop screen flickering — multiple units",
  "description": "5 units in finance dept showing flickering...",
  "serviceLocation": "TCS House, 2nd Floor",
  "technicianId": "cuid..."
}
```

**Logic:**

- POC fields (`pocName`, `pocPhone`, `pocEmail`) are auto-filled from Customer and stored as snapshot on the ticket
- Generate `ticketNo` via `nextId("TKT", 4)`
- If `technicianId` provided, set `assignedById = req.user.id`
- Insert TicketStatusHistory: `fromStatus = null, toStatus = PENDING`
- Notify assigned technician via TechNotification: TECHNICIAN_ASSIGNED
- AuditLog: TICKET_CREATED

**Response:** `201` with full ticket

---

### GET /api/tickets

List all tickets.

**Auth:** Super Admin

**Query params:**

- `page`, `limit`
- `search` — searches ticketNo, issueBrief, customer name
- `status` — PENDING | PARTIAL_DONE | DONE
- `priority` — LOW | NORMAL | HIGH | URGENT
- `technicianId`
- `customerId`
- `from`, `to` — date range on createdAt

**Response columns:** ticketNo, customer (name + customerId), issueBrief, pocPhone, createdAt, technician name, priority, status

---

### GET /api/tickets/:id

Get full ticket detail.

**Auth:** Super Admin

**Response includes:**

- All ticket fields
- Customer + category
- Technician detail
- Secondary contacts (from customer)
- `statusHistory` array
- `auditLogs` array (timeline)

---

### PUT /api/tickets/:id

Update ticket fields (admin only — reassign technician, change priority, update description).

**Auth:** Super Admin

**Logic:**

- If `technicianId` changes, log TicketStatusHistory note, send new TechNotification
- AuditLog: TICKET_UPDATED or TECHNICIAN_ASSIGNED

---

### DELETE /api/tickets/:id

Soft-delete. **Auth:** isSystemAdmin = true.

---

### GET /api/tickets/technician/me

Technician views their own assigned tickets.

**Auth:** Technician JWT

**Query params:** `status`, `page`, `limit`

**Response:** Only tickets where `technicianId = req.technician.id`

---

### PATCH /api/tickets/:id/status

Technician updates ticket status.

**Auth:** Technician JWT (must be the assigned technician)

**Request (for PARTIAL_DONE):**

```json
{ "status": "PARTIAL_DONE", "note": "Replaced screens on 3 of 5 units." }
```

**Request (for DONE — Close Call):**

```json
{
  "status": "DONE",
  "callOutcome": "All 5 units repaired. Screen cables replaced.",
  "workNotes": "Opened each unit, reseated and replaced LVDS cable...",
  "proofPhotoUrls": ["https://cdn.../photo1.jpg", "https://cdn.../photo2.jpg"]
}
```

**Guards for DONE:**

- `callOutcome` required (max 100 chars)
- `workNotes` required (max 500 chars)
- At least 1 photo required

**Logic:**

- Set `closedAt = now()`, `closedById = req.technician.id` when status = DONE
- Insert TicketStatusHistory
- AuditLog: TICKET_STATUS_CHANGED or TICKET_CLOSED
- Notify admin users via Notification: TICKET_CLOSED

---

## 9. Dashboard

### GET /api/dashboard

Overview stats for the admin dashboard.

**Auth:** Super Admin

**Response:**

```json
{
  "counts": {
    "total": 154,
    "pending": 42,
    "partialDone": 18,
    "done": 94
  },
  "byPriority": { "LOW": 10, "NORMAL": 65, "HIGH": 45, "URGENT": 34 },
  "topServices": [
    { "name": "Laptop", "count": 52 },
    { "name": "Server", "count": 31 }
  ],
  "monthlySummary": [
    { "month": "Jan 2024", "created": 28, "closed": 25 },
    { "month": "Feb 2024", "created": 34, "closed": 30 }
  ],
  "technicianPerformance": [
    {
      "techId": "TECH-001",
      "name": "Arjun Sharma",
      "assigned": 25,
      "closed": 22,
      "pending": 3
    }
  ]
}
```

---

### GET /api/dashboard/technician/me

Technician's own dashboard.

**Auth:** Technician JWT

**Response:**

```json
{
  "counts": { "total": 18, "pending": 3, "partialDone": 2, "done": 13 },
  "todayClock": { "clockIn": "09:00", "clockOut": null, "hoursWorked": 7.2 },
  "upcomingReminders": [ ... ]
}
```

---

## 10. Reminders

### POST /api/reminders

Create a reminder. Can be linked to a ticket or standalone.

**Auth:** Super Admin or Technician

**Request:**

```json
{
  "title": "Follow up with TCS — ticket TKT-0042",
  "note": "Check if all 5 units were verified by client.",
  "remindAt": "2024-01-20T10:00:00Z",
  "ticketId": "cuid..."
}
```

### GET /api/reminders

List reminders for the current user.

**Auth:** Super Admin or Technician

**Query params:** `isDone`, `from`, `to`

### PATCH /api/reminders/:id/done

Mark a reminder as done.

### DELETE /api/reminders/:id

Delete a reminder. Only the creator can delete.

---

## 11. Notifications

### GET /api/notifications

Get notifications for the authenticated user.

**Auth:** Admin JWT → returns `Notification` records
**Auth:** Technician JWT → returns `TechNotification` records

**Query params:** `isRead`, `page`, `limit`

### PATCH /api/notifications/read-all

Mark all notifications as read.

### PATCH /api/notifications/:id/read

Mark a single notification as read.

---

## 12. Escalation Logic (Background Job)

Run every 15 minutes via cron.

```
For every ticket where status IN (PENDING, PARTIAL_DONE):
  elapsed = now() - createdAt (in hours)

  If elapsed >= 12 and no L1 escalation exists:
    → create TicketEscalation (level = LEVEL_1, hoursElapsed = 12)
    → notify all LEVEL_1 admin users

  If elapsed >= 24 and no L2 escalation exists:
    → create TicketEscalation (level = LEVEL_2, hoursElapsed = 24)
    → notify all LEVEL_2 admin users

  If elapsed >= 48 and no L3 escalation exists:
    → create TicketEscalation (level = LEVEL_3, hoursElapsed = 48)
    → notify all LEVEL_3 admin users
```

Notifications are in-app only (no email). Each escalation is inserted once (@@unique on ticketId + level).

---

## 13. Permissions Matrix

| Feature                 | Super Admin | System Admin | Technician         |
| ----------------------- | ----------- | ------------ | ------------------ |
| Create ticket           | ✅          | ✅           | ❌                 |
| View all tickets        | ✅          | ✅           | ❌                 |
| View assigned tickets   | —           | —            | ✅                 |
| Reassign technician     | ✅          | ✅           | ❌                 |
| Update ticket status    | ✅          | ✅           | ✅ (assigned only) |
| Close ticket (DONE)     | ❌          | ❌           | ✅ (assigned only) |
| Add customer            | ✅          | ✅           | ❌                 |
| Edit customer           | ✅          | ✅           | ❌                 |
| Delete customer         | ❌          | ✅           | ❌                 |
| Add technician          | ✅          | ✅           | ❌                 |
| Edit technician         | ✅          | ✅           | ❌                 |
| Delete technician       | ❌          | ✅           | ❌                 |
| Manage service catalog  | ✅          | ✅           | ❌                 |
| Delete service (custom) | ❌          | ✅           | ❌                 |
| View dashboard          | ✅          | ✅           | ✅ (own only)      |
| Create reminder         | ✅          | ✅           | ✅                 |
| Clock in / Clock out    | ❌          | ❌           | ✅ (auto on login) |

---

## 14. Key Business Rules

1. **Customer ID** is unique and human-readable: category prefix + 3-digit sequential number.
2. **Ticket ID** is always `TKT-{4-digit}` — sequential, never reused.
3. POC fields on a ticket are **snapshots** taken at creation time — they don't change if the customer's POC changes later.
4. Secondary contacts are editable by any Super Admin on the customer record.
5. A technician can only **close** (mark DONE) their own assigned ticket, and must supply outcome, notes, and at least one proof photo.
6. Default service catalog items (Laptop, Server, etc.) cannot be deleted by anyone.
7. Soft-deleted customers and technicians are excluded from all dropdowns and listings.
8. A customer or technician with active open/pending tickets cannot be deleted.
9. Clock-in is automatic on technician login. Only one clock-in session per calendar day.
10. Escalation notifications fire at 12h / 24h / 48h and are sent once only per level per ticket.
