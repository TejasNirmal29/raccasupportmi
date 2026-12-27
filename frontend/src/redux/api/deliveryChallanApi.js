import { baseApi } from "@redux/api/baseApi";

export const deliveryChallanApi = baseApi.injectEndpoints({
  overrideExisting: false,
  endpoints: (builder) => ({
    listDeliveryChallans: builder.query({
      query: (params) => ({ url: "/delivery-challans", method: "GET", params }),
      providesTags: (result) =>
        result?.data?.data
          ? [
              ...result.data.data.map(({ id }) => ({
                type: "DeliveryChallans",
                id,
              })),
              { type: "DeliveryChallans", id: "LIST" },
            ]
          : [{ type: "DeliveryChallans", id: "LIST" }],
    }),

    getNextDeliveryChallanNo: builder.query({
      query: (params) => ({
        url: "/delivery-challans/next-dc-no",
        method: "GET",
        params: params?.branchId ? { branchId: params.branchId } : undefined,
      }),
    }),

    getDeliveryChallanSettings: builder.query({
      query: () => ({ url: "/delivery-challans/settings", method: "GET" }),
      providesTags: [{ type: "DeliveryChallanSettings", id: "DEFAULT" }],
    }),

    updateDeliveryChallanSettings: builder.mutation({
      query: (body) => ({
        url: "/delivery-challans/settings",
        method: "PATCH",
        body,
      }),
      invalidatesTags: [{ type: "DeliveryChallanSettings", id: "DEFAULT" }],
    }),

    uploadDeliveryChallanSettingsImage: builder.mutation({
      query: ({ slot, file }) => {
        const formData = new FormData();
        formData.append("file", file);
        return {
          url: `/delivery-challans/settings/${slot}`,
          method: "POST",
          body: formData,
        };
      },
      invalidatesTags: [{ type: "DeliveryChallanSettings", id: "DEFAULT" }],
    }),

    removeDeliveryChallanSettingsImage: builder.mutation({
      query: (slot) => ({
        url: `/delivery-challans/settings/${slot}`,
        method: "DELETE",
      }),
      invalidatesTags: [{ type: "DeliveryChallanSettings", id: "DEFAULT" }],
    }),

    getDeliveryChallanById: builder.query({
      query: (id) => ({ url: `/delivery-challans/${id}`, method: "GET" }),
      providesTags: (result, error, id) => [{ type: "DeliveryChallans", id }],
    }),

    createDeliveryChallan: builder.mutation({
      query: (body) => ({ url: "/delivery-challans", method: "POST", body }),
      invalidatesTags: (result, error, arg) => {
        const poId = result?.data?.customerPoId || arg?.customerPoId;
        return [
          { type: "DeliveryChallans", id: "LIST" },
          { type: "CustomerPos", id: "LIST" },
          ...(poId ? [{ type: "CustomerPos", id: poId }] : []),
        ];
      },
    }),

    updateDeliveryChallan: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/delivery-challans/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "DeliveryChallans", id },
        { type: "DeliveryChallans", id: "LIST" },
        { type: "CustomerPos" },
      ],
    }),

    deleteDeliveryChallan: builder.mutation({
      query: (id) => ({ url: `/delivery-challans/${id}`, method: "DELETE" }),
      invalidatesTags: (result, error, id) => {
        const poId = result?.data?.customerPoId;
        return [
          { type: "DeliveryChallans", id },
          { type: "DeliveryChallans", id: "LIST" },
          { type: "CustomerPos", id: "LIST" },
          ...(poId ? [{ type: "CustomerPos", id: poId }] : []),
        ];
      },
    }),

    dispatchDeliveryChallan: builder.mutation({
      query: ({ id, podFiles = [], ...body }) => {
        if (Array.isArray(podFiles) && podFiles.length > 0) {
          const formData = new FormData();
          for (const [key, value] of Object.entries(body)) {
            if (value !== undefined && value !== null) {
              formData.append(key, String(value));
            }
          }
          for (const file of podFiles) {
            formData.append("files", file);
          }
          return {
            url: `/delivery-challans/${id}/dispatch`,
            method: "POST",
            body: formData,
          };
        }
        return {
          url: `/delivery-challans/${id}/dispatch`,
          method: "POST",
          body,
        };
      },
      invalidatesTags: (result, error, { id }) => [
        { type: "DeliveryChallans", id },
        { type: "DeliveryChallans", id: "LIST" },
        { type: "CustomerPos" },
      ],
    }),
    uploadDeliveryChallanPod: builder.mutation({
      query: ({ id, file, files }) => {
        const formData = new FormData();
        const uploadList = Array.isArray(files) && files.length > 0 ? files : file ? [file] : [];
        for (const item of uploadList) {
          formData.append("files", item);
        }
        return { url: `/delivery-challans/${id}/pod`, method: "POST", body: formData };
      },
      invalidatesTags: (result, error, { id }) => [{ type: "DeliveryChallans", id }, { type: "DeliveryChallans", id: "LIST" }],
    }),
    downloadDeliveryChallanPod: builder.query({
      query: (id) => ({ url: `/delivery-challans/${id}/pod-file`, method: "GET", responseType: "blob" }),
    }),
    downloadDeliveryChallanPodDocument: builder.query({
      query: ({ id, docId }) => ({
        url: `/delivery-challans/${id}/pod-files/${docId}`,
        method: "GET",
        responseType: "blob",
      }),
    }),
    removeDeliveryChallanPodDocument: builder.mutation({
      query: ({ id, docId }) => ({
        url: `/delivery-challans/${id}/pod-files/${docId}`,
        method: "DELETE",
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "DeliveryChallans", id },
        { type: "DeliveryChallans", id: "LIST" },
        { type: "CustomerPos" },
      ],
    }),
    removeLegacyDeliveryChallanPod: builder.mutation({
      query: (id) => ({
        url: `/delivery-challans/${id}/pod-file`,
        method: "DELETE",
      }),
      invalidatesTags: (result, error, id) => [
        { type: "DeliveryChallans", id },
        { type: "DeliveryChallans", id: "LIST" },
      ],
    }),

    cancelDeliveryChallan: builder.mutation({
      query: (id) => ({
        url: `/delivery-challans/${id}/cancel`,
        method: "POST",
      }),
      invalidatesTags: (result, error, id) => [
        { type: "DeliveryChallans", id },
        { type: "DeliveryChallans", id: "LIST" },
      ],
    }),

    uploadDeliveryChallanSignatory: builder.mutation({
      query: ({ id, file }) => {
        const formData = new FormData();
        formData.append("file", file);
        return {
          url: `/delivery-challans/${id}/signatory`,
          method: "POST",
          body: formData,
        };
      },
      invalidatesTags: (result, error, { id }) => [
        { type: "DeliveryChallans", id },
      ],
    }),

    removeDeliveryChallanSignatory: builder.mutation({
      query: (id) => ({
        url: `/delivery-challans/${id}/signatory`,
        method: "DELETE",
      }),
      invalidatesTags: (result, error, id) => [
        { type: "DeliveryChallans", id },
      ],
    }),

    exportDeliveryChallanPdf: builder.query({
      query: (id) => ({
        url: `/delivery-challans/${id}/export/pdf`,
        method: "GET",
        responseType: "blob",
      }),
    }),
  }),
});

export const {
  useListDeliveryChallansQuery,
  useGetNextDeliveryChallanNoQuery,
  useGetDeliveryChallanSettingsQuery,
  useUpdateDeliveryChallanSettingsMutation,
  useUploadDeliveryChallanSettingsImageMutation,
  useRemoveDeliveryChallanSettingsImageMutation,
  useGetDeliveryChallanByIdQuery,
  useCreateDeliveryChallanMutation,
  useUpdateDeliveryChallanMutation,
  useDeleteDeliveryChallanMutation,
  useDispatchDeliveryChallanMutation,
  useUploadDeliveryChallanPodMutation,
  useLazyDownloadDeliveryChallanPodQuery,
  useLazyDownloadDeliveryChallanPodDocumentQuery,
  useRemoveDeliveryChallanPodDocumentMutation,
  useRemoveLegacyDeliveryChallanPodMutation,
  useCancelDeliveryChallanMutation,
  useUploadDeliveryChallanSignatoryMutation,
  useRemoveDeliveryChallanSignatoryMutation,
  useLazyExportDeliveryChallanPdfQuery,
} = deliveryChallanApi;
