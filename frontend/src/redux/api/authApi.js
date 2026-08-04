import { baseApi } from "@redux/api/baseApi";

export const authApi = baseApi.injectEndpoints({
  overrideExisting: false,
  endpoints: (builder) => ({
    getAdminPermissions: builder.query({
      query: () => ({ url: "/auth/admin/permissions", method: "GET" }),
      providesTags: [{ type: "User", id: "PERMISSIONS" }],
    }),
    getMyPermissions: builder.query({
      query: () => ({ url: "/auth/me/permissions", method: "GET" }),
      providesTags: [{ type: "User", id: "PERMISSIONS" }],
    }),
  }),
});

export const {
  useGetAdminPermissionsQuery,
  useLazyGetAdminPermissionsQuery,
  useGetMyPermissionsQuery,
  useLazyGetMyPermissionsQuery,
} = authApi;
