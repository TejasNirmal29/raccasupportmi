import { Collapse, Flex, Typography, Tag, Button, Divider } from "antd";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  LoginOutlined,
  HomeOutlined,
  PhoneOutlined,
  SolutionOutlined,
  TeamOutlined,
  UserOutlined,
  SettingOutlined,
  BellOutlined,
  CheckCircleOutlined,
  ShopOutlined,
  BarChartOutlined,
  SafetyCertificateOutlined,
  AuditOutlined,
  FileTextOutlined,
  LockOutlined,
  ProfileOutlined,
  AppstoreOutlined,
  ClockCircleOutlined,
  ExportOutlined,
} from "@ant-design/icons";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";

const { Title, Text, Paragraph } = Typography;
const BRAND = "var(--primary)";

function Term({ children }) {
  return (
    <Text strong style={{ color: "#0f172a" }}>
      {children}
    </Text>
  );
}

function Audience({ labels }) {
  if (!labels?.length) return null;
  return (
    <Flex gap={6} wrap="wrap" style={{ marginBottom: 8 }}>
      {labels.map((label) => (
        <Tag key={label} style={{ margin: 0, borderRadius: 999 }}>
          {label}
        </Tag>
      ))}
    </Flex>
  );
}

function Steps({ items }) {
  return (
    <ol
      style={{
        margin: "8px 0 0",
        paddingLeft: 22,
        color: "#334155",
        lineHeight: 1.65,
      }}
    >
      {items.map((item, i) => (
        <li key={i} style={{ marginBottom: 6 }}>
          {item}
        </li>
      ))}
    </ol>
  );
}

function Tip({ children }) {
  return (
    <Paragraph
      style={{
        margin: "12px 0 0",
        padding: "10px 12px",
        background: "#f8fafc",
        border: "1px solid #e2e8f0",
        borderRadius: 8,
        color: "#475569",
        fontSize: 13,
      }}
    >
      <CheckCircleOutlined style={{ color: "#059669", marginRight: 6 }} />
      {children}
    </Paragraph>
  );
}

function LinkBtn({ to, label, onNavigate }) {
  return (
    <Button
      type="link"
      style={{ paddingInline: 0, color: BRAND, height: "auto" }}
      onClick={() => onNavigate(to)}
    >
      {label} {"->"}
    </Button>
  );
}

function HowTo({
  icon,
  color,
  title,
  audience,
  intro,
  steps,
  tip,
  links,
  onNavigate,
}) {
  return (
    <Flex vertical gap={4}>
      <Flex align="center" gap={10} style={{ marginBottom: 4 }}>
        <Flex
          align="center"
          justify="center"
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            background: `${color}14`,
            color,
            fontSize: 16,
            flexShrink: 0,
          }}
        >
          {icon}
        </Flex>
        <Title level={5} style={{ margin: 0, color: "#0f172a" }}>
          {title}
        </Title>
      </Flex>
      <Audience labels={audience} />
      {intro && (
        <Paragraph style={{ marginBottom: 0, color: "#334155" }}>{intro}</Paragraph>
      )}
      {steps?.length > 0 && <Steps items={steps} />}
      {tip && <Tip>{tip}</Tip>}
      {links?.length > 0 && (
        <Flex gap={16} wrap="wrap" style={{ marginTop: 10 }}>
          {links.map((l) => (
            <LinkBtn key={l.to} to={l.to} label={l.label} onNavigate={onNavigate} />
          ))}
        </Flex>
      )}
    </Flex>
  );
}

function SectionDivider() {
  return <Divider style={{ margin: "12px 0" }} />;
}

