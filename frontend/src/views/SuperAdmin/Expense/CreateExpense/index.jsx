// src/views/SuperAdmin/Expenses/AdminCreateExpense.jsx
//
// No categories prop — ExpenseForm uses EXPENSE_CATEGORIES internally.
// No primaryColor prop — ExpenseForm has its own default; pass only to override.

import React from "react";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import ExpenseForm from "@components/ExpenseForm";
import { useCreateExpenseMutation } from "@redux/api/expenseApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { useBranch } from "@contexts/BranchContext";

const BRAND = "#1a3a70";

export default function AdminCreateExpense() {
  const notify = useNotifier();
  const { createBranchId } = useBranch();
  const [createExpense, { isLoading }] = useCreateExpenseMutation();

  const handleSubmit = async (formData) => {
    try {
      await createExpense(formData).unwrap();
      notify("success", {
        message: "Expense Recorded",
        description: "Internal expense submitted and is now pending review.",
      });
    } catch (err) {
      notify("error", {
        message: "Submission Failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  return (
    <AppLayout>
      <PageShell
        title="Submit Admin Expense"
        subtitle="Log an internal operational expense with receipts and pre-approval details"
        backPath="/super-admin/expenses"
      >
        <ExpenseForm
          onSubmit={handleSubmit}
          loading={isLoading}
          primaryColor={BRAND}
          submitLabel="Submit Admin Expense"
          branchId={createBranchId || undefined}
        />
      </PageShell>
    </AppLayout>
  );
}
