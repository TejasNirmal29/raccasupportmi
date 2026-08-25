import { baseApi } from "@redux/api/baseApi";

export const orgRoleApi = baseApi.injectEndpoints({
  overrideExisting: false,
  endpoints: (builder) => ({
    getOrgRolesMeta: builder.query({
      query: () => ({ url: "/org-roles/meta", method: "GET" }),
      providesTags: [{ type: "OrgRoles", id: "META" }],
    }),

    listOrgRoles: builder.query({
      query: (params) => ({ url: "/org-roles", method: "GET", params }),
      providesTags: (result) =>
        result?.data?.data
          ? [
              ...result.data.data.map(({ id }) => ({ type: "OrgRoles", id })),
              { type: "OrgRoles", id: "LIST" },
            ]
          : [{ type: "OrgRoles", id: "LIST" }],
    }),

    getOrgRoleById: builder.query({
      query: (id) => ({ url: `/org-roles/${id}`, method: "GET" }),
      providesTags: (result, error, id) => [{ type: "OrgRoles", id }],
    }),

    getOrgRoleAssignees: builder.query({
      query: (id) => ({ url: `/org-roles/${id}/assignees`, method: "GET" }),
      providesTags: (result, error, id) => [
        { type: "OrgRoles", id: `${id}-ASSIGNEES` },
      ],
    }),

    getActorEffectivePermissions: builder.query({
      query: (params) => ({
        url: "/org-roles/assignments/effective",
        method: "GET",
        params,
      }),
      providesTags: [{ type: "OrgRoles", id: "EFFECTIVE" }],
    }),

    createOrgRole: builder.mutation({
      query: (body) => ({ url: "/org-roles", method: "POST", body }),
      invalidatesTags: [{ type: "OrgRoles", id: "LIST" }],
    }),

    updateOrgRole: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/org-roles/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "OrgRoles", id },
        { type: "OrgRoles", id: "LIST" },
      ],
    }),

    resetOrgRoleToChart: builder.mutation({
      query: (id) => ({
        url: `/org-roles/${id}/reset-chart`,
        method: "POST",
      }),
      invalidatesTags: (result, error, id) => [
        { type: "OrgRoles", id },
        { type: "OrgRoles", id: "LIST" },
      ],
    }),

    assignRoleToEveryone: builder.mutation({
      query: (id) => ({
        url: `/org-roles/${id}/assign-everyone`,
        method: "POST",
      }),
      invalidatesTags: [
        { type: "OrgRoles", id: "LIST" },
        { type: "OrgRoles", id: "EFFECTIVE" },
        { type: "User", id: "PERMISSIONS" },
      ],
    }),

    assignActorRole: builder.mutation({
      query: (body) => ({
        url: "/org-roles/assignments/role",
        method: "PUT",
        body,
      }),
      invalidatesTags: [
        { type: "OrgRoles", id: "LIST" },
        { type: "OrgRoles", id: "EFFECTIVE" },
        { type: "User", id: "PERMISSIONS" },
      ],
    }),

    setActorOverrides: builder.mutation({
      query: (body) => ({
        url: "/org-roles/assignments/overrides",
        method: "PUT",
        body,
      }),
      invalidatesTags: [
        { type: "OrgRoles", id: "EFFECTIVE" },
        { type: "User", id: "PERMISSIONS" },
      ],
    }),

    deleteOrgRole: builder.mutation({
      query: (id) => ({ url: `/org-roles/${id}`, method: "DELETE" }),
      invalidatesTags: [{ type: "OrgRoles", id: "LIST" }],
    }),
  }),
});

export const {
  useGetOrgRolesMetaQuery,
  useListOrgRolesQuery,
  useGetOrgRoleByIdQuery,
  useGetOrgRoleAssigneesQuery,
  useGetActorEffectivePermissionsQuery,
  useLazyGetActorEffectivePermissionsQuery,
  useCreateOrgRoleMutation,
  useUpdateOrgRoleMutation,
  useResetOrgRoleToChartMutation,
  useAssignActorRoleMutation,
  useAssignRoleToEveryoneMutation,
  useSetActorOverridesMutation,
  useDeleteOrgRoleMutation,
} = orgRoleApi;
