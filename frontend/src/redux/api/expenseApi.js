// src/redux/api/expenseApi.js

import { baseApi } from "@redux/api/baseApi";

function listTags(result) {
  const page = result?.data?.data ?? result?.data ?? [];
  const items = Array.isArray(page) ? page : [];
  return [
    { type: "Expenses", id: "LIST" },
    ...items.map((row) => ({ type: "Expenses", id: row.id })),
  ];
}

function mutationTags(_result, _error, arg) {
  const id = typeof arg === "string" ? arg : arg?.id;
  return [
    { type: "Expenses", id: "LIST" },
    ...(id ? [{ type: "Expenses", id }] : []),
    { type: "UnreadCount" },
    { type: "NotificationCount" },
    { type: "Notifications", id: "LIST" },
  ];
}

export const expenseApi = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    getApprovalAdminOptions: builder.query({
      query: () => ({
        url: "/expenses/approval-admin-options",
        method: "GET",
      }),
      providesTags: [{ type: "Expenses", id: "OPTIONS" }],
    }),

    searchExpenseAssignees: builder.query({
      query: (params) => ({
        url: "/expenses/assignee-options",
        method: "GET",
        params,
      }),
    }),

    listMyExpenses: builder.query({
      query: (params) => ({
        url: "/expenses/my",
        method: "GET",
        params,
      }),
      providesTags: listTags,
      refetchOnMountOrArgChange: true,
    }),

    listAllExpenses: builder.query({
      query: (params) => ({
        url: "/expenses",
        method: "GET",
        params,
      }),
      providesTags: listTags,
      refetchOnMountOrArgChange: true,
    }),

    getExpense: builder.query({
      query: (id) => `/expenses/${id}`,
      transformResponse: (response) => response.data || response,
      providesTags: (result, error, id) => [
        { type: "Expenses", id },
        { type: "Expenses", id: "LIST" },
      ],
    }),

    createExpense: builder.mutation({
      query: (body) => ({
        url: "/expenses",
        method: "POST",
        body,
      }),
      invalidatesTags: mutationTags,
    }),

    updateExpense: builder.mutation({
      query: ({ id, body }) => ({
        url: `/expenses/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: mutationTags,
    }),

    submitExpense: builder.mutation({
      query: ({ id, ...payload }) => ({
        url: `/expenses/${id}/submit`,
        method: "POST",
        body: payload,
      }),
      invalidatesTags: mutationTags,
    }),

    cancelExpense: builder.mutation({
      query: (id) => ({
        url: `/expenses/${id}/cancel`,
        method: "POST",
      }),
      invalidatesTags: mutationTags,
    }),

    acceptExpense: builder.mutation({
      query: ({ id, ...payload }) => ({
        url: `/expenses/${id}/accept`,
        method: "POST",
        body: payload,
      }),
      invalidatesTags: mutationTags,
    }),

    forwardExpense: builder.mutation({
      query: ({ id, ...payload }) => ({
        url: `/expenses/${id}/forward`,
        method: "POST",
        body: payload,
      }),
      invalidatesTags: mutationTags,
    }),

    rejectReviewExpense: builder.mutation({
      query: ({ id, ...payload }) => ({
        url: `/expenses/${id}/reject-review`,
        method: "POST",
        body: payload,
      }),
      invalidatesTags: mutationTags,
    }),

    finalApproveExpense: builder.mutation({
      query: ({ id, ...payload }) => ({
        url: `/expenses/${id}/final-approve`,
        method: "POST",
        body: payload,
      }),
      invalidatesTags: mutationTags,
    }),

    paymentCloseExpense: builder.mutation({
      query: ({ id, ...payload }) => ({
        url: `/expenses/${id}/payment-close`,
        method: "POST",
        body: payload,
      }),
      invalidatesTags: mutationTags,
    }),

    assignPaymentExpense: builder.mutation({
      query: ({ id, ...payload }) => ({
        url: `/expenses/${id}/assign-payment`,
        method: "POST",
        body: payload,
      }),
      invalidatesTags: mutationTags,
    }),

    sendExpenseToSa: builder.mutation({
      query: ({ id, ...payload }) => ({
        url: `/expenses/${id}/send-to-sa`,
        method: "POST",
        body: payload,
      }),
      invalidatesTags: mutationTags,
    }),

    cancelCloseExpense: builder.mutation({
      query: ({ id, ...payload }) => ({
        url: `/expenses/${id}/cancel-close`,
        method: "POST",
        body: payload,
      }),
      invalidatesTags: mutationTags,
    }),

    addExpenseComment: builder.mutation({
      query: ({ id, body }) => ({
        url: `/expenses/${id}/comments`,
        method: "POST",
        body: { body },
      }),
      invalidatesTags: mutationTags,
    }),

    addExpenseAttachments: builder.mutation({
      query: ({ id, formData }) => ({
        url: `/expenses/${id}/attachments`,
        method: "POST",
        body: formData,
      }),
      invalidatesTags: mutationTags,
    }),

    deleteExpense: builder.mutation({
      query: (id) => ({
        url: `/expenses/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: mutationTags,
    }),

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
  useSearchExpenseAssigneesQuery,
  useLazySearchExpenseAssigneesQuery,
  useListMyExpensesQuery,
  useListAllExpensesQuery,
  useGetExpenseQuery,
  useCreateExpenseMutation,
  useUpdateExpenseMutation,
  useSubmitExpenseMutation,
  useCancelExpenseMutation,
  useAcceptExpenseMutation,
  useForwardExpenseMutation,
  useRejectReviewExpenseMutation,
  useFinalApproveExpenseMutation,
  usePaymentCloseExpenseMutation,
  useAssignPaymentExpenseMutation,
  useSendExpenseToSaMutation,
  useCancelCloseExpenseMutation,
  useAddExpenseCommentMutation,
  useAddExpenseAttachmentsMutation,
  useDeleteExpenseMutation,
  useExportExpensesQuery,
} = expenseApi;
