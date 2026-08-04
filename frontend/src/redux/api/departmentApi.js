import { baseApi } from "@redux/api/baseApi";

export const departmentApi = baseApi.injectEndpoints({
  overrideExisting: false,
  endpoints: (builder) => ({
    getDepartmentOptions: builder.query({
      query: () => ({ url: "/departments/options", method: "GET" }),
      providesTags: [{ type: "Departments", id: "OPTIONS" }],
    }),

    listDepartments: builder.query({
      query: (params) => ({ url: "/departments", method: "GET", params }),
      providesTags: (result) =>
        result?.data?.data
          ? [
              ...result.data.data.map(({ id }) => ({ type: "Departments", id })),
              { type: "Departments", id: "LIST" },
            ]
          : [{ type: "Departments", id: "LIST" }],
    }),

    getDepartmentById: builder.query({
      query: (id) => ({ url: `/departments/${id}`, method: "GET" }),
      providesTags: (result, error, id) => [{ type: "Departments", id }],
    }),

    createDepartment: builder.mutation({
      query: (body) => ({ url: "/departments", method: "POST", body }),
      invalidatesTags: [
        { type: "Departments", id: "LIST" },
        { type: "Departments", id: "OPTIONS" },
      ],
    }),

    updateDepartment: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/departments/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "Departments", id },
        { type: "Departments", id: "LIST" },
        { type: "Departments", id: "OPTIONS" },
      ],
    }),

    deleteDepartment: builder.mutation({
      query: (id) => ({ url: `/departments/${id}`, method: "DELETE" }),
      invalidatesTags: [
        { type: "Departments", id: "LIST" },
        { type: "Departments", id: "OPTIONS" },
      ],
    }),
  }),
});

export const {
  useGetDepartmentOptionsQuery,
  useListDepartmentsQuery,
  useGetDepartmentByIdQuery,
  useCreateDepartmentMutation,
  useUpdateDepartmentMutation,
  useDeleteDepartmentMutation,
} = departmentApi;
