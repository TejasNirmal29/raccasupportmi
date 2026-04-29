import { baseApi } from "@redux/api/baseApi";

export const technicianApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // GET /technicians
    listTechnicians: builder.query({
      query: (params) => ({
        url: "/technicians",
        method: "GET",
        params,
      }),
      providesTags: ["Technicians"],
    }),

    // GET /technicians/options
    getTechnicianOptions: builder.query({
      query: () => ({
        url: "/technicians/options",
        method: "GET",
      }),
      // Often options don't change frequently, but we can tag them
      providesTags: [{ type: "Technicians", id: "OPTIONS" }],
    }),

    // GET /technicians/:id
    getTechnician: builder.query({
      query: (id) => `/technicians/${id}`,
      transformResponse: (response) => response.data,
      providesTags: (result, error, id) => [{ type: "Technicians", id }],
    }),

    // POST /technicians
    createTechnician: builder.mutation({
      query: (body) => ({
        url: "/technicians",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Technicians"],
    }),

    // PATCH /technicians/:id
    updateTechnician: builder.mutation({
      query: ({ id, ...payload }) => ({
        url: `/technicians/${id}`,
        method: "PATCH",
        body: payload,
      }),
      invalidatesTags: (result, error, { id }) => [
        "Technicians",
        { type: "Technicians", id },
        { type: "Technicians", id: "OPTIONS" },
      ],
    }),

    // DELETE /technicians/:id
    deleteTechnician: builder.mutation({
      query: (id) => ({
        url: `/technicians/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Technicians"],
    }),
  }),
});

export const {
  useListTechniciansQuery,
  useGetTechnicianOptionsQuery,
  useGetTechnicianQuery,
  useCreateTechnicianMutation,
  useUpdateTechnicianMutation,
  useDeleteTechnicianMutation,
} = technicianApi;
