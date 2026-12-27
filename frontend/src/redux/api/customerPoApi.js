import { baseApi } from "@redux/api/baseApi";

function buildCustomerPoPayload(body) {
  const hasFile = body?.file instanceof File || body?.file instanceof Blob;
  if (!hasFile) return body;
  const form = new FormData();
  Object.entries(body).forEach(([key, value]) => {
    if (key === "file" || value === undefined) return;
    form.append(
      key,
      value === null
        ? ""
        : typeof value === "object"
          ? JSON.stringify(value)
          : String(value),
    );
  });
  form.append("file", body.file);
  return form;
}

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

    getCustomerPoDeliveryChallanPrefill: builder.query({
      query: (arg) => {
        const id = typeof arg === "string" ? arg : arg?.id;
        const excludeDcId =
          typeof arg === "object" && arg !== null ? arg.excludeDcId : undefined;
        return {
          url: `/customer-pos/${id}/delivery-challan-prefill`,
          method: "GET",
          ...(excludeDcId ? { params: { excludeDcId } } : {}),
        };
      },
    }),

    listDcSelectableCustomerPos: builder.query({
      query: (params) => ({
        url: "/customer-pos/delivery-challan-selectable",
        method: "GET",
        params,
      }),
      providesTags: [{ type: "CustomerPos", id: "LIST" }],
    }),

    downloadCustomerPoFile: builder.query({
      query: (id) => ({
        url: `/customer-pos/${id}/file`,
        method: "GET",
        responseType: "blob",
      }),
    }),

    createCustomerPo: builder.mutation({
      query: (body) => ({
        url: "/customer-pos",
        method: "POST",
        body: buildCustomerPoPayload(body),
      }),
      invalidatesTags: [{ type: "CustomerPos", id: "LIST" }],
    }),

    updateCustomerPo: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/customer-pos/${id}`,
        method: "PATCH",
        body: buildCustomerPoPayload(body),
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "CustomerPos", id },
        { type: "CustomerPos", id: "LIST" },
        { type: "DeliveryChallans" },
      ],
    }),

    deleteCustomerPo: builder.mutation({
      query: (id) => ({ url: `/customer-pos/${id}`, method: "DELETE" }),
      invalidatesTags: [
        { type: "CustomerPos", id: "LIST" },
        { type: "DeliveryChallans" },
      ],
    }),

    reviseCustomerPo: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/customer-pos/${id}/revise`,
        method: "POST",
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "CustomerPos", id },
        { type: "CustomerPos", id: "LIST" },
        { type: "DeliveryChallans" },
      ],
    }),
    getCatalogProducts: builder.query({
      query: ({ q, limit = 50 } = {}) => ({
        url: "/customer-pos/catalog-products",
        params: {
          q: String(q || "").trim(),
          limit: Math.min(Number(limit) || 50, 50),
        },
      }),
    }),
  }),
});

export const {
  useListCustomerPosQuery,
  useGetCustomerPoByIdQuery,
  useGetCustomerPoDeliveryChallanPrefillQuery,
  useListDcSelectableCustomerPosQuery,
  useGetCatalogProductsQuery,
  useLazyDownloadCustomerPoFileQuery,
  useCreateCustomerPoMutation,
  useUpdateCustomerPoMutation,
  useReviseCustomerPoMutation,
  useDeleteCustomerPoMutation,
} = customerPoApi;
