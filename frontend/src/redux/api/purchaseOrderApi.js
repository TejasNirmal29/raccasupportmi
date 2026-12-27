// src/redux/api/purchaseOrderApi.js
import { baseApi } from "@redux/api/baseApi";

export const purchaseOrderApi = baseApi.injectEndpoints({
  overrideExisting: false,
  endpoints: (builder) => ({
    listPurchaseOrders: builder.query({
      query: (params) => ({ url: "/purchase-orders", method: "GET", params }),
      providesTags: (result) =>
        result?.data?.data
          ? [
              ...result.data.data.map(({ id }) => ({
                type: "PurchaseOrders",
                id,
              })),
              { type: "PurchaseOrders", id: "LIST" },
            ]
          : [{ type: "PurchaseOrders", id: "LIST" }],
    }),

    getPurchaseOrderById: builder.query({
      query: (id) => ({ url: `/purchase-orders/${id}`, method: "GET" }),
      providesTags: (result, error, id) => [{ type: "PurchaseOrders", id }],
    }),

    createPurchaseOrder: builder.mutation({
      query: (body) => ({ url: "/purchase-orders", method: "POST", body }),
      invalidatesTags: [{ type: "PurchaseOrders", id: "LIST" }],
    }),

    duplicatePurchaseOrder: builder.mutation({
      query: (id) => ({
        url: `/purchase-orders/${id}/duplicate`,
        method: "POST",
      }),
      invalidatesTags: [{ type: "PurchaseOrders", id: "LIST" }],
    }),

    createPurchaseOrderFromQuotation: builder.mutation({
      query: (body) => ({
        url: "/purchase-orders/from-quotation",
        method: "POST",
        body,
      }),
      invalidatesTags: (result, error, body) => [
        { type: "PurchaseOrders", id: "LIST" },
        { type: "Quotations", id: "LIST" },
        { type: "Quotations", id: "STATS" },
        ...(body?.quotationId
          ? [{ type: "Quotations", id: body.quotationId }]
          : []),
      ],
    }),

    updatePurchaseOrder: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/purchase-orders/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "PurchaseOrders", id },
        { type: "PurchaseOrders", id: "LIST" },
      ],
    }),

    deletePurchaseOrder: builder.mutation({
      query: (id) => ({ url: `/purchase-orders/${id}`, method: "DELETE" }),
      invalidatesTags: (result, error, id) => [
        { type: "PurchaseOrders", id },
        { type: "PurchaseOrders", id: "LIST" },
      ],
    }),

    submitPurchaseOrder: builder.mutation({
      query: ({ id, notes }) => ({
        url: `/purchase-orders/${id}/submit`,
        method: "POST",
        body: { notes },
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "PurchaseOrders", id },
        { type: "PurchaseOrders", id: "LIST" },
      ],
    }),

    approvePurchaseOrder: builder.mutation({
      query: ({ id, notes }) => ({
        url: `/purchase-orders/${id}/approve`,
        method: "POST",
        body: { notes },
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "PurchaseOrders", id },
        { type: "PurchaseOrders", id: "LIST" },
      ],
    }),

    rejectPurchaseOrder: builder.mutation({
      query: ({ id, notes }) => ({
        url: `/purchase-orders/${id}/reject`,
        method: "POST",
        body: { notes },
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "PurchaseOrders", id },
        { type: "PurchaseOrders", id: "LIST" },
      ],
    }),

    receivePurchaseOrder: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/purchase-orders/${id}/receive`,
        method: "POST",
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "PurchaseOrders", id },
        { type: "PurchaseOrders", id: "LIST" },
        { type: "InventoryItems", id: "LIST" },
      ],
    }),

    // ── Vendors ─────────────────────────────────────────────────────────────
    listVendors: builder.query({
      query: (params) => ({
        url: "/purchase-orders/vendors",
        method: "GET",
        params,
      }),
      providesTags: (result) =>
        result?.data?.data
          ? [
              ...result.data.data.map(({ id }) => ({ type: "Vendors", id })),
              { type: "Vendors", id: "LIST" },
            ]
          : [{ type: "Vendors", id: "LIST" }],
    }),

    getVendorById: builder.query({
      query: (id) => ({ url: `/purchase-orders/vendors/${id}`, method: "GET" }),
      providesTags: (result, error, id) => [{ type: "Vendors", id }],
    }),

    createVendor: builder.mutation({
      query: (body) => ({
        url: "/purchase-orders/vendors",
        method: "POST",
        body,
      }),
      invalidatesTags: [{ type: "Vendors", id: "LIST" }],
    }),

    updateVendor: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/purchase-orders/vendors/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "Vendors", id },
        { type: "Vendors", id: "LIST" },
      ],
    }),

    deleteVendor: builder.mutation({
      query: (id) => ({
        url: `/purchase-orders/vendors/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: (result, error, id) => [
        { type: "Vendors", id },
        { type: "Vendors", id: "LIST" },
      ],
    }),

    exportPurchaseOrderPdf: builder.query({
      query: (id) => ({
        url: `/purchase-orders/${id}/export/pdf`,
        method: "GET",
        responseType: "blob",
      }),
    }),

    getPurchaseOrderTermsSettings: builder.query({
      query: () => ({ url: "/purchase-orders/terms-settings", method: "GET" }),
      providesTags: [{ type: "PurchaseOrders", id: "TERMS_SETTINGS" }],
    }),

    updatePurchaseOrderTermsSettings: builder.mutation({
      query: (body) => ({
        url: "/purchase-orders/terms-settings",
        method: "PATCH",
        body,
      }),
      invalidatesTags: [{ type: "PurchaseOrders", id: "TERMS_SETTINGS" }],
    }),
  }),
});

export const {
  useListPurchaseOrdersQuery,
  useGetPurchaseOrderByIdQuery,
  useCreatePurchaseOrderMutation,
  useDuplicatePurchaseOrderMutation,
  useCreatePurchaseOrderFromQuotationMutation,
  useUpdatePurchaseOrderMutation,
  useDeletePurchaseOrderMutation,
  useSubmitPurchaseOrderMutation,
  useApprovePurchaseOrderMutation,
  useRejectPurchaseOrderMutation,
  useReceivePurchaseOrderMutation,
  useListVendorsQuery,
  useGetVendorByIdQuery,
  useCreateVendorMutation,
  useUpdateVendorMutation,
  useDeleteVendorMutation,
  useLazyExportPurchaseOrderPdfQuery,
  useGetPurchaseOrderTermsSettingsQuery,
  useUpdatePurchaseOrderTermsSettingsMutation,
} = purchaseOrderApi;
