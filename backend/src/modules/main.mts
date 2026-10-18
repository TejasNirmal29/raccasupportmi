import { Router } from "express";
import authRouter from "@/modules/auth/router.mts";
import adminRouter from "@/modules/admins/router.mts";
import ticketRouter from "@/modules/tickets/router.mts";
import technicianRouter from "@/modules/technician/router.mts";
import customerRouter from "@/modules/customer/router.mts";
import uploadRouter from "@/modules/uploads/router.mts";
import notificationsRouter from "@/modules/notifications/router.mts";
import reportsRouter from "@/modules/reports/router.mts";
import reminderRouter from "@/modules/reminders/router.mts";
import warrantyRouter from "@/modules/warranty/router.mts";
import expenseRouter from "@/modules/expense/router.mts";
import auditRouter from "@/modules/audit/router.mts";
import quotationRouter from "@/modules/quotations/router.mts";
import BulkCustomer from "@/modules/BulkCustomer/router.mts";
import branchRouter from "@/modules/branches/router.mts";
import inventoryRouter from "@/modules/inventory/router.mts";
import purchaseOrderRouter from "@/modules/purchase-orders/router.mts";
import departmentRouter from "@/modules/departments/router.mts";
import orgRoleRouter from "@/modules/org-roles/router.mts";
import purchaseEnquiryRouter from "@/modules/purchase-enquiries/router.mts";
import customerPoRouter from "@/modules/customer-pos/router.mts";
import deliveryChallanRouter from "@/modules/delivery-challans/router.mts";
import leaveRouter from "@/modules/leave/router.mts";
import hrFormRouter from "@/modules/hr-forms/router.mts";
import attendanceRouter from "@/modules/attendance/router.mts";
import leadRouter from "@/modules/leads/router.mts";
import iravyaProcurementRouter from "@/modules/iravya-procurement/router.mts";
import {
  productCategoryRouter,
  customerCategoryRouter,
  customerTypeRouter,
} from "@/modules/services/router.mts";

const routes: Record<string, Router> = {
  warranty: warrantyRouter,
  auth: authRouter,
  admins: adminRouter,
  tickets: ticketRouter,
  technicians: technicianRouter,
  customers: customerRouter,
  uploads: uploadRouter,
  notifications: notificationsRouter,
  reminders: reminderRouter,
  reports: reportsRouter,
  expenses: expenseRouter,
  audit: auditRouter,
  quotations: quotationRouter,
  branches: branchRouter,
  inventory: inventoryRouter,
  "purchase-orders": purchaseOrderRouter,
  departments: departmentRouter,
  "org-roles": orgRoleRouter,
  "purchase-enquiries": purchaseEnquiryRouter,
  "customer-pos": customerPoRouter,
  "delivery-challans": deliveryChallanRouter,
  leave: leaveRouter,
  attendance: attendanceRouter,
  "hr-forms": hrFormRouter,
  leads: leadRouter,
  "iravya-procurement": iravyaProcurementRouter,
  productCategories: productCategoryRouter,
  customerCategories: customerCategoryRouter,
  customerTypes: customerTypeRouter,
  bulkCustomers: BulkCustomer,
};

export default routes;
