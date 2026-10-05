import { baseApi } from "@redux/api/baseApi";

export const authApi = baseApi.injectEndpoints({
  overrideExisting: false,
  endpoints: (builder) => ({
    getMyPermissions: builder.query({
      query: () => ({ url: "/auth/me/permissions", method: "GET" }),
      providesTags: [{ type: "User", id: "PERMISSIONS" }],
    }),
    logoutCurrentSession: builder.mutation({
      query: () => ({ url: "/auth/logout", method: "POST" }),
    }),
    logoutAllSessions: builder.mutation({
      query: () => ({ url: "/auth/logout-all", method: "POST" }),
    }),
  }),
});

export const {
  useLazyGetMyPermissionsQuery,
  useLogoutCurrentSessionMutation,
  useLogoutAllSessionsMutation,
} = authApi;
