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
import warrantyRoutes from "./SuperAdmin/warranty";
import quotationRoutes from "./SuperAdmin/quotation";
import technicianQuotationRoutes from "./Technician/quotation";
import technicianExpenseRoutes from "./Technician/expense";
import technicianProfileRoutes from "./Technician/profile";
import helpRoutes from "./help";
import inventoryRoutes from "./SuperAdmin/inventory";
import technicianInventoryRoutes from "./Technician/inventory";
import purchaseOrderRoutes from "./SuperAdmin/purchaseOrder";
import vendorRoutes from "./SuperAdmin/vendor";
import attendanceRoutes from "./SuperAdmin/attendance";
import branchRoutes from "./SuperAdmin/branch";
import departmentRoutes from "./SuperAdmin/department";
import roleRoutes from "./SuperAdmin/role";
import purchaseEnquiryRoutes from "./SuperAdmin/purchaseEnquiry";
import customerPoRoutes from "./SuperAdmin/customerPo";
import deliveryChallanRoutes from "./SuperAdmin/deliveryChallan";
import technicianDeliveryChallanRoutes from "./Technician/deliveryChallan";
import leaveRoutes from "./SuperAdmin/leave";
import technicianLeaveRoutes from "./Technician/leave";
import technicianAttendanceRoutes from "./Technician/attendance";
import technicianCustomerRoutes from "./Technician/customer";
import technicianVendorRoutes from "./Technician/vendor";
import technicianWarrantyRoutes from "./Technician/warranty";
import technicianPurchaseOrderRoutes from "./Technician/purchaseOrder";
import technicianPurchaseEnquiryRoutes from "./Technician/purchaseEnquiry";
import technicianCustomerPoRoutes from "./Technician/customerPo";
import superAdminSettingsRoutes from "./SuperAdmin/settings";
import technicianSettingsRoutes from "./Technician/settings";
import formRoutes from "./forms";
import leadsPublicRoutes from "./leadsPublic";
import customerPublicRoutes from "./customerPublic";
import superAdminLeadRoutes from "./SuperAdmin/leads";
import technicianLeadRoutes from "./Technician/leads";
import iravyaProcurementRoutes from "./SuperAdmin/iravyaProcurement";

const routes = [
  ...pagesRoutes,
  ...authRoutes,
  ...formRoutes,
  ...leadsPublicRoutes,
  ...customerPublicRoutes,
  ...superAdminHomeRoutes,
  ...technicianHomeRoutes,
  ...superAdminAdminRoutes,
  ...superAdminProfileRoutes,
  ...superAdminServiceRoutes,
  ...superAdminBranchRoutes,
  ...superAdminCustomerRoutes,
  ...superAdminLeadRoutes,
  ...technicianLeadRoutes,
  ...iravyaProcurementRoutes,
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
  ...inventoryRoutes,
  ...technicianInventoryRoutes,
  ...purchaseOrderRoutes,
  ...vendorRoutes,
  ...attendanceRoutes,
  ...branchRoutes,
  ...departmentRoutes,
  ...roleRoutes,
  ...purchaseEnquiryRoutes,
  ...customerPoRoutes,
  ...deliveryChallanRoutes,
  ...technicianDeliveryChallanRoutes,
  ...leaveRoutes,
  ...technicianLeaveRoutes,
  ...technicianAttendanceRoutes,
  ...technicianCustomerRoutes,
  ...technicianVendorRoutes,
  ...technicianWarrantyRoutes,
  ...technicianPurchaseOrderRoutes,
  ...technicianPurchaseEnquiryRoutes,
  ...technicianCustomerPoRoutes,
  ...superAdminSettingsRoutes,
  ...technicianSettingsRoutes,
];

export default routes;
