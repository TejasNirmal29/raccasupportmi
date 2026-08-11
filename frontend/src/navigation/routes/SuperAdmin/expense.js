import { lazyPage as lazy } from "./../../lazyPage.js";
import Constants from "@constants";

const expenseRoutes = [
  {
    path: "/super-admin/expenses",
    component: lazy(() => import("@views/SuperAdmin/Expense")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "EXPENSES",
    moduleAction: "view",
  },
  {
    path: "/super-admin/expenses/create",
    component: lazy(() => import("@views/SuperAdmin/Expense/CreateExpense")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "EXPENSES",
    moduleAction: "create",
  },
  {
    path: "/super-admin/expenses/add",
    component: lazy(() => import("@views/SuperAdmin/Expense/CreateExpense")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "EXPENSES",
    moduleAction: "create",
  },
  {
    path: "/super-admin/expenses/:id/edit",
    component: lazy(() => import("@views/SuperAdmin/Expense/EditExpense")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "EXPENSES",
    moduleAction: "view",
  },
  {
    path: "/super-admin/expenses/:id",
    component: lazy(() => import("@views/SuperAdmin/Expense/ExpenseDetail")),
    protected: true,
    role: Constants.Role.SUPER_ADMIN,
    module: "EXPENSES",
    moduleAction: "view",
  },
];

export default expenseRoutes;
