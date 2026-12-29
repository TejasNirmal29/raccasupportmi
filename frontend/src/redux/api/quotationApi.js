import { baseApi } from "@redux/api/baseApi";

export const quotationApi = baseApi.injectEndpoints({
  overrideExisting: false,
  endpoints: (builder) => ({
    listQuotations: builder.query({
      query: (params) => ({ url: "/quotations", method: "GET", params }),
      providesTags: (result) =>
        result?.data?.data
          ? [
              ...result.data.data.map(({ id }) => ({ type: "Quotations", id })),
              { type: "Quotations", id: "LIST" },
            ]
          : [{ type: "Quotations", id: "LIST" }],
    }),

    getQuotationStats: builder.query({
      query: (params) => ({ url: "/quotations/stats", method: "GET", params }),
      providesTags: [{ type: "Quotations", id: "STATS" }],
    }),

    getQuotationById: builder.query({
      query: (id) => ({ url: `/quotations/${id}`, method: "GET" }),
      providesTags: (result, error, id) => [{ type: "Quotations", id }],
    }),

    getProductSourcingNotes: builder.query({
      query: ({ productId, branchId, excludeQuotationId }) => ({
        url: `/quotations/products/${productId}/sourcing-notes`,
        method: "GET",
        params: {
          ...(branchId ? { branchId } : {}),
          ...(excludeQuotationId ? { excludeQuotationId } : {}),
        },
      }),
      providesTags: (result, error, { productId }) => [
        { type: "ProductSourcingNotes", id: productId },
      ],
    }),

    getQuotationSettings: builder.query({
      query: () => ({ url: "/quotations/settings", method: "GET" }),
      providesTags: [{ type: "QuotationSettings", id: "DEFAULT" }],
    }),

    updateQuotationSettings: builder.mutation({
      query: (body) => ({ url: "/quotations/settings", method: "PATCH", body }),
      invalidatesTags: [{ type: "QuotationSettings", id: "DEFAULT" }],
    }),

    uploadQuotationBranding: builder.mutation({
      query: ({ slot, file }) => {
        const formData = new FormData();
        formData.append("file", file);
        return {
          url: `/quotations/settings/branding/${slot}`,
          method: "POST",
          body: formData,
        };
      },
      invalidatesTags: [{ type: "QuotationSettings", id: "DEFAULT" }],
    }),

    removeQuotationBranding: builder.mutation({
      query: (slot) => ({
        url: `/quotations/settings/branding/${slot}`,
        method: "DELETE",
      }),
      invalidatesTags: [{ type: "QuotationSettings", id: "DEFAULT" }],
    }),

    createQuotation: builder.mutation({
      query: (body) => ({ url: "/quotations", method: "POST", body }),
      invalidatesTags: (result) => [
        { type: "Quotations", id: "LIST" },
        { type: "Quotations", id: "STATS" },
        { type: "ProductSourcingNotes" },
        ...(result?.data?.id
          ? [{ type: "Quotations", id: result.data.id }]
          : []),
      ],
    }),

    updateQuotation: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/quotations/${id}`, method: "PATCH", body }),
      invalidatesTags: (r, e, { id }) => [
        { type: "Quotations", id: "LIST" },
        { type: "Quotations", id: "STATS" },
        { type: "ProductSourcingNotes" },
        { type: "Quotations", id },
        { type: "Quotations", id: `timeline-${id}` },
        { type: "Quotations", id: `history-${id}` },
        { type: "PurchaseEnquiries", id: "LIST" },
      ],
    }),

    rescheduleQuotationFollowUp: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/quotations/${id}/follow-up/reschedule`,
        method: "POST",
        body,
      }),
      invalidatesTags: (r, e, { id }) => [
        { type: "Quotations", id },
        { type: "Quotations", id: "LIST" },
        { type: "Quotations", id: `history-${id}` },
      ],
    }),

    closeQuotationFromFollowUp: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/quotations/${id}/follow-up/close`,
        method: "POST",
        body,
      }),
      invalidatesTags: (r, e, { id }) => [
        { type: "Quotations", id },
        { type: "Quotations", id: "LIST" },
        { type: "Quotations", id: "STATS" },
        { type: "Quotations", id: `history-${id}` },
      ],
    }),

    deleteQuotation: builder.mutation({
      query: (id) => ({ url: `/quotations/${id}`, method: "DELETE" }),
      invalidatesTags: [{ type: "Quotations", id: "LIST" }, { type: "Quotations", id: "STATS" }],
    }),

    duplicateQuotation: builder.mutation({
      query: (id) => ({ url: `/quotations/${id}/duplicate`, method: "POST" }),
      invalidatesTags: [{ type: "Quotations", id: "LIST" }, { type: "Quotations", id: "STATS" }],
    }),

    bulkUpdateQuotationStatus: builder.mutation({
      query: (body) => ({ url: "/quotations/bulk/status", method: "POST", body }),
      invalidatesTags: (r, e, { ids }) => [
        { type: "Quotations", id: "LIST" },
        { type: "Quotations", id: "STATS" },
        { type: "PurchaseEnquiries", id: "LIST" },
        ...(Array.isArray(ids)
          ? ids.map((id) => ({ type: "Quotations", id }))
          : []),
      ],
    }),

    bulkDeleteQuotations: builder.mutation({
      query: (body) => ({ url: "/quotations/bulk/delete", method: "POST", body }),
      invalidatesTags: [{ type: "Quotations", id: "LIST" }, { type: "Quotations", id: "STATS" }],
    }),

    submitQuotationForApproval: builder.mutation({
      query: ({ id, notes }) => ({
        url: `/quotations/${id}/submit-for-approval`,
        method: "POST",
        body: { notes },
      }),
      invalidatesTags: (r, e, { id }) => [
        { type: "Quotations", id },
        { type: "Quotations", id: "LIST" },
        { type: "Quotations", id: "STATS" },
        { type: "Quotations", id: `timeline-${id}` },
        { type: "Quotations", id: `history-${id}` },
      ],
    }),

    approveQuotation: builder.mutation({
      query: ({ id, notes }) => ({
        url: `/quotations/${id}/approve`,
        method: "POST",
        body: { notes },
      }),
      invalidatesTags: (r, e, { id }) => [
        { type: "Quotations", id },
        { type: "Quotations", id: "LIST" },
        { type: "Quotations", id: "STATS" },
        { type: "Quotations", id: `timeline-${id}` },
        { type: "Quotations", id: `history-${id}` },
      ],
    }),

    rejectQuotation: builder.mutation({
      query: ({ id, notes }) => ({
        url: `/quotations/${id}/reject`,
        method: "POST",
        body: { notes },
      }),
      invalidatesTags: (r, e, { id }) => [
        { type: "Quotations", id },
        { type: "Quotations", id: "LIST" },
        { type: "Quotations", id: "STATS" },
        { type: "Quotations", id: `timeline-${id}` },
        { type: "Quotations", id: `history-${id}` },
      ],
    }),

    // Future: wire to POST /quotations/:id/send-email when Send Email UI is added.
    // sendQuotationEmail: builder.mutation({
    //   query: ({ id, ...body }) => ({
    //     url: `/quotations/${id}/send-email`,
    //     method: "POST",
    //     body,
    //   }),
    //   invalidatesTags: (r, e, { id }) => [{ type: "Quotations", id }],
    // }),

    getQuotationComments: builder.query({
      query: (id) => ({ url: `/quotations/${id}/comments`, method: "GET" }),
      providesTags: (r, e, id) => [{ type: "Quotations", id: `comments-${id}` }],
    }),

    addQuotationComment: builder.mutation({
      query: ({ id, body }) => ({
        url: `/quotations/${id}/comments`,
        method: "POST",
        body: { body },
      }),
      invalidatesTags: (r, e, { id }) => [{ type: "Quotations", id: `comments-${id}` }],
    }),

    getQuotationHistory: builder.query({
      query: (id) => ({ url: `/quotations/${id}/history`, method: "GET" }),
      providesTags: (r, e, id) => [{ type: "Quotations", id: `history-${id}` }],
    }),

    getQuotationTimeline: builder.query({
      query: (id) => ({ url: `/quotations/${id}/timeline`, method: "GET" }),
      providesTags: (r, e, id) => [
        { type: "Quotations", id: `timeline-${id}` },
        { type: "Quotations", id: `history-${id}` },
      ],
    }),

    getQuotationVersionSnapshot: builder.query({
      query: ({ id, versionId }) => ({
        url: `/quotations/${id}/versions/${versionId}`,
        method: "GET",
      }),
    }),

    getQuotationAttachments: builder.query({
      query: (id) => ({ url: `/quotations/${id}/attachments`, method: "GET" }),
      providesTags: (r, e, id) => [{ type: "Quotations", id: `attachments-${id}` }],
    }),

    exportQuotationPdf: builder.query({
      query: ({ id, documentType = "PROFORMA_INVOICE" }) => ({
        url: `/quotations/${id}/export/pdf`,
        method: "GET",
        params: { documentType },
        responseType: "blob",
      }),
    }),

    exportQuotationExcel: builder.query({
      query: ({ id, columns = [] }) => ({
        url: `/quotations/${id}/export/excel`,
        method: "GET",
        params: columns.length ? { columns: columns.join(",") } : undefined,
        responseType: "blob",
      }),
    }),

    exportQuotationProductsExcel: builder.query({
      query: (id) => ({
        url: `/quotations/${id}/export/excel/products`,
        method: "GET",
        responseType: "blob",
      }),
    }),
  }),
});

export const {
  useListQuotationsQuery,
  useGetQuotationStatsQuery,
  useGetQuotationByIdQuery,
  useGetProductSourcingNotesQuery,
  useGetQuotationSettingsQuery,
  useUpdateQuotationSettingsMutation,
  useUploadQuotationBrandingMutation,
  useRemoveQuotationBrandingMutation,
  useCreateQuotationMutation,
  useUpdateQuotationMutation,
  useRescheduleQuotationFollowUpMutation,
  useCloseQuotationFromFollowUpMutation,
  useDeleteQuotationMutation,
  useDuplicateQuotationMutation,
  useBulkUpdateQuotationStatusMutation,
  useBulkDeleteQuotationsMutation,
  useSubmitQuotationForApprovalMutation,
  useApproveQuotationMutation,
  useRejectQuotationMutation,
  useGetQuotationCommentsQuery,
  useAddQuotationCommentMutation,
  useGetQuotationHistoryQuery,
  useGetQuotationTimelineQuery,
  useLazyGetQuotationVersionSnapshotQuery,
  useGetQuotationAttachmentsQuery,
  useLazyExportQuotationPdfQuery,
  useLazyExportQuotationExcelQuery,
  useLazyExportQuotationProductsExcelQuery,
} = quotationApi;
