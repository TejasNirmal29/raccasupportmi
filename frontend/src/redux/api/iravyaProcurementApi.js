import { baseApi } from "@redux/api/baseApi";

export const iravyaProcurementApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    listIravyaProcurementRequests: builder.query({
      query: () => ({ url: "/iravya-procurement" }),
      providesTags: (result) => [
        ...(result?.data ?? []).map(({ id }) => ({ type: "IravyaProcurement", id })),
        { type: "IravyaProcurement", id: "LIST" },
      ],
    }),
    getIravyaProcurementRequest: builder.query({
      query: (id) => ({ url: `/iravya-procurement/${id}` }),
      providesTags: (_result, _error, id) => [{ type: "IravyaProcurement", id }],
    }),
    getIravyaProcurementMessages: builder.query({
      query: (id) => ({ url: `/iravya-procurement/${id}/messages` }),
      providesTags: (_result, _error, id) => [{ type: "IravyaProcurement", id: `${id}-messages` }],
    }),
    sendIravyaProcurementMessage: builder.mutation({
      query: ({ id, message }) => ({ url: `/iravya-procurement/${id}/messages`, method: "POST", body: { message } }),
      invalidatesTags: (_result, _error, { id }) => [{ type: "IravyaProcurement", id: `${id}-messages` }],
    }),
    uploadIravyaProcurementOfferAttachment: builder.mutation({
      query: ({ id, tier, file }) => {
        const body = new FormData();
        body.append("file", file);
        return { url: `/iravya-procurement/${id}/offer-attachments?tier=${tier}`, method: "POST", body };
      },
    }),
    downloadIravyaProcurementAttachment: builder.query({
      query: ({ id, index }) => ({ url: `/iravya-procurement/${id}/attachments/${index}`, responseType: "blob" }),
    }),
    saveIravyaProcurementOffers: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/iravya-procurement/${id}/offers`, method: "PUT", body }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "IravyaProcurement", id },
        { type: "IravyaProcurement", id: "LIST" },
      ],
    }),
    updateIravyaProcurementStatus: builder.mutation({
      query: ({ id, status }) => ({ url: `/iravya-procurement/${id}/status`, method: "PATCH", body: { status } }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "IravyaProcurement", id },
        { type: "IravyaProcurement", id: "LIST" },
      ],
    }),
  }),
});

export const {
  useListIravyaProcurementRequestsQuery,
  useGetIravyaProcurementRequestQuery,
  useGetIravyaProcurementMessagesQuery,
  useSendIravyaProcurementMessageMutation,
  useUploadIravyaProcurementOfferAttachmentMutation,
  useLazyDownloadIravyaProcurementAttachmentQuery,
  useSaveIravyaProcurementOffersMutation,
  useUpdateIravyaProcurementStatusMutation,
} = iravyaProcurementApi;
