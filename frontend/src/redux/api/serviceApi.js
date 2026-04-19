import { baseApi } from "@redux/api/baseApi";

export const serviceApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // List services with search and pagination
    listServices: builder.query({
      query: (params) => ({
        url: "/services",
        method: "GET",
        params,
      }),
      providesTags: ["Services"],
    }),

    getServiceOptions: builder.query({
      query: () => ({
        url: "/services/options",
        method: "GET",
      }),
      providesTags: ["Catalog"],
    }),

    // Get a single service
    getService: builder.query({
      query: (id) => `/services/${id}`,
      // Extract data from standard wrapper { data: { ... } }
      transformResponse: (response) => response.data,
      providesTags: (result, error, id) => [{ type: "Services", id }],
    }),

    // Create Service
    createService: builder.mutation({
      query: (body) => ({
        url: "/services",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Services"],
    }),

    // Update Service (PATCH)
    updateService: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/services/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        "Services",
        { type: "Services", id },
      ],
    }),

    // Delete Service
    deleteService: builder.mutation({
      query: (id) => ({
        url: `/services/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Services"],
    }),
  }),
});

export const {
  useListServicesQuery,
  useGetServiceQuery,
  useCreateServiceMutation,
  useUpdateServiceMutation,
  useDeleteServiceMutation,
  useGetServiceOptionsQuery,
} = serviceApi;