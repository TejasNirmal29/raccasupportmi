// src/redux/api/branchesApi.js
import { baseApi } from "@redux/api/baseApi";

export const branchesApi = baseApi.injectEndpoints({
  overrideExisting: false,
  endpoints: (builder) => ({
    // GET /branches/me — SUPER_ADMIN + TECHNICIAN
    getMyBranches: builder.query({
      query: () => ({ url: "/branches/me", method: "GET" }),
      providesTags: [{ type: "Branches", id: "ME" }],
    }),

    // GET /branches/options — lightweight { id, name, code }[]
    getBranchOptions: builder.query({
      query: () => ({ url: "/branches/options", method: "GET" }),
      providesTags: [{ type: "Branches", id: "OPTIONS" }],
    }),

    // GET /branches — paginated CRUD list (SUPER_ADMIN only)
    listBranches: builder.query({
      query: (params) => ({ url: "/branches", method: "GET", params }),
      providesTags: (result) =>
        result?.data?.data
          ? [
              ...result.data.data.map(({ id }) => ({ type: "Branches", id })),
              { type: "Branches", id: "LIST" },
            ]
          : [{ type: "Branches", id: "LIST" }],
    }),

    getBranchById: builder.query({
      query: (id) => ({ url: `/branches/${id}`, method: "GET" }),
      providesTags: (result, error, id) => [{ type: "Branches", id }],
    }),

    createBranch: builder.mutation({
      query: (body) => ({ url: "/branches", method: "POST", body }),
      invalidatesTags: [
        { type: "Branches", id: "LIST" },
        { type: "Branches", id: "OPTIONS" },
        { type: "Branches", id: "ME" },
      ],
    }),

    updateBranch: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/branches/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "Branches", id: "LIST" },
        { type: "Branches", id: "OPTIONS" },
        { type: "Branches", id: "ME" },
        { type: "Branches", id },
      ],
    }),

    setDefaultBranch: builder.mutation({
      query: (id) => ({ url: `/branches/${id}/set-default`, method: "POST" }),
      invalidatesTags: [
        { type: "Branches", id: "LIST" },
        { type: "Branches", id: "OPTIONS" },
        { type: "Branches", id: "ME" },
      ],
    }),

    deactivateBranch: builder.mutation({
      query: (id) => ({ url: `/branches/${id}`, method: "DELETE" }),
      invalidatesTags: [
        { type: "Branches", id: "LIST" },
        { type: "Branches", id: "OPTIONS" },
        { type: "Branches", id: "ME" },
      ],
    }),

    // ── User branch membership ─────────────────────────────────────────────
    getUserBranchMemberships: builder.query({
      query: (userId) => ({ url: `/branches/users/${userId}`, method: "GET" }),
      providesTags: (result, error, userId) => [
        { type: "Branches", id: `user-${userId}` },
      ],
    }),

    updateUserBranchMemberships: builder.mutation({
      query: ({ userId, ...body }) => ({
        url: `/branches/users/${userId}`,
        method: "PUT",
        body,
      }),
      invalidatesTags: (result, error, { userId }) => [
        { type: "Branches", id: `user-${userId}` },
        { type: "Branches", id: "ME" },
      ],
    }),

    // ── Technician branch membership ───────────────────────────────────────
    getTechnicianBranchMemberships: builder.query({
      query: (technicianId) => ({
        url: `/branches/technicians/${technicianId}`,
        method: "GET",
      }),
      providesTags: (result, error, technicianId) => [
        { type: "Branches", id: `technician-${technicianId}` },
      ],
    }),

    updateTechnicianBranchMemberships: builder.mutation({
      query: ({ technicianId, ...body }) => ({
        url: `/branches/technicians/${technicianId}`,
        method: "PUT",
        body,
      }),
      invalidatesTags: (result, error, { technicianId }) => [
        { type: "Branches", id: `technician-${technicianId}` },
        { type: "Branches", id: "ME" },
      ],
    }),
  }),
});

export const {
  useGetMyBranchesQuery,
  useGetBranchOptionsQuery,
  useListBranchesQuery,
  useGetBranchByIdQuery,
  useCreateBranchMutation,
  useUpdateBranchMutation,
  useSetDefaultBranchMutation,
  useDeactivateBranchMutation,
  useGetUserBranchMembershipsQuery,
  useUpdateUserBranchMembershipsMutation,
  useGetTechnicianBranchMembershipsQuery,
  useUpdateTechnicianBranchMembershipsMutation,
} = branchesApi;
