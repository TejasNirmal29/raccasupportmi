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
      query: (params) => ({
        url: "/technicians/options",
        method: "GET",
        params,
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

    // GET /technicians/profile (current authenticated user)
    getProfile: builder.query({
      query: () => ({ url: "/technicians/profile", method: "GET" }),
      transformResponse: (response) => response.data,
      providesTags: ["AUTH"],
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

    // PATCH /technicians/profile (for logged-in technician)
    updateProfile: builder.mutation({
      query: (body) => ({
        url: "/technicians/profile",
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["AUTH"],
    }),

    // ── Export ────────────────────────────────────────────────────────────────
    // GET /technicians/export/excel | csv | pdf
    exportTechnicians: builder.query({
      query: ({ format, ...params }) => ({
        url: `/technicians/export/${format}`,
        method: "GET",
        params,
        responseType: "blob",
      }),
    }),
  }),
});

export const {
  useListTechniciansQuery,
  useGetTechnicianOptionsQuery,
  useGetTechnicianQuery,
  useGetProfileQuery,
  useCreateTechnicianMutation,
  useUpdateTechnicianMutation,
  useDeleteTechnicianMutation,
  useUpdateProfileMutation,
  useExportTechniciansQuery,
} = technicianApi;