function buildGuides(navigate) {
  return [
    {
      key: "sign-in",
      label: "1. Sign in, password, and logout",
      children: (
        <Flex vertical gap={12}>
          <HowTo
            icon={<LoginOutlined />}
            color="#701a40"
            title="Choose the correct portal"
            audience={["Super Admin", "Technician"]}
            intro={
              <>
                Super Admins and Technicians use <Term>different login pages</Term>.
                After login, the app opens the Home screen for that role.
              </>
            }
            steps={[
              <>
                Super Admins: open <Term>Admin Login</Term> at{" "}
                <Term>/auth/admin-login</Term>, enter email and password, then{" "}
                <Term>Secure Login</Term>.
              </>,
              <>
                Technicians: open <Term>Technician Login</Term> at{" "}
                <Term>/auth/technician-login</Term>. Use normal login, or{" "}
                <Term>Express Clock In</Term> to start your shift and log in together.
              </>,
              <>
                Landing pages: Super Admin → <Term>/super-admin/home</Term>; Technician →{" "}
                <Term>/technician/home</Term>.
              </>,
            ]}
            tip="If someone cannot see expected screens after login, check role, active status, and module permissions first."
            links={[
              { to: "/super-admin/home", label: "Super Admin Home" },
              { to: "/technician/home", label: "Technician Home" },
            ]}
            onNavigate={navigate}
          />
          <SectionDivider />
          <HowTo
            icon={<LockOutlined />}
            color="#b45309"
            title="Forgot password and change password"
            audience={["Super Admin", "Technician"]}
            intro="Password reset is available from both login pages. Logged-in users can also change password from the avatar menu."
            steps={[
              <>
                On a login page, open <Term>Forgot Password?</Term>, enter your email, and
                submit.
              </>,
              <>
                Open the email reset link and set a new password on{" "}
                <Term>/reset-password</Term>.
              </>,
              <>
                While logged in: avatar → <Term>Change Password</Term> → enter current and
                new password → save.
              </>,
            ]}
            tip="Forgot-password success text is intentionally generic (it does not confirm whether an email exists)."
            links={[{ to: "/auth/change-password", label: "Change Password" }]}
            onNavigate={navigate}
          />
          <SectionDivider />
          <HowTo
            icon={<ProfileOutlined />}
            color="#0369a1"
            title="Profile, notifications, and logout"
            audience={["Super Admin", "Technician"]}
            intro="The header works the same way across protected pages."
            steps={[
              <>
                Tap the brand logo to return to your Home.
              </>,
              <>
                Use the <Term>bell</Term> for notifications (new tickets, assignments,
                resolutions, escalations). Filter All / Unread, open a row to jump to the
                ticket, or mark as read.
              </>,
              <>
                Avatar menu: <Term>My Profile</Term>, <Term>Change Password</Term>,{" "}
                <Term>Logout</Term>.
              </>,
              <>
                On mobile, the hamburger drawer also lists Dashboard and module links.
              </>,
            ]}
            tip="Escalation alerts appear for tickets that stay open too long (for example High at ~24h / Critical at ~48h)."
            links={[
              { to: "/super-admin/profile", label: "Admin Profile" },
              { to: "/technician/profile", label: "Technician Profile" },
            ]}
            onNavigate={navigate}
          />
        </Flex>
      ),
    },
    {
      key: "homes",
      label: "2. Home tiles and End of Day",
      children: (
        <Flex vertical gap={12}>
          <HowTo
            icon={<HomeOutlined />}
            color="#1e1b4b"
            title="Super Admin Home"
            audience={["Super Admin"]}
            intro="Home tiles open each module. Some tiles only appear for Level 1 or System Admin users."
            steps={[
              <>
                Always available: <Term>Add Call</Term>, <Term>All Calls</Term>,{" "}
                <Term>Customers</Term>, <Term>Technicians</Term>, <Term>Warranty</Term>,{" "}
                <Term>Reminders</Term>, <Term>Categories</Term>, <Term>Quotations</Term>,{" "}
                <Term>Performance</Term>.
              </>,
              <>
                <Term>Expenses</Term> appears for <Term>Level 1</Term> Super Admins (approvers).
              </>,
              <>
                <Term>Super Admin</Term> (administrators) and <Term>Audit Trail</Term> appear
                for <Term>System Admins</Term>.
              </>,
              <>
                Bottom-left <Term>Help & Guidelines</Term> opens this page.
              </>,
            ]}
            tip="If Expenses or Audit Trail is missing, that is usually a level / system-admin setting — not a bug."
            links={[{ to: "/super-admin/home", label: "Go to Super Admin Home" }]}
            onNavigate={navigate}
          />
          <SectionDivider />
          <HowTo
            icon={<HomeOutlined />}
            color="#701a40"
            title="Technician Home"
            audience={["Technician"]}
            intro="Technician Home focuses on field work and shows only what you are allowed to use."
            steps={[
              <>
                Core tiles: <Term>Add Call</Term>, <Term>All Calls</Term>,{" "}
                <Term>Reminders</Term>, <Term>Performance</Term>, <Term>Expenses</Term>,{" "}
                <Term>End of Day</Term>.
              </>,
              <>
                <Term>Quotations</Term> appears only when an admin enables Create, Edit,
                and/or Export on your technician profile.
              </>,
              <>
                The top-right pill shows whether you are <Term>Clocked In</Term> or{" "}
                <Term>Clocked Out</Term>.
              </>,
            ]}
            tip="Ask an admin to enable Quotation access if the Quotations tile is missing."
            links={[{ to: "/technician/home", label: "Go to Technician Home" }]}
            onNavigate={navigate}
          />
          <SectionDivider />
          <HowTo
            icon={<ClockCircleOutlined />}
            color="#0f766e"
            title="End of Day (clock out)"
            audience={["Technician"]}
            intro="End of Day ends your shift and logs you out."
            steps={[
              <>
                On Technician Home, tap <Term>End of Day</Term>.
              </>,
              <>
                Confirm. If you are still clocked in, the app clocks you out and then
                logs you out.
              </>,
              <>
                If you are already clocked out, it simply logs you out.
              </>,
            ]}
            tip="Prefer Express Clock In at login and End of Day when finishing, so timesheets stay accurate."
            onNavigate={navigate}
          />
        </Flex>
      ),
    },
    {
      key: "calls-admin",
      label: "3. Calls / tickets — Super Admin",
      children: (
        <HowTo
          icon={<PhoneOutlined />}
          color="#2563eb"
          title="Create, assign, and close service tickets"
          audience={["Super Admin"]}
          intro={
            <>
              Tickets (also called Calls) move through <Term>Pending</Term> →{" "}
              <Term>Partial Done</Term> → <Term>Done</Term>. Priority can be Low, Normal,
              High, or Urgent.
            </>
          }
          steps={[
            <>
              Open <Term>Add Call</Term> (or <Term>New Ticket</Term> from the list) and
              fill customer, issue, category / job type, priority, and notes.
            </>,
            <>
              Optionally look up <Term>warranty</Term> by serial while creating.
            </>,
            <>
              Use <Term>All Calls</Term> (<Term>Service Tickets</Term>) to search, filter
              (status, priority, category, dates), export, and open a ticket.
            </>,
            <>
              On the detail page: <Term>Assign</Term> one or more technicians,{" "}
              <Term>Edit</Term> (blocked when Done), <Term>Partial</Term>, or{" "}
              <Term>Close</Term> / <Term>Force Close Ticket</Term>.
            </>,
            <>
              Closing usually needs outcome, work notes, and optional proof photos
              (JPG/PNG, max 5, ≤10 MB each).
            </>,
            <>
              System Admins can <Term>Delete</Term> a ticket when required.
            </>,
          ]}
          tip="Keep customer master data clean first — tickets and quotations both reuse it. Tickets raised by technicians show a Tech Created tag."
          links={[
            { to: "/super-admin/all-calls/add-call", label: "Add Call" },
            { to: "/super-admin/all-calls", label: "All Calls" },
          ]}
          onNavigate={navigate}
        />
      ),
    },
    {
      key: "calls-technician",
      label: "4. Calls / tickets — Technician",
      children: (
        <HowTo
          icon={<PhoneOutlined />}
          color="#0f766e"
          title="Raise and complete your field tickets"
          audience={["Technician"]}
          intro="Technicians raise tickets from the field and update progress on assigned work."
          steps={[
            <>
              Open <Term>Add Call</Term> / <Term>Raise Ticket</Term> to create a new
              service request.
            </>,
            <>
              Use <Term>All Calls</Term> / <Term>My Tickets</Term> to search, filter, and
              open ongoing work.
            </>,
            <>
              On detail: update with <Term>Partial</Term> or finish with{" "}
              <Term>Close</Term> / <Term>Submit Resolution</Term> (notes and proof photos
              as required).
            </>,
            <>
              Use <Term>Navigate</Term> when available to open maps for the site.
            </>,
          ]}
          tip="Technicians cannot edit closed tickets, assign other techs, or delete tickets. Use End of Day when your work day is finished."
          links={[
            { to: "/technician/all-calls/add-call", label: "Raise Ticket" },
            { to: "/technician/all-calls", label: "My Tickets" },
          ]}
          onNavigate={navigate}
        />
      ),
    },
    {
      key: "customers",
      label: "5. Customers",
      children: (
        <HowTo
          icon={<TeamOutlined />}
          color="#059669"
          title="Customer Directory"
          audience={["Super Admin"]}
          intro="Customer records power calls, warranties, expenses context, and quotations."
          steps={[
            <>
              Open <Term>Customers</Term> → <Term>Customer Directory</Term>. Search,
              filter, and optionally <Term>Export List</Term>.
            </>,
            <>
              Tap <Term>Onboard Customer</Term> to add company, POC, address, phone, GST,
              and upload GST certificate (PDF/Image ≤5 MB).
            </>,
            <>
              Open a customer for <Term>Overview</Term> and the <Term>Quotations</Term>{" "}
              tab (jump into related quotes).
            </>,
            <>
              Use <Term>Edit Customer</Term> to keep master data accurate. System Admins
              can delete when appropriate.
            </>,
          ]}
          tip="Correct GST / state and address data improves quotation GST calculation and PDF letter quality."
          links={[
            { to: "/super-admin/customers", label: "Customer Directory" },
            { to: "/super-admin/customers/create", label: "Onboard Customer" },
          ]}
          onNavigate={navigate}
        />
      ),
    },
    {
      key: "technicians",
      label: "6. Technicians",
      children: (
        <HowTo
          icon={<UserOutlined />}
          color="#d97706"
          title="Technician directory and quotation access"
          audience={["Super Admin"]}
          intro="Manage field staff profiles and optionally grant quotation rights."
          steps={[
            <>
              Open <Term>Technicians</Term> → add with <Term>Add New</Term> /{" "}
              <Term>Add Technician</Term>.
            </>,
            <>
              Maintain phone, email, address, and active status so login and assignment
              stay reliable.
            </>,
            <>
              On <Term>Edit Technician</Term>, use Quotation switches:{" "}
              <Term>Can create (Draft only)</Term>, <Term>Can edit</Term>,{" "}
              <Term>Can export PDF/Excel</Term>. All are off by default.
            </>,
            <>
              Export the directory when needed; delete only with confirmation.
            </>,
          ]}
          tip="Enabling any quotation switch shows the Quotations tile on Technician Home. Technicians never get approve, delete, or settings access."
          links={[
            { to: "/super-admin/technicians", label: "Technicians" },
            { to: "/super-admin/technicians/create", label: "Add Technician" },
          ]}
          onNavigate={navigate}
        />
      ),
    },
    {
      key: "warranty",
      label: "7. Warranty",
      children: (
        <HowTo
          icon={<SafetyCertificateOutlined />}
          color="#16a34a"
          title="Warranty records"
          audience={["Super Admin"]}
          intro={
            <>
              Track coverage with statuses <Term>Active</Term>, <Term>Expired</Term>, and{" "}
              <Term>Void</Term>. Tickets can link to warranty while creating a call.
            </>
          }
          steps={[
            <>
              Open <Term>Warranty</Term> / <Term>Warranties</Term>. Filter by status and
              search.
            </>,
            <>
              <Term>Add New Warranty</Term>: customer, product category, periods,
              invoice upload as needed.
            </>,
            <>
              Open a warranty to review details and linked tickets; edit status or
              documents when coverage changes.
            </>,
            <>
              Export the list when you need an offline report.
            </>,
          ]}
          tip="Accurate serial / product data makes warranty lookup during Add Call much faster for the team."
          links={[
            { to: "/super-admin/warranty", label: "Warranties" },
            { to: "/super-admin/warranty/create", label: "Add Warranty" },
          ]}
          onNavigate={navigate}
        />
      ),
    },
    {
      key: "expenses",
      label: "8. Expenses",
      children: (
        <Flex vertical gap={12}>
          <HowTo
            icon={<ShopOutlined />}
            color="#db2777"
            title="Expense Reports (Admin)"
            audience={["Super Admin — Level 1"]}
            intro={
              <>
                Admin expense workflow: <Term>Pending</Term> → <Term>Approved</Term> or{" "}
                <Term>Rejected</Term>. Categories include Logistics, Office Stationary,
                Travel, Food / Meals, Stay, Other.
              </>
            }
            steps={[
              <>
                Open <Term>Expenses</Term> / <Term>Expense Reports</Term> (Home tile is
                shown for Level 1).
              </>,
              <>
                Filter by status, category, and dates; search and export as needed.
              </>,
              <>
                Open a pending report → <Term>Approve</Term>, or <Term>Reject</Term> with
                a required reason.
              </>,
              <>
                Admins can also <Term>Submit Admin Expense</Term> with receipts when
                recording internal spend.
              </>,
            ]}
            tip="Rejection always needs a clear reason so the submitter knows what to fix."
            links={[
              { to: "/super-admin/expenses", label: "Expense Reports" },
              { to: "/super-admin/expenses/create", label: "Submit Admin Expense" },
            ]}
            onNavigate={navigate}
          />
          <SectionDivider />
          <HowTo
            icon={<ShopOutlined />}
            color="#be185d"
            title="My Expenses (Technician)"
            audience={["Technician"]}
            intro="Technicians submit field expenses and track approval status."
            steps={[
              <>
                Open <Term>Expenses</Term> / <Term>My Expenses</Term> →{" "}
                <Term>New Expense</Term>.
              </>,
              <>
                Enter category, amount, spent date, receipts, and any pre-approval notes.
              </>,
              <>
                Track <Term>Pending</Term>, <Term>Approved</Term>, or{" "}
                <Term>Rejected</Term> on the list and detail page.
              </>,
            ]}
            tip="Technicians cannot approve or reject expenses — only Level 1 Super Admins do that."
            links={[
              { to: "/technician/expenses", label: "My Expenses" },
              { to: "/technician/expenses/create", label: "Submit Expense" },
            ]}
            onNavigate={navigate}
          />
        </Flex>
      ),
    },
    {
      key: "reminders",
      label: "9. Reminders and follow-ups",
      children: (
        <HowTo
          icon={<BellOutlined />}
          color="#ef4444"
          title="Reminders"
          audience={["Super Admin", "Technician"]}
          intro="Reminders highlight tickets that need follow-up. Escalations also appear in the notification bell."
          steps={[
            <>
              Admins: open <Term>Admin Reminders</Term>. Search by name, ticket, or phone.
            </>,
            <>
              Technicians: open <Term>My Reminders</Term> for your follow-up tickets.
            </>,
            <>
              Columns typically include Ticket No, Issue Brief, Company, Status, and Time
              Open. Tap a row to open the call detail.
            </>,
            <>
              Watch the header bell for escalation notifications on aging tickets.
            </>,
          ]}
          tip="Use Reminders daily so open tickets do not sit without updates."
          links={[
            { to: "/super-admin/reminders", label: "Admin Reminders" },
            { to: "/technician/reminders", label: "My Reminders" },
          ]}
          onNavigate={navigate}
        />
      ),
    },
    {
      key: "performance",
      label: "10. Performance and reports",
      children: (
        <Flex vertical gap={12}>
          <HowTo
            icon={<BarChartOutlined />}
            color="#0f766e"
            title="Reports & Performance (Admin)"
            audience={["Super Admin"]}
            intro="Review operational output across Overview, Technician Report, and Customer Report."
            steps={[
              <>
                Open <Term>Performance</Term> / <Term>Reports & Performance</Term>.
              </>,
              <>
                Choose a date preset or custom range.
              </>,
              <>
                Overview: Pending / Partial / Done counts, charts, top technicians and
                customers, category breakdown.
              </>,
              <>
                Drill into Technician or Customer tabs; export when you need a shareable
                report.
              </>,
            ]}
            links={[{ to: "/super-admin/performance", label: "Admin Performance" }]}
            onNavigate={navigate}
          />
          <SectionDivider />
          <HowTo
            icon={<BarChartOutlined />}
            color="#115e59"
            title="My Performance Report (Technician)"
            audience={["Technician"]}
            intro="See your own ticket handling and timesheet-related performance."
            steps={[
              <>
                Open <Term>Performance</Term> / <Term>My Performance Report</Term>.
              </>,
              <>
                Review ticket outcomes and category breakdown for your work.
              </>,
              <>
                Use clock-in / End of Day consistently so timesheet data stays meaningful.
              </>,
            ]}
            links={[{ to: "/technician/performance", label: "My Performance" }]}
            onNavigate={navigate}
          />
        </Flex>
      ),
    },
    {
      key: "categories",
      label: "11. Categories / Service Catalog",
      children: (
        <HowTo
          icon={<AppstoreOutlined />}
          color="#312e81"
          title="Service Catalog setup"
          audience={["Super Admin"]}
          intro="Master lists used by tickets, warranties, customers, and reports."
          steps={[
            <>
              Open <Term>Categories</Term> / <Term>Service Catalog</Term>.
            </>,
            <>
              Use tabs: <Term>Product Categories</Term>, <Term>Issue Types</Term>,{" "}
              <Term>Job Types</Term>, <Term>Customer Categories</Term>,{" "}
              <Term>Customer Types</Term>.
            </>,
            <>
              Add or edit via the drawer. Delete only non-system records.
            </>,
          ]}
          tip="System catalog rows cannot be deleted. Keep names clear — they appear on Create Ticket and reports."
          links={[{ to: "/super-admin/categories", label: "Service Catalog" }]}
          onNavigate={navigate}
        />
      ),
    },
    {
      key: "quotations",
      label: "12. Quotations (full guide)",
      children: (
        <Flex vertical gap={12}>
          <HowTo
            icon={<SolutionOutlined />}
            color="#7c3aed"
            title="Statuses and permissions"
            audience={["Super Admin", "Technician"]}
            intro={
              <>
                Statuses: <Term>Draft</Term>, <Term>Sent</Term>, <Term>Approved</Term>{" "}
                (Accepted), <Term>Rejected</Term>, <Term>Expired</Term>,{" "}
                <Term>Converted</Term>. New quotes always start as <Term>Draft</Term>.
              </>
            }
            steps={[
              <>
                Admin permissions (per user): create, edit, approve, export, or{" "}
                <Term>View only</Term>. System Admins have full access including delete
                and settings.
              </>,
              <>
                Technician permissions (per tech): create, edit, export — all optional.
                Techs only see <Term>their own</Term> quotes.
              </>,
              <>
                Quotes past <Term>Valid Until</Term> can be auto-marked{" "}
                <Term>Expired</Term> by the system.
              </>,
            ]}
            tip="View-only admins can browse (and export if export is still enabled) but cannot create/edit/approve."
            onNavigate={navigate}
          />
          <SectionDivider />
          <HowTo
            icon={<FileTextOutlined />}
            color="#5b21b6"
            title="Create, edit, list, and export"
            audience={["Super Admin", "Technician"]}
            intro="Same form flow for both portals; base path differs by role."
            steps={[
              <>
                Open Quotations list → <Term>New Quotation</Term> (if allowed).
              </>,
              <>
                Fill customer / bill-to, addresses, line items (qty, price, discount, GST,
                warranty), From / sign-off, and terms. Dates use <Term>DD/MM/YYYY</Term>.
              </>,
              <>
                Save as Draft. Edit while permissions allow. Duplicate to clone into a new
                Draft.
              </>,
              <>
                On detail: review totals, comments, attachments; export <Term>PDF</Term>{" "}
                (and Excel when available) if export is allowed.
              </>,
              <>
                Admins can bulk <Term>Mark Sent</Term>. System Admins can bulk delete.
              </>,
            ]}
            tip="Technicians must fill From / sign-off. Admins can autofill From from profile (including designation)."
            links={[
              { to: "/super-admin/quotations", label: "Admin Quotations" },
              { to: "/technician/quotations", label: "Technician Quotations" },
            ]}
            onNavigate={navigate}
          />
          <SectionDivider />
          <HowTo
            icon={<BarChartOutlined />}
            color="#6d28d9"
            title="Dashboard and settings (Admin)"
            audience={["Super Admin", "System Admin for Settings"]}
            intro="Dashboard KPIs and branding/settings improve sales visibility and PDF quality."
            steps={[
              <>
                Open <Term>Quotation Dashboard</Term> for totals, Sent / Approved /
                Expired / Converted, charts, and recent activity.
              </>,
              <>
                System Admins open <Term>Quotation Settings</Term>: company details, GST
                state, bank accounts (up to two), default terms / validity / UOM /
                warranty, and branding (logo, letterhead, footer, signature).
              </>,
              <>
                Customer detail → <Term>Quotations</Term> tab lists quotes for that
                customer.
              </>,
            ]}
            tip="If PDF branding looks wrong, fix Letterhead & Branding in Settings before regenerating the PDF."
            links={[
              { to: "/super-admin/quotations/dashboard", label: "Dashboard" },
              { to: "/super-admin/quotations/settings", label: "Settings" },
            ]}
            onNavigate={navigate}
          />
        </Flex>
      ),
    },
    {
      key: "admins",
      label: "13. Administrators and levels",
      children: (
        <HowTo
          icon={<SettingOutlined />}
          color="#4338ca"
          title="Super Admin users"
          audience={["System Admin"]}
          intro="Manage who can administer the CRM, their level, and quotation permissions."
          steps={[
            <>
              Open <Term>Super Admin</Term> / <Term>Administrators</Term> from Home
              (System Admin tile).
            </>,
            <>
              <Term>Create Admin</Term> or edit an existing user: name, contact, active
              status, <Term>Level 1 / 2 / 3</Term>, and <Term>System Admin</Term> flag.
            </>,
            <>
              On edit (for other users), set quotation flags: create, edit, approve,
              export, and <Term>View only mode</Term>.
            </>,
            <>
              Level 1 unlocks the Expenses home tile for approval work. Designation on the
              profile can appear on quotation sign-off.
            </>,
          ]}
          tip="Grant System Admin carefully — it unlocks Audit Trail, admin management, quotation settings, and delete capabilities."
          links={[
            { to: "/super-admin/admins", label: "Administrators" },
            { to: "/super-admin/admins/create", label: "Create Admin" },
          ]}
          onNavigate={navigate}
        />
      ),
    },
    {
      key: "audit",
      label: "14. Audit Trail",
      children: (
        <HowTo
          icon={<AuditOutlined />}
          color="#475569"
          title="Who did what, and when"
          audience={["System Admin"]}
          intro="Append-only history of important actions across the product."
          steps={[
            <>
              Open <Term>Audit Trail</Term> from Home (System Admin only).
            </>,
            <>
              Filter by action, entity type, actor, and dates; search; open a row for full
              detail.
            </>,
            <>
              Quotation events include create, update, delete, approve, reject, send,
              duplicate, convert, export, settings/branding, comments, attachments, and
              auto-expire.
            </>,
            <>
              Other modules also log tickets, customers, technicians, expenses
              approve/reject, login, and more. Actor type shows <Term>User</Term> vs{" "}
              <Term>Technician</Term>.
            </>,
          ]}
          tip="Use Audit Trail after exports or settings changes to confirm who changed branding or downloaded a quote."
          links={[{ to: "/super-admin/audit-trail", label: "Open Audit Trail" }]}
          onNavigate={navigate}
        />
      ),
    },
    {
      key: "exports",
      label: "15. Exports and uploads",
      children: (
        <HowTo
          icon={<ExportOutlined />}
          color="#0284c8"
          title="What you can download or upload"
          audience={["Super Admin", "Technician"]}
          intro="Most list screens support export. Several flows also accept file uploads."
          steps={[
            <>
              List exports are available on tickets, customers, technicians, warranties,
              expenses, and performance reports (where the Export control is shown).
            </>,
            <>
              Quotations: export <Term>PDF</Term> (and Excel when enabled) from the quote
              detail when you have export permission — exports are audit-logged.
            </>,
            <>
              Uploads: GST certificates (customers), warranty invoices, expense receipts,
              ticket proof photos, quotation branding assets.
            </>,
            <>
              Quotation bulk actions: Mark Sent; System Admin bulk delete. There is no
              Excel bulk-import for customers/technicians.
            </>,
          ]}
          tip="Respect file type and size limits shown on each upload control (for example proof photos JPG/PNG ≤10 MB)."
          onNavigate={navigate}
        />
      ),
    },
    {
      key: "cheatsheet",
      label: "16. Status cheat sheet",
      children: (
        <Flex vertical gap={12}>
          <HowTo
            icon={<CheckCircleOutlined />}
            color="#059669"
            title="Quick status reference"
            audience={["Everyone"]}
            intro="Common lifecycles used across modules."
            steps={[
              <>
                <Term>Tickets:</Term> Pending → Partial Done → Done.
              </>,
              <>
                <Term>Expenses:</Term> Pending → Approved or Rejected (reject reason
                required).
              </>,
              <>
                <Term>Quotations:</Term> Draft → Sent → Approved / Rejected / Expired /
                Converted.
              </>,
              <>
                <Term>Warranty:</Term> Active / Expired / Void.
              </>,
            ]}
            tip="When stuck, check permissions on your user/technician profile, then status rules (for example closed tickets cannot be edited)."
            onNavigate={navigate}
          />
        </Flex>
      ),
    },
  ];
}

