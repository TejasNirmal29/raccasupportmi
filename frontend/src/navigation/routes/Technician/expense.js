import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const technicianExpenseRoutes = [
  {
    path: "/technician/expenses",
    component: lazy(() => import("@views/Technician/Expense")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "EXPENSES",
    moduleAction: "view",
  },
  {
    path: "/technician/expenses/create",
    component: lazy(() => import("@views/Technician/Expense/CreateExpense")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "EXPENSES",
    moduleAction: "create",
  },
  {
    path: "/technician/expenses/:id/edit",
    component: lazy(() => import("@views/Technician/Expense/EditExpense")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "EXPENSES",
    moduleAction: "view",
  },
  {
    path: "/technician/expenses/:id",
    component: lazy(() => import("@views/Technician/Expense/Technicianexpenseview")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
    module: "EXPENSES",
    moduleAction: "view",
  },
];

export default technicianExpenseRoutes;
