// src/redux/api/expenseApi.ts (or wherever your API slices are located)

import { baseApi } from "@redux/api/baseApi";

export const expenseApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // GET /expenses/approval-admin-options
    getApprovalAdminOptions: builder.query({
      query: () => ({
        url: "/expenses/approval-admin-options",
        method: "GET",
      }),
      providesTags: [{ type: "Expenses", id: "OPTIONS" }],
    }),

    // GET /expenses/my
    listMyExpenses: builder.query({
      query: (params) => ({
        url: "/expenses/my",
        method: "GET",
        params,
      }),
      providesTags: ["Expenses"],
    }),

    // GET /expenses
    listAllExpenses: builder.query({
      query: (params) => ({
        url: "/expenses",
        method: "GET",
        params,
      }),
      providesTags: ["Expenses"],
    }),

    // GET /expenses/:id
    getExpense: builder.query({
      query: (id) => `/expenses/${id}`,
      // Adjust transformResponse if your backend wrapper structure differs
      transformResponse: (response) => response.data || response,
      providesTags: (result, error, id) => [{ type: "Expenses", id }],
    }),

    // POST /expenses
    createExpense: builder.mutation({
      // Note: 'body' might be FormData here due to receiptUploadMiddleware
      query: (body) => ({
        url: "/expenses",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Expenses"],
    }),

    // PATCH /expenses/:id
    updateExpense: builder.mutation({
      // Note: 'payload' might be FormData here due to receiptUploadMiddleware
      query: ({ id, ...payload }) => ({
        url: `/expenses/${id}`,
        method: "PATCH",
        body: payload,
      }),
      invalidatesTags: (result, error, { id }) => [
        "Expenses",
        { type: "Expenses", id },
      ],
    }),

    // PATCH /expenses/:id/approve
    approveExpense: builder.mutation({
      query: ({ id, ...payload }) => ({
        url: `/expenses/${id}/approve`,
        method: "PATCH",
        body: payload,
      }),
      invalidatesTags: (result, error, { id }) => [
        "Expenses",
        { type: "Expenses", id },
      ],
    }),

    // PATCH /expenses/:id/reject (alias via approval endpoint payload)
    rejectExpense: builder.mutation({
      query: ({ id, rejectionReason }) => ({
        url: `/expenses/${id}/approve`,
        method: "PATCH",
        body: {
          status: "REJECTED",
          rejectionReason,
        },
      }),
      invalidatesTags: (result, error, { id }) => [
        "Expenses",
        { type: "Expenses", id },
      ],
    }),

    // DELETE /expenses/:id
    deleteExpense: builder.mutation({
      query: (id) => ({
        url: `/expenses/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Expenses"],
    }),

    // ── Export ────────────────────────────────────────────────────────────────
    // GET /expenses/export/excel | csv | pdf
    exportExpenses: builder.query({
      query: ({ format, ...params }) => ({
        url: `/expenses/export/${format}`,
        method: "GET",
        params,
        responseType: "blob",
      }),
    }),
  }),
});

export const {
  useGetApprovalAdminOptionsQuery,
  useListMyExpensesQuery,
  useListAllExpensesQuery,
  useGetExpenseQuery,
  useCreateExpenseMutation,
  useUpdateExpenseMutation,
  useApproveExpenseMutation,
  useRejectExpenseMutation,
  useDeleteExpenseMutation,
  useExportExpensesQuery,
} = expenseApi;
