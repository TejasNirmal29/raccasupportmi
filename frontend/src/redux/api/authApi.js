import { baseApi } from "@redux/api/baseApi";

export const authApi = baseApi.injectEndpoints({
  overrideExisting: false,
  endpoints: (builder) => ({
    getMyPermissions: builder.query({
      query: () => ({ url: "/auth/me/permissions", method: "GET" }),
      providesTags: [{ type: "User", id: "PERMISSIONS" }],
    }),
  }),
});

export const { useLazyGetMyPermissionsQuery } = authApi;
