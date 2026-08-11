import React from "react";
import { Form, Button } from "antd";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { PageLoading, PageEmpty } from "@components/PageStates";
import ExpenseForm from "@components/ExpenseForm";
import {
  useGetExpenseQuery,
  useUpdateExpenseMutation,
} from "@redux/api/expenseApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { canEditExpense } from "@constants/expenseWorkflow";

const BRAND = "#0f766e";

export default function TechnicianEditExpense() {
  const { id } = useParams();
  const notify = useNotifier();
  const navigate = useNavigate();
  const user = useSelector((s) => s.auth?.user);
  const [form] = Form.useForm();
  const { data: expense, isLoading, isError } = useGetExpenseQuery(id, {
    refetchOnMountOrArgChange: true,
  });
  const [updateExpense, { isLoading: saving }] = useUpdateExpenseMutation();

  const handleSubmit = async (formData) => {
    try {
      await updateExpense({ id, body: formData }).unwrap();
      notify("success", { message: "Expense updated" });
      navigate(`/technician/expenses/${id}`);
    } catch (err) {
      notify("error", {
        message: "Update failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  if (isLoading) {
    return (
      <AppLayout>
        <PageShell title="Edit expense" backPath="/technician/expenses">
          <PageLoading tip="Loading expense…" />
        </PageShell>
      </AppLayout>
    );
  }

  if (isError || !expense) {
    return (
      <AppLayout>
        <PageShell title="Edit expense" backPath="/technician/expenses">
          <PageEmpty
            title="Expense not found"
            actionLabel="Back"
            onAction={() => navigate("/technician/expenses")}
          />
        </PageShell>
      </AppLayout>
    );
  }

  if (!canEditExpense(expense, user)) {
    return (
      <AppLayout>
        <PageShell
          title="Edit expense"
          backPath={`/technician/expenses/${id}`}
        >
          <PageEmpty
            title="Cannot edit this expense"
            description="Only draft or pending-assignee claims can be edited by the submitter or current assignee."
            actionLabel="Back to detail"
            onAction={() => navigate(`/technician/expenses/${id}`)}
          />
        </PageShell>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <PageShell
        title={`Edit ${expense.expenseNo || "expense"}`}
        subtitle="Update amount, details, or add receipts"
        backPath={`/technician/expenses/${id}`}
        extra={
          <Button onClick={() => navigate(`/technician/expenses/${id}`)}>
            Cancel
          </Button>
        }
      >
        <ExpenseForm
          form={form}
          isEdit
          initialExpense={expense}
          cancelPath={`/technician/expenses/${id}`}
          onSubmit={handleSubmit}
          loading={saving}
          primaryColor={BRAND}
          submitLabel="Save changes"
        />
      </PageShell>
    </AppLayout>
  );
}
