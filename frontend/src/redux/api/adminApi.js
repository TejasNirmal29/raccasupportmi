import { baseApi } from "@redux/api/baseApi";

export const adminApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    listAdmins: builder.query({
      query: (params) => ({
        url: "/admins",
        method: "GET",
        params,
      }),
      providesTags: (result) => {
        const list = result?.data?.data;
        return list
          ? [
              ...list.map((item) => ({
                type: "Admins",
                id: item.id,
              })),
              { type: "Admins", id: "LIST" },
            ]
          : [{ type: "Admins", id: "LIST" }];
      },
    }),

    getAdmin: builder.query({
      query: (id) => ({
        url: `/admins/${id}`,
      }),
      providesTags: (result, error, id) => [{ type: "Admins", id }],
    }),

    createAdmin: builder.mutation({
      query: (body) => ({
        url: "/admins",
        method: "POST",
        body,
      }),
      invalidatesTags: [{ type: "Admins", id: "LIST" }],
    }),

    updateAdmin: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/admins/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "Admins", id },
        { type: "Admins", id: "LIST" },
      ],
    }),

    toggleAdminStatus: builder.mutation({
      query: (id) => ({
        url: `/admins/${id}/toggle`,
        method: "PATCH",
      }),
      invalidatesTags: [{ type: "Admins", id: "LIST" }],
    }),

    deleteAdmin: builder.mutation({
      query: (id) => ({
        url: `/admins/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: [{ type: "Admins", id: "LIST" }],
    }),
  }),
});

export const {
  useListAdminsQuery,
  useGetAdminQuery,
  useCreateAdminMutation,
  useUpdateAdminMutation,
  useToggleAdminStatusMutation,
  useDeleteAdminMutation,
} = adminApi;
