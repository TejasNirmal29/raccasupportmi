import { Router } from "express";
import authRouter from "@/modules/auth/router.mts";
import adminRouter from "@/modules/admins/router.mts";
import ticketRouter from "@/modules/tickets/router.mts";
import serviceRouter from "@/modules/services/router.mts";
import technicianRouter from "@/modules/technician/router.mts";
import CustomerRouter from "@/modules/customer/router.mts";
import uploadRoter from "@/modules/uploads/router.mts";
import notificationsRouter from "@/modules/notifications/router.mts";
import reportsRouter from "@/modules/reports/router.mts";
import reminderRouter from "@/modules/reminders/router.mts";
const routes: Record<string, Router> = {
  auth: authRouter,
  admins: adminRouter,
  tickets: ticketRouter,
  services: serviceRouter,
  technicians: technicianRouter,
  customers: CustomerRouter,
  uploads: uploadRoter,
  notifications: notificationsRouter,
  reminders: notificationsRouter,
  reports: reportsRouter,
  reminder: reminderRouter,
};

export default routes;
