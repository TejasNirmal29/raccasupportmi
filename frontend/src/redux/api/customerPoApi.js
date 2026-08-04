import { baseApi } from "@redux/api/baseApi";

export const customerPoApi = baseApi.injectEndpoints({
  overrideExisting: false,
  endpoints: (builder) => ({
    listCustomerPos: builder.query({
      query: (params) => ({ url: "/customer-pos", method: "GET", params }),
      providesTags: (result) =>
        result?.data?.data
          ? [
              ...result.data.data.map(({ id }) => ({
                type: "CustomerPos",
                id,
              })),
              { type: "CustomerPos", id: "LIST" },
            ]
          : [{ type: "CustomerPos", id: "LIST" }],
    }),

    getCustomerPoById: builder.query({
      query: (id) => ({ url: `/customer-pos/${id}`, method: "GET" }),
      providesTags: (result, error, id) => [{ type: "CustomerPos", id }],
    }),

    downloadCustomerPoFile: builder.query({
      query: (id) => ({
        url: `/customer-pos/${id}/file`,
        method: "GET",
        responseType: "blob",
      }),
    }),

    createCustomerPo: builder.mutation({
      query: (body) => {
        const hasFile = body?.file instanceof File || body?.file instanceof Blob;
        if (hasFile) {
          const form = new FormData();
          Object.entries(body).forEach(([key, value]) => {
            if (key === "file" || value === undefined || value === null) return;
            form.append(key, String(value));
          });
          form.append("file", body.file);
          return { url: "/customer-pos", method: "POST", body: form };
        }
        return { url: "/customer-pos", method: "POST", body };
      },
      invalidatesTags: [{ type: "CustomerPos", id: "LIST" }],
    }),

    updateCustomerPo: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/customer-pos/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "CustomerPos", id },
        { type: "CustomerPos", id: "LIST" },
      ],
    }),

    deleteCustomerPo: builder.mutation({
      query: (id) => ({ url: `/customer-pos/${id}`, method: "DELETE" }),
      invalidatesTags: [{ type: "CustomerPos", id: "LIST" }],
    }),
  }),
});

export const {
  useListCustomerPosQuery,
  useGetCustomerPoByIdQuery,
  useLazyDownloadCustomerPoFileQuery,
  useCreateCustomerPoMutation,
  useUpdateCustomerPoMutation,
  useDeleteCustomerPoMutation,
} = customerPoApi;
