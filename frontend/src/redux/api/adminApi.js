import { baseApi } from "@redux/api/baseApi";

const adminApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    listAdmins: builder.query({
      query: (params) => ({
        url: "/admins",
        method: "GET",
        params: params, // AdminListQueryDto handles the filtering
      }),
      providesTags: ["Admins"],
    }),

    getAdmin: builder.query({
      query: (id) => ({
        url: `/admins/${id}`,
        method: "GET",
      }),
      providesTags: (result, error, id) => [{ type: "Admins", id }],
    }),

    createAdmin: builder.mutation({
      query: (body) => ({
        url: "/admins",
        method: "POST",
        body, // Use 'body' for standard RTK Query (or 'data' if using axios baseQuery)
      }),
      invalidatesTags: ["Admins"],
    }),

    updateAdmin: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/admins/${id}`,
        method: "PATCH", // Changed to PATCH to match Express Router
        body,
      }),
      invalidatesTags: (result, error, { id }) => ["Admins", { type: "Admins", id }],
    }),

    toggleAdminStatus: builder.mutation({
      query: (id) => ({
        url: `/admins/${id}/toggle`, // Changed from /status to /toggle to match backend
        method: "PATCH",
      }),
      invalidatesTags: ["Admins"],
    }),
  }),
});

export const {
  useListAdminsQuery,
  useGetAdminQuery,
  useCreateAdminMutation,
  useUpdateAdminMutation,
  useToggleAdminStatusMutation,
} = adminApi;