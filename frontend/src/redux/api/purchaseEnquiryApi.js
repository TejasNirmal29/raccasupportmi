import { baseApi } from "@redux/api/baseApi";

export const purchaseEnquiryApi = baseApi.injectEndpoints({
  overrideExisting: false,
  endpoints: (builder) => ({
    listPurchaseEnquiries: builder.query({
      query: (params) => ({
        url: "/purchase-enquiries",
        method: "GET",
        params,
      }),
      providesTags: (result) =>
        result?.data?.data
          ? [
              ...result.data.data.map(({ id }) => ({
                type: "PurchaseEnquiries",
                id,
              })),
              { type: "PurchaseEnquiries", id: "LIST" },
            ]
          : [{ type: "PurchaseEnquiries", id: "LIST" }],
    }),

    getPurchaseEnquiryById: builder.query({
      query: (id) => ({ url: `/purchase-enquiries/${id}`, method: "GET" }),
      providesTags: (result, error, id) => [{ type: "PurchaseEnquiries", id }],
    }),

    createPurchaseEnquiry: builder.mutation({
      query: (body) => ({ url: "/purchase-enquiries", method: "POST", body }),
      invalidatesTags: [{ type: "PurchaseEnquiries", id: "LIST" }],
    }),

    createPurchaseEnquiryFromQuotation: builder.mutation({
      query: (body) => ({
        url: "/purchase-enquiries/from-quotation",
        method: "POST",
        body,
      }),
      invalidatesTags: (result) => [
        { type: "PurchaseEnquiries", id: "LIST" },
        ...(result?.data?.id
          ? [{ type: "PurchaseEnquiries", id: result.data.id }]
          : []),
        ...(result?.data?.sourceQuotationId
          ? [{ type: "Quotations", id: result.data.sourceQuotationId }]
          : []),
      ],
    }),

    updatePurchaseEnquiry: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/purchase-enquiries/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "PurchaseEnquiries", id },
        { type: "PurchaseEnquiries", id: "LIST" },
      ],
    }),

    deletePurchaseEnquiry: builder.mutation({
      query: (id) => ({
        url: `/purchase-enquiries/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: [{ type: "PurchaseEnquiries", id: "LIST" }],
    }),

    sendPurchaseEnquiry: builder.mutation({
      query: (id) => ({
        url: `/purchase-enquiries/${id}/send`,
        method: "POST",
      }),
      invalidatesTags: (result, error, id) => [
        { type: "PurchaseEnquiries", id },
        { type: "PurchaseEnquiries", id: "LIST" },
      ],
    }),

    closePurchaseEnquiry: builder.mutation({
      query: (id) => ({
        url: `/purchase-enquiries/${id}/close`,
        method: "POST",
      }),
      invalidatesTags: (result, error, id) => [
        { type: "PurchaseEnquiries", id },
        { type: "PurchaseEnquiries", id: "LIST" },
      ],
    }),

    convertPurchaseEnquiry: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/purchase-enquiries/${id}/convert`,
        method: "POST",
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "PurchaseEnquiries", id },
        { type: "PurchaseEnquiries", id: "LIST" },
        { type: "PurchaseOrders", id: "LIST" },
      ],
    }),
  }),
});

export const {
  useListPurchaseEnquiriesQuery,
  useGetPurchaseEnquiryByIdQuery,
  useCreatePurchaseEnquiryMutation,
  useCreatePurchaseEnquiryFromQuotationMutation,
  useUpdatePurchaseEnquiryMutation,
  useDeletePurchaseEnquiryMutation,
  useSendPurchaseEnquiryMutation,
  useClosePurchaseEnquiryMutation,
  useConvertPurchaseEnquiryMutation,
} = purchaseEnquiryApi;
