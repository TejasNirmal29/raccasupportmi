import { lazy } from "react";
import Constants from "@constants";

const technicianExpenseRoutes = [
  {
    path: "/technician/expenses",
    component: lazy(() => import("@views/Technician/Expense")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
  },
  {
    path: "/technician/expenses/create",
    component: lazy(() => import("@views/Technician/Expense/CreateExpense")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
  },
  {
    path: "/technician/expenses/:id",
    component: lazy(() => import("@views/Technician/Expense/Technicianexpenseview")),
    protected: true,
    role: Constants.Role.TECHNICIAN,
  }
];

export default technicianExpenseRoutes;
