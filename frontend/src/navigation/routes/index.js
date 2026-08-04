import authRoutes from "./auth";
import pagesRoutes from "./pages";
import superAdminHomeRoutes from "./SuperAdmin/home";
import technicianHomeRoutes from "./Technician/home";
import superAdminAdminRoutes from "./SuperAdmin/admin";
import superAdminProfileRoutes from "./SuperAdmin/profile";
import superAdminExpenseRoutes from "./SuperAdmin/expense";
import superAdminServiceRoutes from "./SuperAdmin/service";
import superAdminBranchRoutes from "./SuperAdmin/technician";
import superAdminCustomerRoutes from "./SuperAdmin/customer";
import superAdminTicketsRoutes from "./SuperAdmin/tickets";
import technicianTicketsRoutes from "./Technician/tickets";
import technicianPerformanceRoutes from "./Technician/performance";
import superAdminReminderRoutes from "./SuperAdmin/reminder";
import superAdminReportRoutes from "./SuperAdmin/report";
import superAdminAuditRoutes from "./SuperAdmin/audit";
import reminderRoutes from "./Technician/reminder";
import warrantyRoutes from "./SuperAdmin/warranty.";
import quotationRoutes from "./SuperAdmin/quotation";
import technicianQuotationRoutes from "./Technician/quotation";
import technicianExpenseRoutes from "./Technician/expense";
import technicianProfileRoutes from "./Technician/profile";
import helpRoutes from "./help";

const routes = [
  ...pagesRoutes,
  ...authRoutes,
  ...superAdminHomeRoutes,
  ...technicianHomeRoutes,
  ...superAdminAdminRoutes,
  ...superAdminProfileRoutes,
  ...superAdminServiceRoutes,
  ...superAdminBranchRoutes,
  ...superAdminCustomerRoutes,
  ...superAdminTicketsRoutes,
  ...technicianTicketsRoutes,
  ...technicianPerformanceRoutes,
  ...superAdminReminderRoutes,
  ...superAdminReportRoutes,
  ...superAdminAuditRoutes,
  ...reminderRoutes,
  ...warrantyRoutes,
  ...quotationRoutes,
  ...technicianQuotationRoutes,
  ...technicianExpenseRoutes,
  ...technicianProfileRoutes,
  ...helpRoutes,
  ...superAdminExpenseRoutes,
];

export default routes;
