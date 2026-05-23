import { baseApi } from "@redux/api/baseApi";

export const warrantyApi = baseApi.injectEndpoints({
  overrideExisting: false,
  endpoints: (builder) => ({
    listWarranties: builder.query({
      query: (params) => ({
        url: "/warranty",
        method: "GET",
        params,
      }),
      providesTags: (result) =>
        result?.data?.data
          ? [
              ...result.data.data.map(({ id }) => ({ type: "Warranty", id })),
              { type: "Warranty", id: "LIST" },
            ]
          : [{ type: "Warranty", id: "LIST" }],
    }),
    lookupWarranty: builder.query({
      query: ({ serialNumber, customerId }) => ({
        url: "/warranty/lookup",
        method: "GET",
        params: { serialNumber, customerId },
      }),
    }),

    getWarrantyById: builder.query({
      query: (id) => `/warranty/${id}`,
      providesTags: (result, error, id) => [{ type: "Warranty", id }],
    }),

    createWarranty: builder.mutation({
      query: (formData) => ({
        url: "/warranty",
        method: "POST",
        body: formData,
      }),
      invalidatesTags: [{ type: "Warranty", id: "LIST" }],
    }),

    updateWarranty: builder.mutation({
      query: ({ id, formData }) => ({
        url: `/warranty/${id}`,
        method: "PATCH",
        body: formData,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "Warranty", id: "LIST" },
        { type: "Warranty", id },
      ],
    }),

    deleteWarranty: builder.mutation({
      query: (id) => ({
        url: `/warranty/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: [{ type: "Warranty", id: "LIST" }],
    }),
    getWarrantyById: builder.query({
      query: ({ id, ticketPage = 1, ticketLimit = 5 }) => ({
        url: `/warranty/${id}`,
        params: { ticketPage, ticketLimit },
      }),
      providesTags: (result, error, { id }) => [{ type: "Warranty", id }],
    }),

    // ── Export ────────────────────────────────────────────────────────────────
    // GET /warranties/export/excel | csv | pdf
    exportWarranties: builder.query({
      query: ({ format, ...params }) => ({
        url: `/warranties/export/${format}`,
        method: "GET",
        params,
        responseType: "blob",
      }),
    }),
  }),
});

export const {
  useListWarrantiesQuery,
  useLazyLookupWarrantyQuery,
  useGetWarrantyByIdQuery,
  useCreateWarrantyMutation,
  useUpdateWarrantyMutation,
  useDeleteWarrantyMutation,
  useExportWarrantiesQuery,
} = warrantyApi;