export default function HelpAndGuidance() {
  const navigate = useNavigate();
  const role = useSelector((state) => state.auth?.user?.role);
  const backPath = role === "TECHNICIAN" ? "/technician/home" : "/super-admin/home";
  const guides = buildGuides(navigate);
  const items = guides.map((g) => ({
    key: g.key,
    label: (
      <Text strong style={{ fontSize: 15, color: "#0f172a" }}>
        {g.label}
      </Text>
    ),
    children: g.children,
  }));

  return (
    <AppLayout>
      <PageShell
        title="Help & Guidelines"
        subtitle="Complete how-to for every RaccaSupportMi module — calls, customers, quotations, expenses, audit, and more"
        backPath={backPath}
      >
        <Flex vertical gap={10} style={{ marginBottom: 20, maxWidth: 880 }}>
          <Paragraph style={{ marginBottom: 0, color: "#475569" }}>
            Practical guides for Super Admins and Technicians. Each topic explains who
            can use the feature, step-by-step how to do it on the real screens, tips for
            permissions and statuses, and links to jump straight into the app.
          </Paragraph>
          <Flex gap={8} wrap="wrap">
            <Tag color="blue">How to</Tag>
            <Tag color="green">All modules</Tag>
            <Tag color="gold">Admin + Technician</Tag>
            <Tag color="purple">Quotations & Audit</Tag>
            <Tag color="cyan">Permissions & statuses</Tag>
          </Flex>
        </Flex>

        <Collapse
          accordion
          defaultActiveKey={["sign-in"]}
          items={items}
          style={{
            background: "#fff",
            borderRadius: 12,
            border: "1px solid #e8ecf1",
            overflow: "hidden",
          }}
        />
      </PageShell>
    </AppLayout>
  );
}
