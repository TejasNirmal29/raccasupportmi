// src/views/Technician/Expenses/TechnicianCreateExpense.jsx

import React from "react";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import ExpenseForm from "@components/ExpenseForm";
import { useCreateExpenseMutation } from "@redux/api/expenseApi";
import { useNotifier } from "@components/NotificationProvider";
import { useNavigate } from "react-router-dom";
import Helpers from "@helpers/common";
import { useBranch } from "@contexts/BranchContext";

const BRAND = "#0f766e";

export default function TechnicianCreateExpense() {
  const notify = useNotifier();
  const { createBranchId } = useBranch();
  const [createExpense, { isLoading }] = useCreateExpenseMutation();
  const navigate = useNavigate();

  const handleSubmit = async (formData) => {
    try {
      await createExpense(formData).unwrap();
      notify("success", {
        message: "Expense Submitted",
        description: "Your expense is pending Level 1 admin review.",
      });
      navigate("/technician/expenses");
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
        title="Submit Expense"
        subtitle="Log your work-related expense with receipts and pre-approval details"
        backPath="/technician/expenses"
      >
        <ExpenseForm
          onSubmit={handleSubmit}
          loading={isLoading}
          primaryColor={BRAND}
          submitLabel="Submit Expense"
          branchId={createBranchId || undefined}
        />
      </PageShell>
    </AppLayout>
  );
}
