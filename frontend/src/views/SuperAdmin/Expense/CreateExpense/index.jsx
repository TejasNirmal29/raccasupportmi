// src/views/SuperAdmin/Expenses/AdminCreateExpense.jsx
//
// No categories prop — ExpenseForm uses EXPENSE_CATEGORIES internally.
// No primaryColor prop — ExpenseForm has its own default; pass only to override.

import React from "react";
import { Form } from "antd";
import { useNavigate } from "react-router-dom";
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
  const navigate = useNavigate();
  const { createBranchId } = useBranch();
  const [form] = Form.useForm();
  const [createExpense, { isLoading }] = useCreateExpenseMutation();

  const handleSubmit = async (formData, { asDraft } = {}) => {
    try {
      await createExpense(formData).unwrap();
      if (asDraft) {
        notify("success", {
          message: "Draft saved",
          description: "You can open it from the expense list and submit later.",
        });
      } else {
        notify("success", {
          message: "Expense Recorded",
          description:
            "Routed to the first person you selected. System Admin final-approves, then Accounts or SA pay-close.",
        });
      }
      form.resetFields();
      navigate("/super-admin/expenses");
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
        subtitle="Choose first reviewer; System Admin gives final approval, then payment"
        backPath="/super-admin/expenses"
      >
        <ExpenseForm
          form={form}
          allowDraft
          cancelPath="/super-admin/expenses"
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
