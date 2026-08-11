// src/views/Technician/Expenses/TechnicianCreateExpense.jsx

import React from "react";
import { Form } from "antd";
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
  const [form] = Form.useForm();
  const [createExpense, { isLoading }] = useCreateExpenseMutation();
  const navigate = useNavigate();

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
          message: "Expense Submitted",
          description:
            "Routed to the first person you selected. System Admin final-approves, then Accounts or SA pay-close.",
        });
      }
      form.resetFields();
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
        subtitle="Choose first reviewer; System Admin gives final approval, then payment"
        backPath="/technician/expenses"
      >
        <ExpenseForm
          form={form}
          allowDraft
          cancelPath="/technician/expenses"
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
